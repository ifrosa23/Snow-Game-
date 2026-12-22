// Cuerpo del personaje: cada prenda es un volumen esculpido que se malla y se ata al esqueleto.
import { THREE } from '../gfx/shared.js';
import { clamp } from '../core/util.js';
import { cone, ell, box, shape, nets } from './sdf.js';

// Huesos: 0 pelvis, 1 abdomen, 2 pecho, 3 cabeza, 4-6 brazo izq., 7-9 brazo der., 10-12 pierna izq., 13-15 pierna der.
export const BONES = 16;
export const J = [
  [0, 0.95, 0], [0, 1.06, 0], [0, 1.22, 0], [0, 1.5, 0.005],
  [0.19, 1.42, 0], [0.42, 1.24, 0], [0.62, 1.05, 0.06], [-0.19, 1.42, 0], [-0.42, 1.24, 0], [-0.62, 1.05, 0.06],
  [0.1, 0.9, 0], [0.13, 0.5, 0.03], [0.15, 0.09, 0], [-0.1, 0.9, 0], [-0.13, 0.5, 0.03], [-0.15, 0.09, 0],
];
const mx = (p) => [-p[0], p[1], p[2]];
/** Goma o vuelta ceñida a un elipsoide, mallada por perfil: así el borde sale limpio y no con los dientes de la rejilla. */
const RP = [[-1, -2.2, 0, -1], [-1, 0.1, 0.35, -0.9], [-0.86, 0.8, 0.9, -0.4], [-0.45, 1, 1, 0], [0.45, 1, 1, 0], [0.86, 0.8, 0.9, 0.4], [1, 0.1, 0.35, 0.9], [1, -2.2, 0, 1]];
const ring = (c, on, y, h, { a0 = 0, a1 = Math.PI * 2, n = 56, t = 0.0045, rib = 0, ribs = 0 } = {}) => (res) => { // on: volumen que ciñe
  const P = [], N = [], I = [], m = RP.length; if (res > 0.03) n = 20;
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, s = Math.sin(a), k = Math.cos(a);
    for (const [v, o, w, ny] of RP) {
      const Y = y + v * h; let r0 = 0.24;
      for (let q = 0; q < 40; q++) { const d = on.f(c[0] + s * r0, Y, c[2] + k * r0); if (d < 4e-4) break; r0 -= d * 0.85; }
      const X = c[0] + s * r0, Z = c[2] + k * r0, e = 0.004, gx = on.f(X + e, Y, Z) - on.f(X - e, Y, Z), gy = on.f(X, Y + e, Z) - on.f(X, Y - e, Z), gz = on.f(X, Y, Z + e) - on.f(X, Y, Z - e), l = Math.hypot(gx, gz) || 1, nx = gx / l, nz = gz / l;
      const d = o * t + (o > 0 ? rib * Math.abs(Math.sin(a * ribs * 0.5)) : 0), my = ny + clamp(gy / l, -0.6, 0.6) * w, g = Math.hypot(nx * w, my, nz * w) || 1;
      P.push(X + nx * d, Y, Z + nz * d); N.push((nx * w) / g, my / g, (nz * w) / g);
    }
    if (i) for (let j = 0; j + 1 < m; j++) { const p = (i - 1) * m + j, u = p + m; I.push(p, u, p + 1, p + 1, u, u + 1); }
  }
  return { P, N, I };
};
/** Aro: el borde vuelto de los guanteletes. d = eje (unitario). */
const torus = (c, d, R, r) => ({ lo: c.map((v) => v - R - r), hi: c.map((v) => v + R + r), f: (x, y, z) => { const a = x - c[0], b = y - c[1], e = z - c[2], s = a * d[0] + b * d[1] + e * d[2]; return Math.hypot(Math.sqrt(Math.max(0, a * a + b * b + e * e - s * s)) - R, s) - r; } });
/** Cinta ceñida a un elipsoide, como volumen (solo para la oclusión). */
const band = (c, r, y, h) => { const e = ell(c, r); return { lo: [e.lo[0], y - h, e.lo[2]], hi: [e.hi[0], y + h, e.hi[2]], f: (x, yy, z) => Math.max(e.f(x, yy, z), Math.abs(yy - y) - h) }; };
const both = (fn) => [...fn(1, (p) => p), ...fn(-1, mx)];
// Segmentos para repartir pesos
const SEG = [
  [[0, 0.88, 0], [0, 0.98, 0]], [[0, 1.06, 0], [0, 1.16, 0]], [[-0.1, 1.33, 0], [0.1, 1.33, 0]], [[0, 1.54, 0], [0, 1.72, 0]],
  [J[4], J[5]], [J[5], J[6]], [J[6], [0.68, 0.99, 0.08]], [J[7], J[8]], [J[8], J[9]], [J[9], [-0.68, 0.99, 0.08]],
  [J[10], J[11]], [J[11], J[12]], [J[12], [0.15, 0.06, 0.12]], [J[13], J[14]], [J[14], J[15]], [J[15], [-0.15, 0.06, 0.12]],
];
const segD = (p, [a, b]) => { const d = b.map((v, i) => v - a[i]), q = p.map((v, i) => v - a[i]), t = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)); return Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t); };

/** Zonas de color: chaqueta, pantalón, botas, guantes, casco, montura, lente, piel, mochila, braga, capucha, disfraz A/B/C, suela. */
export const ZONE = { jacket: 0, pants: 1, boots: 2, gloves: 3, helmet: 4, frame: 5, lens: 6, skin: 7, pack: 8, buff: 9, accent: 10, A: 11, B: 12, C: 13 };

const st = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rdg = (t) => Math.abs(Math.sin(t)) - 0.64, win = (v, c, w) => { const t = (v - c) / w; return t > 3 || t < -3 ? 0 : Math.exp(-t * t); };
/** Pliegues de la chaqueta: anillos en codos y puños, tirones desde la axila y vuelo en el bajo. */
function jacketFolds(x, y, z) {
  const ax = Math.abs(x), s = x < 0 ? -1 : 1, an = Math.atan2(x, z); let h = 0;
  if (ax > 0.17) {
    const u = ax - 0.19, v = 1.42 - y, t = u * 0.75 + v * 0.66, az = Math.atan2(z, u * 0.66 - v * 0.75), k = st(0.18, 0.25, ax);
    h += k * (0.0075 * win(t, 0.285, 0.075) * rdg(t * 56 + 0.9 * Math.sin(az * 2 + s)) + 0.0062 * win(t, 0.415, 0.04) * rdg(t * 74 + Math.sin(az * 2 - s)) + 0.0036 * (1 - st(0.43, 0.46, t)) * rdg(t * 25 + Math.sin(az * 2 + 1 + s) * 1.2));
  }
  const k = 1 - st(0.16, 0.24, ax);
  if (k > 0) {
    const r = Math.hypot(ax - 0.18, y - 1.33), th = Math.atan2(y - 1.33, 0.19 - ax);
    h += k * (0.0055 * win(r, 0.085, 0.05) * rdg(th * 5.2 + s) + 0.0062 * win(y, 0.99, 0.055) * rdg(y * 50 + Math.sin(an * 3 + 0.6) * 0.9 + Math.sin(an * 2 + 1) * 0.7) + 0.0055 * win(y, 0.86, 0.075) * Math.sin(an * 7 + Math.sin(y * 9) * 2) + 0.0026 * Math.sin(an * 4 + y * 17 + Math.sin(y * 11)));
  }
  return -h;
}
/** Visera: placa de planta elíptica con caída k y algo de bombeo a lo ancho. */
const brim = (c, r, k) => ({ lo: [c[0] - r[0], c[1] - 0.05, c[2] - r[2]], hi: [c[0] + r[0], c[1] + 0.04, c[2] + r[2]], f: (x, y, z) => {
  const X = x - c[0], Z = z - c[2], a = X / r[0], b = Z / r[2], k0 = Math.hypot(a, b), k1 = Math.hypot(a / r[0], b / r[2]) || 1e-6, d = (k0 * (k0 - 1)) / k1 + 0.004, e = Math.abs(y - c[1] + Z * k + X * X * 2.2) - r[1] + 0.004;
  return Math.hypot(Math.max(d, 0), Math.max(e, 0)) + Math.min(Math.max(d, e), 0) - 0.004;
} });
/** Casco: calota, nuca, orejeras y visera; rejillas y borde de goma. */
const HELMET = () => shape([ell([0, 1.699, -0.01], [0.117, 0.114, 0.137]), ell([0, 1.652, -0.064], [0.097, 0.078, 0.084]), ...both((s, m) => [ell(m([0.094, 1.63, -0.012]), [0.028, 0.06, 0.054])]), brim([0, 1.756, 0.092], [0.084, 0.0052, 0.066], 0.30)], 0.018, { warp: casco, cut: [ell([0, 1.6, 0.1], [0.094, 0.125, 0.086]), box([0, 1.53, 0.03], [0.2, 0.062, 0.24], 0.02), ...both((s, m) => [ell(m([0.034, 1.812, 0.018]), [0.0105, 0.03, 0.036]), ell(m([0.038, 1.81, -0.055]), [0.0105, 0.03, 0.03]), ell(m([0.079, 1.782, -0.02]), [0.02, 0.012, 0.036]), ell(m([0.05, 1.755, -0.13]), [0.012, 0.03, 0.026])])], cutK: 0.006 });
/** Relieve del casco: nervio central y calota superior montada sobre la inferior. */
const casco = (x, y, z) => -0.0042 * (1 - st(0.030, 0.037, Math.abs(x))) * st(1.70, 1.74, y) - 0.0032 * st(-0.003, 0.003, y - 1.650 + z * 0.10);
/** Pliegues del pantalón: acordeón sobre la bota, corvas y tirones desde la entrepierna. */
function pantsFolds(x, y, z) {
  const ax = Math.abs(x), s = x < 0 ? -1 : 1, xc = 0.095 + (0.9 - y) * 0.075, zc = y > 0.5 ? (0.9 - y) * 0.075 : 0.006 + (y - 0.2) * 0.08, az = Math.atan2(z - zc, ax - xc);
  let h = 0.0085 * win(y, 0.24, 0.062) * rdg(y * 58 + Math.sin(az * 2 + s) * 0.95) + 0.0065 * win(y, 0.5, 0.08) * rdg(y * 47 + Math.sin(az * 2 - s) * 0.9) * (0.45 + 0.55 * st(0.03, -0.05, z - zc)) + 0.0038 * Math.sin(az * 4 + y * 9 + s);
  const r = Math.hypot(ax, y - 0.83); h += 0.0055 * win(r, 0.12, 0.05) * rdg(Math.atan2(y - 0.83, ax) * 6);
  return -h;
}
const GA = [0.545, 1.1185, 0.0365], GD = [0.708, -0.673, 0.2125]; // boca del guantelete y su eje
const GROUPS = () => [
  { zone: 0, soft: 0.036, bones: [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 13], s: shape([
    ell([0, 1.305, -0.006], [0.208, 0.195, 0.15]), ell([0, 1.1, 0], [0.194, 0.18, 0.149]), ell([0, 0.965, 0], [0.207, 0.125, 0.163]), cone([0, 0.93, 0], [0, 0.85, 0], 0.17, 0.187),
    ...both((s, m) => [ell(m([0.186, 1.4, 0]), [0.093, 0.085, 0.09]), cone(m([0.19, 1.41, 0]), m([0.42, 1.24, 0]), 0.083, 0.07), cone(m([0.42, 1.24, 0]), m([0.545, 1.1185, 0.0365]), 0.071, 0.058), ell(m([0.42, 1.235, -0.006]), [0.072, 0.072, 0.074])]),
    cone([0, 1.43, -0.002], [0, 1.512, 0.006], 0.092, 0.084),
  ], 0.05, { warp: jacketFolds, clip: (x, y) => 0.815 - y }) },
  { zone: 1, soft: 0.034, bones: [0, 10, 11, 13, 14], s: shape([
    ell([0, 0.92, -0.006], [0.168, 0.105, 0.134]),
    ...both((s, m) => [cone(m([0.096, 0.9, 0]), m([0.13, 0.5, 0.03]), 0.108, 0.089), cone(m([0.13, 0.5, 0.03]), m([0.147, 0.27, 0.01]), 0.088, 0.09), cone(m([0.147, 0.27, 0.01]), m([0.15, 0.2, 0.008]), 0.09, 0.099), ell(m([0.13, 0.5, 0.04]), [0.09, 0.095, 0.086])]),
  ], 0.035, { warp: pantsFolds, clip: (x, y) => 0.158 - y }) },
  { zone: 2, soft: 0.02, fine: true, bones: [11, 12, 14, 15], s: shape(both((s, m) => [box(m([0.15, 0.13, -0.013]), [0.056, 0.095, 0.063], 0.04), box(m([0.15, 0.07, 0.03]), [0.052, 0.044, 0.136], 0.036), ell(m([0.15, 0.068, 0.118]), [0.05, 0.04, 0.055])]), 0.03) },
  { zone: 14, soft: 0.02, fine: true, bones: [12, 15], s: shape(both((s, m) => [box(m([0.15, 0.020, 0.027]), [0.0535, 0.018, 0.143], 0.010)]), 0.01, { warp: (x, y, z) => (y < 0.014 ? 0.006 * (Math.sin(z * 190) > 0 ? 1 : 0) : 0) }) },
  { zone: 3, soft: 0.022, bones: [5, 6, 8, 9], s: shape(both((s, m) => [cone(m(GA), m([0.594, 1.072, 0.051]), 0.0705, 0.049), torus(m(GA), m(GD), 0.067, 0.0062), ell(m([0.645, 1.026, 0.066]), [0.047, 0.053, 0.05]), ell(m([0.664, 0.988, 0.094]), [0.039, 0.035, 0.046]), cone(m([0.62, 1.035, 0.1]), m([0.644, 0.995, 0.122]), 0.019, 0.016)]), 0.014, { clip: (x, y, z) => -0.0062 - ((Math.abs(x) - GA[0]) * GD[0] + (y - GA[1]) * GD[1] + (z - GA[2]) * GD[2]) }) },
  { zone: 7, soft: 0.02, bones: [3], s: shape([ell([0, 1.645, 0.012], [0.083, 0.112, 0.096]), ell([0, 1.585, 0.05], [0.05, 0.045, 0.05]), ell([0, 1.632, 0.112], [0.013, 0.021, 0.016])], 0.025) },
  { zone: 9, soft: 0.03, bones: [2, 3], s: shape([cone([0, 1.47, 0], [0, 1.55, 0.01], 0.079, 0.074), ell([0, 1.557, 0.036], [0.071, 0.034, 0.066]), ell([0, 1.583, 0.045], [0.074, 0.034, 0.069])], 0.03, { warp: (x, y, z) => 0.0045 * rdg(y * 105 + Math.sin(Math.atan2(x, z) * 3) * 0.8) }) },
  { zone: 4, soft: 0.02, fine: 0.7, bones: [3], s: HELMET() },
  { zone: 5, soft: 0.02, bones: [3], s: shape([band([0, 1.697, -0.01], [0.1225, 0.1195, 0.1425], 1.676, 0.0165)], 0.012), mesh: ring([0, 1.697, -0.012], HELMET(), 1.676, 0.0165, { a0: 0.68, a1: Math.PI * 2 - 0.68, t: 0.004 }) },
  { zone: 5, soft: 0.02, fine: true, bones: [3], s: shape([box([0, 1.676, -0.154], [0.017, 0.0205, 0.0075], 0.005)], 0.01) },
  { zone: 6, soft: 0.02, fine: 0.8, bones: [3], s: shape([ell([0, 1.665, 0.066], [0.092, 0.048, 0.064]), ell([0, 1.665, 0.076], [0.08, 0.04, 0.0615])], 0.012) }, // gafas: el sombreador separa lente y marco
  { zone: 8, soft: 0.02, fine: true, bones: [2], s: shape([box([0, 1.27, -0.178], [0.122, 0.185, 0.064], 0.05), box([0, 1.2, -0.238], [0.09, 0.095, 0.032], 0.028), box([0, 1.435, -0.178], [0.112, 0.036, 0.07], 0.034), ...both((s, m) => [box(m([0.127, 1.2, -0.17]), [0.022, 0.08, 0.04], 0.02)])], 0.012) },
  { zone: 10, soft: 0.02, bones: [2, 3], s: shape([ell([0, 1.468, -0.098], [0.128, 0.072, 0.074]), ell([0, 1.425, -0.092], [0.105, 0.075, 0.06])], 0.03, { cut: [ell([0, 1.535, -0.075], [0.092, 0.06, 0.062])], cutK: 0.02, warp: (x, y, z) => 0.004 * rdg(Math.atan2(x, z + 0.05) * 7 + y * 30) }) },
];

/** Semiespacio que se resta: quita lo que queda por encima de y = a + b·z. */
const above = (a, b) => ({ f: (x, y, z) => (a + b * z - y) / Math.hypot(1, b) });
/** Disfraces y prendas sueltas: se dibujan además del cuerpo. */
const COSTUMES = {
  // Bota de esquí: casco rígido, caña, ganchos y suela normalizada. Sustituye a la bota blanda al esquiar.
  botas: () => [
    { zone: 16, fine: 0.8, bones: [12, 15], s: shape(both((s, m) => [box(m([0.15, 0.064, 0.028]), [0.0505, 0.05, 0.139], 0.036), cone(m([0.15, 0.085, -0.02]), m([0.15, 0.165, 0.0]), 0.059, 0.06)]), 0.03, { cut: [above(0.138, -0.44)], cutK: 0.02 }) },
    { zone: 17, fine: 0.8, soft: 0.022, bones: [11, 12, 14, 15], s: shape(both((s, m) => [cone(m([0.15, 0.15, -0.012]), m([0.149, 0.24, 0.006]), 0.0645, 0.064)]), 0.02, { clip: (x, y, z) => Math.max(0.112 - y + z * 0.25, y - 0.235) }) },
    { zone: 18, fine: 0.6, bones: [12, 15], s: shape(both((s, m) => [[0.112, 0.052], [0.088, 0.098]].flatMap(([y, z]) => [box(m([0.153, y + 0.006, z]), [0.047, 0.0075, 0.011], 0.006, [0.41, 0, 0]), box(m([0.2, y - 0.018, z - 0.004]), [0.0085, 0.017, 0.013], 0.006)])), 0.008) },
    { zone: 19, fine: 0.8, bones: [12, 15], s: shape(both((s, m) => [box(m([0.15, 0.013, 0.137]), [0.036, 0.012, 0.047], 0.008), box(m([0.15, 0.013, -0.077]), [0.036, 0.012, 0.042], 0.008)]), 0.006) },
  ],
  gorro: () => [
    { zone: 11, fine: true, bones: [3], s: shape([ell([0, 1.715, -0.012], [0.117, 0.108, 0.135])], 0.02, { clip: (x, y, z) => 1.672 + z * 0.12 - y, warp: (x, y, z) => 0.0035 * rdg(Math.atan2(x, z + 0.012) * 17) }) },
    { zone: 12, fine: true, bones: [3], s: shape([band([0, 1.715, -0.012], [0.124, 0.114, 0.142], 1.714, 0.021)], 0.01), mesh: ring([0, 1.715, -0.012], ell([0, 1.715, -0.012], [0.119, 0.112, 0.137]), 1.714, 0.0215, { n: 126, t: 0.0075, rib: 0.003, ribs: 42 }) },
    { zone: 12, fine: true, bones: [3], s: shape([ell([0, 1.858, -0.022], [0.047, 0.045, 0.047])], 0.01, { warp: (x, y, z) => 0.009 * Math.sin(x * 210) * Math.sin(y * 190 + 1) * Math.sin(z * 205) }) },
  ],
  coleta: () => [{ zone: 13, fine: true, soft: 0.05, bones: [3, 2], s: shape([ell([0, 1.605, -0.105], [0.07, 0.05, 0.05]), cone([0, 1.6, -0.125], [0.012, 1.5, -0.205], 0.036, 0.04), cone([0.012, 1.5, -0.205], [-0.006, 1.3, -0.262], 0.04, 0.012)], 0.03, { warp: (x, y, z) => 0.004 * Math.sin(Math.atan2(x, z + 0.19) * 9 + y * 24) }) }],
  melena: () => [{ zone: 13, fine: true, soft: 0.06, bones: [3, 2], s: shape([ell([0, 1.6, -0.075], [0.112, 0.075, 0.075]), ...both((s, m) => [cone(m([0.085, 1.61, -0.03]), m([0.105, 1.42, -0.06]), 0.036, 0.02), cone(m([0.05, 1.58, -0.12]), m([0.055, 1.36, -0.165]), 0.045, 0.018)])], 0.035, { warp: (x, y, z) => 0.005 * Math.sin(x * 95 + y * 22 + z * 60) }) }],
  cresta: () => [{ zone: 13, fine: true, bones: [3], s: shape([0, 1, 2, 3, 4, 5, 6].map((i) => { const a = -0.75 + i * 0.42; return cone([0, 1.697 + Math.cos(a) * 0.105, -0.01 - Math.sin(a) * 0.128], [0, 1.697 + Math.cos(a) * 0.205, -0.01 - Math.sin(a) * 0.225 - 0.02], 0.022, 0.006); }), 0.014) }],
  vikingo: () => [{ zone: 13, fine: true, bones: [3], s: shape(both((s, m) => [cone(m([0.105, 1.745, 0]), m([0.185, 1.775, 0.01]), 0.034, 0.029), cone(m([0.185, 1.775, 0.01]), m([0.235, 1.86, 0.03]), 0.029, 0.018), cone(m([0.235, 1.86, 0.03]), m([0.225, 1.945, 0.05]), 0.018, 0.004)]), 0.012) }],
  astas: () => [{ zone: 13, fine: true, bones: [3], s: shape(both((s, m) => [cone(m([0.06, 1.79, 0]), m([0.12, 1.94, -0.02]), 0.015, 0.013), cone(m([0.12, 1.94, -0.02]), m([0.2, 2.06, 0.0]), 0.013, 0.008), cone(m([0.1, 1.89, -0.013]), m([0.17, 1.91, 0.05]), 0.012, 0.007), cone(m([0.135, 1.965, -0.015]), m([0.12, 2.07, 0.03]), 0.011, 0.006), cone(m([0.165, 2.01, -0.01]), m([0.24, 2.01, -0.03]), 0.01, 0.006)]), 0.01) }],
  jirafa: () => [
    { zone: 11, bones: [3], s: shape([cone([0, 1.72, -0.01], [0, 2.28, 0.05], 0.082, 0.056), ell([0, 2.34, 0.09], [0.066, 0.07, 0.09]), ell([0, 2.305, 0.19], [0.05, 0.044, 0.062]), ...both((s, m) => [ell(m([0.085, 2.38, 0.035]), [0.05, 0.018, 0.026])])], 0.04) },
    { zone: 12, bones: [3], s: shape([...both((s, m) => [cone(m([0.03, 2.39, 0.06]), m([0.034, 2.47, 0.05]), 0.009, 0.009), ell(m([0.034, 2.482, 0.05]), [0.018, 0.018, 0.018]), ell(m([0.052, 2.362, 0.135]), [0.014, 0.017, 0.014]), ell(m([0.02, 2.31, 0.248]), [0.007, 0.007, 0.007])]), cone([0, 1.78, -0.09], [0, 2.36, -0.005], 0.017, 0.015)], 0.006) },
  ],
  dino: () => [
    { zone: 11, bones: [3], s: shape([ell([0, 1.72, -0.012], [0.145, 0.135, 0.16]), ell([0, 1.785, 0.13], [0.092, 0.05, 0.115]), ...both((s, m) => [ell(m([0.062, 1.848, 0.075]), [0.036, 0.036, 0.036])])], 0.035, { cut: [ell([0, 1.615, 0.13], [0.095, 0.105, 0.12])] }) },
    { zone: 12, bones: [0, 1, 2, 3], soft: 0.05, s: shape([[1.86, -0.09], [1.74, -0.175], [1.6, -0.17], [1.46, -0.2], [1.3, -0.22], [1.14, -0.19], [1.0, -0.2]].map(([y, z], i) => cone([0, y, z + 0.02], [0, y + 0.035, z - 0.065], 0.034 - i * 0.002, 0.006)), 0.006) },
    { zone: 11, bones: [0], s: shape([cone([0, 0.94, -0.1], [0, 0.82, -0.32], 0.105, 0.066), cone([0, 0.82, -0.32], [0, 0.84, -0.56], 0.066, 0.02)], 0.04) },
    { zone: 13, bones: [3], s: shape([...both((s, m) => [ell(m([0.07, 1.858, 0.1]), [0.02, 0.024, 0.018])])], 0.005) },
  ],
  muneco: () => [
    { zone: 11, bones: [0, 1, 2], soft: 0.06, s: shape([ell([0, 1.0, 0.01], [0.27, 0.24, 0.24]), ell([0, 1.29, 0], [0.225, 0.19, 0.2])], 0.03) },
    { zone: 11, bones: [3], s: shape([ell([0, 1.69, 0], [0.155, 0.15, 0.155])], 0.02, { cut: [ell([0, 1.62, 0.14], [0.08, 0.075, 0.07])] }) },
    { zone: 12, bones: [3], s: shape([cone([0, 1.822, -0.01], [0, 1.829, -0.01], 0.15, 0.15), cone([0, 1.84, -0.01], [0, 1.99, -0.012], 0.098, 0.096)], 0.01, { clip: (x, y) => Math.max(y - 2.02, y < 1.845 ? Math.abs(y - 1.827) - 0.013 : -1) }) },
    { zone: 13, bones: [3], s: shape([cone([0, 1.7, 0.14], [0, 1.685, 0.3], 0.025, 0.006)], 0.01) },
    { zone: 12, bones: [0, 1, 2], s: shape([ell([0, 1.38, 0.19], [0.02, 0.02, 0.014]), ell([0, 1.27, 0.2], [0.02, 0.02, 0.014]), ell([0, 1.06, 0.247], [0.021, 0.021, 0.014])], 0.004) },
  ],
  pinguino: () => [
    { zone: 11, bones: [0, 1, 2], soft: 0.06, s: shape([ell([0, 1.06, -0.012], [0.235, 0.3, 0.205]), ell([0, 1.34, -0.01], [0.21, 0.17, 0.17])], 0.05) },
    { zone: 12, bones: [0, 1, 2], soft: 0.06, s: shape([ell([0, 1.07, 0.05], [0.185, 0.27, 0.17]), ell([0, 1.33, 0.04], [0.13, 0.13, 0.142])], 0.05) },
    { zone: 11, bones: [3], s: shape([ell([0, 1.71, -0.01], [0.145, 0.142, 0.155])], 0.02, { cut: [ell([0, 1.64, 0.13], [0.09, 0.09, 0.08])] }) },
    { zone: 13, bones: [3], s: shape([cone([0, 1.745, 0.12], [0, 1.732, 0.225], 0.034, 0.012), ...both((s, m) => [ell(m([0.056, 1.8, 0.105]), [0.019, 0.019, 0.016])])], 0.006) },
  ],
  platano: () => [
    { zone: 11, bones: [0, 1, 2, 3], soft: 0.09, s: shape([cone([0, 0.84, 0.0], [0, 1.1, -0.045], 0.19, 0.225), cone([0, 1.1, -0.045], [0, 1.55, -0.05], 0.225, 0.2), cone([0, 1.55, -0.05], [0, 1.88, 0.0], 0.2, 0.1), cone([0, 1.88, 0.0], [0, 2.02, 0.045], 0.09, 0.03)], 0.05, { cut: [ell([0, 1.645, 0.155], [0.092, 0.115, 0.115]), ...both((s, m) => [ell(m([0.235, 1.4, 0]), [0.085, 0.09, 0.09])])] }) },
    { zone: 12, bones: [3], s: shape([cone([0, 2.015, 0.045], [0, 2.075, 0.075], 0.028, 0.024)], 0.01) },
  ],
  yeti: () => [
    { zone: 11, bones: [0, 1, 2, 4, 5, 7, 8, 10, 13, 11, 14], soft: 0.05, s: shape([
      ell([0, 1.32, -0.01], [0.245, 0.215, 0.19]), ell([0, 1.03, 0.01], [0.225, 0.22, 0.195]),
      ...both((s, m) => [cone(m([0.2, 1.42, 0]), m([0.42, 1.24, 0]), 0.112, 0.094), cone(m([0.42, 1.24, 0]), m([0.57, 1.1, 0.045]), 0.094, 0.085), cone(m([0.1, 0.9, 0]), m([0.135, 0.5, 0.03]), 0.128, 0.108), cone(m([0.135, 0.5, 0.03]), m([0.148, 0.24, 0.005]), 0.108, 0.11)]),
    ], 0.05, { warp: (x, y, z) => 0.013 * Math.sin(y * 55 + Math.sin(x * 40) * 1.6) * Math.sin(x * 46 + z * 52) }) },
    { zone: 11, bones: [3], s: shape([ell([0, 1.72, -0.012], [0.16, 0.16, 0.165])], 0.02, { cut: [ell([0, 1.64, 0.14], [0.088, 0.1, 0.09])], warp: (x, y, z) => 0.012 * Math.sin(y * 60 + x * 25) * Math.sin(x * 50 + z * 50) }) },
    { zone: 12, bones: [3], s: shape([...both((s, m) => [cone(m([0.12, 1.8, 0]), m([0.2, 1.87, 0.02]), 0.032, 0.022), cone(m([0.2, 1.87, 0.02]), m([0.205, 1.96, 0.045]), 0.022, 0.006)])], 0.012) },
  ],
};

const AOD = [[0.014, 0.5], [0.035, 0.55], [0.075, 0.5], [0.15, 0.4]];
/** Oclusión en reposo: cuánto espacio libre hay delante de cada punto, midiendo contra todas las prendas. */
function occlusion(F, x, y, z, nx, ny, nz, skip = null) {
  let o = 0;
  for (const [d, w] of AOD) {
    const X = x + nx * d, Y = y + ny * d, Z = z + nz * d; let m = d;
    for (const g of F) { if (g === skip) continue; const { lo, hi } = g; if (X < lo[0] - m || X > hi[0] + m || Y < lo[1] - m || Y > hi[1] + m || Z < lo[2] - m || Z > hi[2] + m) continue; const v = g.f(X, Y, Z); if (v < m) m = v; }
    o += (w * (d - Math.max(m, -d * 0.4))) / d;
  }
  return clamp(1 - o * 0.62, 0.06, 1);
}
function build(groups, h, around = []) {
  const P = [], N = [], K = [], W = [], Z = [], I = [], F = [...groups.map((g) => g.s), ...around.map((g) => g.s)], pk = groups.find((g) => g.zone === 8)?.s, near = (p) => pk && p.every((v, i) => v > pk.lo[i] - 0.15 && v < pk.hi[i] + 0.15);
  for (const g of groups) {
    const m = g.mesh ? g.mesh(h) : nets(g.s, g.zone === 6 || g.zone === 5 || g.zone === 7 || g.zone === 3 || g.fine ? Math.min(h, (h > 0.03 ? 0.026 : h > 0.025 ? 0.0165 : 0.0125) * (+g.fine < 1 ? g.fine : 1)) : h), o = P.length / 3, soft = g.soft || 0.03, bones = g.bones || [3];
    for (let i = 0; i < m.P.length; i += 3) {
      const p = [m.P[i], m.P[i + 1], m.P[i + 2]];
      const d = bones.map((b) => [b, segD(p, SEG[b])]).sort((a, b) => a[1] - b[1]).slice(0, 4), w = d.map((q) => Math.exp(-(q[1] - d[0][1]) / soft)), s = w.reduce((a, b) => a + b, 0);
      for (let j = 0; j < 4; j++) { K.push(d[j] ? d[j][0] : 0); W.push(d[j] ? w[j] / s : 0); }
      P.push(...p); N.push(m.N[i], m.N[i + 1], m.N[i + 2]); const n = [m.N[i], m.N[i + 1], m.N[i + 2]], ao = occlusion(F, ...p, ...n); Z.push(g.zone, ao, g.zone !== 8 && near(p) ? occlusion(F, ...p, ...n, pk) : ao); // zona, oclusión con mochila y sin ella
    }
    for (const q of m.I) I.push(q + o);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('aK', new THREE.Uint8BufferAttribute(K, 4)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 4)); g.setAttribute('aZ', new THREE.Float32BufferAttribute(Z, 3));
  g.setIndex(I);
  return g;
}
export const bodyGeometry = (h) => build(GROUPS(), h);
export const costumeGeometry = (id, h) => build(COSTUMES[id](), h, id === 'botas' ? GROUPS().filter((g) => g.zone === 1) : []);
export const COSTUME_IDS = Object.keys(COSTUMES);

/** Membranas del traje aéreo: entre brazos y tronco, y entre las piernas. Van atadas al esqueleto. */
export function wingGeometry() {
  const P = [], N = [], K = [], W = [], Z = [], I = [], lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const vert = (p, n, w, uv) => { P.push(...p); N.push(...n); w = w.filter((q) => q[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = w.reduce((a, b) => a + b[1], 0); for (let j = 0; j < 4; j++) { K.push(w[j] ? w[j][0] : 0); W.push(w[j] ? w[j][1] / s : 0); } Z.push(...uv); return P.length / 3 - 1; };
  // aZ guarda aquí la posición en el ala (u hacia el borde de salida, v del brazo al cuerpo; la cola suma 2 a v).
  const U = 14, V = 12;
  const sheet = (top, bot, wt, wb, part, bulge) => {
    for (const side of [1, -1]) {
      const o = P.length / 3;
      for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
        const u = i / U, v = j / V, a = top(u), b = bot(u), p = lerp3(a, b, v), c = Math.sin(v * Math.PI) * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.5 + 0.2);
        p[2] += -bulge * c + side * 0.012 * (0.4 + c);
        vert(p, [0, 0, side], [...wt(u).map((q) => [q[0], q[1] * (1 - v)]), ...wb(u).map((q) => [q[0], q[1] * v])], [u, part * 2 + v]);
      }
      for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = o + j * (U + 1) + i, b = a + U + 1; side > 0 ? I.push(a, b, a + 1, a + 1, b, b + 1) : I.push(a, a + 1, b, b, a + 1, b + 1); }
    }
  };
  for (const s of [1, -1]) {
    const m = (p) => [p[0] * s, p[1], p[2]], L = s > 0 ? [4, 5, 6] : [7, 8, 9], T = s > 0 ? 10 : 13;
    const arm = (u) => m(u < 0.55 ? lerp3(J[4], J[5], u / 0.55) : lerp3(J[5], J[6], (u - 0.55) / 0.45));
    const body = (u) => m(u < 0.3 ? lerp3([0.15, 1.3, -0.02], [0.17, 1.0, -0.02], u / 0.3) : lerp3([0.17, 1.0, -0.02], [0.2, 0.45, -0.01], (u - 0.3) / 0.7));
    sheet(arm, body, (u) => [[L[0], Math.max(0, 1 - u / 0.62)], [L[1], Math.min(1, Math.max(0, (u - 0.42) * 3))], [L[2], Math.max(0, (u - 0.92) * 10)]], (u) => [[2, Math.max(0, 1 - u * 3.4)], [1, Math.max(0, 1 - Math.abs(u - 0.22) * 5)], [0, Math.max(0, 1 - Math.abs(u - 0.38) * 5)], [T, Math.max(0, (u - 0.36) * 1.6)]], 0, 0.05);
  }
  // Cola entre las piernas
  const lx = (u) => lerp3([0.06, 0.82, -0.02], [0.13, 0.16, -0.01], u), rx = (u) => lerp3([-0.06, 0.82, -0.02], [-0.13, 0.16, -0.01], u);
  sheet(lx, rx, (u) => [[10, Math.max(0.001, 1 - u * 1.9)], [11, Math.max(0, u * 2 - 0.9)]], (u) => [[13, Math.max(0.001, 1 - u * 1.9)], [14, Math.max(0, u * 2 - 0.9)]], 1, 0.04);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('aK', new THREE.Uint8BufferAttribute(K, 4)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 4)); g.setAttribute('aZ', new THREE.Float32BufferAttribute(Z, 2));
  g.setIndex(I);
  return g;
}
