/* Visor del campo: raster de la grilla con escala viridis, curvas de nivel
 * trazadas sobre la grilla y ejes del plano complejo. La geometría de la
 * ventana vive acá; el muestreo (x, y de cada casilla) también sale de acá.
 *
 * El área de trazado no ocupa todo el canvas: los márgenes guardan las
 * escalas, para que las etiquetas no se monten ni sobre la imagen ni entre sí. */

const VIRIDIS = [
  [68, 1, 84],
  [72, 40, 120],
  [62, 74, 137],
  [49, 104, 142],
  [38, 136, 142],
  [31, 158, 137],
  [53, 183, 121],
  [109, 205, 89],
  [180, 222, 44],
  [253, 231, 37],
];

const LUT = (() => {
  const salida = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const u = (i / 255) * (VIRIDIS.length - 1);
    const k = Math.min(VIRIDIS.length - 2, Math.floor(u));
    const f = u - k;
    for (let c = 0; c < 3; c++)
      salida[i * 3 + c] = Math.round(
        VIRIDIS[k][c] + f * (VIRIDIS[k + 1][c] - VIRIDIS[k][c]),
      );
  }
  return salida;
})();

// Tabla de conectividad: por caso, los pares de aristas que se unen.
// Aristas 0 = superior, 1 = derecha, 2 = inferior, 3 = izquierda.
const CONEXIONES = [
  [], [[0, 3]], [[0, 1]], [[3, 1]], [[1, 2]], [[0, 1], [3, 2]], [[0, 2]],
  [[3, 2]], [[2, 3]], [[0, 2]], [[0, 3], [1, 2]], [[1, 2]], [[1, 3]],
  [[0, 1]], [[0, 3]], [],
];

const NIVELES = 12;
const MARGEN = { izq: 46, der: 16, arr: 16, abajo: 30 };

function pasoBonito(rango, deseado = 5) {
  const bruto = rango / deseado;
  const e = Math.pow(10, Math.floor(Math.log10(bruto)));
  const f = bruto / e;
  return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * e;
}

export class Lienzo {
  constructor(canvas, { alSonda, alRedimensionar }) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d", { alpha: false });
    this.raster = document.createElement("canvas");
    this.vista = { centroX: 0, centroY: 0, ancho: 3.2 };
    this.curvas = true;
    this.seleccion = -1;
    this.sobrevuelo = -1;
    this.alSonda = alSonda;
    this.alRedimensionar = alRedimensionar;
    new ResizeObserver(() => this.ajustar()).observe(canvas);
    canvas.addEventListener("wheel", (e) => this.zoom(e), { passive: false });
    canvas.addEventListener("pointerdown", (e) => this.presionar(e));
    canvas.addEventListener("pointermove", (e) => this.mover(e));
    canvas.addEventListener("pointerup", (e) => this.soltar(e));
    canvas.addEventListener("pointerleave", () => {
      this.sobrevuelo = -1;
      this.dibujar();
    });
  }

  /* --- geometría ------------------------------------------------------- */

  ajustar() {
    const { width: w, height: h } = this.canvas.getBoundingClientRect();
    if (!w || !h) return;
    const dpr = Math.min(2, devicePixelRatio);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cambio = this.w !== w || this.h !== h;
    this.w = w;
    this.h = h;
    this.dibujar();
    if (cambio && this.alRedimensionar) this.alRedimensionar();
  }

  // Rectángulo de trazado, en píxeles del lienzo.
  area() {
    return {
      x: MARGEN.izq,
      y: MARGEN.arr,
      w: Math.max(1, this.w - MARGEN.izq - MARGEN.der),
      h: Math.max(1, this.h - MARGEN.arr - MARGEN.abajo),
    };
  }

  // Rectángulo del plano: el ancho lo manda la ventana, el alto lo sigue
  // para que la imagen no se deforme.
  rect() {
    const a = this.area();
    const ancho = this.vista.ancho;
    const alto = (ancho * a.h) / a.w;
    return {
      x0: this.vista.centroX - ancho / 2,
      y0: this.vista.centroY - alto / 2,
      ancho,
      alto,
    };
  }

  // Rellena x, y de cada casilla en el lote. La función del editor sólo
  // recibe el plano; la geometría la pone la interfaz.
  muestrear(lote) {
    const { filas, columnas } = this;
    if (!this.w || !this.h || !filas) return;
    if (lote.length !== filas * columnas * 4) return;
    const r = this.rect();
    for (let j = 0; j < filas; j++) {
      // La fila 0 se dibuja arriba: allí vive la parte alta de la ventana.
      const y = r.y0 + (1 - (j + 0.5) / filas) * r.alto;
      for (let i = 0; i < columnas; i++) {
        const k = (j * columnas + i) * 4;
        lote[k] = r.x0 + ((i + 0.5) / columnas) * r.ancho;
        lote[k + 1] = y;
      }
    }
  }

  punto(px, py) {
    const a = this.area(),
      r = this.rect();
    return {
      x: r.x0 + ((px - a.x) / a.w) * r.ancho,
      y: r.y0 + (1 - (py - a.y) / a.h) * r.alto,
    };
  }

  celda(px, py) {
    if (!this.filas) return -1;
    const a = this.area();
    const i = Math.floor(((px - a.x) / a.w) * this.columnas);
    const j = Math.floor(((py - a.y) / a.h) * this.filas);
    if (i < 0 || j < 0 || i >= this.columnas || j >= this.filas) return -1;
    return j * this.columnas + i;
  }

  /* --- gestos ---------------------------------------------------------- */

  zoom(e) {
    e.preventDefault();
    const caja = this.canvas.getBoundingClientRect();
    const px = e.clientX - caja.left,
      py = e.clientY - caja.top;
    const antes = this.punto(px, py);
    this.vista.ancho *= e.deltaY > 0 ? 1.25 : 0.8;
    this.vista.ancho = Math.min(24, Math.max(1e-3, this.vista.ancho));
    const despues = this.punto(px, py);
    this.vista.centroX += antes.x - despues.x;
    this.vista.centroY += antes.y - despues.y;
    this.alRedimensionar();
  }

  presionar(e) {
    this.canvas.setPointerCapture(e.pointerId);
    this.arrastre = {
      x: e.clientX,
      y: e.clientY,
      cx: this.vista.centroX,
      cy: this.vista.centroY,
      recorrido: 0,
    };
  }

  mover(e) {
    const caja = this.canvas.getBoundingClientRect();
    const px = e.clientX - caja.left,
      py = e.clientY - caja.top;
    if (this.arrastre) {
      const a = this.area(),
        r = this.rect();
      const dx = e.clientX - this.arrastre.x,
        dy = e.clientY - this.arrastre.y;
      this.arrastre.recorrido = Math.max(
        this.arrastre.recorrido,
        Math.abs(dx) + Math.abs(dy),
      );
      this.vista.centroX = this.arrastre.cx - (dx / a.w) * r.ancho;
      this.vista.centroY = this.arrastre.cy + (dy / a.h) * r.alto;
      this.dibujar();
      return;
    }
    const celda = this.celda(px, py);
    if (celda !== this.sobrevuelo) {
      this.sobrevuelo = celda;
      this.dibujar();
      if (celda >= 0) this.alSonda(celda);
    }
  }

  soltar(e) {
    const arrastre = this.arrastre;
    this.arrastre = null;
    if (!arrastre) return;
    if (arrastre.recorrido > 4) {
      this.alRedimensionar();
      return;
    }
    const caja = this.canvas.getBoundingClientRect();
    const celda = this.celda(e.clientX - caja.left, e.clientY - caja.top);
    if (celda >= 0) {
      this.seleccion = celda;
      this.alSonda(celda);
      this.dibujar();
    }
  }

  /* --- pintura ---------------------------------------------------------- */

  dibujar() {
    const g = this.g,
      w = this.w,
      h = this.h;
    if (!w) return;
    g.fillStyle = "#0a0d13";
    g.fillRect(0, 0, w, h);
    if (this.valores) this.rastrear();
    if (this.curvas && this.valores) this.niveles();
    this.ejes();
    this.retícula();
  }

  rastrear() {
    const W = this.columnas,
      H = this.filas,
      v = this.valores;
    if (this.raster.width !== W || this.raster.height !== H) {
      this.raster.width = W;
      this.raster.height = H;
      this.imagen = this.raster.getContext("2d").createImageData(W, H);
    }
    const p = this.imagen.data;
    for (let k = 0; k < W * H; k++) {
      const valor = v[k];
      const o = k * 4;
      if (!(valor < 1)) {
        // Dentro del conjunto (o sin escapar): negro.
        p[o] = 8;
        p[o + 1] = 9;
        p[o + 2] = 13;
      } else {
        const i = Math.max(0, Math.min(255, Math.round(valor * 255))) * 3;
        p[o] = LUT[i];
        p[o + 1] = LUT[i + 1];
        p[o + 2] = LUT[i + 2];
      }
      p[o + 3] = 255;
    }
    this.raster.getContext("2d").putImageData(this.imagen, 0, 0);
    const g = this.g,
      a = this.area();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(this.raster, a.x, a.y, a.w, a.h);
  }

  niveles() {
    const W = this.columnas,
      H = this.filas,
      v = this.valores,
      g = this.g,
      a = this.area();
    const ex = a.w / W,
      ey = a.h / H;
    g.save();
    g.beginPath();
    g.rect(a.x, a.y, a.w, a.h);
    g.clip();
    g.lineWidth = 1;
    g.strokeStyle = "rgba(6, 8, 12, 0.5)";
    g.beginPath();
    for (let n = 1; n < NIVELES; n++) {
      const L = n / NIVELES;
      for (let j = 0; j < H - 1; j++) {
        for (let i = 0; i < W - 1; i++) {
          const x = a.x + i * ex,
            y = a.y + j * ey;
          const p0 = v[j * W + i],
            p1 = v[j * W + i + 1],
            p2 = v[(j + 1) * W + i + 1],
            p3 = v[(j + 1) * W + i];
          const caso =
            (p0 >= L ? 1 : 0) |
            (p1 >= L ? 2 : 0) |
            (p2 >= L ? 4 : 0) |
            (p3 >= L ? 8 : 0);
          if (caso === 0 || caso === 15) continue;
          // Interpolación lineal en cada arista cruzada.
          const arista = [
            [x + ((L - p0) / (p1 - p0) + 0.5) * ex, y + 0.5 * ey],
            [x + 1.5 * ex, y + ((L - p1) / (p2 - p1) + 0.5) * ey],
            [x + ((L - p3) / (p2 - p3) + 0.5) * ex, y + 1.5 * ey],
            [x + 0.5 * ex, y + ((L - p0) / (p3 - p0) + 0.5) * ey],
          ];
          for (const [u, v2] of CONEXIONES[caso]) {
            g.moveTo(arista[u][0], arista[u][1]);
            g.lineTo(arista[v2][0], arista[v2][1]);
          }
        }
      }
    }
    g.stroke();
    g.restore();
  }

  ejes() {
    const g = this.g,
      a = this.area(),
      r = this.rect();
    const pasoX = pasoBonito(r.ancho),
      pasoY = pasoBonito(r.alto);
    const px = (x) => a.x + ((x - r.x0) / r.ancho) * a.w;
    const py = (y) => a.y + a.h - ((y - r.y0) / r.alto) * a.h;
    const marcasX = [],
      marcasY = [];
    for (let x = Math.ceil(r.x0 / pasoX) * pasoX; x <= r.x0 + r.ancho; x += pasoX)
      marcasX.push(x);
    for (let y = Math.ceil(r.y0 / pasoY) * pasoY; y <= r.y0 + r.alto; y += pasoY)
      marcasY.push(y);
    const formato = (n) => {
      const s = Math.abs(n) < 1e-9 ? 0 : n;
      return String(Number(s.toFixed(4))).replace(".", ",");
    };
    g.save();
    g.font = '11px ui-monospace, "Liberation Mono", monospace';
    g.lineWidth = 1;
    g.strokeStyle = "rgba(196, 206, 226, 0.13)";
    g.beginPath();
    for (const x of marcasX) {
      g.moveTo(Math.round(px(x)) + 0.5, a.y);
      g.lineTo(Math.round(px(x)) + 0.5, a.y + a.h);
    }
    for (const y of marcasY) {
      g.moveTo(a.x, Math.round(py(y)) + 0.5);
      g.lineTo(a.x + a.w, Math.round(py(y)) + 0.5);
    }
    g.stroke();
    // Filetes fuera del área, para que las etiquetas no pisen el dibujo.
    g.strokeStyle = "rgba(226, 232, 244, 0.55)";
    g.beginPath();
    for (const x of marcasX) {
      const u = Math.round(px(x)) + 0.5;
      g.moveTo(u, a.y + a.h);
      g.lineTo(u, a.y + a.h + 4);
    }
    for (const y of marcasY) {
      const v = Math.round(py(y)) + 0.5;
      g.moveTo(a.x - 4, v);
      g.lineTo(a.x, v);
    }
    g.stroke();
    // Etiquetas con filete oscuro para que se lean sobre cualquier color.
    g.lineWidth = 3;
    g.lineJoin = "round";
    g.strokeStyle = "rgba(8, 10, 14, 0.9)";
    g.fillStyle = "rgba(232, 237, 247, 0.9)";
    g.textAlign = "right";
    const izquierda = [];
    for (const y of marcasY) izquierda.push([formato(y), a.x - 7, py(y) - 4]);
    izquierda.push(["Im", a.x - 7, 12]);
    for (const [s, x, y] of izquierda) {
      g.strokeText(s, x, y);
      g.fillText(s, x, y);
    }
    const abajo = [];
    for (const x of marcasX)
      if (px(x) < a.x + a.w - 44)
        abajo.push([formato(x), px(x) + 4, a.y + a.h + 16]);
    g.textAlign = "left";
    for (const [s, x, y] of abajo) {
      g.strokeText(s, x, y);
      g.fillText(s, x, y);
    }
    g.textAlign = "right";
    g.strokeText("Re", this.w - 4, a.y + a.h + 16);
    g.fillText("Re", this.w - 4, a.y + a.h + 16);
    g.strokeStyle = "rgba(196, 206, 226, 0.45)";
    g.strokeRect(
      Math.round(a.x) + 0.5,
      Math.round(a.y) + 0.5,
      Math.round(a.w) - 1,
      Math.round(a.h) - 1,
    );
    g.restore();
  }

  retícula() {
    const celda = this.sobrevuelo >= 0 ? this.sobrevuelo : this.seleccion;
    if (celda < 0 || !this.filas) return;
    const g = this.g,
      a = this.area();
    const i = celda % this.columnas,
      j = Math.floor(celda / this.columnas);
    const x = a.x + (i * a.w) / this.columnas,
      y = a.y + (j * a.h) / this.filas;
    const ancho = a.w / this.columnas,
      alto = a.h / this.filas;
    g.save();
    g.beginPath();
    g.rect(a.x, a.y, a.w, a.h);
    g.clip();
    g.strokeStyle = "rgba(235, 240, 250, 0.85)";
    g.lineWidth = 1;
    g.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, ancho, alto);
    g.strokeStyle = "rgba(235, 240, 250, 0.22)";
    g.beginPath();
    g.moveTo(a.x, Math.round(y + alto / 2) + 0.5);
    g.lineTo(a.x + a.w, Math.round(y + alto / 2) + 0.5);
    g.moveTo(Math.round(x + ancho / 2) + 0.5, a.y);
    g.lineTo(Math.round(x + ancho / 2) + 0.5, a.y + a.h);
    g.stroke();
    g.restore();
  }
}
