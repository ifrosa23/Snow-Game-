// Superficie del mundo. La misma fórmula se evalúa aquí (físicas) y en la GPU (render):
// B-spline cúbica del mapa de alturas + microrrelieve + elementos esculpidos (saltos, half-pipe).
import { decodePNG } from '../core/png.js';
import { clamp, lerp, smooth, rng } from '../core/util.js';

export const SIZE = 8192, HALF = 4096, N = 2048, CELL = 4;
export const DN = 256, DTILE = 64; // microrrelieve: textura de 256² que cubre 64 m

const mir = (i) => { i &= 4095; return i < 2048 ? i : 4095 - i; };

export class HeightField {
  static async load(url, onProgress) {
    const get = async (f) => {
      const r = await fetch(url + f);
      if (!r.ok) throw new Error('No se pudo cargar ' + f);
      const b = await r.arrayBuffer();
      onProgress && onProgress(f, b.byteLength);
      return b;
    };
    const [a, b, c] = await Promise.all([get('height.png'), get('masks.png'), get('world.json')]);
    const world = JSON.parse(new TextDecoder().decode(c));
    const [hp, mp] = await Promise.all([decodePNG(a), decodePNG(b)]);
    return new HeightField(world, hp.data, mp.data);
  }

  constructor(world, planes, masks) {
    this.world = world;
    this.masks = masks;
    const M = N * N, q = new Uint16Array(M), h = (this.h = new Float32Array(M));
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
      const z = planes[k] | (planes[M + k] << 8), d = z & 1 ? -((z + 1) >> 1) : z >> 1;
      const p = i && j ? q[k - 1] + q[k - N] - q[k - N - 1] : i ? q[k - 1] : j ? q[k - N] : 0;
      q[k] = p + d;
      h[k] = world.min + q[k] * world.scale;
    }
    this._detail();
    this.features = [];
    this.grid = new Map();
    (world.features || []).forEach((f) => this.addFeature(f));
  }

  /** Microrrelieve periódico: ondas de 3 a 12 m, amplitud ~±1 (se escala según el tipo de nieve). */
  _detail() {
    const r = rng(99), d = (this.detail = new Float32Array(DN * DN));
    const waves = [];
    for (let i = 0; i < 46; i++) {
      const fx = Math.round((r() * 2 - 1) * 17), fy = Math.round((r() * 2 - 1) * 17), f = Math.hypot(fx, fy);
      if (f < 4 || f > 19) { i--; continue; }
      waves.push([fx, fy, r() * 6.283, Math.pow(4 / f, 1.15)]);
    }
    let mx = 0;
    for (let y = 0; y < DN; y++) for (let x = 0; x < DN; x++) {
      let s = 0;
      for (const w of waves) s += w[3] * Math.sin(((w[0] * x + w[1] * y) / DN) * 6.28318 + w[2]);
      d[y * DN + x] = s;
      if (Math.abs(s) > mx) mx = Math.abs(s);
    }
    for (let i = 0; i < d.length; i++) d[i] /= mx * 0.62;
  }

  /** Altura base (B-spline cúbica), sin detalle. */
  base(x, z) {
    const fx = (x + HALF) / CELL - 0.5, fz = (z + HALF) / CELL - 0.5;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = this.h;
    const u2 = u * u, u3 = u2 * u, v2 = v * v, v3 = v2 * v;
    const a0 = (1 - 3 * u + 3 * u2 - u3) / 6, a1 = (4 - 6 * u2 + 3 * u3) / 6, a2 = (1 + 3 * u + 3 * u2 - 3 * u3) / 6, a3 = u3 / 6;
    const b0 = (1 - 3 * v + 3 * v2 - v3) / 6, b1 = (4 - 6 * v2 + 3 * v3) / 6, b2 = (1 + 3 * v + 3 * v2 - 3 * v3) / 6, b3 = v3 / 6;
    let c0, c1, c2, c3, r0, r1, r2, r3;
    if (i >= 1 && i < N - 2 && j >= 1 && j < N - 2) {
      c0 = i - 1; c1 = i; c2 = i + 1; c3 = i + 2;
      r0 = (j - 1) * N; r1 = r0 + N; r2 = r1 + N; r3 = r2 + N;
    } else {
      c0 = mir(i - 1); c1 = mir(i); c2 = mir(i + 1); c3 = mir(i + 2);
      r0 = mir(j - 1) * N; r1 = mir(j) * N; r2 = mir(j + 1) * N; r3 = mir(j + 2) * N;
    }
    return b0 * (a0 * h[r0 + c0] + a1 * h[r0 + c1] + a2 * h[r0 + c2] + a3 * h[r0 + c3])
      + b1 * (a0 * h[r1 + c0] + a1 * h[r1 + c1] + a2 * h[r1 + c2] + a3 * h[r1 + c3])
      + b2 * (a0 * h[r2 + c0] + a1 * h[r2 + c1] + a2 * h[r2 + c2] + a3 * h[r2 + c3])
      + b3 * (a0 * h[r3 + c0] + a1 * h[r3 + c1] + a2 * h[r3 + c2] + a3 * h[r3 + c3]);
  }

  /** Canal de máscara interpolado (0 roca, 1 pisada, 2 árboles, 3 oclusión) en 0..1. */
  mask(x, z, c) {
    const fx = (x + HALF) / CELL - 0.5, fz = (z + HALF) / CELL - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const c0 = mir(i), c1 = mir(i + 1), r0 = mir(j) * N, r1 = mir(j + 1) * N, m = this.masks;
    return ((m[(r0 + c0) * 4 + c] * (1 - u) + m[(r0 + c1) * 4 + c] * u) * (1 - v) + (m[(r1 + c0) * 4 + c] * (1 - u) + m[(r1 + c1) * 4 + c] * u) * v) / 255;
  }

  det(x, z) {
    const s = DN / DTILE, fx = x * s, fz = z * s, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, d = this.detail, K = DN - 1;
    const c0 = i & K, c1 = (i + 1) & K, r0 = (j & K) * DN, r1 = ((j + 1) & K) * DN;
    return (d[r0 + c0] * (1 - u) + d[r0 + c1] * u) * (1 - v) + (d[r1 + c0] * (1 - u) + d[r1 + c1] * u) * v;
  }
  amp(x, z) {
    const rock = this.mask(x, z, 0), g = this.mask(x, z, 1);
    return lerp(0.17, 0.025, g) + rock * 0.75;
  }

  /** Altura completa de la superficie. */
  at(x, z) {
    let y = this.base(x, z);
    if (Math.abs(y - this.world.lake.y) > 0.35 || !this.onLake(x, z)) y += this.amp(x, z) * this.det(x, z);
    if (this.features.length) y += this.sculpt(x, z);
    return y;
  }
  /** Superficie que siente el cuerpo: igual que `at` pero con el microrrelieve absorbido por las piernas. */
  ride(x, z) {
    let y = this.base(x, z);
    if (Math.abs(y - this.world.lake.y) > 0.35 || !this.onLake(x, z)) y += 0.28 * this.amp(x, z) * this.det(x, z);
    if (this.features.length) y += this.sculpt(x, z);
    return y;
  }
  onLake(x, z) {
    const L = this.world.lake, dx = x - L.x, dz = z - L.z;
    return dx * dx + dz * dz < 400 * 400;
  }
  isIce(x, z) { return this.onLake(x, z) && Math.abs(this.base(x, z) - this.world.lake.y) < 0.25; }

  /** Normal por diferencias, con separación e (longitud del esquí/tabla). */
  normal(x, z, e, out) {
    const hx = this.at(x + e, z) - this.at(x - e, z), hz = this.at(x, z + e) - this.at(x, z - e);
    const nx = -hx, ny = 2 * e, nz = -hz, l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    out.x = nx * l; out.y = ny * l; out.z = nz * l;
    return out;
  }

  // ---------- Elementos esculpidos en nieve (se suman al terreno)
  addFeature(f) {
    f.sa = Math.sin(f.a); f.ca = Math.cos(f.a);
    if (f.t === 'mesa') {
      // Pendiente de la base bajo el salto: fija la recepción.
      const L = 40, g = (this.base(f.x, f.z) - this.base(f.x + f.sa * L, f.z + f.ca * L)) / L;
      f.hk = f.hr * 0.92; f.Ll = f.hk / Math.max(0.12, 0.62 - g) * 1.25; f.len = f.Lr + f.T + f.Ll;
    } else if (f.t === 'labio') { f.len = f.Lr + f.T + f.hr * 3.2; }
    else if (f.t === 'pipe') { f.len = f.L; }
    f.hw = (f.t === 'pipe' ? f.W / 2 + 9 : f.W / 2 + (f.hr * 1.2 + 0.6));
    f.rad = Math.hypot(f.len / 2 + 2, f.hw + 1);
    f.cx = f.x + (f.sa * f.len) / 2; f.cz = f.z + (f.ca * f.len) / 2;
    this.features.push(f);
    const G = 32;
    for (let gx = Math.floor((f.cx - f.rad) / G); gx <= Math.floor((f.cx + f.rad) / G); gx++)
      for (let gz = Math.floor((f.cz - f.rad) / G); gz <= Math.floor((f.cz + f.rad) / G); gz++) {
        const k = gx * 65536 + gz;
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(f);
      }
    return f;
  }
  /** Elemento esculpido bajo un punto, o null. */
  featureAt(x, z) {
    const l = this.grid.get(Math.floor(x / 32) * 65536 + Math.floor(z / 32));
    if (l) for (const f of l) {
      const dx = x - f.x, dz = z - f.z, u = dx * f.sa + dz * f.ca, v = dx * f.ca - dz * f.sa;
      if (u >= 0 && u <= f.len && Math.abs(v) <= f.hw) return { f, u, v };
    }
    return null;
  }
  sculpt(x, z) {
    const l = this.grid.get(Math.floor(x / 32) * 65536 + Math.floor(z / 32));
    if (!l) return 0;
    let y = 0;
    for (const f of l) {
      const dx = x - f.x, dz = z - f.z, u = dx * f.sa + dz * f.ca, v = dx * f.ca - dz * f.sa;
      if (u < 0 || u > f.len || v > f.hw || v < -f.hw) continue;
      y = Math.max(y, HeightField.shape(f, u, v));
    }
    return y;
  }
  /** Perfil del elemento: u = metros desde la entrada, v = lateral. */
  static shape(f, u, v) {
    const av = Math.abs(v);
    if (f.t === 'pipe') {
      const w = f.W / 2, R = f.H, e = av - (w - R);
      let y = 0;
      if (e > 0) y = av < w ? R - Math.sqrt(Math.max(0, R * R - e * e)) : R;
      if (av > w + 3.5) y = R * (1 - smooth(w + 3.5, w + 9, av));
      return y * smooth(0, 14, u) * (1 - smooth(f.len - 10, f.len, u));
    }
    let y;
    if (u < f.Lr) { const t = u / f.Lr; y = f.hr * Math.pow(t, 1.9); }
    else if (f.t === 'labio') y = f.hr * (1 - smooth(f.Lr + 0.05, f.len, u));
    else if (u < f.Lr + f.T) { const t = (u - f.Lr) / f.T; y = lerp(f.hr * 0.98, f.hk, smooth(0, 1, t)); if (u < f.Lr + 0.7) y = lerp(f.hr, y, (u - f.Lr) / 0.7); }
    else { const t = (u - f.Lr - f.T) / f.Ll; y = f.hk * (1 - t) * (1 - t * t * 0.4) * (1 - smooth(0.85, 1, t) * 0.0); }
    const edge = f.W / 2;
    if (av > edge) y *= 1 - smooth(edge, edge + y * 1.2 + 0.3, av);
    return y;
  }
}

/** Pendientes (dh/dx, dh/dz) en los centros de texel con la misma B-spline. */
export function slopeTexels(h) {
  const out = new Float32Array(N * N * 2);
  for (let j = 0; j < N; j++) {
    const ja = Math.max(0, j - 1) * N, jb = j * N, jc = Math.min(N - 1, j + 1) * N;
    for (let i = 0; i < N; i++) {
      const a = Math.max(0, i - 1), c = Math.min(N - 1, i + 1), k = (jb + i) * 2;
      out[k] = ((h[ja + c] - h[ja + a]) + 4 * (h[jb + c] - h[jb + a]) + (h[jc + c] - h[jc + a])) / (12 * CELL);
      out[k + 1] = ((h[jc + a] - h[ja + a]) + 4 * (h[jc + i] - h[ja + i]) + (h[jc + c] - h[ja + c])) / (12 * CELL);
    }
  }
  return out;
}
void clamp;
