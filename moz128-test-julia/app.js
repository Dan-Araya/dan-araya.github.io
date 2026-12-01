import { CODIGO_INICIAL, EJEMPLOS, DT } from "./ejemplos.js";
import { Lienzo } from "./lienzo.js";
import { icono } from "./iconos.js";

const $ = (id) => document.getElementById(id);
const numero = (n, dec) =>
  n.toLocaleString("es-CL", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
const tiempo = (s) => numero(s, 3) + " s";
const reducido = matchMedia("(prefers-reduced-motion: reduce)");
const editor = $("codigo");
const CAMPOS = ["x", "y", "|z|", "f(x, y, t)"];
const entero = (n) => numero(n, 0);
const FILAS = 100,
  COLUMNAS = 160;
const RETRASO_COMPILAR = 500;

let lote,
  valores,
  seleccion = 0,
  ejemplo = EJEMPLOS[0];

const lienzo = new Lienzo($("lienzo"), {
  alSonda: (i) => {
    seleccion = i;
    $("indice").value = i;
    panel();
    lienzo.dibujar();
  },
  alRedimensionar: geometriaCambiada,
});

for (const el of document.querySelectorAll("[data-icon]"))
  el.innerHTML = icono(el.dataset.icon);
$("muestra").innerHTML = CAMPOS.map(
  (c) => "<tr><td>" + c + "</td><td>—</td></tr>",
).join("");
$("presets").innerHTML = EJEMPLOS.map(
  (e) => '<option value="' + e.id + '">' + e.nombre + "</option>",
).join("");

let aplicado = "",
  version = 0,
  paso = 0;
let worker,
  pedido,
  enCurso = null,
  preparando = false,
  compilando = false,
  marcha = false,
  averia = false;
let ultimoPanel = 0,
  siguiente = 0,
  frame = 0,
  estadoActual = "";
let generacion = 0;
let msCompilar = null,
  msEvaluar = null,
  msArranque = null,
  memoria = null,
  fuera = 0;
let retraso = 0,
  pendiente = false,
  retrasoCompilar = 0,
  compilarPendiente = null;

/* --- enlace con el Worker ------------------------------------------------ */

function rpc(tipo, parametros = {}) {
  return new Promise((resolve, reject) => {
    const timeout =
      tipo === "iniciar" ? 30000 : tipo === "paso" ? 10000 : 5000;
    const timer = setTimeout(() => {
      desconectar(
        new Error(
          "El Worker superó el límite de " +
            numero(timeout / 1000, 1) +
            " s. Se detuvo el motor.",
        ),
      );
    }, timeout);
    pedido = { resolve, reject, timer };
    worker.postMessage({ tipo, ...parametros });
  });
}
function desconectar(error) {
  worker?.terminate();
  worker = null;
  if (pedido) {
    clearTimeout(pedido.timer);
    pedido.reject(error);
    pedido = null;
  }
}
function crearWorker() {
  const propio = new Worker("worker.js");
  worker = propio;
  propio.onmessage = ({ data }) => {
    if (worker !== propio || !pedido) return;
    const { resolve, reject, timer } = pedido;
    pedido = null;
    clearTimeout(timer);
    if (data.fatal) desconectar();
    if (data.error) reject(new Error(data.error));
    else resolve(data);
  };
  propio.onerror = (e) => {
    if (worker !== propio) return;
    const error = new Error(e.message || "El Worker dejó de responder.");
    const teniaPedido = Boolean(pedido);
    desconectar(error);
    if (!teniaPedido) fallar("Error del Worker", error);
  };
}

/* --- malla --------------------------------------------------------------- */

function configurarMalla() {
  lienzo.filas = FILAS;
  lienzo.columnas = COLUMNAS;
  lote = new Float64Array(FILAS * COLUMNAS * 4);
  valores = new Float64Array(FILAS * COLUMNAS);
  lienzo.valores = valores;
  lienzo.muestrear(lote);
  $("indice").max = FILAS * COLUMNAS - 1;
  seleccion = Math.floor(FILAS / 2) * COLUMNAS + Math.floor(COLUMNAS / 2);
  lienzo.seleccion = seleccion;
  $("indice").value = seleccion;
}

function geometriaCambiada() {
  lienzo.muestrear(lote);
  lienzo.dibujar();
  if (marcha || preparando || averia || !worker) return;
  // Detenida: la imagen vieja queda hasta que el motor reevalúe.
  clearTimeout(retraso);
  retraso = setTimeout(() => pasoUnico({ avanzar: false }), 120);
}

/* --- panel --------------------------------------------------------------- */

function controles() {
  const estado = averia
    ? "Error"
    : preparando && !compilando
      ? "Cargando"
      : compilando || marcha || enCurso
        ? "Ejecutando"
        : "Pausado";
  if (estado !== estadoActual) {
    estadoActual = estado;
    $("estado").textContent = estado;
    $("estado").dataset.estado = estado.toLowerCase();
  }
  $("reinicio").disabled = preparando || !worker;
  $("restaurar").disabled = preparando || !worker;
  $("presets").disabled = preparando;
  $("version").textContent = version ? "Código v" + version : "Código —";
  edicion();
}
function edicion() {
  const sucio = editor.value !== aplicado;
  $("cambios").textContent = sucio ? "Sin aplicar" : "Aplicado · v" + version;
  $("cambios").classList.toggle("sucio", sucio);
}
function panel() {
  $("idPaso").textContent = String(paso).padStart(4, "0");
  $("tiempo").textContent = tiempo(paso * DT);
  $("compilar").textContent =
    msCompilar == null ? "—" : numero(msCompilar, 1) + " ms";
  $("evaluar").textContent =
    msEvaluar == null ? "—" : numero(msEvaluar, 1) + " ms";
  $("arranque").textContent =
    msArranque == null ? "—" : numero(msArranque, 0) + " ms";
  $("memoria").textContent =
    memoria == null ? "—" : numero(memoria / 1048576, 1) + " MB";
  $("rendimiento").textContent =
    msEvaluar == null
      ? "—"
      : entero(Math.round((FILAS * COLUMNAS) / (msEvaluar / 1000)));
  $("fuera").textContent = entero(fuera);
  $("fuera").classList.toggle("mal", fuera > 0);
  const j = seleccion * 4;
  const x = lote[j],
    y = lote[j + 1],
    v = lote[j + 2];
  const fila = [x, y, Math.hypot(x, y), v];
  Array.from($("muestra").rows).forEach((f, k) => {
    f.cells[1].textContent = Number.isFinite(fila[k])
      ? numero(fila[k], 6)
      : "—";
  });
  $("contexto").textContent =
    "muestra " +
    seleccion +
    " · fila " +
    Math.floor(seleccion / COLUMNAS) +
    " · columna " +
    (seleccion % COLUMNAS) +
    " · t " +
    tiempo(paso * DT) +
    (version ? " · código v" + version : "");
  ultimoPanel = performance.now();
}

function parar() {
  marcha = false;
  cancelAnimationFrame(frame);
  panel();
  controles();
}
function mostrarError(titulo, error) {
  $("fallo").hidden = false;
  $("tipoFallo").textContent = titulo;
  $("detalleFallo").textContent = error.message;
  $("recuperar").hidden = Boolean(worker);
}
function fallar(titulo, error) {
  // Sólo los fallos que matan al Worker detienen la animación.
  averia = true;
  parar();
  mostrarError(titulo, error);
  $("recuperar").textContent = version
    ? "Recuperar con el ejemplo"
    : "Reintentar carga";
  controles();
}
function limpiarError() {
  averia = false;
  $("fallo").hidden = true;
  $("detalleFallo").textContent = "";
}

/* --- pasos --------------------------------------------------------------- */

async function evaluar({ avanzar = false } = {}) {
  const id = generacion,
    t = (paso + (avanzar ? 1 : 0)) * DT;
  try {
    const respuesta = await rpc("paso", { estado: lote, t });
    if (id !== generacion) return;
    lote = respuesta.estado;
    for (let k = 0; k < valores.length; k++) valores[k] = lote[k * 4 + 2];
    msEvaluar = respuesta.ms;
    memoria = respuesta.memoria;
    fuera = respuesta.fuera;
    if (avanzar) paso++;
    lienzo.dibujar();
    if (!marcha || performance.now() - ultimoPanel >= 220) panel();
  } catch (error) {
    if (id === generacion) fallar("Error de ejecución", error);
  }
}
function pasoUnico({ avanzar = true } = {}) {
  if (preparando || averia || !worker) return;
  if (enCurso) {
    if (!avanzar) pendiente = true;
    return;
  }
  const id = generacion;
  enCurso = evaluar({ avanzar }).finally(() => {
    if (id !== generacion) return;
    enCurso = null;
    retomarCompilacion();
    if (pendiente && !marcha && !averia) {
      pendiente = false;
      pasoUnico({ avanzar: false });
      return;
    }
    if (!marcha) {
      panel();
      controles();
    }
  });
  if (!marcha) controles();
}
// Un texto que llegó mientras el Worker estaba ocupado se compila apenas
// queda libre: sin esto, el cambio se perdía en silencio.
function retomarCompilacion() {
  if (!compilarPendiente) return;
  const codigo = compilarPendiente;
  compilarPendiente = null;
  compilar(codigo);
}
function animar(ahora) {
  if (!marcha) return;
  if (!enCurso && ahora >= siguiente) {
    siguiente = Math.max(siguiente + DT * 1000, ahora);
    pasoUnico();
  }
  frame = requestAnimationFrame(animar);
}
function reproducir() {
  marcha = true;
  siguiente = performance.now();
  controles();
  frame = requestAnimationFrame(animar);
}

/* --- compilación en vivo -------------------------------------------------- */

function programarCompilar() {
  compilarPendiente = null;
  clearTimeout(retrasoCompilar);
  retrasoCompilar = setTimeout(() => compilar(editor.value), RETRASO_COMPILAR);
}

async function compilar(codigo) {
  if (!worker) return;
  if (preparando || enCurso) {
    compilarPendiente = codigo;
    return;
  }
  preparando = compilando = true;
  controles();
  let retomar = false;
  try {
    const r = await rpc("aplicar", { codigo });
    msCompilar = r.ms;
    const estabaAveriada = averia;
    aplicado = codigo;
    version++;
    limpiarError();
    // Un código que vuelve a compilar retoma la animación detenida por un
    // error de ejecución.
    retomar = estabaAveriada && !reducido.matches;
  } catch (error) {
    // El error se muestra, pero el motor sigue con el último código válido.
    mostrarError("Error al aplicar", error);
  }
  compilando = false;
  preparando = false;
  const pendiente = compilarPendiente;
  compilarPendiente = null;
  if (retomar) reproducir();
  controles();
  panel();
  if (pendiente) compilar(pendiente);
  else if (!marcha && !averia) pasoUnico({ avanzar: false });
}

/* --- motor --------------------------------------------------------------- */

async function iniciar({
  codigo = CODIGO_INICIAL,
  conservarTexto = false,
  mismaVersion = false,
} = {}) {
  const id = ++generacion;
  marcha = false;
  cancelAnimationFrame(frame);
  clearTimeout(retraso);
  clearTimeout(retrasoCompilar);
  compilarPendiente = null;
  pendiente = false;
  desconectar(new Error("Se reinició el Worker."));
  enCurso = null;
  preparando = true;
  compilando = false;
  limpiarError();
  paso = 0;
  msCompilar = msEvaluar = msArranque = null;
  memoria = null;
  fuera = 0;
  valores.fill(0);
  if (!conservarTexto) editor.value = codigo;
  resaltar();
  panel();
  const versionAnterior = mismaVersion ? version : 0;
  aplicado = "";
  version = 0;
  controles();
  try {
    crearWorker();
    const r = await rpc("iniciar", { filas: FILAS, columnas: COLUMNAS });
    msArranque = r.ms;
    memoria = r.memoria;
    const a = await rpc("aplicar", { codigo });
    msCompilar = a.ms;
    if (id !== generacion) return;
    aplicado = codigo;
    version = versionAnterior ? versionAnterior : 1;
    preparando = false;
    // Pintura inicial en t = 0, antes de arrancar el reloj.
    await evaluar();
    if (id !== generacion) return;
    if (!reducido.matches) reproducir();
  } catch (error) {
    if (id !== generacion) return;
    preparando = false;
    desconectar(error);
    fallar("No se pudo iniciar el motor", error);
  }
  panel();
  controles();
  retomarCompilacion();
}

/* --- editor -------------------------------------------------------------- */

function resaltar() {
  const texto = editor.value;
  const frag = document.createDocumentFragment();
  const patron =
    /\/\/[^\n]*|\b(?:function|return|const|let|throw|new|if|while|for|of)\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*(?=\()/g;
  let inicio = 0;
  for (const m of texto.matchAll(patron)) {
    frag.append(texto.slice(inicio, m.index));
    const s = document.createElement("span");
    s.className =
      "tok-" +
      (m[0].startsWith("//")
        ? "comment"
        : /^\d/.test(m[0])
          ? "num"
          : texto[m.index + m[0].length] === "("
            ? "fn"
            : "kw");
    s.textContent = m[0];
    frag.append(s);
    inicio = m.index + m[0].length;
  }
  frag.append(texto.slice(inicio) + "\n");
  $("tinta").replaceChildren(frag);
  $("lineas").textContent = texto
    .split("\n")
    .map((_, i) => i + 1)
    .join("\n");
  sincronizarScroll();
  edicion();
}
function sincronizarScroll() {
  $("tinta").scrollTop = $("lineas").scrollTop = editor.scrollTop;
  $("tinta").scrollLeft = editor.scrollLeft;
}
function ventanaDe(ejemplo) {
  lienzo.vista = { ...ejemplo.vista };
  lienzo.seleccion = -1;
  geometriaCambiada();
}
function elegir(id) {
  const e = EJEMPLOS.find((x) => x.id === id) || EJEMPLOS[0];
  ejemplo = e;
  editor.value = e.codigo;
  resaltar();
  ventanaDe(e);
  compilar(e.codigo);
}

editor.oninput = () => {
  resaltar();
  programarCompilar();
};
editor.onscroll = sincronizarScroll;
editor.onkeydown = (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    clearTimeout(retrasoCompilar);
    compilar(editor.value);
  }
};
$("restaurar").onclick = () => elegir(ejemplo.id);
$("presets").onchange = (e) => elegir(e.target.value);
$("reinicio").onclick = () => {
  paso = 0;
  panel();
  if (!marcha && !averia) pasoUnico({ avanzar: false });
};
$("recuperar").onclick = () => iniciar({ conservarTexto: true });
$("indice").oninput = (e) => {
  const n = e.target.valueAsNumber;
  if (Number.isInteger(n) && n >= 0 && n < FILAS * COLUMNAS) {
    seleccion = n;
    panel();
    lienzo.dibujar();
  }
};
$("indice").onblur = () => ($("indice").value = seleccion);
$("ampliar").hidden = !document.fullscreenEnabled;
$("ampliar").onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await $("visor").requestFullscreen();
};
document.addEventListener("fullscreenchange", () => {
  $("ampliar").title = $("ampliar").ariaLabel = document.fullscreenElement
    ? "Salir de pantalla completa"
    : "Ampliar";
});
reducido.addEventListener("change", () => {
  if (reducido.matches) parar();
  else if (worker && !averia) reproducir();
});

for (const barra of document.querySelectorAll(".separador")) {
  const vertical = barra.classList.contains("vertical"),
    padre = barra.parentElement;
  const ajustar = (valor) => {
    valor = Math.max(
      +barra.ariaValueMin,
      Math.min(+barra.ariaValueMax, Math.round(valor)),
    );
    padre.style.setProperty(vertical ? "--ancho" : "--alto", valor + "%");
    barra.ariaValueNow = String(valor);
  };
  barra.onpointerdown = (e) => {
    barra.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  barra.onpointermove = (e) => {
    if (!barra.hasPointerCapture(e.pointerId)) return;
    const caja = padre.getBoundingClientRect(),
      estilo = getComputedStyle(padre);
    const margen = vertical ? parseFloat(estilo.paddingLeft) : 0;
    ajustar(
      vertical
        ? (100 * (e.clientX - caja.left - margen)) / (caja.width - 2 * margen)
        : (100 * (e.clientY - caja.top)) / caja.height,
    );
  };
  barra.onkeydown = (e) => {
    const menos = vertical ? "ArrowLeft" : "ArrowUp",
      mas = vertical ? "ArrowRight" : "ArrowDown";
    if (e.key === menos || e.key === mas) {
      ajustar(+barra.ariaValueNow + (e.key === mas ? 2 : -2));
      e.preventDefault();
    }
  };
}

configurarMalla();
iniciar();
