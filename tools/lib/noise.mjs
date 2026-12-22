// Ruido y utilidades deterministas compartidas por las herramientas de generación.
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

export class Noise {
  constructor(seed) {
    const r = rng(seed);
    this.p = new Uint8Array(512);
    this.gx = new Float32Array(256);
    this.gy = new Float32Array(256);
    const idx = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = (r() * (i + 1)) | 0;
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    for (let i = 0; i < 512; i++) this.p[i] = idx[i & 255];
    for (let i = 0; i < 256; i++) {
      const a = r() * Math.PI * 2;
      this.gx[i] = Math.cos(a);
      this.gy[i] = Math.sin(a);
    }
  }
  // Ruido de gradiente 2D en [-1, 1] aprox.
  n(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const X = xi & 255, Y = yi & 255;
    const { p, gx, gy } = this;
    const a = p[p[X] + Y], b = p[p[X + 1] + Y], c = p[p[X] + Y + 1], d = p[p[X + 1] + Y + 1];
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const n00 = gx[a] * fx + gy[a] * fy;
    const n10 = gx[b] * (fx - 1) + gy[b] * fy;
    const n01 = gx[c] * fx + gy[c] * (fy - 1);
    const n11 = gx[d] * (fx - 1) + gy[d] * (fy - 1);
    const x1 = n00 + u * (n10 - n00);
    const x2 = n01 + u * (n11 - n01);
    return (x1 + v * (x2 - x1)) * 1.5;
  }
  fbm(x, y, oct = 5, lac = 2.03, gain = 0.5) {
    let s = 0, a = 1, t = 0;
    for (let i = 0; i < oct; i++) {
      s += a * this.n(x, y);
      t += a;
      a *= gain;
      const nx = x * lac * 0.8 + y * lac * 0.6 + 17.3;
      y = -x * lac * 0.6 + y * lac * 0.8 - 9.1;
      x = nx;
    }
    return s / t;
  }
  ridged(x, y, oct = 5, lac = 2.07, gain = 0.5) {
    let s = 0, a = 1, t = 0, prev = 1;
    for (let i = 0; i < oct; i++) {
      let v = 1 - Math.abs(this.n(x, y)) * 1.25;
      v = v < 0 ? 0 : v * v;
      s += a * v * prev;
      t += a;
      prev = v;
      a *= gain;
      const nx = x * lac * 0.8 + y * lac * 0.6 + 31.7;
      y = -x * lac * 0.6 + y * lac * 0.8 + 5.3;
      x = nx;
    }
    return s / t;
  }
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
