// ===== Datos compartidos: categorías, conexión a Supabase y sesión =====
const BUCKET = "cocteles";
const CATEGORIAS = ["Sunrise", "Daiquiri", "Coladas", "Margarita", "Mojito", "Martini", "Sour", "Otros"];

// Solo se usan si Supabase aún no está configurado (modo demostración, solo lectura)
const EJEMPLOS = [
  { id: 1, nombre: "Tequila Sunrise", tipo: "Sunrise",
    descripcion: "Clásico degradado de amanecer: dulce, cítrico y muy visual.",
    contenido: "Tequila\nJugo de naranja\nGranadina\nHielo\nRodaja de naranja y cereza" },
  { id: 2, nombre: "Daiquiri Clásico", tipo: "Daiquiri",
    descripcion: "Ron blanco, limón y azúcar: simple, fresco y equilibrado.",
    contenido: "Ron blanco\nJugo de limón\nJarabe simple\nHielo" },
  { id: 3, nombre: "Piña Colada", tipo: "Coladas",
    descripcion: "Cremosa y tropical, servida bien fría.",
    contenido: "Ron blanco\nJugo de piña\nCrema de coco\nHielo frappé\nTrozo de piña" }
];

// ---------- Conexión ----------
let db = null;
function supabaseConfigurado() {
  return typeof SUPABASE_URL === "string" && typeof SUPABASE_ANON_KEY === "string" &&
    SUPABASE_URL.indexOf("TU-PROYECTO") === -1 && SUPABASE_ANON_KEY.indexOf("TU-CLAVE") === -1 &&
    typeof window.supabase !== "undefined";
}
if (supabaseConfigurado()) {
  // Se usa solo el dominio: si pegaste ".../rest/v1/" u otra ruta, se recorta
  db = window.supabase.createClient(new URL(SUPABASE_URL).origin, SUPABASE_ANON_KEY.trim());
  console.log("Conectado a Supabase");
} else {
  console.warn("Supabase no está configurado (js/config.js): modo demostración, solo lectura.");
}

// ---------- Cocteles (CRUD) ----------
// Orden alfabético por nombre (respeta tildes y la ñ en español)
function ordenarPorNombre(lista) {
  return lista.slice().sort(function (a, b) {
    return a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" });
  });
}

// incluirOcultos = true solo en el panel del administrador
async function obtenerCocteles(incluirOcultos) {
  if (db === null) {
    return ordenarPorNombre(EJEMPLOS.filter(function (c) { return incluirOcultos || c.visible !== false; }));
  }
  let consulta = db.from("cocteles").select("*");
  if (!incluirOcultos) consulta = consulta.eq("visible", true);
  const r = await consulta;
  if (r.error) throw r.error;
  return ordenarPorNombre(r.data);
}

async function cambiarVisibilidad(id, visible) {
  const r = await db.from("cocteles").update({ visible: visible }).eq("id", id);
  if (r.error) throw r.error;
}

// Recetas con medidas: tabla privada, solo el administrador puede leerla (RLS)
async function obtenerRecetas() {
  if (db === null) return {};
  const r = await db.from("recetas").select("coctel_id, ingredientes");
  if (r.error) throw r.error;
  const mapa = {};
  r.data.forEach(function (x) { mapa[x.coctel_id] = x.ingredientes; });
  return mapa;
}

async function guardarReceta(id, ingredientes) {
  const r = await db.from("recetas").upsert({ coctel_id: id, ingredientes: ingredientes }, { onConflict: "coctel_id" });
  if (r.error) throw r.error;
}

async function crearCoctel(datos, ingredientes) {
  const r = await db.from("cocteles").insert(datos).select("id").single();
  if (r.error) throw r.error;
  try {
    await guardarReceta(r.data.id, ingredientes);
  } catch (e) {
    await db.from("cocteles").delete().eq("id", r.data.id);   // deshace si falló la receta
    throw e;
  }
}

async function actualizarCoctel(id, datos, ingredientes) {
  const r = await db.from("cocteles").update(datos).eq("id", id);
  if (r.error) throw r.error;
  await guardarReceta(id, ingredientes);
}

async function eliminarCoctel(coctel) {
  const r = await db.from("cocteles").delete().eq("id", coctel.id);
  if (r.error) throw r.error;
  await borrarImagen(coctel.imagen);
}

// ---------- Órdenes de clientes ----------
async function obtenerAjustes() {
  if (db === null) return { pedidos_activos: false };
  const r = await db.from("ajustes").select("pedidos_activos").eq("id", 1).maybeSingle();
  if (r.error || r.data === null) {
    console.warn("No se pudieron leer los ajustes (¿ejecutaste migracion_pedidos.sql?)");
    return { pedidos_activos: false };
  }
  return r.data;
}

async function guardarPedidosActivos(valor) {
  const r = await db.from("ajustes").update({ pedidos_activos: valor }).eq("id", 1);
  if (r.error) throw r.error;
}

// El nombre del coctel lo completa la base de datos a partir del id
async function crearPedido(coctelId, cliente) {
  const r = await db.from("pedidos").insert({ coctel_id: coctelId, cliente: cliente });
  if (r.error) throw r.error;
}

async function obtenerPedidosPendientes() {
  const r = await db.from("pedidos").select("*").eq("hecho", false).order("creado", { ascending: true });
  if (r.error) throw r.error;
  return r.data;
}

async function marcarPedidoHecho(id) {
  const r = await db.from("pedidos").update({ hecho: true }).eq("id", id);
  if (r.error) throw r.error;
}

// ---------- Imágenes (Storage) ----------
async function subirImagen(blob) {
  const nombre = Date.now() + "-" + Math.random().toString(36).slice(2, 8) + ".jpg";
  const r = await db.storage.from(BUCKET).upload(nombre, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (r.error) throw r.error;
  return db.storage.from(BUCKET).getPublicUrl(nombre).data.publicUrl;
}

// Solo borra imágenes que estén en nuestro bucket (no las de enlaces externos)
async function borrarImagen(url) {
  if (db === null || !url) return;
  const marca = "/storage/v1/object/public/" + BUCKET + "/";
  const i = url.indexOf(marca);
  if (i === -1) return;
  const ruta = decodeURIComponent(url.slice(i + marca.length));
  const r = await db.storage.from(BUCKET).remove([ruta]);
  if (r.error) console.warn("No se pudo borrar la imagen:", r.error.message);
}

// ---------- Sesión de administrador ----------
async function obtenerSesion() {
  if (db === null) return null;
  const r = await db.auth.getSession();
  return r.data.session;
}

async function iniciarSesion(correo, clave) {
  const r = await db.auth.signInWithPassword({ email: correo, password: clave });
  if (r.error) throw r.error;
  return r.data.user;
}

async function cerrarSesion() {
  if (db !== null) await db.auth.signOut();
}

// Comodidad de la interfaz: la seguridad real la imponen las políticas RLS
async function esAdministrador(usuarioId) {
  const r = await db.from("administradores").select("user_id").eq("user_id", usuarioId).maybeSingle();
  return !r.error && r.data !== null;
}

// Notificación breve (aviso "Orden enviada", "Nueva orden", ...)
function mostrarToast(texto) {
  let t = document.getElementById("toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "toast";
    t.className = "toast";
    t.setAttribute("role", "status");
    t.setAttribute("aria-live", "polite");
    document.body.appendChild(t);
  }
  t.textContent = texto;
  t.classList.add("visible");
  clearTimeout(mostrarToast.temporizador);
  mostrarToast.temporizador = setTimeout(function () { t.classList.remove("visible"); }, 3500);
}

function crearElemento(etiqueta, clase, texto) {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

// ===== Modo claro / oscuro (se recuerda en localStorage) =====
const CLAVE_TEMA = "temaCocteleria";

function aplicarTema(tema) {
  document.documentElement.setAttribute("data-theme", tema);
}

function temaInicial() {
  try {
    const guardado = localStorage.getItem(CLAVE_TEMA);
    if (guardado === "dark" || guardado === "light") return guardado;
  } catch (e) { /* sin almacenamiento */ }
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

aplicarTema(temaInicial());

document.addEventListener("DOMContentLoaded", function () {
  const boton = document.getElementById("btn-tema");
  if (!boton) return;
  boton.addEventListener("click", function () {
    const nuevo = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    aplicarTema(nuevo);
    try { localStorage.setItem(CLAVE_TEMA, nuevo); } catch (e) { /* ignorar */ }
    console.log("Tema cambiado a:", nuevo);
  });
});
