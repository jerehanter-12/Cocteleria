// ===== Página de inicio: cocteles separados por categoría =====
const contenedor = document.getElementById("categorias");
const enlaceAdmin = document.getElementById("enlace-admin");

obtenerSesion().then(function (sesion) {
  if (sesion) enlaceAdmin.textContent = "Panel";
});

let pedidosActivos = false;

// Formulario de orden dentro de la tarjeta (solo existe si el barman activó los pedidos)
function crearBloqueOrden(c) {
  const caja = crearElemento("div", "orden-caja");
  const abrir = crearElemento("button", "boton btn-ordenar", "Ordenar");
  abrir.type = "button";
  abrir.setAttribute("aria-expanded", "false");

  const form = crearElemento("form", "form-orden");
  form.hidden = true;
  form.noValidate = true;
  const etiqueta = crearElemento("label", "", "Nombre del cliente");
  const idCampo = "cliente-" + c.id;
  etiqueta.htmlFor = idCampo;
  const campo = document.createElement("input");
  campo.type = "text"; campo.id = idCampo; campo.maxLength = 60;
  campo.placeholder = "Tu nombre"; campo.autocomplete = "name";
  const error = crearElemento("span", "error");
  error.setAttribute("aria-live", "polite");
  const botones = crearElemento("div", "fila-botones");
  const enviar = crearElemento("button", "boton", "Enviar");
  enviar.type = "submit";
  const cancelar = crearElemento("button", "boton sec", "Cancelar");
  cancelar.type = "button";
  botones.appendChild(enviar); botones.appendChild(cancelar);
  form.appendChild(etiqueta); form.appendChild(campo); form.appendChild(error); form.appendChild(botones);

  function cerrar() {
    form.hidden = true;
    abrir.hidden = false;
    abrir.setAttribute("aria-expanded", "false");
    campo.value = ""; error.textContent = "";
  }
  abrir.addEventListener("click", function () {
    form.hidden = false;
    abrir.hidden = true;
    abrir.setAttribute("aria-expanded", "true");
    campo.focus();
    console.log("Formulario de orden abierto:", c.nombre);
  });
  cancelar.addEventListener("click", function () { cerrar(); console.log("Orden cancelada:", c.nombre); });

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    const cliente = campo.value.trim().replace(/\s+/g, " ");
    if (cliente.length < 2) { error.textContent = "Escribe tu nombre (mínimo 2 letras)."; return; }
    if (!/^[\p{L}][\p{L}\s.'-]*$/u.test(cliente)) { error.textContent = "Usa solo letras en el nombre."; return; }
    enviar.disabled = true;
    try {
      await crearPedido(c.id, cliente);
      console.log("Orden enviada:", c.nombre, "para", cliente);
      cerrar();
      mostrarToast("Orden enviada");
    } catch (err) {
      console.error("No se pudo enviar la orden:", err);
      error.textContent = /row-level security|permission|42501/i.test(err.message || "")
        ? "Los pedidos están cerrados por ahora."
        : "No se pudo enviar la orden. Intenta de nuevo.";
    } finally {
      enviar.disabled = false;
    }
  });

  caja.appendChild(abrir);
  caja.appendChild(form);
  return caja;
}

function crearTarjeta(c) {
  const t = crearElemento("article", "tarjeta");
  if (c.imagen) {
    const img = crearElemento("img", "tarjeta-img");
    img.src = c.imagen;
    img.alt = "Foto de " + c.nombre;
    img.loading = "lazy";
    img.addEventListener("error", function () { img.remove(); });  // si el enlace ya no existe
    t.appendChild(img);
  }
  t.appendChild(crearElemento("h4", "", c.nombre));
  t.appendChild(crearElemento("p", "descripcion", c.descripcion));
  t.appendChild(crearElemento("h5", "", "Contenido"));
  const ul = crearElemento("ul", "ingredientes");
  c.contenido.split("\n").forEach(function (linea) {
    if (linea.trim() !== "") ul.appendChild(crearElemento("li", "", linea.trim()));
  });
  t.appendChild(ul);
  if (pedidosActivos && db !== null) t.appendChild(crearBloqueOrden(c));
  return t;
}

function pintar(cocteles) {
  contenedor.innerHTML = "";
  if (db === null) {
    contenedor.appendChild(crearElemento("p", "aviso error",
      "Modo demostración: configura js/config.js para conectar la base de datos."));
  }

  CATEGORIAS.forEach(function (cat) {
    const lista = cocteles.filter(function (c) { return c.tipo === cat; });
    // Las categorías vacías no se muestran, salvo las tres principales
    if (lista.length === 0 && ["Sunrise", "Daiquiri", "Coladas"].indexOf(cat) === -1) return;

    const det = crearElemento("details", "categoria");
    const sum = crearElemento("summary");
    sum.appendChild(crearElemento("span", "cat-nombre", cat));
    sum.appendChild(crearElemento("span", "cat-contador", lista.length + (lista.length === 1 ? " coctel" : " cocteles")));
    det.appendChild(sum);

    const cuerpo = crearElemento("div", "cat-cuerpo");
    if (lista.length === 0) {
      cuerpo.appendChild(crearElemento("p", "vacio", "Aún no hay cocteles en esta categoría."));
    } else {
      lista.forEach(function (c) { cuerpo.appendChild(crearTarjeta(c)); });
    }
    det.appendChild(cuerpo);

    det.addEventListener("toggle", function () {
      console.log("Categoría " + cat + (det.open ? " desplegada" : " cerrada"));
    });
    contenedor.appendChild(det);
  });
}

contenedor.appendChild(crearElemento("p", "vacio", "Cargando la carta..."));
Promise.all([obtenerCocteles(false), obtenerAjustes()]).then(function (r) {
  pedidosActivos = r[1].pedidos_activos === true;
  pintar(r[0]);
}).catch(function (error) {
  console.error("Error al cargar los cocteles:", error);
  contenedor.innerHTML = "";
  contenedor.appendChild(crearElemento("p", "aviso error", "No se pudo cargar la carta. Intenta de nuevo más tarde."));
});
