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

CATEGORIAS.forEach(function (cat) {
  const o = document.createElement("option");
  o.value = cat; o.textContent = cat;
  selectTipo.appendChild(o);
});

// ---------- Vistas ----------
function mostrarLogin(mensaje) {
  vistaLogin.hidden = false;
  vistaPanel.hidden = true;
  errorLogin.textContent = mensaje || "";
}

async function mostrarPanel() {
  vistaLogin.hidden = true;
  vistaPanel.hidden = false;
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
  await cerrarSesion();
  console.log("Sesión cerrada");
  mostrarLogin();
});

// ---------- Avisos ----------
function mostrarAviso(texto, tipo) {
  aviso.textContent = texto;
  aviso.className = "aviso " + tipo;
  aviso.hidden = false;
  setTimeout(function () { aviso.hidden = true; }, 4000);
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
function validar(d) {
  const errores = {};
  if (d.nombre.length < 3) errores.nombre = "El nombre debe tener al menos 3 caracteres.";
  if (d.nombre.length > 80) errores.nombre = "El nombre no puede pasar de 80 caracteres.";
  if (d.descripcion.length < 10) errores.descripcion = "La descripción debe tener al menos 10 caracteres.";
  if (d.descripcion.length > 400) errores.descripcion = "La descripción no puede pasar de 400 caracteres.";
  if (d.contenido.length < 5) errores.contenido = "Escribe el contenido (un ingrediente por línea).";
  if (d.contenido.length > 1500) errores.contenido = "El contenido no puede pasar de 1500 caracteres.";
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
  mostrarErrores({});
  tituloForm.textContent = "Nuevo coctel";
  botonGuardar.textContent = "Guardar coctel";
  botonCancelar.hidden = true;
}

form.addEventListener("submit", async function (e) {
  e.preventDefault();
  const datos = {
    nombre: form.elements.nombre.value.trim(),
    descripcion: form.elements.descripcion.value.trim(),
    contenido: form.elements.contenido.value.trim(),
    tipo: form.elements.tipo.value
  };
  const errores = validar(datos);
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
      await actualizarCoctel(Number(campoId.value), datos);
      if (imagenOriginal && imagenOriginal !== datos.imagen) await borrarImagen(imagenOriginal);
      mostrarAviso("Coctel actualizado.", "ok");
      console.log("Coctel editado:", datos.nombre);
    } else {
      await crearCoctel(datos);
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

// ---------- Tabla ----------
async function cargarTabla() {
  try {
    cocteles = await obtenerCocteles();
  } catch (err) {
    console.error("No se pudo leer la base de datos:", err);
    mostrarAviso("No se pudieron cargar los cocteles.", "error");
    return;
  }
  pintarTabla();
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
    be.addEventListener("click", function () {
      limpiarImagen();
      campoId.value = c.id;
      form.elements.nombre.value = c.nombre;
      form.elements.descripcion.value = c.descripcion;
      form.elements.contenido.value = c.contenido;
      form.elements.tipo.value = c.tipo;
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
      form.scrollIntoView({ behavior: "smooth" });
      console.log("Editando:", c.nombre);
    });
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

iniciar();
