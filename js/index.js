// ===== Página de inicio: cocteles separados por categoría =====
const contenedor = document.getElementById("categorias");
const enlaceAdmin = document.getElementById("enlace-admin");

obtenerSesion().then(function (sesion) {
  if (sesion) enlaceAdmin.textContent = "Panel";
});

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
obtenerCocteles(false).then(pintar).catch(function (error) {
  console.error("Error al cargar los cocteles:", error);
  contenedor.innerHTML = "";
  contenedor.appendChild(crearElemento("p", "aviso error", "No se pudo cargar la carta. Intenta de nuevo más tarde."));
});
