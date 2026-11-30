/* Worker clásico para el glue de Emscripten. Sólo hay un pedido en curso. */
let motor, offset, cantidad;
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
      motor = await crearMotor({ wasmBinary: await respuesta.arrayBuffer() });
      cantidad = data.cantidad;
      comprobar(motor.ccall("iniciar", "string", ["number"], [cantidad]));
      offset = motor._buffer_lote() / 8;
    } else if (tipo === "aplicar") {
      comprobar(
        motor.ccall(
          "aplicar",
          "string",
          ["string"],
          ["(\n" + data.codigo + "\n)"],
        ),
      );
    } else if (tipo === "paso") {
      if (data.estado.length !== cantidad * 4)
        throw new Error("Tamaño de lote incorrecto.");
      motor.HEAPF64.set(data.estado, offset);
      comprobar(
        motor.ccall(
          "avanzar",
          "string",
          ["number", "number", "number"],
          [data.t, data.dt, data.ritmo],
        ),
      );
      const estado = motor.HEAPF64.slice(offset, offset + cantidad * 4);
      self.postMessage({ tipo, estado }, [estado.buffer]);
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
