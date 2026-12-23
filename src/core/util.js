// Utilidades matemáticas pequeñas usadas en todo el juego.
export const PI = Math.PI, TAU = Math.PI * 2, DEG = Math.PI / 180;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const remap = (v, a, b, c, d) => lerp(c, d, clamp((v - a) / (b - a)));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Amortiguación exponencial independiente del framerate. */
export const damp = (a, b, k, dt) => lerp(b, a, Math.exp(-k * dt));
export const wrapPi = (a) => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
export const angLerp = (a, b, t) => a + wrapPi(b - a) * t;
export const approach = (v, t, s) => (v < t ? Math.min(t, v + s) : Math.max(t, v - s));
export const pick = (arr, r = Math.random) => arr[(r() * arr.length) | 0];

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash2 = (x, y) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Ruido suave de valor (0..1), para agrupar cosas en manchas. */
export const manchas = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(hash2(i, j), hash2(i + 1, j), a), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), a), b); };
export const fmtTime = (s) => {
  if (!isFinite(s)) return '--:--.--';
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(2)}`;
};
export const fmtNum = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Remuestrea una polilínea [x,z] y guarda distancias acumuladas para consultarla por metros. */
export class Track {
  constructor(pts) {
    this.p = pts;
    this.s = new Float32Array(pts.length);
    for (let i = 1; i < pts.length; i++) this.s[i] = this.s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    this.length = this.s[pts.length - 1];
  }
  seg(s) {
    let a = 0, b = this.p.length - 1;
    if (s <= 0) return 0;
    if (s >= this.length) return b - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (this.s[m] <= s) a = m; else b = m; }
    return a;
  }
  at(s, out = {}) {
    const i = this.seg(s), a = this.p[i], b = this.p[i + 1], L = this.s[i + 1] - this.s[i] || 1, t = (s - this.s[i]) / L;
    out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t;
    out.dx = (b[0] - a[0]) / L; out.dz = (b[1] - a[1]) / L;
    return out;
  }
  /** Punto más cercano: devuelve { s, d (lateral con signo, + = derecha) }. */
  nearest(x, z, hint = -1, win = 12, out = {}) {
    let i0 = 0, i1 = this.p.length - 2;
    if (hint >= 0) { const h = this.seg(hint); i0 = Math.max(0, h - win); i1 = Math.min(i1, h + win); }
    let best = 1e12, bs = 0, bd = 0;
    for (let i = i0; i <= i1; i++) {
      const a = this.p[i], b = this.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / L2), ex = x - a[0] - dx * t, ez = z - a[1] - dz * t, d2 = ex * ex + ez * ez;
      if (d2 < best) { best = d2; bs = this.s[i] + (this.s[i + 1] - this.s[i]) * t; bd = (dz * ex - dx * ez) < 0 ? Math.sqrt(d2) : -Math.sqrt(d2); }
    }
    out.s = bs; out.d = bd;
    return out;
  }
}
