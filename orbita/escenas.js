export const DT = 1 / 30;
export const SEMILLA = 128;
export const escenas = {
  galaxia: {
    nombre: "Galaxia",
    descripcion: "Rotación diferencial en brazos espirales.",
    codigo: `function mover(p, t, dt, ritmo) {
  const r = Math.hypot(p.x, p.y);
  const giro = ritmo / (2 + r);
  return [-p.y * giro, p.x * giro];
}`,
  },
  ondas: {
    nombre: "Ondas",
    descripcion: "Dos frecuencias se cruzan en un mismo plano.",
    codigo: `function mover(p, t, dt, ritmo) {
  const fase = 5 * p.x + t * ritmo;
  const onda = Math.cos(fase);
  const eco = Math.cos(3 * p.x - t * ritmo);
  return [0, 0.25 * ritmo * (onda - eco)];
}`,
  },
  vortices: {
    nombre: "Vórtices",
    descripcion: "Dos centros de fuerza desvían el flujo.",
    codigo: `function mover(p, t, dt, ritmo) {
  const eje = p.x < 0 ? -0.52 : 0.52;
  const x = p.x - eje, y = p.y;
  const r = 0.16 + x * x + y * y;
  const giro = eje * ritmo / r;
  return [-y * giro, x * giro];
}`,
  },
};

export function azarInicial(semilla) {
  return () => {
    semilla = (Math.imul(1664525, semilla) + 1013904223) >>> 0;
    return semilla / 4294967296;
  };
}

export function sembrar(escena, cantidad) {
  const azar = azarInicial(SEMILLA);
  const normal = () =>
    Math.sqrt(-2 * Math.log(1 - azar())) * Math.cos(2 * Math.PI * azar());
  const datos = new Float64Array(cantidad * 4);
  for (let i = 0; i < cantidad; i++) {
    const u = azar(),
      v = azar();
    let x, y;
    if (escena === "galaxia") {
      const r = i % 17 === 0 ? 0.21 * u : 1.12 * u ** 0.71;
      const dispersion = i % 7 === 0 ? 1.5 : 0.085 + 0.17 * r;
      const a = ((i % 3) * 2 * Math.PI) / 3 + 5.7 * r + normal() * dispersion;
      x = r * Math.cos(a) + normal() * 0.025;
      y = r * Math.sin(a) + normal() * 0.025;
    } else if (escena === "ondas") {
      x = (u - 0.5) * 2.1;
      y =
        ((i % 22) - 10.5) * 0.036 +
        0.25 * (Math.sin(5 * x) + Math.sin(3 * x)) +
        normal() * 0.006;
    } else {
      const eje = i % 2 ? 0.52 : -0.52;
      const r = 0.52 * Math.sqrt(u);
      const a = 6 * r + ((i % 11) * Math.PI * 2) / 11 + 0.25 * v;
      x = eje + r * Math.cos(a);
      y = r * Math.sin(a);
    }
    datos.set([x, y, 0, 0], i * 4);
  }
  return datos;
}
