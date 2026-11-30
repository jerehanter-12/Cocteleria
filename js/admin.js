// ===== Panel de administrador: login (Supabase Auth) + CRUD de cocteles =====
const vistaLogin = document.getElementById("vista-login");
const vistaPanel = document.getElementById("vista-panel");
const formLogin = document.getElementById("form-login");
const errorLogin = document.getElementById("error-login");
const form = document.getElementById("form-coctel");
const selectTipo = document.getElementById("tipo");
const campoId = document.getElementById("id-edicion");
const aviso = document.getElementById("aviso");
const tabla = document.getElementById("tabla-cuerpo");
const tituloForm = document.getElementById("titulo-form");
const botonGuardar = document.getElementById("btn-guardar");
const botonCancelar = document.getElementById("btn-cancelar");
const campoArchivo = document.getElementById("archivo");
const campoUrl = document.getElementById("url-imagen");
const vistaPrevia = document.getElementById("vista-previa");
const imgPrevia = document.getElementById("img-previa");
const errorImagen = document.getElementById("error-imagen");

const MAX_ARCHIVO_MB = 5;
const LADO_MAXIMO = 1200;    // las imágenes subidas se reducen a este tamaño
let imagenActual = "";       // URL guardada o escrita
let blobPendiente = null;    // imagen elegida desde el equipo, aún sin subir
let imagenOriginal = "";     // imagen que tenía el coctel al editarlo
let cocteles = [];           // copia local para el botón Editar
let recetas = {};            // id del coctel -> ingredientes con medidas (solo administrador)
const listaIng = document.getElementById("lista-ingredientes");

CATEGORIAS.forEach(function (cat) {
  const o = document.createElement("option");
  o.value = cat; o.textContent = cat;
  selectTipo.appendChild(o);
});

// ---------- Ingredientes (cantidad + nombre) ----------
function agregarFila(cantidad, ingrediente) {
  const fila = crearElemento("div", "fila-ing");
  const c = document.createElement("input");
  c.type = "text"; c.className = "ing-cantidad"; c.maxLength = 30;
  c.placeholder = "Cantidad (2 oz)"; c.value = cantidad || "";
  c.setAttribute("aria-label", "Cantidad");
  const n = document.createElement("input");
  n.type = "text"; n.className = "ing-nombre"; n.maxLength = 60;
  n.placeholder = "Ingrediente (ron blanco)"; n.value = ingrediente || "";
  n.setAttribute("aria-label", "Ingrediente");
  const q = crearElemento("button", "quitar-ing", "✕");
  q.type = "button";
  q.setAttribute("aria-label", "Quitar ingrediente");
  q.addEventListener("click", function () {
    fila.remove();
    if (listaIng.children.length === 0) agregarFila();
  });
  fila.appendChild(c); fila.appendChild(n); fila.appendChild(q);
  listaIng.appendChild(fila);
}

function cargarIngredientes(lista) {
  listaIng.innerHTML = "";
  (lista && lista.length > 0 ? lista : [{}, {}]).forEach(function (i) { agregarFila(i.cantidad, i.ingrediente); });
}

function leerIngredientes() {
  return Array.prototype.map.call(listaIng.querySelectorAll(".fila-ing"), function (f) {
    return {
      cantidad: f.querySelector(".ing-cantidad").value.trim(),
      ingrediente: f.querySelector(".ing-nombre").value.trim()
    };
  }).filter(function (i) { return i.cantidad !== "" || i.ingrediente !== ""; });
}

document.getElementById("btn-agregar-ing").addEventListener("click", function () {
  agregarFila();
  listaIng.lastElementChild.querySelector("input").focus();
});

// ---------- Pestañas ----------
function activarPestana(nombre) {
  document.querySelectorAll(".pestana").forEach(function (p) {
    const activa = p.dataset.tab === nombre;
    p.classList.toggle("activa", activa);
    p.setAttribute("aria-selected", activa ? "true" : "false");
  });
  document.getElementById("tab-recetario").hidden = nombre !== "recetario";
  document.getElementById("tab-gestion").hidden = nombre !== "gestion";
  console.log("Pestaña:", nombre);
}
document.querySelectorAll(".pestana").forEach(function (p) {
  p.addEventListener("click", function () { activarPestana(p.dataset.tab); });
});

// ---------- Órdenes de clientes (columna fija a la derecha) ----------
const listaOrdenes = document.getElementById("lista-ordenes");
const swPedidos = document.getElementById("sw-pedidos");
const avisoOrdenes = document.getElementById("aviso-ordenes");
const INTERVALO_ORDENES_MS = 15000;     // se revisan nuevas órdenes cada 15 s
let temporizadorOrdenes = null;
let ordenes = [];
let idsOrdenesVistos = null;            // null = primera carga (no avisa)

function pintarSwitchPedidos(activo) {
  swPedidos.setAttribute("aria-checked", activo ? "true" : "false");
  swPedidos.querySelector(".interruptor-texto").textContent = activo ? "Recibiendo pedidos" : "Pedidos desactivados";
}

swPedidos.addEventListener("click", async function () {
  const nuevo = swPedidos.getAttribute("aria-checked") !== "true";
  swPedidos.disabled = true;
  try {
    await guardarPedidosActivos(nuevo);
    pintarSwitchPedidos(nuevo);
    console.log("Pedidos " + (nuevo ? "activados" : "desactivados"));
  } catch (err) {
    console.error("No se pudo cambiar el ajuste de pedidos:", err);
    mostrarAviso("No se pudo cambiar: " + (err.message || "error"), "error", avisoOrdenes);
  } finally {
    swPedidos.disabled = false;
  }
});

function pintarOrdenes() {
  listaOrdenes.innerHTML = "";
  const contador = document.getElementById("contador-ordenes");
  contador.textContent = ordenes.length;
  contador.hidden = ordenes.length === 0;
  document.getElementById("sin-ordenes").hidden = ordenes.length > 0;

  ordenes.forEach(function (o) {
    const tarjeta = crearElemento("article", "orden-card");
    tarjeta.appendChild(crearElemento("strong", "orden-coctel", o.coctel_nombre));
    tarjeta.appendChild(crearElemento("span", "orden-cliente", o.cliente));
    const hecho = crearElemento("button", "btn-mini", "Marcar como hecho");
    hecho.type = "button";
    hecho.addEventListener("click", async function () {
      hecho.disabled = true;
      try {
        await marcarPedidoHecho(o.id);
        console.log("Orden hecha:", o.coctel_nombre, "para", o.cliente);
        ordenes = ordenes.filter(function (x) { return x.id !== o.id; });
        pintarOrdenes();
      } catch (err) {
        console.error("No se pudo marcar la orden:", err);
        hecho.disabled = false;
        mostrarAviso("No se pudo marcar como hecha.", "error", avisoOrdenes);
      }
    });
    tarjeta.appendChild(hecho);
    listaOrdenes.appendChild(tarjeta);
  });
}

async function cargarOrdenes() {
  try {
    const nuevas = await obtenerPedidosPendientes();
    if (idsOrdenesVistos !== null) {
      const recientes = nuevas.filter(function (o) { return !idsOrdenesVistos.has(o.id); });
      if (recientes.length > 0) {
        mostrarToast("Nueva orden: " + recientes[0].coctel_nombre + " · " + recientes[0].cliente);
        console.log("Llegaron " + recientes.length + " orden(es) nuevas");
      }
    }
    idsOrdenesVistos = new Set(nuevas.map(function (o) { return o.id; }));
    ordenes = nuevas;
    avisoOrdenes.hidden = true;
    pintarOrdenes();
  } catch (err) {
    console.error("No se pudieron leer las órdenes:", err);
    mostrarAviso("No se pudieron cargar las órdenes. ¿Ejecutaste migracion_pedidos.sql?", "error", avisoOrdenes);
  }
}

async function iniciarOrdenes() {
  detenerOrdenes();
  idsOrdenesVistos = null;
  const ajustes = await obtenerAjustes();
  pintarSwitchPedidos(ajustes.pedidos_activos === true);
  await cargarOrdenes();
  temporizadorOrdenes = setInterval(cargarOrdenes, INTERVALO_ORDENES_MS);
}

function detenerOrdenes() {
  if (temporizadorOrdenes !== null) clearInterval(temporizadorOrdenes);
  temporizadorOrdenes = null;
  ordenes = [];
  pintarOrdenes();
}

// ---------- Vistas ----------
function mostrarLogin(mensaje) {
  vistaLogin.hidden = false;
  vistaPanel.hidden = true;
  errorLogin.textContent = mensaje || "";
}

async function mostrarPanel() {
  vistaLogin.hidden = true;
  vistaPanel.hidden = false;
  iniciarOrdenes();
  await cargarTabla();
}

async function iniciar() {
  if (db === null) {
    mostrarLogin("Supabase no está configurado. Completa js/config.js (ver README).");
    return;
  }
  const sesion = await obtenerSesion();
  if (sesion && await esAdministrador(sesion.user.id)) {
    await mostrarPanel();
  } else {
    if (sesion) await cerrarSesion();   // sesión válida pero sin permiso de administrador
    mostrarLogin();
  }
}

// ---------- Login ----------
formLogin.addEventListener("submit", async function (e) {
  e.preventDefault();
  const correo = document.getElementById("usuario").value.trim();
  const clave = document.getElementById("clave").value;
  if (correo === "" || clave === "") {
    errorLogin.textContent = "Escribe correo y contraseña.";
    return;
  }
  if (db === null) {
    errorLogin.textContent = "Supabase no está configurado.";
    return;
  }
  errorLogin.textContent = "Ingresando...";
  try {
    const usuario = await iniciarSesion(correo, clave);
    if (!(await esAdministrador(usuario.id))) {
      await cerrarSesion();
      errorLogin.textContent = "Esta cuenta no tiene permiso de administrador.";
      console.warn("Cuenta sin permisos de administrador");
      return;
    }
    formLogin.reset();
    console.log("Administrador inició sesión");
    await mostrarPanel();
  } catch (err) {
    console.warn("Acceso fallido:", err.message);
    errorLogin.textContent = "Correo o contraseña incorrectos.";
  }
});

document.getElementById("btn-salir").addEventListener("click", async function () {
  detenerOrdenes();
  await cerrarSesion();
  console.log("Sesión cerrada");
  mostrarLogin();
});

// ---------- Avisos ----------
function mostrarAviso(texto, tipo, elemento) {
  const el = elemento || aviso;
  el.textContent = texto;
  el.className = "aviso " + tipo;
  el.hidden = false;
  setTimeout(function () { el.hidden = true; }, 4000);
}

// ---------- Imagen: archivo o URL ----------
function ponerImagen(src) {
  errorImagen.textContent = "";
  if (src === "") {
    vistaPrevia.hidden = true;
    imgPrevia.removeAttribute("src");
  } else {
    imgPrevia.src = src;
    vistaPrevia.hidden = false;
  }
}

function limpiarImagen() {
  imagenActual = "";
  blobPendiente = null;
  campoArchivo.value = "";
  campoUrl.value = "";
  ponerImagen("");
}

function elegirOrigen(origen) {
  campoArchivo.hidden = origen !== "archivo";
  campoUrl.hidden = origen !== "url";
}

document.querySelectorAll('input[name="origen"]').forEach(function (r) {
  r.addEventListener("change", function () {
    elegirOrigen(r.value);
    limpiarImagen();
    console.log("Origen de imagen:", r.value);
  });
});

function reducirImagen(archivo, alTerminar) {
  const lector = new FileReader();
  lector.onload = function () {
    const img = new Image();
    img.onload = function () {
      const escala = Math.min(1, LADO_MAXIMO / Math.max(img.width, img.height));
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.round(img.width * escala);
      lienzo.height = Math.round(img.height * escala);
      lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
      lienzo.toBlob(function (blob) { alTerminar(blob); }, "image/jpeg", 0.85);
    };
    img.onerror = function () { alTerminar(null); };
    img.src = lector.result;
  };
  lector.onerror = function () { alTerminar(null); };
  lector.readAsDataURL(archivo);
}

campoArchivo.addEventListener("change", function () {
  const archivo = campoArchivo.files[0];
  blobPendiente = null;
  imagenActual = "";
  if (!archivo) { ponerImagen(""); return; }
  if (archivo.type.indexOf("image/") !== 0) {
    ponerImagen(""); campoArchivo.value = "";
    errorImagen.textContent = "El archivo debe ser una imagen (JPG, PNG, WEBP o GIF).";
    return;
  }
  if (archivo.size > MAX_ARCHIVO_MB * 1024 * 1024) {
    ponerImagen(""); campoArchivo.value = "";
    errorImagen.textContent = "La imagen pesa más de " + MAX_ARCHIVO_MB + " MB.";
    return;
  }
  reducirImagen(archivo, function (blob) {
    if (blob === null) {
      errorImagen.textContent = "No se pudo leer la imagen.";
      return;
    }
    blobPendiente = blob;
    ponerImagen(URL.createObjectURL(blob));
    console.log("Imagen lista para subir (" + Math.round(blob.size / 1024) + " KB)");
  });
});

campoUrl.addEventListener("change", function () {
  const url = campoUrl.value.trim();
  blobPendiente = null;
  imagenActual = "";
  if (url === "") { ponerImagen(""); return; }
  if (!/^https:\/\/\S+$/i.test(url)) {
    ponerImagen("");
    errorImagen.textContent = "El enlace debe empezar con https://";
    return;
  }
  const prueba = new Image();
  prueba.onload = function () { imagenActual = url; ponerImagen(url); console.log("Imagen por URL válida"); };
  prueba.onerror = function () {
    ponerImagen("");
    errorImagen.textContent = "No se pudo cargar la imagen de ese enlace.";
  };
  prueba.src = url;
});

document.getElementById("btn-quitar-img").addEventListener("click", limpiarImagen);

// ---------- Formulario ----------
function validar(d, ingredientes) {
  const errores = {};
  if (d.nombre.length < 3) errores.nombre = "El nombre debe tener al menos 3 caracteres.";
  if (d.nombre.length > 80) errores.nombre = "El nombre no puede pasar de 80 caracteres.";
  if (d.descripcion.length < 10) errores.descripcion = "La descripción debe tener al menos 10 caracteres.";
  if (d.descripcion.length > 400) errores.descripcion = "La descripción no puede pasar de 400 caracteres.";
  if (ingredientes.length === 0) {
    errores.contenido = "Agrega al menos un ingrediente.";
  } else if (ingredientes.some(function (i) { return i.cantidad === "" || i.ingrediente === ""; })) {
    errores.contenido = "Cada ingrediente necesita cantidad y nombre.";
  }
  if (d.tipo === "") errores.tipo = "Selecciona un tipo.";
  return errores;
}

function mostrarErrores(errores) {
  ["nombre", "descripcion", "contenido", "tipo"].forEach(function (c) {
    document.getElementById("error-" + c).textContent = errores[c] || "";
  });
}

function reiniciarForm() {
  form.reset();
  campoId.value = "";
  imagenOriginal = "";
  limpiarImagen();
  document.querySelector('input[name="origen"][value="archivo"]').checked = true;
  elegirOrigen("archivo");
  cargarIngredientes([]);
  mostrarErrores({});
  tituloForm.textContent = "Nuevo coctel";
  botonGuardar.textContent = "Guardar coctel";
  botonCancelar.hidden = true;
}

form.addEventListener("submit", async function (e) {
  e.preventDefault();
  const ingredientes = leerIngredientes();
  const datos = {
    nombre: form.elements.nombre.value.trim(),
    descripcion: form.elements.descripcion.value.trim(),
    // Lo público: solo los nombres, sin medidas. Las medidas van a la tabla privada "recetas".
    contenido: ingredientes.map(function (i) { return i.ingrediente; }).join("\n"),
    tipo: form.elements.tipo.value
  };
  const errores = validar(datos, ingredientes);
  if (campoUrl.value.trim() !== "" && blobPendiente === null && imagenActual !== campoUrl.value.trim()) {
    errores.imagen = "Revisa el enlace de la imagen.";
  }
  mostrarErrores(errores);
  if (errores.imagen) errorImagen.textContent = errores.imagen;
  if (Object.keys(errores).length > 0) {
    console.warn("Validación fallida:", errores);
    mostrarAviso("Revisa los campos marcados.", "error");
    return;
  }

  botonGuardar.disabled = true;
  try {
    if (blobPendiente !== null) {
      datos.imagen = await subirImagen(blobPendiente);
      console.log("Imagen subida a Storage");
    } else {
      datos.imagen = imagenActual !== "" ? imagenActual : null;
    }

    if (campoId.value !== "") {
      await actualizarCoctel(Number(campoId.value), datos, ingredientes);
      if (imagenOriginal && imagenOriginal !== datos.imagen) await borrarImagen(imagenOriginal);
      mostrarAviso("Coctel actualizado.", "ok");
      console.log("Coctel editado:", datos.nombre);
    } else {
      await crearCoctel(datos, ingredientes);
      mostrarAviso("Coctel guardado. Ya aparece en la página de inicio.", "ok");
      console.log("Coctel creado:", datos.nombre);
    }
    reiniciarForm();
    await cargarTabla();
  } catch (err) {
    console.error("No se pudo guardar:", err);
    mostrarAviso("No se pudo guardar: " + (err.message || "error desconocido"), "error");
  } finally {
    botonGuardar.disabled = false;
  }
});

botonCancelar.addEventListener("click", reiniciarForm);

// ---------- Editar ----------
function editarCoctel(c) {
  limpiarImagen();
  campoId.value = c.id;
  form.elements.nombre.value = c.nombre;
  form.elements.descripcion.value = c.descripcion;
  form.elements.tipo.value = c.tipo;
  // Si no hay receta guardada, se parte de los nombres públicos sin cantidad
  cargarIngredientes(recetas[c.id] || c.contenido.split("\n").map(function (n) { return { cantidad: "", ingrediente: n }; }));
  imagenOriginal = c.imagen || "";
  imagenActual = c.imagen || "";
  const propia = !c.imagen || c.imagen.indexOf("/storage/v1/object/public/" + BUCKET + "/") !== -1;
  document.querySelector('input[name="origen"][value="' + (propia ? "archivo" : "url") + '"]').checked = true;
  elegirOrigen(propia ? "archivo" : "url");
  if (!propia) campoUrl.value = c.imagen;
  ponerImagen(c.imagen || "");
  tituloForm.textContent = "Editar coctel";
  botonGuardar.textContent = "Actualizar coctel";
  botonCancelar.hidden = false;
  activarPestana("gestion");
  form.scrollIntoView({ behavior: "smooth" });
  console.log("Editando:", c.nombre);
}

// ---------- Recetario del barman (todo con medidas) ----------
function crearTarjetaReceta(c) {
  const t = crearElemento("article", c.visible === false ? "tarjeta oculta" : "tarjeta");
  if (c.imagen) {
    const img = crearElemento("img", "tarjeta-img");
    img.src = c.imagen; img.alt = "Foto de " + c.nombre; img.loading = "lazy";
    img.addEventListener("error", function () { img.remove(); });
    t.appendChild(img);
  }
  const etiquetaOculto = crearElemento("span", "etiqueta-oculto", "Oculto en la carta");
  t.appendChild(etiquetaOculto);
  t.appendChild(crearElemento("h4", "", c.nombre));
  t.appendChild(crearElemento("p", "descripcion", c.descripcion));
  t.appendChild(crearElemento("h5", "", "Receta con medidas"));

  const ul = crearElemento("ul", "medidas");
  const ing = recetas[c.id];
  if (ing && ing.length > 0) {
    ing.forEach(function (i) {
      const li = document.createElement("li");
      li.appendChild(crearElemento("span", "cant", i.cantidad || "—"));
      li.appendChild(crearElemento("span", "", i.ingrediente));
      ul.appendChild(li);
    });
  } else {
    ul.appendChild(crearElemento("li", "", "Sin medidas guardadas: edita el coctel para agregarlas."));
  }
  t.appendChild(ul);

  const cli = crearElemento("p", "vista-cliente");
  cli.appendChild(crearElemento("strong", "", "El cliente ve: "));
  cli.appendChild(document.createTextNode(c.contenido.split("\n").join(", ")));
  t.appendChild(cli);

  const acc = crearElemento("div", "receta-acciones");
  const be = crearElemento("button", "btn-mini", "Editar");
  be.type = "button";
  be.addEventListener("click", function () { editarCoctel(c); });
  acc.appendChild(be);

  // Interruptor: mostrar u ocultar el coctel en la página de inicio
  const interruptor = crearElemento("button", "interruptor");
  interruptor.type = "button";
  interruptor.setAttribute("role", "switch");
  const texto = crearElemento("span", "interruptor-texto");
  interruptor.appendChild(crearElemento("span", "pista-sw"));
  interruptor.appendChild(texto);
  function pintarInterruptor() {
    const visible = c.visible !== false;
    interruptor.setAttribute("aria-checked", visible ? "true" : "false");
    texto.textContent = visible ? "Visible en inicio" : "Oculto en inicio";
    t.classList.toggle("oculta", !visible);
    etiquetaOculto.hidden = visible;
  }
  pintarInterruptor();
  interruptor.addEventListener("click", async function () {
    const nuevo = c.visible === false;          // si estaba oculto, pasa a visible
    interruptor.disabled = true;
    try {
      await cambiarVisibilidad(c.id, nuevo);
      c.visible = nuevo;
      pintarInterruptor();
      console.log(c.nombre + (nuevo ? " ahora es visible" : " ahora está oculto") + " en la carta");
    } catch (err) {
      console.error("No se pudo cambiar la visibilidad:", err);
      mostrarAviso("No se pudo cambiar la visibilidad: " + (err.message || "error"), "error", document.getElementById("aviso-receta"));
    } finally {
      interruptor.disabled = false;
    }
  });
  acc.appendChild(interruptor);
  t.appendChild(acc);
  return t;
}

// Recetario agrupado por categoría (cada categoría se despliega y muestra sus cocteles con medidas)
function pintarRecetario() {
  const cont = document.getElementById("recetario");
  cont.innerHTML = "";
  document.getElementById("sin-recetas").hidden = cocteles.length > 0;

  CATEGORIAS.forEach(function (cat) {
    const lista = cocteles.filter(function (c) { return c.tipo === cat; });
    if (lista.length === 0) return;

    const det = crearElemento("details", "categoria");
    det.open = true;
    const sum = crearElemento("summary");
    sum.appendChild(crearElemento("span", "cat-nombre", cat));
    sum.appendChild(crearElemento("span", "cat-contador", lista.length + (lista.length === 1 ? " coctel" : " cocteles")));
    det.appendChild(sum);

    const cuerpo = crearElemento("div", "cat-cuerpo");
    lista.forEach(function (c) { cuerpo.appendChild(crearTarjetaReceta(c)); });
    det.appendChild(cuerpo);
    cont.appendChild(det);
  });
}

// ---------- Tabla ----------
async function cargarTabla() {
  try {
    cocteles = await obtenerCocteles(true);
    recetas = await obtenerRecetas();
  } catch (err) {
    console.error("No se pudo leer la base de datos:", err);
    mostrarAviso("No se pudieron cargar los cocteles.", "error");
    return;
  }
  pintarTabla();
  pintarRecetario();
}

function pintarTabla() {
  tabla.innerHTML = "";
  document.getElementById("sin-datos").hidden = cocteles.length > 0;

  cocteles.forEach(function (c) {
    const tr = document.createElement("tr");

    const tdImg = crearElemento("td");
    tdImg.dataset.label = "Imagen";
    if (c.imagen) {
      const mini = crearElemento("img", "miniatura");
      mini.src = c.imagen;
      mini.alt = "";
      mini.addEventListener("error", function () { mini.replaceWith(crearElemento("span", "sin-img", "No disponible")); });
      tdImg.appendChild(mini);
    } else {
      tdImg.appendChild(crearElemento("span", "sin-img", "Sin imagen"));
    }
    const tdNombre = crearElemento("td", "", c.nombre);
    tdNombre.dataset.label = "Nombre";
    const tdTipo = crearElemento("td", "", c.tipo);
    tdTipo.dataset.label = "Tipo";
    const tdDesc = crearElemento("td", "col-desc", c.descripcion);
    tdDesc.dataset.label = "Descripción";
    tr.appendChild(tdImg);
    tr.appendChild(tdNombre);
    tr.appendChild(tdTipo);
    tr.appendChild(tdDesc);

    const acc = crearElemento("td", "acciones");
    const be = crearElemento("button", "btn-mini", "Editar");
    be.type = "button";
    be.addEventListener("click", function () { editarCoctel(c); });
    const bx = crearElemento("button", "btn-mini peligro", "Eliminar");
    bx.type = "button";
    bx.addEventListener("click", async function () {
      if (!confirm("¿Eliminar \"" + c.nombre + "\"?")) return;
      try {
        await eliminarCoctel(c);
        console.log("Coctel eliminado:", c.nombre);
        await cargarTabla();
      } catch (err) {
        console.error("No se pudo eliminar:", err);
        mostrarAviso("No se pudo eliminar: " + (err.message || "error desconocido"), "error");
      }
    });
    acc.appendChild(be);
    acc.appendChild(bx);
    tr.appendChild(acc);
    tabla.appendChild(tr);
  });
}

cargarIngredientes([]);
iniciar();
