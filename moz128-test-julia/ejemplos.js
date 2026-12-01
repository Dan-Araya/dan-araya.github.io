/* Ejemplos para el editor. Cada uno trae el código y la ventana del plano
 * complejo donde ese campo se ve mejor. El lienzo calcula el alto de la
 * ventana a partir de la proporción del visor, así la imagen no se deforma. */

export const DT = 1 / 30;

export const EJEMPLOS = [
  {
    id: "julia",
    nombre: "Julia animado",
    vista: { centroX: 0, centroY: 0, ancho: 3.2 },
    codigo: `function campo(x, y, t, ritmo) {
  // c recorre una circunferencia de radio 0,7885 a la velocidad del ritmo.
  // El arranque va en 2,4 rad: ahí el conjunto está conectado y se ve entero.
  const a = 2.4 + 0.35 * ritmo * t;
  const cx = 0.7885 * Math.cos(a), cy = 0.7885 * Math.sin(a);
  const limite = 72;
  let zx = x, zy = y, i = 0;
  while (i < limite && zx * zx + zy * zy <= 4) {
    const nx = zx * zx - zy * zy + cx;
    zy = 2 * zx * zy + cy;
    zx = nx;
    i++;
  }
  if (i >= limite) return 1; // no escapó: punto del conjunto
  // Conteo suave: i + 1 - log2(log2|z|), evita los anillos duros.
  const l = Math.log(zx * zx + zy * zy) / (2 * Math.LN2);
  const suave = i + 1 - Math.log(l) / Math.LN2;
  // Escala logarítmica: con la lineal casi todo quedaba pegado al fondo.
  return Math.min(0.999, Math.log(1 + suave) / Math.log(1 + limite));
}`,
  },
  {
    id: "mandelbrot",
    nombre: "Mandelbrot",
    vista: { centroX: -0.7, centroY: 0, ancho: 3.2 },
    codigo: `function campo(x, y, t, ritmo) {
  // x e y son la constante c; z arranca en el origen.
  const limite = 80;
  let zx = 0, zy = 0, i = 0;
  while (i < limite && zx * zx + zy * zy <= 4) {
    const nx = zx * zx - zy * zy + x;
    zy = 2 * zx * zy + y;
    zx = nx;
    i++;
  }
  if (i >= limite) return 1;
  const l = Math.log(zx * zx + zy * zy) / (2 * Math.LN2);
  const suave = i + 1 - Math.log(l) / Math.LN2;
  // Escala logarítmica: con la lineal casi todo quedaba pegado al fondo.
  return Math.min(0.999, Math.log(1 + suave) / Math.log(1 + limite));
}`,
  },
  {
    id: "interferencia",
    nombre: "Interferencia",
    vista: { centroX: 0, centroY: 0, ancho: 4 },
    codigo: `function campo(x, y, t, ritmo) {
  // Tres fuentes puntuales en fase; la suma se normaliza a [0, 1].
  const fuentes = [[-1.1, 0], [1.1, 0], [0, 0.85]];
  const onda = 9; // radianes por unidad de distancia
  const fase = 6.283185307179586 * ritmo * t;
  let s = 0;
  for (let k = 0; k < 3; k++) {
    const dx = x - fuentes[k][0], dy = y - fuentes[k][1];
    s += Math.cos(onda * Math.sqrt(dx * dx + dy * dy) - fase);
  }
  return 0.5 + s / 6;
}`,
  },
  {
    id: "curvas",
    nombre: "Curvas de nivel",
    vista: { centroX: 0, centroY: 0, ancho: 4.4 },
    codigo: `function campo(x, y, t, ritmo) {
  // Onda circular amortiguada sobre una silla de montar.
  const r = Math.sqrt(x * x + y * y);
  const anillo = Math.sin(6 * r - 3 * t * ritmo) * Math.exp(-0.35 * r);
  const silla = Math.sin(2 * x) * Math.cos(2 * y + 0.5 * t);
  return 0.5 + 0.25 * anillo + 0.25 * silla;
}`,
  },
];

export const CODIGO_INICIAL = EJEMPLOS[0].codigo;
export const VISTA_INICIAL = EJEMPLOS[0].vista;
