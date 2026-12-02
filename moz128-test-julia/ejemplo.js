/* El ejemplo del editor: el código que arranca en el textarea y la ventana del
 * plano complejo donde el conjunto se ve entero. El lienzo calcula el alto de
 * la ventana a partir de la proporción del visor, así la imagen no se deforma. */

export const DT = 1 / 30;

export const VISTA_INICIAL = { centroX: 0, centroY: 0, ancho: 3.2 };

export const CODIGO_INICIAL = `function campo(x, y, t) {
  // c recorre una circunferencia de radio 0,7885.
  // El arranque va en 2,4 rad: ahí el conjunto está conectado y se ve entero.
  const a = 2.4 + 0.35 * t;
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
}`;
