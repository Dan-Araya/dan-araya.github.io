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

let filas_ = 100,
  columnas_ = 160,
  lote,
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
$("indice").max = filas_ * columnas_ - 1;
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
  marcha = false,
  corrio = false,
  averia = false;
let ultimoPanel = 0,
  siguiente = 0,
  frame = 0,
  estadoActual = "";
let generacion = 0,
  compilando = false;
let msCompilar = null,
  msEvaluar = null,
  msArranque = null,
  memoria = null,
  fuera = 0,
  retraso = 0,
  pendiente = false;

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

function configurarMalla(texto) {
  const [f, c] = texto.split("x").map(Number);
  filas_ = f;
  columnas_ = c;
  lienzo.filas = f;
  lienzo.columnas = c;
  lote = new Float64Array(f * c * 4);
  valores = new Float64Array(f * c);
  lienzo.valores = valores;
  lienzo.muestrear(lote);
  $("indice").max = f * c - 1;
  seleccion = Math.floor(f / 2) * c + Math.floor(c / 2);
  lienzo.seleccion = seleccion;
  $("indice").value = seleccion;
  $("malla").textContent = columnas_ + " × " + filas_;
  $("muestraValor").textContent = entero(f * c);
  medirVentana();
}

function medirVentana() {
  if (!lienzo.w) return;
  const r = lienzo.rect();
  $("escala").textContent = "Δx " + numero(r.ancho / columnas_, 4);
  $("ventana").textContent = numero(r.ancho, 3);
}

function geometriaCambiada() {
  lienzo.muestrear(lote);
  medirVentana();
  lienzo.dibujar();
  if (marcha || preparando || averia || !worker) return;
  // La imagen vieja queda en pantalla hasta que el motor reevalúe: el
  // retardo es real y la telemetría lo muestra.
  clearTimeout(retraso);
  retraso = setTimeout(() => pasoUnico({ avanzar: false }), 120);
}

/* --- panel --------------------------------------------------------------- */

function controles() {
  const estado = averia
    ? "Error"
    : compilando
      ? "Ejecutando"
      : preparando
        ? "Cargando"
        : marcha || enCurso
          ? "Ejecutando"
          : corrio || reducido.matches
            ? "Pausado"
            : "Listo";
  if (estado !== estadoActual) {
    estadoActual = estado;
    $("estado").textContent = estado;
    $("estado").dataset.estado = estado.toLowerCase();
  }
  const etiqueta = marcha ? "Pausar" : "Reanudar";
  if ($("marcha").dataset.etiqueta !== etiqueta) {
    $("marcha").dataset.etiqueta = etiqueta;
    $("marcha").innerHTML = icono(marcha ? "pause" : "play") + etiqueta;
  }
  $("marcha").disabled = preparando || averia || (!marcha && Boolean(enCurso));
  $("paso").disabled = preparando || averia || marcha || Boolean(enCurso);
  $("aplicar").disabled = preparando || !worker;
  $("restaurar").disabled = preparando || !worker;
  $("reinicio").disabled = preparando || !worker;
  $("presets").disabled = preparando || averia;
  $("resolucion").disabled = preparando || averia;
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
  $("compilar").textContent = msCompilar == null ? "—" : numero(msCompilar, 1) + " ms";
  $("evaluar").textContent = msEvaluar == null ? "—" : numero(msEvaluar, 1) + " ms";
  $("arranque").textContent = msArranque == null ? "—" : numero(msArranque, 0) + " ms";
  $("memoria").textContent = memoria == null ? "—" : numero(memoria / 1048576, 1) + " MB";
  $("rendimiento").textContent =
    msEvaluar == null
      ? "—"
      : entero(Math.round((filas_ * columnas_) / (msEvaluar / 1000)));
  $("fuera").textContent = entero(fuera);
  $("fuera").classList.toggle("mal", fuera > 0);
  const j = seleccion * 4;
  const x = lote[j],
    y = lote[j + 1],
    v = lote[j + 2];
  $("coordenada").textContent = Number.isFinite(x)
    ? numero(x, 3) + (y < 0 ? " − " : " + ") + numero(Math.abs(y), 3) + "i"
    : "—";
  const filasTabla = [x, y, Math.hypot(x, y), v];
  Array.from($("muestra").rows).forEach((fila, k) => {
    fila.cells[1].textContent = isNaN(filasTabla[k])
      ? "—"
      : numero(filasTabla[k], 6);
  });
  $("contexto").textContent =
    "muestra " +
    seleccion +
    " · fila " +
    Math.floor(seleccion / columnas_) +
    " · columna " +
    (seleccion % columnas_) +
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
function fallar(titulo, error) {
  averia = true;
  parar();
  $("fallo").hidden = false;
  $("tipoFallo").textContent = titulo;
  $("detalleFallo").textContent = error.message;
  $("recuperar").hidden = Boolean(worker);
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
    ritmo = Number($("ritmo").value),
    t = (paso + (avanzar ? 1 : 0)) * DT;
  try {
    const respuesta = await rpc("paso", { estado: lote, t, ritmo });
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
  corrio = true;
  siguiente = performance.now();
  controles();
  frame = requestAnimationFrame(animar);
}

/* --- motor --------------------------------------------------------------- */

async function aplicar(codigo) {
  if (preparando || !worker) return;
  compilando = true;
  preparando = true;
  parar();
  await enCurso;
  if (!worker) {
    compilando = false;
    preparando = false;
    controles();
    return;
  }
  try {
    const respuesta = await rpc("aplicar", { codigo });
    msCompilar = respuesta.ms;
    aplicado = codigo;
    version++;
    limpiarError();
    panel();
    await evaluar();
  } catch (error) {
    fallar("Error al aplicar", error);
  }
  compilando = false;
  preparando = false;
  controles();
}

async function iniciar({
  codigo = CODIGO_INICIAL,
  conservarTexto = false,
  mismaVersion = false,
} = {}) {
  const id = ++generacion;
  marcha = false;
  corrio = false;
  cancelAnimationFrame(frame);
  clearTimeout(retraso);
  desconectar(new Error("Se reinició el Worker."));
  enCurso = null;
  preparando = true;
  limpiarError();
  paso = 0;
  pendiente = false;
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
    const r = await rpc("iniciar", { filas: filas_, columnas: columnas_ });
    msArranque = r.ms;
    memoria = r.memoria;
    const a = await rpc("aplicar", { codigo });
    msCompilar = a.ms;
    if (id !== generacion) return;
    aplicado = codigo;
    version = versionAnterior ? versionAnterior : 1;
    preparando = false;
    // Pintura inicial: evalúa en t = 0 sin avanzar el paso.
    await evaluar();
  } catch (error) {
    if (id !== generacion) return;
    preparando = false;
    desconectar(error);
    fallar("No se pudo iniciar el motor", error);
  }
  panel();
  controles();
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
  aplicar(e.codigo);
}

editor.oninput = resaltar;
editor.onscroll = sincronizarScroll;
editor.onkeydown = (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    aplicar(editor.value);
  }
};
$("aplicar").onclick = () => aplicar(editor.value);
$("restaurar").onclick = () => elegir(ejemplo.id);
$("presets").onchange = (e) => elegir(e.target.value);
$("paso").onclick = () => pasoUnico();
$("marcha").onclick = () => (marcha ? parar() : reproducir());
$("reinicio").onclick = () =>
  iniciar({ codigo: aplicado, conservarTexto: true, mismaVersion: true });
$("recuperar").onclick = () => iniciar({ conservarTexto: true });
$("resolucion").onchange = (e) => {
  configurarMalla(e.target.value);
  iniciar({ codigo: editor.value, conservarTexto: true, mismaVersion: true });
};
$("curvas").onchange = (e) => {
  lienzo.curvas = e.target.checked;
  lienzo.dibujar();
};
$("indice").oninput = (e) => {
  const n = e.target.valueAsNumber;
  if (Number.isInteger(n) && n >= 0 && n < filas_ * columnas_) {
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
});
$("ritmo").oninput = (e) => {
  const v = Number(e.target.value);
  e.target.style.setProperty("--relleno", (100 * v) / Number(e.target.max) + "%");
  $("ritmoValor").textContent = numero(v, 2) + "×";
  geometriaCambiada();
};
$("ritmo").oninput({ target: $("ritmo") });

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

configurarMalla($("resolucion").value);
iniciar();
