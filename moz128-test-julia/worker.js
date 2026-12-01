/* Worker clásico para el glue de Emscripten. Sólo hay un pedido en curso.
 * Cada respuesta lleva el tiempo que le tomó al motor su parte del trabajo. */
let motor, offset, muestras;
function comprobar(error) {
  if (error) throw new Error(error);
}
self.onmessage = async ({ data }) => {
  const { tipo } = data;
  try {
    if (tipo === "iniciar") {
      importScripts("spidermonkey.js");
      const respuesta = await fetch("spidermonkey.wasm");
      if (!respuesta.ok)
        throw new Error("spidermonkey.wasm · HTTP " + respuesta.status);
      const arranque = performance.now();
      motor = await crearMotor({ wasmBinary: await respuesta.arrayBuffer() });
      muestras = data.filas * data.columnas;
      comprobar(motor.ccall("iniciar", "string", ["number"], [muestras]));
      offset = motor._buffer_lote() / 8;
      self.postMessage({
        tipo,
        ms: performance.now() - arranque,
        memoria: motor.HEAPF64.length * 8,
      });
      return;
    }
    if (tipo === "aplicar") {
      const t0 = performance.now();
      const fallo = motor.ccall(
        "aplicar",
        "string",
        ["string"],
        ["(\n" + data.codigo + "\n)"],
      );
      self.postMessage({ tipo, ms: performance.now() - t0, error: fallo });
      return;
    }
    if (tipo === "paso") {
      if (data.estado.length !== muestras * 4)
        throw new Error("Tamaño de lote incorrecto.");
      motor.HEAPF64.set(data.estado, offset);
      const t0 = performance.now();
      const fallo = motor.ccall(
        "avanzar",
        "string",
        ["number", "number"],
        [data.t, data.ritmo],
      );
      const ms = performance.now() - t0;
      if (fallo) throw new Error(fallo);
      const estado = motor.HEAPF64.slice(offset, offset + muestras * 4);
      self.postMessage({
        tipo,
        estado,
        ms,
        fuera: motor.ccall("fuera_de_rango", "number", [], []),
        memoria: motor.HEAPF64.length * 8,
      });
      return;
    }
    self.postMessage({ tipo });
  } catch (error) {
    self.postMessage({
      tipo,
      error: String(error.message || error),
      fatal: tipo === "iniciar" || error instanceof WebAssembly.RuntimeError,
    });
  }
};
