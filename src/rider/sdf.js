// Escultura procedural: funciones de distancia → malla por "surface nets", con pesos de esqueleto.
import { clamp } from '../core/util.js';

const lar = (x, y, z) => Math.sqrt(x * x + y * y + z * z); // Math.hypot tarda varias veces más

/** Primitivas: cono redondeado, elipsoide y caja redondeada. Cada una devuelve distancia con signo. */
export const cone = (a, b, r1, r2 = r1) => { const d = b.map((v, i) => v - a[i]), L = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-9; return { lo: a.map((v, i) => Math.min(v, b[i]) - Math.max(r1, r2)), hi: a.map((v, i) => Math.max(v, b[i]) + Math.max(r1, r2)), f: (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * d[0] + py * d[1] + pz * d[2]) / L); return lar(px - d[0] * t, py - d[1] * t, pz - d[2] * t) - (r1 + (r2 - r1) * t); } }; };
export const ell = (c, r) => ({ lo: c.map((v, i) => v - r[i]), hi: c.map((v, i) => v + r[i]), f: (x, y, z) => { const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2], k0 = lar(px, py, pz), k1 = lar(px / r[0], py / r[1], pz / r[2]); return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1; } });
export const box = (c, h, r, rot = null) => {
  const m = rot ? euler(rot) : null, R = rot ? Math.hypot(...h) : 0;
  return { lo: c.map((v, i) => v - (rot ? R : h[i])), hi: c.map((v, i) => v + (rot ? R : h[i])), f: (x, y, z) => {
    let px = x - c[0], py = y - c[1], pz = z - c[2];
    if (m) { const a = m[0] * px + m[3] * py + m[6] * pz, b = m[1] * px + m[4] * py + m[7] * pz, e = m[2] * px + m[5] * py + m[8] * pz; px = a; py = b; pz = e; }
    const qx = Math.abs(px) - h[0] + r, qy = Math.abs(py) - h[1] + r, qz = Math.abs(pz) - h[2] + r;
    return lar(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  } };
};
function euler([x, y, z]) { // matriz columna mayor de R = Rz·Ry·Rx
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  return [cy * cz, cy * sz, -sy, sx * sy * cz - cx * sz, sx * sy * sz + cx * cz, sx * cy, cx * sy * cz + sx * sz, cx * sy * sz - sx * cz, cx * cy];
}

/** Une primitivas con fusión suave k; `cut` resta, `warp` desplaza la superficie. */
export function shape(prims, k = 0.03, { cut = [], cutK = 0.01, warp = null, clip = null } = {}) {
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of prims) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.lo[i]); hi[i] = Math.max(hi[i], p.hi[i]); }
  const con = (P) => (x, y, z) => { // el mismo campo contando solo con algunas piezas
    let d = P[0].f(x, y, z);
    for (let i = 1; i < P.length; i++) { const e = P[i].f(x, y, z), h = clamp(0.5 + (0.5 * (e - d)) / k); d = e + (d - e) * h - k * h * (1 - h); }
    for (const c of cut) { const e = -c.f(x, y, z), h = clamp(0.5 - (0.5 * (e - d)) / cutK); d = e + (d - e) * h + cutK * h * (1 - h); }
    if (clip) d = Math.max(d, clip(x, y, z));
    return warp ? d + warp(x, y, z) : d;
  }, f = con(prims);
  return { f, lo, hi, prims, k, con, f0: f };
}

/** Malla de un campo de distancia. Devuelve posiciones, normales e índices. */
export function nets(S, h) {
  const { f, lo, hi } = S;
  const pad = h * 2.2, n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i] + pad * 2) / h) + 1), o = lo.map((v) => v - pad + h * 0.137);
  const [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz);
  // Por bloques de 3 casillas: los que quedan lejos de la superficie no se miran punto a punto, y en los demás solo cuentan las piezas que pasan cerca.
  const B = 3, R = B * h * 0.8661, bx = Math.ceil(nx / B), by = Math.ceil(ny / B), bz = Math.ceil(nz / B), F = new Array(bx * by * bz), todas = S.f === S.f0 && S.prims.length > 3 ? S.prims : null;
  for (let c = 0, b = 0; c < bz; c++) for (let v = 0; v < by; v++) for (let u = 0; u < bx; u++, b++) {
    const X = o[0] + (u + 0.5) * B * h, Y = o[1] + (v + 0.5) * B * h, Z = o[2] + (c + 0.5) * B * h, d = f(X, Y, Z), lejos = Math.abs(d) > R * 1.7; let g = f;
    if (!lejos && todas) { let m = 1e9; const E = todas.map((p) => { const e = p.f(X, Y, Z); if (e < m) m = e; return e; }), L = todas.filter((_, i) => E[i] < m + S.k + 2.6 * (R + 1.2 * h)); if (L.length < todas.length) g = S.con(L); }
    F[b] = g; for (let k = c * B, k1 = Math.min(nz, k + B); k < k1; k++) for (let j = v * B, j1 = Math.min(ny, j + B); j < j1; j++) for (let i = u * B, i1 = Math.min(nx, i + B), q = (k * ny + j) * nx + i; i < i1; i++, q++) D[q] = lejos ? d : g(o[0] + i * h, o[1] + j * h, o[2] + k * h);
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], I = [], sx = 1, sy = nx, sz = nx * ny;
  const C = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const g = [0, 0, 0], grad = (f, x, y, z) => { const e = h * 0.35; g[0] = f(x + e, y, z) - f(x - e, y, z); g[1] = f(x, y + e, z) - f(x, y - e, z); g[2] = f(x, y, z + e) - f(x, y, z - e); const l = lar(g[0], g[1], g[2]) || 1; g[0] /= l; g[1] /= l; g[2] /= l; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = k * sz + j * sy + i; let m = 0;
    for (let c = 0; c < 8; c++) if (D[q + C[c]] < 0) m |= 1 << c;
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, c = 0;
    for (const [a, b] of E) {
      const da = D[q + C[a]], db = D[q + C[b]];
      if (da < 0 === db < 0) continue;
      const t = da / (da - db); c++;
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
    }
    const fb = F[(((k / B) | 0) * by + ((j / B) | 0)) * bx + ((i / B) | 0)]; let X = o[0] + (i + x / c) * h, Y = o[1] + (j + y / c) * h, Z = o[2] + (k + z / c) * h;
    for (let it = 0; it < 2; it++) { grad(fb, X, Y, Z); const d = clamp(fb(X, Y, Z), -h * 0.5, h * 0.5); X -= g[0] * d; Y -= g[1] * d; Z -= g[2] * d; }
    grad(fb, X, Y, Z);
    id[q] = P.length / 3; P.push(X, Y, Z); N.push(g[0], g[1], g[2]);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const q = k * sz + j * sy + i, s = D[q] < 0;
    if (s !== D[q + sx] < 0) quad(id[q], id[q - sy], id[q - sy - sz], id[q - sz], s);
    if (s !== D[q + sy] < 0) quad(id[q], id[q - sz], id[q - sx - sz], id[q - sx], s);
    if (s !== D[q + sz] < 0) quad(id[q], id[q - sx], id[q - sx - sy], id[q - sy], s);
  }
  return { P, N, I };
}

/** Una malla en crudo, sin nada del motor gráfico: índices (I, lista) y datos de los vértices por su nombre, cada uno con cuántos lleva. La monta `geometria` (gfx/geo.js). */
export function crudo(I, a) { let m = 0; for (const v of I) if (v > m) m = v; return { i: new (m < 65535 ? Uint16Array : Uint32Array)(I), a }; }
