import { escenas, sembrar, DT } from "./escenas.js";
import { Cielo } from "./cielo.js";
import { icono } from "./iconos.js";

const $ = (id) => document.getElementById(id);
const cantidad = 3072;
const numero = (n, dec) =>
  n.toLocaleString("es-CL", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
const tiempo = (paso) => numero(paso * DT, 3) + " s";
const reducido = matchMedia("(prefers-reduced-motion: reduce)");
const editor = $("codigo");
const campos = ["x", "y", "vx", "vy"];
const cielo = new Cielo($("cielo"), seleccionar);
for (const el of document.querySelectorAll("[data-icon]"))
  el.innerHTML = icono(el.dataset.icon);
$("muestra").innerHTML = campos
  .map((c) => "<tr><td>" + c + "</td><td>—</td><td>—</td></tr>")
  .join("");
$("particula").max = cantidad - 1;
$("lote").textContent = $("cuenta").textContent = numero(cantidad, 0);
$("delta").textContent = numero(DT * 1000, 2) + " ms";

let escena = "galaxia",
  aplicado = "",
  version = 0,
  paso = 0,
  datos,
  muestra;
let worker,
  pedido,
  enCurso = null,
  preparando = false,
  marcha = false,
  averia = false;
let ultimoPanel = 0,
  siguiente = 0,
  frame = 0,
  estadoActual = "";
let generacion = 0,
  compilando = false;

function rpc(tipo, parametros = {}) {
  return new Promise((resolve, reject) => {
    const timeout = tipo === "iniciar" ? 30000 : 2500;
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
function edicion() {
  const sucio = editor.value !== aplicado;
  $("cambios").textContent = sucio ? "Sin aplicar" : "Aplicado · v" + version;
  $("cambios").classList.toggle("sucio", sucio);
}
function controles() {
  const estado = averia
    ? "Error"
    : compilando
      ? "Ejecutando"
      : preparando
        ? "Cargando"
        : marcha || enCurso
          ? "Ejecutando"
          : paso || version > 1 || reducido.matches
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
  document
    .querySelectorAll("[data-escena]")
    .forEach((b) => (b.disabled = preparando));
  $("version").textContent = version ? "Código v" + version : "Código —";
  edicion();
}
function seleccionar(i) {
  cielo.seleccion = i;
  $("particula").value = i;
  cielo.dibujar();
  panel();
}
function panel() {
  $("idPaso").textContent = String(paso).padStart(4, "0");
  $("tiempo").textContent = tiempo(paso);
  $("reloj").textContent = tiempo(paso);
  const j = cielo.seleccion * 4;
  Array.from($("muestra").rows).forEach((fila, k) => {
    fila.cells[1].textContent = muestra ? numero(muestra.antes[j + k], 5) : "—";
    fila.cells[2].textContent = muestra ? numero(datos[j + k], 5) : "—";
  });
  $("contexto").textContent = muestra
    ? "Paso " +
      paso +
      " · v" +
      muestra.version +
      " · t de entrada " +
      tiempo(paso - 1) +
      " · ritmo " +
      numero(muestra.ritmo, 2)
    : "Avanzá un paso para comparar la entrada y la salida.";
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
async function avanzar() {
  const id = generacion,
    antes = datos,
    ritmo = Number($("ritmo").value);
  try {
    const respuesta = await rpc("paso", {
      estado: antes,
      t: paso * DT,
      dt: DT,
      ritmo,
    });
    if (id !== generacion) return;
    muestra = { antes, version, ritmo };
    datos = respuesta.estado;
    paso++;
    cielo.avanzar(datos);
    if (!marcha || performance.now() - ultimoPanel >= 220) panel();
  } catch (error) {
    if (id === generacion) fallar("Error de ejecución", error);
  }
}
function pasoUnico() {
  if (enCurso || preparando || averia) return;
  const id = generacion;
  enCurso = avanzar().finally(() => {
    if (id !== generacion) return;
    enCurso = null;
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
  siguiente = performance.now();
  controles();
  frame = requestAnimationFrame(animar);
}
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
    await rpc("aplicar", { codigo });
    aplicado = codigo;
    version++;
    limpiarError();
  } catch (error) {
    fallar("Error al aplicar", error);
  }
  compilando = false;
  preparando = false;
  controles();
  panel();
}
async function iniciar({
  codigo = escenas[escena].codigo,
  reproducirAlFinal = false,
  conservarTexto = false,
} = {}) {
  const id = ++generacion;
  marcha = false;
  cancelAnimationFrame(frame);
  desconectar(new Error("Se reinició el Worker."));
  enCurso = null;
  preparando = true;
  limpiarError();
  paso = 0;
  muestra = null;
  datos = sembrar(escena, cantidad);
  cielo.iniciar(escena, datos);
  if (!conservarTexto) editor.value = codigo;
  resaltar();
  panel();
  $("nombre").textContent = escenas[escena].nombre;
  $("descripcion").textContent = escenas[escena].descripcion;
  document
    .querySelectorAll("[data-escena]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", b.dataset.escena === escena),
    );
  const anterior = aplicado,
    versionAnterior = version;
  aplicado = "";
  version = 0;
  controles();
  try {
    crearWorker();
    await rpc("iniciar", { cantidad });
    await rpc("aplicar", { codigo });
    if (id !== generacion) return;
    aplicado = codigo;
    version =
      codigo === anterior && versionAnterior
        ? versionAnterior
        : versionAnterior + 1;
    preparando = false;
    if (reproducirAlFinal && !reducido.matches) reproducir();
  } catch (error) {
    if (id !== generacion) return;
    preparando = false;
    desconectar(error);
    fallar("No se pudo iniciar el motor", error);
  }
  controles();
}
function resaltar() {
  const texto = editor.value;
  // Los tokens son nodos de texto, incluido todo el contenido del editor.
  const frag = document.createDocumentFragment();
  const patron =
    /\/\/[^\n]*|\b(?:function|return|const|let|throw|new|if|while|for)\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*(?=\()/g;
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
editor.oninput = resaltar;
editor.onscroll = sincronizarScroll;
editor.onkeydown = (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    aplicar(editor.value);
  }
};
$("aplicar").onclick = () => aplicar(editor.value);
$("restaurar").onclick = () => {
  editor.value = escenas[escena].codigo;
  resaltar();
  aplicar(editor.value);
};
$("paso").onclick = pasoUnico;
$("marcha").onclick = () => (marcha ? parar() : reproducir());
$("reinicio").onclick = () =>
  iniciar({ codigo: aplicado, conservarTexto: true });
$("recuperar").onclick = () => iniciar({ conservarTexto: true });
$("particula").oninput = (e) => {
  const n = e.target.valueAsNumber;
  if (Number.isInteger(n) && n >= 0 && n < cantidad) seleccionar(n);
};
$("particula").onblur = () => ($("particula").value = cielo.seleccion);
for (const b of document.querySelectorAll("[data-escena]"))
  b.onclick = () => {
    if (b.dataset.escena === escena) return;
    escena = b.dataset.escena;
    iniciar({ reproducirAlFinal: marcha });
  };
$("ampliar").hidden = !document.fullscreenEnabled;
$("ampliar").onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await $("visor").requestFullscreen();
};
document.addEventListener("fullscreenchange", () => {
  $("ampliar").title = $("ampliar").ariaLabel = document.fullscreenElement
    ? "Salir de pantalla completa"
    : "Ampliar universo";
});
reducido.addEventListener("change", () => {
  if (reducido.matches) parar();
});
for (const id of ["ritmo", "estela"]) {
  const el = $(id);
  el.oninput = () => {
    const v = Number(el.value);
    el.style.setProperty("--relleno", (100 * v) / Number(el.max) + "%");
    $(id + "Valor").textContent =
      id === "ritmo" ? numero(v, 2) + "×" : String(v);
    if (id === "estela") {
      cielo.estela = v;
      cielo.dibujar();
    }
  };
  el.oninput();
}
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
iniciar({ reproducirAlFinal: true });
