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
/** Cinta ceñida a un elipsoide: la goma de las gafas alrededor del casco. */
const band = (c, r, y, h) => { const e = ell(c, r); return { lo: [e.lo[0], y - h, e.lo[2]], hi: [e.hi[0], y + h, e.hi[2]], f: (x, yy, z) => Math.max(e.f(x, yy, z), Math.abs(yy - y) - h) }; };
const both = (fn) => [...fn(1, (p) => p), ...fn(-1, mx)];
// Segmentos para repartir pesos
const SEG = [
  [[0, 0.88, 0], [0, 0.98, 0]], [[0, 1.06, 0], [0, 1.16, 0]], [[-0.1, 1.33, 0], [0.1, 1.33, 0]], [[0, 1.54, 0], [0, 1.72, 0]],
  [J[4], J[5]], [J[5], J[6]], [J[6], [0.68, 0.99, 0.08]], [J[7], J[8]], [J[8], J[9]], [J[9], [-0.68, 0.99, 0.08]],
  [J[10], J[11]], [J[11], J[12]], [J[12], [0.15, 0.06, 0.12]], [J[13], J[14]], [J[14], J[15]], [J[15], [-0.15, 0.06, 0.12]],
];
const segD = (p, [a, b]) => { const d = b.map((v, i) => v - a[i]), q = p.map((v, i) => v - a[i]), t = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)); return Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t); };

/** Zonas de color: chaqueta, pantalón, botas, guantes, casco, montura, lente, piel, mochila, braga, detalle, disfraz A/B/C. */
export const ZONE = { jacket: 0, pants: 1, boots: 2, gloves: 3, helmet: 4, frame: 5, lens: 6, skin: 7, pack: 8, buff: 9, accent: 10, A: 11, B: 12, C: 13 };

const fold = (a, k) => (x, y, z) => a * Math.sin(y * k + Math.sin(x * 9 + z * 7) * 1.4) * Math.sin(x * 13 + z * 17 + y * 5);
const GROUPS = () => [
  { zone: 0, soft: 0.036, bones: [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 13], s: shape([
    ell([0, 1.3, -0.004], [0.2, 0.19, 0.142]), ell([0, 1.1, 0], [0.172, 0.17, 0.132]), ell([0, 0.965, 0], [0.186, 0.115, 0.146]), cone([0, 0.93, 0], [0, 0.88, 0], 0.15, 0.158),
    ...both((s, m) => [ell(m([0.185, 1.4, 0]), [0.088, 0.08, 0.084]), cone(m([0.19, 1.41, 0]), m([0.42, 1.24, 0]), 0.075, 0.061), cone(m([0.42, 1.24, 0]), m([0.585, 1.083, 0.048]), 0.062, 0.05), ell(m([0.42, 1.235, -0.006]), [0.064, 0.064, 0.066])]),
    cone([0, 1.44, 0], [0, 1.51, 0.004], 0.078, 0.07),
  ], 0.05, { warp: fold(0.0052, 34), clip: (x, y) => 0.845 - y }) },
  { zone: 1, soft: 0.034, bones: [0, 10, 11, 13, 14], s: shape([
    ell([0, 0.92, -0.004], [0.158, 0.1, 0.122]),
    ...both((s, m) => [cone(m([0.095, 0.9, 0]), m([0.13, 0.5, 0.03]), 0.098, 0.079), cone(m([0.13, 0.5, 0.03]), m([0.147, 0.21, 0.006]), 0.079, 0.083), ell(m([0.13, 0.5, 0.04]), [0.08, 0.085, 0.076])]),
  ], 0.035, { warp: fold(0.0056, 30), clip: (x, y) => 0.165 - y }) },
  { zone: 2, soft: 0.02, bones: [11, 12, 14, 15], s: shape(both((s, m) => [box(m([0.15, 0.14, -0.012]), [0.055, 0.11, 0.066], 0.03), box(m([0.15, 0.056, 0.035]), [0.053, 0.05, 0.145], 0.032)]), 0.03) },
  { zone: 3, soft: 0.022, bones: [5, 6, 8, 9], s: shape(both((s, m) => [cone(m([0.572, 1.094, 0.044]), m([0.6, 1.068, 0.052]), 0.054, 0.05), ell(m([0.645, 1.026, 0.066]), [0.046, 0.052, 0.05]), ell(m([0.662, 0.99, 0.094]), [0.038, 0.034, 0.046]), cone(m([0.62, 1.035, 0.1]), m([0.644, 0.995, 0.122]), 0.018, 0.016)]), 0.024) },
  { zone: 7, soft: 0.02, bones: [3], s: shape([ell([0, 1.645, 0.012], [0.083, 0.112, 0.096]), ell([0, 1.585, 0.05], [0.05, 0.045, 0.05]), ell([0, 1.632, 0.112], [0.013, 0.021, 0.016])], 0.025) },
  { zone: 9, soft: 0.03, bones: [2, 3], s: shape([cone([0, 1.47, 0], [0, 1.545, 0.008], 0.085, 0.076), ell([0, 1.55, 0.034], [0.071, 0.034, 0.066])], 0.03, { warp: (x, y) => 0.004 * Math.sin(y * 210) }) },
  { zone: 4, soft: 0.02, bones: [3], s: shape([ell([0, 1.695, -0.008], [0.118, 0.115, 0.136])], 0.02, { cut: [ell([0, 1.6, 0.1], [0.094, 0.125, 0.086]), box([0, 1.53, 0.03], [0.2, 0.062, 0.24], 0.02)], cutK: 0.012 }) },
  { zone: 5, soft: 0.02, bones: [3], s: shape([ell([0, 1.665, 0.066], [0.088, 0.046, 0.062]), band([0, 1.695, -0.008], [0.1225, 0.1195, 0.1405], 1.675, 0.0145)], 0.012) },
  { zone: 6, soft: 0.02, bones: [3], s: shape([ell([0, 1.665, 0.078], [0.077, 0.037, 0.06])], 0.01) },
  { zone: 8, soft: 0.02, bones: [2], s: shape([box([0, 1.27, -0.175], [0.125, 0.18, 0.062], 0.045), box([0, 1.2, -0.232], [0.088, 0.09, 0.028], 0.025), cone([-0.08, 1.45, -0.17], [0.08, 1.45, -0.17], 0.03)], 0.02) },
  { zone: 10, soft: 0.02, bones: [2, 3], s: shape([ell([0, 1.475, -0.088], [0.112, 0.05, 0.06]), ell([0, 1.44, -0.075], [0.13, 0.04, 0.066])], 0.03) },
];

/** Disfraces: se dibujan además del cuerpo. */
const COSTUMES = {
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

function build(groups, h) {
  const P = [], N = [], K = [], W = [], Z = [], I = [];
  for (const g of groups) {
    const m = nets(g.s, g.zone === 6 || g.zone === 5 || g.zone === 7 || g.zone === 3 || g.fine ? Math.min(h, h > 0.03 ? 0.026 : 0.0125) : h), o = P.length / 3, soft = g.soft || 0.03, bones = g.bones || [3];
    for (let i = 0; i < m.P.length; i += 3) {
      const p = [m.P[i], m.P[i + 1], m.P[i + 2]];
      const d = bones.map((b) => [b, segD(p, SEG[b])]).sort((a, b) => a[1] - b[1]).slice(0, 4), w = d.map((q) => Math.exp(-(q[1] - d[0][1]) / soft)), s = w.reduce((a, b) => a + b, 0);
      for (let j = 0; j < 4; j++) { K.push(d[j] ? d[j][0] : 0); W.push(d[j] ? w[j] / s : 0); }
      P.push(...p); N.push(m.N[i], m.N[i + 1], m.N[i + 2]); Z.push(g.zone);
    }
    for (const q of m.I) I.push(q + o);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('aK', new THREE.Uint8BufferAttribute(K, 4)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 4)); g.setAttribute('aZ', new THREE.Float32BufferAttribute(Z, 1));
  g.setIndex(I);
  return g;
}
export const bodyGeometry = (h) => build(GROUPS(), h);
export const costumeGeometry = (id, h) => build(COSTUMES[id](), h);
export const COSTUME_IDS = Object.keys(COSTUMES);

/** Membranas del traje aéreo: entre brazos y tronco, y entre las piernas. Van atadas al esqueleto. */
export function wingGeometry(rocket) {
  const P = [], N = [], K = [], W = [], Z = [], I = [], lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const vert = (p, n, w, z) => { P.push(...p); N.push(...n); w = w.filter((q) => q[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = w.reduce((a, b) => a + b[1], 0); for (let j = 0; j < 4; j++) { K.push(w[j] ? w[j][0] : 0); W.push(w[j] ? w[j][1] / s : 0); } Z.push(z); return P.length / 3 - 1; };
  const U = 10, V = 9;
  const sheet = (top, bot, wt, wb, zone, bulge) => {
    for (const side of [1, -1]) {
      const o = P.length / 3;
      for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
        const u = i / U, v = j / V, a = top(u), b = bot(u), p = lerp3(a, b, v), c = Math.sin(v * Math.PI) * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.5 + 0.2);
        p[2] += -bulge * c + side * 0.012 * (0.4 + c);
        const n = [0, 0, side], ribs = Math.sin(v * Math.PI * 5) * 0.35; n[1] += ribs; const l = Math.hypot(...n);
        vert(p, n.map((q) => q / l), [...wt(u).map((q) => [q[0], q[1] * (1 - v)]), ...wb(u).map((q) => [q[0], q[1] * v])], zone + (j === 0 || j === V || i === U ? 0 : 0));
      }
      for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = o + j * (U + 1) + i, b = a + U + 1; side > 0 ? I.push(a, b, a + 1, a + 1, b, b + 1) : I.push(a, a + 1, b, b, a + 1, b + 1); }
    }
  };
  for (const s of [1, -1]) {
    const m = (p) => [p[0] * s, p[1], p[2]], L = s > 0 ? [4, 5, 6] : [7, 8, 9], T = s > 0 ? 10 : 13, Sh = s > 0 ? 11 : 14;
    const arm = (u) => m(u < 0.55 ? lerp3(J[4], J[5], u / 0.55) : lerp3(J[5], J[6], (u - 0.55) / 0.45));
    const body = (u) => m(u < 0.3 ? lerp3([0.15, 1.3, -0.02], [0.17, 1.0, -0.02], u / 0.3) : lerp3([0.17, 1.0, -0.02], [0.2, 0.45, -0.01], (u - 0.3) / 0.7));
    sheet(arm, body, (u) => [[L[0], Math.max(0, 1 - u / 0.62)], [L[1], Math.min(1, Math.max(0, (u - 0.42) * 3))], [L[2], Math.max(0, (u - 0.92) * 10)]], (u) => [[2, Math.max(0, 1 - u * 3.4)], [1, Math.max(0, 1 - Math.abs(u - 0.22) * 5)], [0, Math.max(0, 1 - Math.abs(u - 0.38) * 5)], [T, Math.max(0, (u - 0.36) * 1.6)]], rocket ? 10 : 10, 0.05);
    void Sh;
  }
  // Cola entre las piernas
  const lx = (u) => lerp3([0.06, 0.82, -0.02], [0.13, 0.16, -0.01], u), rx = (u) => lerp3([-0.06, 0.82, -0.02], [-0.13, 0.16, -0.01], u);
  sheet(lx, rx, (u) => [[10, Math.max(0.001, 1 - u * 1.9)], [11, Math.max(0, u * 2 - 0.9)]], (u) => [[13, Math.max(0.001, 1 - u * 1.9)], [14, Math.max(0, u * 2 - 0.9)]], 10, 0.04);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('aK', new THREE.Uint8BufferAttribute(K, 4)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 4)); g.setAttribute('aZ', new THREE.Float32BufferAttribute(Z, 1));
  g.setIndex(I);
  return g;
}
