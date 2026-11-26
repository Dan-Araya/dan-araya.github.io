import { azarInicial } from "./escenas.js";

const paleta = [
  "255,190,122",
  "255,146,96",
  "244,139,165",
  "196,153,235",
  "154,165,251",
  "161,201,255",
  "247,225,212",
  "112,222,208",
];
function pincel(rgb, gas) {
  const c = document.createElement("canvas");
  c.width = c.height = gas ? 96 : 32;
  const g = c.getContext("2d"),
    r = c.width / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  for (const [x, a] of gas
    ? [
        [0, 0.083],
        [0.25, 0.05],
        [0.65, 0.012],
        [1, 0],
      ]
    : [
        [0, 1],
        [0.13, 0.96],
        [0.28, 0.66],
        [0.48, 0.15],
        [1, 0],
      ]) {
    grad.addColorStop(x, "rgba(" + rgb + "," + a + ")");
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}
export class Cielo {
  constructor(canvas, elegir) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d", { alpha: false });
    this.puntos = paleta.map((c) => pincel(c, false));
    this.nubes = paleta.map((c) => pincel(c, true));
    this.seleccion = 0;
    this.estela = 5;
    this.historia = [];
    this.fondo = document.createElement("canvas");
    const azar = azarInicial(894);
    this.estrellas = Array.from({ length: 330 }, () => [
      azar(),
      azar(),
      azar(),
      azar(),
    ]);
    new ResizeObserver(() => this.ajustar()).observe(canvas);
    canvas.addEventListener("click", (e) => {
      if (!this.estado) return;
      const caja = canvas.getBoundingClientRect();
      const mx = e.clientX - caja.left,
        my = e.clientY - caja.top;
      let mejor = 18 ** 2,
        id = -1;
      for (let j = 0; j < this.estado.length; j += 4) {
        const [x, y] = this.proyectar(this.estado, j);
        const d = (mx - x) ** 2 + (my - y) ** 2;
        if (d < mejor) {
          mejor = d;
          id = j / 4;
        }
      }
      if (id >= 0) elegir(id);
    });
  }
  ajustar() {
    const { width: w, height: h } = this.canvas.getBoundingClientRect();
    if (!w || !h) return;
    const dpr = Math.min(2, devicePixelRatio);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w;
    this.h = h;
    this.escala = Math.min(w * 0.46, h * 0.56);
    this.fondo.width = this.canvas.width;
    this.fondo.height = this.canvas.height;
    const b = this.fondo.getContext("2d");
    b.scale(dpr, dpr);
    b.fillStyle = "#0a0d16";
    b.fillRect(0, 0, w, h);
    const niebla = b.createRadialGradient(
      w * 0.51,
      h * 0.52,
      0,
      w * 0.51,
      h * 0.52,
      Math.max(w, h) * 0.65,
    );
    niebla.addColorStop(0, "#201927");
    niebla.addColorStop(0.54, "#101322");
    niebla.addColorStop(1, "#090d16");
    b.fillStyle = niebla;
    b.fillRect(0, 0, w, h);
    this.estrellas.forEach(([u, v, k, s]) => {
      const x = u * w,
        y = v * h;
      b.fillStyle = "rgba(201,213,242," + (0.13 + 0.59 * k) + ")";
      b.fillRect(x, y, 0.5 + s, 0.5 + s);
      if (s > 0.985) {
        b.fillRect(x - 2, y + 0.5, 5, 0.65);
        b.fillRect(x + 0.3, y - 2, 0.65, 5);
      }
    });
    // Marcas fijas del visor.
    b.strokeStyle = "rgba(167,180,208,.24)";
    b.lineWidth = 0.8;
    b.beginPath();
    for (let y = 24, i = 0; y < h - 20; y += 16, i++) {
      b.moveTo(0, y);
      b.lineTo(i % 4 ? 3 : 7, y);
      b.moveTo(w, y);
      b.lineTo(w - (i % 4 ? 3 : 7), y);
    }
    b.stroke();
    this.dibujar();
  }
  proyectar(a, j) {
    const x = a[j],
      y = a[j + 1],
      s = this.escala;
    if (this.escena === "galaxia")
      return [
        this.w * 0.51 + s * (0.955 * x + 0.185 * y),
        this.h * 0.53 + s * (-0.297 * x + 0.595 * y),
      ];
    return [this.w * 0.5 + s * x, this.h * 0.53 + s * y * 0.87];
  }
  iniciar(escena, estado) {
    this.historia = [];
    this.escena = escena;
    this.estado = estado;
    const azar = azarInicial(815);
    this.estilos = Array.from({ length: estado.length / 4 }, (_, i) => {
      const r = Math.hypot(estado[4 * i], estado[4 * i + 1]),
        u = azar(),
        v = azar();
      let color;
      if (escena === "galaxia") {
        const radio = r + (v - 0.5) * 0.34;
        color =
          radio < 0.24
            ? 0
            : radio < 0.52
              ? 1
              : radio < 0.69
                ? 2
                : radio < 0.87
                  ? 3
                  : 4;
        if (u > 0.87) color = 6;
        else if (radio > 0.65 && u < 0.22) color = 5;
      } else
        color =
          escena === "ondas"
            ? [4, 5, 7, 3][i % 4]
            : (estado[i * 4] < 0 ? [0, 1, 2] : [4, 5, 7])[i % 3];
      return {
        color,
        tam: 1.8 + 4.5 * u * u + (i % 69 === 0 ? 5 : 0),
        nube: 20 + v * 56,
      };
    });
    this.dibujar();
  }
  avanzar(estado) {
    this.historia.push(this.estado);
    if (this.historia.length > 8) this.historia.shift();
    this.estado = estado;
    this.dibujar();
  }
  dibujar() {
    if (!this.w || !this.estado) return;
    const g = this.g,
      a = this.estado;
    g.globalCompositeOperation = "source-over";
    g.drawImage(this.fondo, 0, 0, this.w, this.h);
    g.globalCompositeOperation = "lighter";
    const escala = Math.max(0.58, Math.min(1.3, this.escala / 360));
    const previo =
      this.historia[Math.max(0, this.historia.length - this.estela)];
    if (previo && this.estela) {
      g.lineWidth = 0.7;
      g.strokeStyle = "rgba(193,171,219,.12)";
      g.beginPath();
      for (let j = 0; j < a.length; j += 8) {
        g.moveTo(...this.proyectar(previo, j));
        g.lineTo(...this.proyectar(a, j));
      }
      g.stroke();
    }
    for (let i = 0; i < this.estilos.length; i++) {
      const [x, y] = this.proyectar(a, i * 4);
      if (x < -80 || x > this.w + 80 || y < -80 || y > this.h + 80) continue;
      const { color, tam, nube } = this.estilos[i];
      if (i % 4 === 0) {
        const d = nube * escala;
        g.drawImage(this.nubes[color], x - d / 2, y - d / 2, d, d);
      }
      const d = tam * escala;
      g.drawImage(this.puntos[color], x - d / 2, y - d / 2, d, d);
      if (i % 131 === 0) {
        g.fillStyle = "rgba(" + paleta[color] + ",.66)";
        g.fillRect(x - d * 0.9, y - 0.35, d * 1.8, 0.7);
        g.fillRect(x - 0.35, y - d * 0.9, 0.7, d * 1.8);
      }
    }
    g.globalCompositeOperation = "source-over";
    const [x, y] = this.proyectar(a, this.seleccion * 4);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) {
      g.strokeStyle = "rgba(255,223,195,.85)";
      g.lineWidth = 1;
      g.strokeRect(x - 5.5, y - 5.5, 11, 11);
    }
  }
}
