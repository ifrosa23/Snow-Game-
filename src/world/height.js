// Superficie del mundo. La misma fórmula se evalúa aquí (físicas) y en la GPU (render):
// B-spline cúbica del mapa de alturas + microrrelieve + elementos esculpidos (saltos, half-pipe).
import { decodePNG } from '../core/png.js';
import { clamp, lerp, smooth, rng } from '../core/util.js';

export const SIZE = 8192, HALF = 4096, N = 2048, CELL = 4;
export const DN = 256, DTILE = 64; // microrrelieve: textura de 256² que cubre 64 m

export const CRAG = 1.5; // metros que sobresale la roca viva
/** Relieve de las paredes: metros (a) y escala (e) de los bloques grandes y de los medianos, y pendientes entre las que aparece. */
export const SAL = { a3: 10, e3: 0.0071, a2: 4.2, e2: 0.027, s0: 0.95, s1: 1.7 };
const RN = 512;

const mir = (i) => { i &= 4095; return i < 2048 ? i : 4095 - i; };

/** Pasarelas de madera en voladizo: arranque, rumbo, largo, ancho y caída por metro. No son terreno: solo las nota quien está encima. */
export const PASARELAS = [{ id: 'bruja', x: -2757, z: 636, a: -Math.PI / 2, L: 20, w: 2.8, s: 0.16 }];

// Calles del pueblo: puntos por los que pasa el eje de cada una.
export const CALLES = [[[-355, 2050], [-240, 2095], [-140, 2125], [-40, 2120], [70, 2165]], [[-150, 2125], [-170, 2200], [-230, 2270]], [[-60, 2118], [-40, 2060], [10, 2010]]];
/** Curva suave por los puntos (Catmull-Rom), igual que en el generador del mundo. */
export function curva(P, step = 3) { const out = []; for (let i = 0; i + 1 < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); out.push([f(0), f(1)]); } } out.push(P[P.length - 1]); return out; }

export class HeightField {
  static async load(url, onProgress) {
    const get = async (f) => {
      const r = await fetch(url + f);
      if (!r.ok) throw new Error('No se pudo cargar ' + f);
      const b = await r.arrayBuffer();
      onProgress && onProgress(f, b.byteLength);
      return b;
    };
    const [a, b, c, s] = await Promise.all([get('height.png'), get('masks.png'), get('world.json'), get('sierra.png')]);
    const world = JSON.parse(new TextDecoder().decode(c));
    const [hp, mp, sp] = await Promise.all([decodePNG(a), decodePNG(b), decodePNG(s)]);
    const hf = new HeightField(world, hp.data, mp.data);
    hf.sierra = sp.data; // relieve de fuera del mapa: solo se ve, no se pisa
    return hf;
  }

  constructor(world, planes, masks) {
    this.world = world;
    this.masks = masks; this._pisado();
    const M = N * N, q = (this.q = new Uint16Array(M)); this.min = world.min; this.esc = world.scale; // altura en metros = min + q · esc
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
      const z = planes[k] | (planes[M + k] << 8), d = z & 1 ? -((z + 1) >> 1) : z >> 1;
      const p = i && j ? q[k - 1] + q[k - N] - q[k - N - 1] : i ? q[k - 1] : j ? q[k - N] : 0;
      q[k] = p + d;
    }
    this._claros(); this._detail();
    this.roca = null; // altura de la textura de roca (512²), la misma que dobla la malla en las paredes; sin ella las paredes son lisas
    this.features = []; this.fijo = -1;
    this.grid = new Map();
    this.decks = PASARELAS.map((d) => ({ ...d, sa: Math.sin(d.a), ca: Math.cos(d.a), y: this.base(d.x, d.z) + 0.5 }));
    (world.features || []).forEach((f) => this.addFeature(f));
  }

  /** El bosque no es una alfombra: rodales más y menos espesos, claros, y canales que abren los aludes por donde cae la nieve. Va a la máscara, así árboles, sombra y vista lejana coinciden. */
  _claros() {
    const { masks: m, q: h, min, esc } = this, r = rng(4177), red = (n) => Float32Array.from({ length: n * n }, r), A = red(38), B = red(118), C = red(356), T = new Float32Array(N * N >> 2).fill(1), M = N >> 1;
    const ru = (R, n, i, j) => { const x = (i / M) * (n - 1.01), y = (j / M) * (n - 1.01), a = x | 0, b = y | 0; let u = x - a, v = y - b; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const k = b * n + a; return (R[k] * (1 - u) + R[k + 1] * u) * (1 - v) + (R[k + n] * (1 - u) + R[k + n + 1] * u) * v; };
    const alt = (x, z) => { const i = Math.max(1, Math.min(N - 2, ((x + HALF) / CELL) | 0)), j = Math.max(1, Math.min(N - 2, ((z + HALF) / CELL) | 0)); return Math.fround(min + h[j * N + i] * esc); }, arb = (x, z) => m[(Math.min(N - 1, Math.max(0, ((z + HALF) / CELL) | 0)) * N + Math.min(N - 1, Math.max(0, ((x + HALF) / CELL) | 0))) * 4 + 2];
    // Canales: desde lo alto del bosque, por la línea de máxima pendiente y con algo de inercia; se juntan solos en las vaguadas y abajo se abren en abanico.
    for (let n = 0, q = 0; n < 150 && q < 9000; q++) {
      let x = (r() - 0.5) * SIZE * 0.98, z = (r() - 0.5) * SIZE * 0.98; if (arb(x, z) < 90) continue; const E = 14, g = (a, b) => [(alt(a + E, b) - alt(a - E, b)) / (2 * E), (alt(a, b + E) - alt(a, b - E)) / (2 * E)]; let [gx, gz] = g(x, z), l = Math.hypot(gx, gz); if (l < 0.52) continue;
      let dx = -gx / l, dz = -gz / l; const P = [], w0 = 3.5 + r() * 7; for (let k = 0; k < 330; k++) { [gx, gz] = g(x, z); l = Math.hypot(gx, gz); if (l < 0.17 || Math.abs(x) > HALF - 30 || Math.abs(z) > HALF - 30) break; dx = dx * 0.72 - (gx / l) * 0.28; dz = dz * 0.72 - (gz / l) * 0.28; const s = 1 / Math.hypot(dx, dz); dx *= s; dz *= s; P.push([x, z]); x += dx * 4; z += dz * 4; }
      if (P.length < 45) continue; n++;
      P.forEach(([px, pz], k) => { const f = k / P.length, w = w0 * (0.45 + 1.0 * smooth(0, 0.35, f) + 0.7 * smooth(0.65, 1, f)) * (0.75 + 0.5 * Math.sin(k * 0.21 + n) * Math.sin(k * 0.077 + n * 2)), R = Math.ceil((w * 1.5) / 8) + 1, ci = ((px + HALF) / 8) | 0, cj = ((pz + HALF) / 8) | 0;
        for (let j = Math.max(0, cj - R); j <= Math.min(M - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(M - 1, ci + R); i++) { const d = Math.hypot((i + 0.5) * 8 - HALF - px, (j + 0.5) * 8 - HALF - pz), c = smooth(w * 0.75, w * 1.35 + 2, d + (C[(i * 7 + j * 13) % C.length] - 0.5) * 5); if (c < T[j * M + i]) T[j * M + i] = c; } });
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const o = ((j * 2) * N + i * 2) * 4; if (!(m[o + 2] | m[o + 6] | m[o + N * 4 + 2] | m[o + N * 4 + 6])) continue;
      const wi = Math.min(M - 1, Math.max(0, i + (ru(B, 118, j, i) - 0.5) * 26)), wj = Math.min(M - 1, Math.max(0, j + (ru(C, 118, i, j) - 0.5) * 26)), a = ru(A, 38, wi, wj), b = ru(B, 118, wi, wj), c = ru(C, 356, wj, wi), e = smooth(0.28, 0.55, a * 0.42 + b * 0.36 + c * 0.22), k = (0.52 + 0.48 * e) * (1 - 0.92 * smooth(0.665, 0.725, a * 0.28 + b * 0.46 + c * 0.26)) * T[j * M + i];
      m[o + 2] *= k; m[o + 6] *= k; m[o + N * 4 + 2] *= k; m[o + N * 4 + 6] *= k;
    }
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
    this.crag = facets(DN, [[6, 1], [13, 0.52], [27, 0.26]], 41, 0.5).H; // relieve quebrado de la roca, −1..1
  }

  /** Altura base (B-spline cúbica), sin detalle. */
  base(x, z) {
    const fx = (x + HALF) / CELL - 0.5, fz = (z + HALF) / CELL - 0.5;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = this.q;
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
    return this.min + this.esc * (b0 * (a0 * h[r0 + c0] + a1 * h[r0 + c1] + a2 * h[r0 + c2] + a3 * h[r0 + c3])
      + b1 * (a0 * h[r1 + c0] + a1 * h[r1 + c1] + a2 * h[r1 + c2] + a3 * h[r1 + c3])
      + b2 * (a0 * h[r2 + c0] + a1 * h[r2 + c1] + a2 * h[r2 + c2] + a3 * h[r2 + c3])
      + b3 * (a0 * h[r3 + c0] + a1 * h[r3 + c1] + a2 * h[r3 + c2] + a3 * h[r3 + c3]));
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
  /** Relieve de la roca: bloques facetados y fisuras. */
  cragAt(x, z) {
    const s = DN / DTILE, fx = x * s, fz = z * s, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, d = this.crag, K = DN - 1;
    const c0 = i & K, c1 = (i + 1) & K, r0 = (j & K) * DN, r1 = ((j + 1) & K) * DN;
    return (d[r0 + c0] * (1 - u) + d[r0 + c1] * u) * (1 - v) + (d[r1 + c0] * (1 - u) + d[r1 + c1] * u) * v;
  }

  _roca(u, v) {
    u *= RN; v *= RN; const i = Math.floor(u - 0.5), j = Math.floor(v - 0.5), a = u - 0.5 - i, b = v - 0.5 - j, K = RN - 1, r0 = (j & K) * RN, r1 = ((j + 1) & K) * RN, c0 = i & K, c1 = (i + 1) & K, t = this.roca;
    return ((t[r0 + c0] * (1 - a) + t[r0 + c1] * a) * (1 - b) + (t[r1 + c0] * (1 - a) + t[r1 + c1] * a) * b) / 255;
  }
  /** Metros que sobresale la piedra de una pared en un punto (lo mismo que `saliente` en la tarjeta gráfica). */
  saliente(x, y, z, wx, wy, wz) {
    y += 0.13 * x - 0.08 * z; const a = SAL.e3, b = SAL.e2, o = 31 * a, X = x * a + o, Y = y * 0.8 * a + o, Z = z * a + o; let p = 0, q = 0;
    if (wx > 0.012) { p += wx * this._roca(Z, Y); q += wx * this._roca(z * b, y * b); } else { p += wx * 0.5; q += wx * 0.5; }
    if (wy > 0.012) { p += wy * this._roca(Z, X); q += wy * this._roca(x * b, z * b); } else { p += wy * 0.5; q += wy * 0.5; }
    if (wz > 0.012) { p += wz * this._roca(X, Y); q += wz * this._roca(x * b, y * b); } else { p += wz * 0.5; q += wz * 0.5; }
    return (p - 0.5) * SAL.a3 + (q - 0.5) * SAL.a2;
  }
  /** Cuánto es pared (0..1) un sitio con esa parte de roca; deja su pendiente en this.gx y this.gz. */
  muro(x, z, roca) {
    if (!this.roca || roca <= 0.25) return 0;
    const fx = (x + HALF) / CELL - 0.5, fz = (z + HALF) / CELL - 0.5, i = Math.floor(fx), j = Math.floor(fz); if (i < 1 || j < 1 || i > N - 4 || j > N - 4) return 0;
    const u = fx - i, v = fz - j, h = this.q, e = this.esc / (2 * CELL), k = j * N + i, a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, d = u * v, q = k + N;
    const gx = (this.gx = (a * (h[k + 1] - h[k - 1]) + b * (h[k + 2] - h[k]) + c * (h[q + 1] - h[q - 1]) + d * (h[q + 2] - h[q])) * e), gz = (this.gz = (a * (h[q] - h[k - N]) + b * (h[q + 1] - h[k - N + 1]) + c * (h[q + N] - h[k]) + d * (h[q + N + 1] - h[k + 1])) * e);
    return smooth(SAL.s0, SAL.s1, Math.hypot(gx, gz)) * smooth(0.25, 0.70, roca);
  }
  /** Altura de una pared con sus bloques: lo más alto de lo que sobresale justo sobre (x, z). y = pared lisa. */
  _bloques(x, y, z, st) {
    const l = 1 / Math.hypot(this.gx, 1, this.gz), nx = -this.gx * l, ny = l, nz = -this.gz * l; let a = Math.abs(nx) ** 5, b = ny ** 5, c = Math.abs(nz) ** 5; const s = 1 / (a + b + c); a *= s; b *= s; c *= s;
    const M = (SAL.a3 + SAL.a2) * 0.42 * st, f = (t) => t - st * this.saliente(x - nx * t, y + t / ny - ny * t, z - nz * t, a, b, c); // t = separación de la pared lisa, en su perpendicular
    let hi = M, lo = M; for (let n = 0; n < 12; n++) { lo = M - (2 * M * (n + 1)) / 12; if (f(lo) <= 0) break; hi = lo; } for (let n = 0; n < 5; n++) { const m = (lo + hi) / 2; if (f(m) <= 0) lo = m; else hi = m; } return y + (lo + hi) / 2 / ny;
  }

  /** Altura completa de la superficie. */
  at(x, z) {
    let y = this.base(x, z);
    if (Math.abs(y - this.world.lake.y) > 0.35 || !this.onLake(x, z)) {
      const r = this.mask(x, z, 0), g = this.mask(x, z, 1), st = this.muro(x, z, r); if (st > 0) y = this._bloques(x, y, z, st);
      y += (lerp(0.17, 0.025, g) + r * 0.2) * this.det(x, z);
      if (r > 0.02 && st < 1) y += r * CRAG * this.cragAt(x, z) * (1 - st);
    }
    if (this.features.length) y += this.sculpt(x, z);
    return y;
  }
  /** Cuánto microrrelieve notan las piernas en un sitio (sobre el hielo del lago, nada). */
  relieve(x, y, z) { return Math.abs(y - this.world.lake.y) > 0.6 || !this.onLake(x, z) ? 0.28 * this.amp(x, z) : 0; }
  /** Superficie que siente el cuerpo: igual que `at` pero con el microrrelieve absorbido por las piernas. Con `fijo` ≥ 0 ese microrrelieve ya se sabe: quien desliza pregunta varias veces seguidas por el mismo metro. */
  ride(x, z) {
    let y = this.base(x, z);
    if (this.fijo >= 0) y += this.fijo * this.det(x, z);
    else if (Math.abs(y - this.world.lake.y) > 0.35 || !this.onLake(x, z)) y += 0.28 * this.amp(x, z) * this.det(x, z);
    if (this.features.length) y += this.sculpt(x, z);
    return y;
  }
  /** Dónde anda la gente a diario: calles, plaza y estaciones de los remontes. Va a la máscara de pisada, así la nieve es lisa y dura para la vista y para la física. */
  _pisado() {
    const Z = (this.zonas = [[-117, 2112, 28], [-157, 2110, 8]]); this.ejes = CALLES.map((c) => curva(c));
    for (const l of this.world.lifts || []) for (const [a, b] of [[l.from, l.to], [l.to, l.from]]) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; Z.push([a[0] - ((b[0] - a[0]) / d) * 7, a[1] - ((b[1] - a[1]) / d) * 7, 15]); }
    const m = this.masks; this._cerca((q, k) => { m[q * 4 + 1] = Math.max(m[q * 4 + 1], 238 * k); });
  }
  /** Recorre las celdas pisadas: f(celda, cuánto, metros al eje de la calle o null). */
  _cerca(f) {
    const caja = (x0, z0, x1, z1, R, g) => { const c = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / CELL))); for (let j = c(z0 - R); j <= c(z1 + R); j++) for (let i = c(x0 - R); i <= c(x1 + R); i++) g((i + 0.5) * CELL - HALF, (j + 0.5) * CELL - HALF, j * N + i); };
    for (const [x, z, r] of this.zonas) caja(x, z, x, z, r + 5, (u, v, q) => { const k = smooth(r + 4.5, r - 1.5, Math.hypot(u - x, v - z)); if (k > 0) f(q, k, null); });
    const D = new Map(); for (const P of this.ejes) for (let n = 0; n + 1 < P.length; n++) { const [ax, az] = P[n], bx = P[n + 1][0] - ax, bz = P[n + 1][1] - az, L = bx * bx + bz * bz || 1; caja(Math.min(ax, ax + bx), Math.min(az, az + bz), Math.max(ax, ax + bx), Math.max(az, az + bz), 13, (u, v, q) => { const t = clamp(((u - ax) * bx + (v - az) * bz) / L), ex = u - ax - bx * t, ez = v - az - bz * t, d = Math.hypot(ex, ez); if (d < Math.abs(D.get(q) ?? 13)) D.set(q, bz * ex - bx * ez < 0 ? d : -d); }); }
    for (const [q, d] of D) f(q, smooth(7.5, 3.6, Math.abs(d)), d);
  }
  /** ¿Anda gente por aquí? */
  hayGente(x, z, R) { return this.zonas.some((c) => Math.hypot(x - c[0], z - c[1]) < R + c[2] + 4) || this.ejes.some((P) => P.some((c) => Math.hypot(x - c[0], z - c[1]) < R + 8)); }
  /** Mapa de pisada: distancia lateral (m, con signo) al eje de la pista o calle más cercana y cuánto la pisa la gente (más 2 si es calle). */
  pisteMap() {
    const out = new Float32Array(N * N * 2), best = new Float32Array(N * N).fill(1e9); for (let q = 0; q < N * N; q++) out[q * 2] = 900;
    const pk = this.world.park, kx = (pk.to[0] - pk.from[0]) / 12, kz = (pk.to[1] - pk.from[1]) / 12; // el snowpark también lo pisa la máquina
    for (const p of [...this.world.pistes, { w: pk.width + 20, pts: [[pk.from[0] - kx, pk.from[1] - kz], [pk.to[0] + kx, pk.to[1] + kz]] }]) {
      const P = p.pts, R = Math.ceil((p.w / 2 + 14) / CELL);
      for (let k = 0; k + 1 < P.length; k++) {
        const [ax, az] = P[k], bx = P[k + 1][0] - ax, bz = P[k + 1][1] - az, L = Math.hypot(bx, bz) || 1;
        const i0 = Math.floor((Math.min(ax, ax + bx) + HALF) / CELL) - R, i1 = Math.floor((Math.max(ax, ax + bx) + HALF) / CELL) + R, j0 = Math.floor((Math.min(az, az + bz) + HALF) / CELL) - R, j1 = Math.floor((Math.max(az, az + bz) + HALF) / CELL) + R;
        for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) {
          const x = (i + 0.5) * CELL - HALF - ax, z = (j + 0.5) * CELL - HALF - az, t = clamp((x * bx + z * bz) / (L * L)), ex = x - bx * t, ez = z - bz * t, d = Math.hypot(ex, ez), q = j * N + i;
          if (d < best[q]) { best[q] = d; out[q * 2] = (bz * x - bx * z < 0 ? 1 : -1) * d; }
        }
      }
    }
    this._cerca((q, k, d) => { if (d !== null) { out[q * 2] = d; out[q * 2 + 1] = 2 + Math.max(k, out[q * 2 + 1] % 2); } else out[q * 2 + 1] = Math.max(out[q * 2 + 1], k); });
    return out;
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
      f.hk = f.hr * 0.92; f.Ll = f.hk / Math.max(0.12, 0.52 - g) * 1.25; f.len = f.Lr + f.T + f.Ll;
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
  /** Altura del tablero de una pasarela sobre un punto (muy abajo si no hay ninguna). */
  deck(x, z) {
    for (const d of this.decks) { const dx = x - d.x, dz = z - d.z, u = dx * d.sa + dz * d.ca; if (u >= 0 && u <= d.L && Math.abs(dx * d.ca - dz * d.sa) <= d.w / 2) { this.onDeck = d; return d.y - d.s * u; } }
    return -1e9;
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

/** Campo periódico de roca tallada: celdas de Voronoi con una cara inclinada cada una, en varias escalas. */
export function facets(N, octaves, seed, warp = 0.35) {
  const r = rng(seed), H = new Float32Array(N * N), C = new Float32Array(N * N).fill(1), T = new Float32Array(N * N);
  const ph = Array.from({ length: 6 }, () => r() * 6.283);
  for (const [G, amp] of octaves) {
    const M = G * G, px = new Float32Array(M), py = new Float32Array(M), sx = new Float32Array(M), sy = new Float32Array(M), o = new Float32Array(M);
    for (let i = 0; i < M; i++) { px[i] = 0.1 + 0.8 * r(); py[i] = 0.1 + 0.8 * r(); sx[i] = (r() - 0.5) * 1.5; sy[i] = (r() - 0.5) * 1.5; o[i] = r() - 0.5; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x / N) * 6.28318, v = (y / N) * 6.28318, i = y * N + x;
      const wx = (Math.sin(v * 3 + ph[0] + Math.sin(u * 2 + ph[1])) + 0.5 * Math.sin(v * 7 + u * 5 + ph[2])) * warp, wy = (Math.sin(u * 3 + ph[3] + Math.sin(v * 2 + ph[4])) + 0.5 * Math.sin(u * 7 - v * 5 + ph[5])) * warp;
      const gx = (x / N) * G + wx, gy = (y / N) * G + wy, cx = Math.floor(gx), cy = Math.floor(gy);
      let f1 = 9, f2 = 9, id = 0, ex = 0, ey = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const k = ((((cy + b) % G) + G) % G) * G + ((((cx + a) % G) + G) % G), dx = gx - cx - a - px[k], dy = gy - cy - b - py[k], d = Math.max(Math.abs(dx + dy * 0.35), Math.abs(dy * 1.25 - dx * 0.2));
        if (d < f1) { f2 = f1; f1 = d; id = k; ex = dx; ey = dy; } else if (d < f2) f2 = d;
      }
      const e = f2 - f1, cr = Math.min(1, e * 6.5);
      H[i] += amp * (o[id] * 1.15 + ex * sx[id] + ey * sy[id] - (1 - cr) * 0.34); C[i] *= 1 - (1 - cr) * (0.35 + 0.5 * amp); T[i] += amp * o[id];
    }
  }
  let m = 0, a = 0; for (const h of H) a += h; a /= H.length; for (let i = 0; i < H.length; i++) { H[i] -= a; m = Math.max(m, Math.abs(H[i])); }
  for (let i = 0; i < H.length; i++) H[i] /= m;
  return { H, C, T };
}

/** Pendientes (dh/dx, dh/dz) en los centros de texel con la misma B-spline. */
export function slopeTexels({ q: h, esc }) {
  const out = new Float32Array(N * N * 2), e = esc / (12 * CELL);
  for (let j = 0; j < N; j++) {
    const ja = Math.max(0, j - 1) * N, jb = j * N, jc = Math.min(N - 1, j + 1) * N;
    for (let i = 0; i < N; i++) {
      const a = Math.max(0, i - 1), c = Math.min(N - 1, i + 1), k = (jb + i) * 2;
      out[k] = ((h[ja + c] - h[ja + a]) + 4 * (h[jb + c] - h[jb + a]) + (h[jc + c] - h[jc + a])) * e;
      out[k + 1] = ((h[jc + a] - h[ja + a]) + 4 * (h[jc + i] - h[ja + i]) + (h[jc + c] - h[ja + c])) * e;
    }
  }
  return out;
}
void clamp;
