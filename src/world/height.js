// Superficie del mundo. La misma fórmula se evalúa aquí (físicas) y en la tarjeta gráfica (motor/suelo.js):
// B-spline cúbica del mapa de alturas + elementos esculpidos (saltos, half-pipe), que se dibujan aparte.
import { espera, urge, saca } from '../core/taller.js';
import { SIZE, HALF, N, CELL, mapa } from './mapa.js';
import { clamp, lerp, smooth } from '../core/util.js';

export { SIZE, HALF, N, CELL };
const baja = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('No se pudo cargar ' + u); return r.arrayBuffer(); };
const mir = (i) => { i &= 4095; return i < 2048 ? i : 4095 - i; };

/** Pasarelas de madera en voladizo: arranque, rumbo, largo, ancho y caída por metro. No son terreno: solo las nota quien está encima. */
export const PASARELAS = [{ id: 'bruja', x: -2757, z: 636, a: -Math.PI / 2, L: 20, w: 2.8, s: 0.16 }];

// Calles del pueblo: puntos por los que pasa el eje de cada una.
export const CALLES = [[[-355, 2050], [-240, 2095], [-140, 2125], [-40, 2120], [70, 2165]], [[-150, 2125], [-170, 2200], [-230, 2270]], [[-60, 2118], [-40, 2060], [10, 2010]]];
/** Curva suave por los puntos (Catmull-Rom), igual que en el generador del mundo. */
export function curva(P, step = 3) { const out = []; for (let i = 0; i + 1 < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); out.push([f(0), f(1)]); } } out.push(P[P.length - 1]); return out; }

export class HeightField {
  static async load(url) {
    const { world, ...m } = (await saca('mundo')) || (await HeightField.mundo(url)); return new HeightField(world, m);
  }
  /** Baja los datos y los pone a montar; se llama nada más abrir la página (core/arranca.js). */
  static async mundo(url) {
    const [a, b, c] = await Promise.all(['height.png', 'masks.png', 'world.json'].map((f) => baja(url + f))), world = JSON.parse(new TextDecoder().decode(c));
    return { world, ...(await new Promise((ok) => { urge(54, ok, 'mapa', mapa, a, b, world.min, world.scale); espera('mapa'); })) };
  }
  /** Un mapa como este en otro hilo: solo los datos. */
  suelto() { return { ...this }; }
  static de(d) { return Object.assign(Object.create(HeightField.prototype), d); }

  /** q y masks, como salen de `mapa`. */
  constructor(world, { q, masks }) {
    this.world = world; this.q = q; this.masks = masks; this.min = world.min; this.esc = world.scale; this._pisado();
    this.features = [];
    this.grid = new Map();
    this.decks = PASARELAS.map((d) => ({ ...d, sa: Math.sin(d.a), ca: Math.cos(d.a), y: this.base(d.x, d.z) + 0.5 }));
    (world.features || []).forEach((f) => this.addFeature(f));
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

  /** Altura de la superficie: lo que se pisa y lo que se ve. */
  at(x, z) { const y = this.base(x, z); return this.features.length ? y + this.sculpt(x, z) : y; }
  ride(x, z) { return this.at(x, z); }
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
  static shape(f, u, v) { return f.t === 'pipe' ? canal(f, Math.abs(v)) * smooth(0, 14, u) * (1 - smooth(f.len - 10, f.len, u)) : borde(f, lomo(f, u), Math.abs(v)); }
}
/** Half-pipe visto de frente: altura a tantos metros del eje. */
export function canal(f, av) {
  const w = f.W / 2, R = f.H, e = av - (w - R); if (av > w + 3.5) return R * (1 - smooth(w + 3.5, w + 9, av));
  return e > 0 ? (av < w ? R - Math.sqrt(Math.max(0, R * R - e * e)) : R) : 0;
}
/** Los demás, de lado: altura del lomo a tantos metros de la entrada. */
export function lomo(f, u) {
  if (u < f.Lr) return f.hr * Math.pow(u / f.Lr, 1.9);
  if (f.t === 'labio') return f.hr * (1 - smooth(f.Lr + 0.05, f.len, u));
  if (u < f.Lr + f.T) { const y = lerp(f.hr * 0.98, f.hk, smooth(0, 1, (u - f.Lr) / f.T)); return u < f.Lr + 0.7 ? lerp(f.hr, y, (u - f.Lr) / 0.7) : y; }
  const t = (u - f.Lr - f.T) / f.Ll; return f.hk * (1 - t) * (1 - t * t * 0.4);
}
/** …y cómo cae por los costados un lomo de altura y. */
export const borde = (f, y, av) => { const e = f.W / 2; return av > e ? y * (1 - smooth(e, e + y * 1.2 + 0.3, av)) : y; };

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
