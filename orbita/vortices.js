export const DT = 1 / 30;
export const SEMILLA = 128;
export const CODIGO_INICIAL = `function mover(p, t, dt, ritmo) {
  const eje = p.x < 0 ? -0.52 : 0.52;
  const x = p.x - eje, y = p.y;
  const r = 0.16 + x * x + y * y;
  const giro = eje * ritmo / r;
  return [-y * giro, x * giro];
}`;

export function azarInicial(semilla) {
  return () => {
    semilla = (Math.imul(1664525, semilla) + 1013904223) >>> 0;
    return semilla / 4294967296;
  };
}

export function sembrar(cantidad) {
  const azar = azarInicial(SEMILLA);
  const datos = new Float64Array(cantidad * 4);
  for (let i = 0; i < cantidad; i++) {
    const u = azar(),
      v = azar();
    const eje = i % 2 ? 0.52 : -0.52;
    const r = 0.52 * Math.sqrt(u);
    const a = 6 * r + ((i % 11) * Math.PI * 2) / 11 + 0.25 * v;
    datos.set([eje + r * Math.cos(a), r * Math.sin(a), 0, 0], i * 4);
  }
  return datos;
}
