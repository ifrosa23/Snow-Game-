// Cuerpos de los animales: escultura con huesos y un solo programa que los hace andar. Las patas pisan donde toca (cinemática inversa en la tarjeta gráfica).
import { THREE, mat, LIT } from '../gfx/shared.js';
import { SHADOW_LAYER } from '../gfx/shadows.js';
import { cone, ell, shape, nets } from '../rider/sdf.js';
import { clamp, lerp, TAU } from '../core/util.js';

const PELO = 0, CUERNO = 1, OJO = 2, MADERA = 3, CUERO = 4, METAL = 5, LENGUA = 6;
// Huesos: 0 tronco, 1 cuello, 2 cabeza, 3 y siguientes tres tramos por pata (izq. y der. delante, izq. y der. detrás).
const TR = 0, CU = 1, CA = 2, PATA = (k, s) => 3 + k * 3 + s;

/** Junta escultura y tubos con sus pesos: aH = pata y sus tres tramos; aK = cuello, cabeza, oreja (<0) o cola (>0) y materia. */
class Cuerpo {
  /** q: cuánto se simplifica (1 = de cerca). */
  constructor(q = 1) { this.q = q; this.P = []; this.N = []; this.H = []; this.K = []; this.I = []; }
  _v(p, n, w, m) { let k = -1, b = 0; for (let i = 0; i < 4; i++) { const s = w[3 + i * 3] + w[4 + i * 3] + w[5 + i * 3]; if (s > b) { b = s; k = i; } } this.P.push(...p); this.N.push(...n); this.H.push(k, ...(k < 0 ? [0, 0, 0] : [w[3 + k * 3], w[4 + k * 3], w[5 + k * 3]])); this.K.push(w[CU] + w[CA], w[CA], w[15] || 0, m); }
  /** partes: [hueso, primitiva]. El peso de cada hueso sale de lo cerca que queda. */
  esculpe(partes, k, h, o = {}, sg = 0.028) {
    const M = nets(shape(partes.map((p) => p[1]), k, o), h * this.q), b = this.P.length / 3, d = new Float32Array(15);
    for (let i = 0; i < M.P.length; i += 3) { const p = [M.P[i], M.P[i + 1], M.P[i + 2]]; d.fill(9); let mn = 9; for (const [e, q] of partes) { const f = q.f(...p); if (f < d[e]) d[e] = f; if (f < mn) mn = f; } const w = new Array(16).fill(0); let s = 0; for (let e = 0; e < 15; e++) s += w[e] = Math.exp(-(d[e] - mn) / sg); for (let e = 0; e < 15; e++) w[e] /= s; this._v(p, [M.N[i], M.N[i + 1], M.N[i + 2]], w, PELO); }
    for (const i of M.I) this.I.push(b + i); return this;
  }
  /** Tubo por puntos [x, y, z, radio, aplastado = 1]; peso(t) da los huesos de cada anillo. */
  tubo(pts, seg, peso, m = PELO, tapa = true) {
    if (this.q > 1) { if (m === OJO || m === LENGUA) return this; seg = Math.max(3, Math.round(seg / this.q)); } const b = this.P.length / 3, n = pts.length; let ref = [1, 0, 0]; const V = (a, c) => a.map((v, i) => v - c[i]), L = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, X = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
    pts.forEach((p, i) => { let j = i + 1, k = i - 1; const d = (a, b) => Math.hypot(...V(a.slice(0, 3), b.slice(0, 3))) > 1e-5; if (j >= n) j = n - 1; if (k < 0) k = 0; while (!d(pts[j], pts[k])) { if (j < n - 1) j++; else k--; } const t = L(V(pts[j].slice(0, 3), pts[k].slice(0, 3))), u = L(X(X(t, Math.abs(t[0] * ref[0] + t[1] * ref[1] + t[2] * ref[2]) > 0.95 ? [0, 1, 0] : ref), t)), v = X(t, u), w = new Array(16).fill(0); for (const [e, q] of peso(i / (n - 1))) w[e] += q; ref = u; for (let e = 0; e < seg; e++) { const a = (e / seg) * TAU, c = Math.cos(a), s = Math.sin(a), f = p[4] ?? 1; this._v([0, 1, 2].map((k) => p[k] + (u[k] * c + v[k] * s * f) * p[3]), L([0, 1, 2].map((k) => u[k] * c * f + v[k] * s)), w, m); } });
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < seg; j++) { const a = b + i * seg + j, c = b + i * seg + ((j + 1) % seg); this.I.push(a, c, a + seg, c, c + seg, a + seg); }
    if (tapa) for (const [i, o] of [[0, 1], [n - 1, 0]]) for (let j = 1; j + 1 < seg; j++) { const a = b + i * seg; o ? this.I.push(a, a + j + 1, a + j) : this.I.push(a, a + j, a + j + 1); } return this;
  }
  bola(c, r, e, m, seg = 7) { const q = (e < 0 ? [[CA, 1], [15, -1]] : [[e, 1]]); return this.tubo([0, 1, 2, 3, 4].map((i) => { const a = (i / 4) * Math.PI; return [c[0], c[1], c[2] - Math.cos(a) * r, Math.max(1e-4, Math.sin(a) * r)]; }), seg, () => q, m, false); }
  geo() { const g = new THREE.BufferGeometry(), A = (k, a, n) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); A('position', this.P, 3); A('normal', this.N, 3); A('aH', this.H, 4); A('aK', this.K, 4); g.setIndex(this.I); return g; }
}

const dos = (f) => [1, -1].flatMap(f);
/** Pata de abajo: caña, menudillo y pezuña o zarpa. J: articulaciones de la pata (y, z). */
function cana(c, k, x, J, r1, r2, pie, seg, garra) {
  const [, , c2, c3] = J, w = PATA(k, 2), a = (t, r, dz = 0) => [x, lerp(c2[0], c3[0], t), lerp(c2[1], c3[1], t) + dz, r];
  c.tubo([[x, c2[0] + r1 * 1.1, c2[1], r1 * 0.75], a(0, r1), a(0.25, r1 * 0.78), a(0.62, r2), a(0.86, r2 * 1.12)], seg, (t) => (t < 0.1 ? [[PATA(k, 1), 0.6], [w, 0.4]] : [[w, 1]]));
  if (garra) c.tubo([[x, c3[0] + pie * 0.75, c3[1] - pie * 0.7, r2 * 0.9], [x, pie * 0.52, c3[1] - pie * 0.1, pie * 0.62], [x, pie * 0.44, c3[1] + pie * 0.8, pie * 0.68], [x, pie * 0.34, c3[1] + pie * 1.55, pie * 0.5], [x, pie * 0.26, c3[1] + pie * 1.95, pie * 0.22]], seg, () => [[w, 1]]);
  else c.tubo([[x, pie * 1.5, c3[1] - pie * 0.15, r2 * 1.05], [x, pie * 0.75, c3[1] + pie * 0.1, pie * 0.62], [x, 0, c3[1] + pie * 0.35, pie * 0.78]], seg, () => [[w, 1]], CUERNO);
}

/** Fichas: medidas en metros, morro hacia +z. J delante y detrás: cuatro articulaciones (y, z) de arriba abajo. zan: zancada al paso y al galope; alza; salto. */
export const FICHAS = {
  rebeco: {
    n: 0, max: 9, J: [[0.62, 0.24], [0.47, 0.19], [0.265, 0.25], [0.02, 0.25]], K: [[0.62, -0.33], [0.44, -0.24], [0.285, -0.41], [0.02, -0.37]], x: 0.10, cu: [0.66, 0.31], ca: [1.03, 0.52], co: [0.70, -0.50], or: [1.10, 0.49], alt: 0.78, zan: [0.95, 3.1], alza: [0.09, 0.26], salto: 0.30, vel: [1.1, 7.6], trote: 0, sienta: 0.75,
    hace(c) {
      const { J, K } = this, P = [[TR, cone([0, 0.60, -0.32], [0, 0.605, 0.24], 0.165, 0.17)], [TR, ell([0, 0.55, -0.02], [0.158, 0.165, 0.36])], [TR, ell([0, 0.635, -0.36], [0.142, 0.155, 0.165])], [TR, ell([0, 0.575, 0.30], [0.128, 0.18, 0.15])], [TR, ell([0, 0.735, 0.20], [0.062, 0.075, 0.17])],
        [CU, cone([0, 0.68, 0.33], [0, 0.98, 0.50], 0.122, 0.078)], [CU, ell([0, 0.82, 0.46], [0.062, 0.14, 0.075])], [CA, ell([0, 1.045, 0.545], [0.064, 0.07, 0.088])], [CA, cone([0, 1.03, 0.57], [0, 0.95, 0.745], 0.056, 0.036)], [CA, ell([0, 0.945, 0.765], [0.032, 0.033, 0.036])]];
      for (const s of [1, -1]) { const d = s > 0 ? 0 : 1, a = 2 + d; P.push([TR, ell([s * 0.095, 0.57, 0.23], [0.062, 0.155, 0.105])], [PATA(d, 0), cone([s * 0.10, 0.54, 0.22], [s * 0.10, J[1][0], J[1][1]], 0.066, 0.05)], [PATA(d, 1), cone([s * 0.10, J[1][0], J[1][1]], [s * 0.10, J[2][0], J[2][1]], 0.047, 0.027)], [PATA(a, 0), ell([s * 0.095, 0.555, -0.32], [0.07, 0.165, 0.13])], [PATA(a, 0), cone([s * 0.10, 0.52, -0.29], [s * 0.10, K[1][0], K[1][1]], 0.082, 0.056)], [PATA(a, 1), cone([s * 0.10, K[1][0], K[1][1]], [s * 0.10, K[2][0], K[2][1]], 0.052, 0.028)]); }
      c.esculpe(P, 0.035, 0.034, { warp: (x, y, z) => Math.sin(x * 47 + z * 21) * Math.sin(y * 39 - z * 27) * 0.0022 });
      for (const s of [1, -1]) {
        const d = s > 0 ? 0 : 1; cana(c, d, s * 0.10, J, 0.026, 0.0175, 0.034, 7); cana(c, 2 + d, s * 0.10, K, 0.029, 0.0185, 0.035, 7);
        // cuerno: sube recto y se cierra en gancho hacia atrás
        c.tubo([[s * 0.026, 1.085, 0.565, 0.0155], [s * 0.034, 1.16, 0.572, 0.0135], [s * 0.042, 1.235, 0.568, 0.0115], [s * 0.048, 1.277, 0.548, 0.0095], [s * 0.052, 1.285, 0.518, 0.007], [s * 0.053, 1.262, 0.500, 0.0035]], 6, () => [[CA, 1]], CUERNO);
        c.tubo([[s * 0.048, 1.075, 0.505, 0.016, 0.6], [s * 0.078, 1.12, 0.495, 0.026, 0.45], [s * 0.103, 1.17, 0.488, 0.020, 0.4], [s * 0.114, 1.198, 0.484, 0.004, 0.4]], 6, (t) => [[CA, 1], [15, -t]]);
        c.bola([s * 0.054, 1.052, 0.585], 0.0125, CA, OJO);
      }
      c.bola([0, 0.958, 0.792], 0.016, CA, CUERNO); c.tubo([[0, 0.72, -0.49, 0.026], [0, 0.69, -0.535, 0.030], [0, 0.63, -0.555, 0.018], [0, 0.595, -0.555, 0.003]], 6, (t) => [[TR, 1], [15, t]]);
    },
  },
  zorro: {
    n: 1, max: 1, J: [[0.30, 0.17], [0.22, 0.14], [0.125, 0.165], [0.012, 0.165]], K: [[0.30, -0.19], [0.205, -0.125], [0.125, -0.215], [0.012, -0.19]], x: 0.052, cu: [0.335, 0.20], ca: [0.445, 0.335], co: [0.34, -0.27], or: [0.50, 0.33], alt: 0.38, zan: [0.62, 1.7], alza: [0.05, 0.11], salto: 0.17, vel: [2.6, 9], trote: 1, sienta: 0.75,
    hace(c) {
      const { J, K } = this, P = [[TR, cone([0, 0.30, -0.19], [0, 0.295, 0.14], 0.082, 0.088)], [TR, ell([0, 0.275, 0.13], [0.074, 0.098, 0.10])], [TR, ell([0, 0.285, -0.18], [0.075, 0.082, 0.09])], [CU, cone([0, 0.325, 0.18], [0, 0.435, 0.315], 0.078, 0.058)], [CU, ell([0, 0.35, 0.245], [0.062, 0.07, 0.06])], [CA, ell([0, 0.455, 0.345], [0.062, 0.05, 0.056])], [CA, cone([0, 0.442, 0.375], [0, 0.418, 0.475], 0.034, 0.013)], ...dos((s) => [[CA, ell([s * 0.038, 0.438, 0.345], [0.030, 0.030, 0.036])]])];
      for (const s of [1, -1]) { const d = s > 0 ? 0 : 1, a = 2 + d, x = s * 0.052; P.push([PATA(d, 0), cone([x, 0.29, 0.155], [x, J[1][0], J[1][1]], 0.042, 0.029)], [PATA(d, 1), cone([x, J[1][0], J[1][1]], [x, J[2][0], J[2][1]], 0.026, 0.016)], [PATA(a, 0), ell([x, 0.27, -0.175], [0.040, 0.085, 0.066])], [PATA(a, 0), cone([x, 0.25, -0.16], [x, K[1][0], K[1][1]], 0.044, 0.031)], [PATA(a, 1), cone([x, K[1][0], K[1][1]], [x, K[2][0], K[2][1]], 0.028, 0.016)]); }
      c.esculpe(P, 0.022, 0.0175, { warp: (x, y, z) => Math.sin(x * 90 + z * 40) * Math.sin(y * 80 - z * 60) * 0.0016 }, 0.016);
      for (const s of [1, -1]) { const d = s > 0 ? 0 : 1, x = s * 0.052; cana(c, d, x, J, 0.0145, 0.0105, 0.0175, 6, true); cana(c, 2 + d, x, K, 0.0155, 0.0105, 0.0175, 6, true); c.tubo([[s * 0.036, 0.480, 0.330, 0.030, 0.5], [s * 0.041, 0.520, 0.326, 0.026, 0.4], [s * 0.045, 0.560, 0.322, 0.013, 0.4], [s * 0.047, 0.580, 0.320, 0.002, 0.4]], 6, (t) => [[CA, 1], [15, -t]]); c.bola([s * 0.034, 0.465, 0.388], 0.0085, CA, OJO); }
      c.bola([0, 0.424, 0.488], 0.0105, CA, CUERNO); c.tubo([[0, 0.335, -0.255, 0.030], [0, 0.315, -0.32, 0.052], [0, 0.275, -0.41, 0.070], [0, 0.235, -0.51, 0.070], [0, 0.215, -0.60, 0.050], [0, 0.212, -0.665, 0.022], [0, 0.214, -0.70, 0.003]], 9, (t) => [[TR, 1], [15, Math.min(1, t * 1.3)]]);
    },
  },
  liebre: {
    n: 2, max: 2, J: [[0.19, 0.10], [0.13, 0.075], [0.075, 0.105], [0.008, 0.11]], K: [[0.19, -0.12], [0.13, -0.045], [0.055, -0.15], [0.008, -0.075]], x: 0.045, cu: [0.21, 0.13], ca: [0.265, 0.19], co: [0.17, -0.20], or: [0.305, 0.18], alt: 0.27, zan: [0.7, 1.9], alza: [0.03, 0.10], salto: 0.30, vel: [0.7, 9.5], trote: 0, sienta: 0.5,
    hace(c) {
      const { J, K } = this, P = [[TR, cone([0, 0.175, -0.13], [0, 0.175, 0.08], 0.082, 0.060)], [TR, ell([0, 0.185, -0.12], [0.078, 0.082, 0.095])], [TR, ell([0, 0.165, 0.09], [0.054, 0.066, 0.060])], [CU, cone([0, 0.20, 0.11], [0, 0.26, 0.175], 0.050, 0.040)], [CA, ell([0, 0.268, 0.200], [0.036, 0.038, 0.050])], [CA, ell([0, 0.256, 0.238], [0.025, 0.025, 0.028])]];
      for (const s of [1, -1]) { const d = s > 0 ? 0 : 1, a = 2 + d, x = s * 0.045; P.push([PATA(d, 0), cone([x, 0.175, 0.09], [x, J[1][0], J[1][1]], 0.030, 0.019)], [PATA(d, 1), cone([x, J[1][0], J[1][1]], [x, J[2][0], J[2][1]], 0.017, 0.012)], [PATA(a, 0), ell([s * 0.05, 0.155, -0.10], [0.040, 0.072, 0.072])], [PATA(a, 0), cone([s * 0.05, 0.14, -0.09], [x, K[1][0], K[1][1]], 0.042, 0.028)], [PATA(a, 1), cone([x, K[1][0], K[1][1]], [x, K[2][0], K[2][1]], 0.024, 0.014)]); }
      c.esculpe(P, 0.02, 0.0145, {}, 0.013);
      for (const s of [1, -1]) { const d = s > 0 ? 0 : 1, x = s * 0.045; cana(c, d, x, J, 0.0125, 0.0105, 0.017, 6, true); c.tubo([[x, K[2][0] + 0.012, K[2][1] - 0.006, 0.012], [x, K[2][0] * 0.55, K[2][1] + 0.012, 0.0155], [x, 0.018, K[3][1] - 0.02, 0.017], [x, 0.014, K[3][1] + 0.05, 0.016], [x, 0.010, K[3][1] + 0.085, 0.006]], 6, () => [[PATA(2 + d, 2), 1]]); c.tubo([[s * 0.017, 0.292, 0.185, 0.011, 0.6], [s * 0.022, 0.335, 0.172, 0.019, 0.42], [s * 0.028, 0.385, 0.158, 0.0185, 0.4], [s * 0.032, 0.422, 0.148, 0.010, 0.4], [s * 0.034, 0.436, 0.144, 0.002, 0.4]], 6, (t) => [[CA, 1], [15, -t]]); c.bola([s * 0.0335, 0.277, 0.215], 0.0085, CA, OJO); }
      c.bola([0, 0.262, 0.264], 0.006, CA, CUERNO); c.bola([0, 0.185, -0.215], 0.028, TR, PELO, 8);
    },
  },
  perro: {
    n: 3, max: 1, J: [[0.56, 0.27], [0.40, 0.22], [0.215, 0.27], [0.02, 0.275]], K: [[0.54, -0.33], [0.36, -0.235], [0.225, -0.385], [0.02, -0.345]], x: 0.115, cu: [0.60, 0.31], ca: [0.82, 0.49], co: [0.60, -0.46], or: [0.93, 0.50], alt: 0.72, zan: [0.95, 2.5], alza: [0.08, 0.18], salto: 0.17, vel: [1.6, 9.5], trote: 1, sienta: 0.80,
    hace(c) {
      const { J, K } = this, P = [[TR, cone([0, 0.545, -0.30], [0, 0.550, 0.22], 0.190, 0.215)], [TR, ell([0, 0.49, 0.02], [0.178, 0.185, 0.36])], [TR, ell([0, 0.55, -0.34], [0.165, 0.165, 0.155])], [TR, ell([0, 0.505, 0.27], [0.175, 0.23, 0.18])], [CU, cone([0, 0.62, 0.29], [0, 0.80, 0.445], 0.190, 0.142)], [CU, ell([0, 0.64, 0.40], [0.135, 0.165, 0.11])],
        [CA, ell([0, 0.872, 0.520], [0.138, 0.112, 0.128])], [CA, ell([0, 0.815, 0.650], [0.082, 0.066, 0.076])], [CA, ell([0, 0.862, 0.612], [0.056, 0.040, 0.070])], ...dos((s) => [[CA, ell([s * 0.056, 0.772, 0.645], [0.040, 0.068, 0.062])], [CA, ell([s * 0.082, 0.820, 0.555], [0.060, 0.070, 0.072])], [CA, ell([s * 0.052, 0.918, 0.602], [0.040, 0.026, 0.034])]])];
      for (const s of [1, -1]) { const d = s > 0 ? 0 : 1, a = 2 + d, x = s * 0.115; P.push([TR, ell([s * 0.105, 0.50, 0.24], [0.075, 0.16, 0.11])], [PATA(d, 0), cone([x, 0.48, 0.24], [x, J[1][0], J[1][1]], 0.086, 0.070)], [PATA(d, 1), cone([x, J[1][0], J[1][1]], [x, J[2][0], J[2][1]], 0.066, 0.048)], [PATA(a, 0), ell([s * 0.11, 0.475, -0.315], [0.086, 0.17, 0.14])], [PATA(a, 0), cone([x, 0.44, -0.28], [x, K[1][0], K[1][1]], 0.102, 0.074)], [PATA(a, 1), cone([x, K[1][0], K[1][1]], [x, K[2][0], K[2][1]], 0.068, 0.050)]); for (const [w, A] of [[d, J], [a, K]]) P.push([PATA(w, 2), cone([x, A[2][0], A[2][1]], [x, 0.06, A[3][1]], 0.055, 0.047)], [PATA(w, 2), ell([x, 0.036, A[3][1] + 0.035], [0.056, 0.038, 0.080])], ...[-1, 0, 1].map((e) => [PATA(w, 2), ell([x + e * 0.030, 0.030, A[3][1] + 0.095 - Math.abs(e) * 0.012], [0.020, 0.026, 0.030])])); }
      c.esculpe(P, 0.04, 0.0255, { warp: (x, y, z) => (Math.sin(x * 38 + z * 17) * Math.sin(y * 33 - z * 23) + 0.6 * Math.sin(x * 71 - y * 57 + z * 49)) * 0.0040 * clamp((0.80 - y) * 6, 0.12, 1) });
      for (const s of [1, -1]) {
        
        c.tubo([[s * 0.106, 0.950, 0.495, 0.030, 0.5], [s * 0.146, 0.940, 0.503, 0.050, 0.34], [s * 0.168, 0.890, 0.512, 0.056, 0.28], [s * 0.172, 0.835, 0.520, 0.046, 0.28], [s * 0.168, 0.795, 0.524, 0.014, 0.3]], 8, (t) => [[CA, 1], [15, -t * 0.6]]); c.bola([s * 0.062, 0.888, 0.622], 0.0130, CA, OJO, 8);
      }
      c.bola([0, 0.850, 0.722], 0.028, CA, CUERNO, 9); c.tubo([[0.012, 0.768, 0.665, 0.022, 0.4], [0.014, 0.752, 0.712, 0.026, 0.3], [0.016, 0.716, 0.732, 0.027, 0.25], [0.017, 0.680, 0.734, 0.022, 0.25], [0.017, 0.664, 0.732, 0.006, 0.3]], 7, () => [[CA, 1]], LENGUA); c.tubo([[0, 0.60, -0.45, 0.046], [0, 0.575, -0.53, 0.066], [0, 0.49, -0.62, 0.076], [0, 0.39, -0.67, 0.070], [0, 0.30, -0.70, 0.050], [0, 0.245, -0.73, 0.006]], 9, (t) => [[TR, 1], [15, Math.min(1, t * 1.25)]]);
      // Collar de cuero con su barrilito y la chapa
      const co = (a, r) => [Math.cos(a) * r, 0.690 + Math.sin(a) * r * 0.86, 0.385 - Math.sin(a) * r * 0.62]; c.tubo(Array.from({ length: 21 }, (_, i) => [...co((i / 20) * TAU, 0.196), 0.018, 0.55]), 6, () => [[CU, 1]], CUERO, false);
      const y = 0.462, z = 0.600, R = [[-0.098, 0.052], [-0.098, 0.060], [-0.05, 0.073], [0, 0.077], [0.05, 0.073], [0.098, 0.060], [0.098, 0.052]]; c.tubo(R.map(([x, r]) => [x, y, z, r]), 14, () => [[CU, 1]], MADERA); for (const x of [-0.078, -0.034, 0.034, 0.078]) { const r = 0.0785 - Math.abs(x) * 0.14; c.tubo([[x - 0.008, y, z, r - 0.004], [x - 0.007, y, z, r], [x + 0.007, y, z, r], [x + 0.008, y, z, r - 0.004]], 14, () => [[CU, 1]], METAL, false); }
      c.tubo([[0, y + 0.07, z, 0.013], [0, y + 0.10, z - 0.005, 0.011]], 7, () => [[CU, 1]], METAL); for (const s of [1, -1]) c.tubo([[s * 0.06, y + 0.062, z - 0.01, 0.009, 0.5], [s * 0.075, y + 0.13, z - 0.035, 0.009, 0.5]], 5, () => [[CU, 1]], CUERO);
    },
  },
  pinguino: {
    n: 4, max: 8, J: [[0.12, 0.02], [0.09, 0.02], [0.05, 0.0], [0.01, 0.03]], K: [[0.12, 0.0], [0.09, 0.012], [0.05, -0.01], [0.01, 0.02]], x: 0.062, cu: [0.60, 0.0], ca: [0.70, 0.02], co: [0.14, -0.10], or: [0.56, 0.0], alt: 0.30, zan: [0.24, 0.6], alza: [0.035, 0.05], salto: 0.0, vel: [0.5, 1.6], trote: 1, sienta: 0,
    hace(c) {
      c.esculpe([[TR, ell([0, 0.33, 0], [0.142, 0.27, 0.135])], [TR, ell([0, 0.24, 0.025], [0.138, 0.175, 0.135])], [TR, ell([0, 0.13, -0.06], [0.085, 0.08, 0.10])], [CU, cone([0, 0.50, 0.0], [0, 0.66, 0.012], 0.098, 0.072)], [CA, ell([0, 0.70, 0.022], [0.070, 0.066, 0.076])]], 0.05, 0.030);
      c.tubo([[0, 0.712, 0.078, 0.022], [0, 0.706, 0.125, 0.014], [0, 0.690, 0.168, 0.003]], 6, () => [[CA, 1]], CUERNO); c.tubo([[0, 0.12, -0.12, 0.03, 0.5], [0, 0.055, -0.19, 0.006, 0.5]], 6, () => [[TR, 1]]);
      for (const s of [1, -1]) { c.tubo([[s * 0.120, 0.53, 0.0, 0.018, 0.4], [s * 0.150, 0.46, -0.005, 0.044, 0.22], [s * 0.176, 0.35, -0.015, 0.046, 0.18], [s * 0.192, 0.24, -0.028, 0.030, 0.18], [s * 0.196, 0.20, -0.034, 0.004, 0.2]], 8, (t) => [[TR, 1], [15, -Math.min(1, t * 2)]]); c.tubo([[s * 0.062, 0.10, -0.01, 0.022], [s * 0.062, 0.05, -0.012, 0.024], [s * 0.064, 0.024, 0.02, 0.036, 0.6], [s * 0.068, 0.014, 0.085, 0.040, 0.35], [s * 0.070, 0.010, 0.120, 0.012, 0.5]], 7, () => [[PATA(s > 0 ? 2 : 3, 2), 1]], CUERNO); c.bola([s * 0.050, 0.722, 0.070], 0.0095, CA, OJO); }
    },
  },
};

const VS = /* glsl */ `
in vec4 aH, aK, iG, iE; uniform vec2 uJ[8], uZ[7]; // articulaciones (z, y); cuello, cabeza, cola, oreja, zancada, alzada, salto y altura
uniform vec3 uE; // separación de las patas, trote, asiento
mat2 gira(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void posa(out vec3 p, out vec3 n){
  p = position; n = normal; float fase = iG.x, an = min(iG.y, 1.0), ga = clamp(iG.y - 1.0, 0.0, 1.0), si = iE.z, alt = uZ[6].y;
  // orejas y cola, cabeza y cuello: cada giro se reparte según el peso y la curva sale suave
  if (aK.z < 0.0) { mat2 R = gira(aK.z * (iE.w < 0.0 ? 0.0 : -0.9 * ga + 0.16 * sin(uTime * 2.1 + 6.2832 * iG.x))); p.zy = uZ[3] + R * (p.zy - uZ[3]); n.zy = R * n.zy; }
  if (aK.z > 0.0) { float w = aK.z * iE.w * sin(uTime * 11.0 - aK.z * 1.5), c = cos(w), s = sin(w); mat2 R = gira(-aK.z * (0.75 * ga + 0.35 * step(0.01, iE.w) + 0.55 * si) + 0.10 * sin(uTime * 1.7 + 6.2832 * iG.x) * aK.z); p.zy = uZ[2] + R * (p.zy - uZ[2]); n.zy = R * n.zy; p.xz = vec2(0.0, uZ[2].x) + mat2(c, -s, s, c) * (p.xz - vec2(0.0, uZ[2].x)); n.xz = mat2(c, -s, s, c) * n.xz; }
  if (aK.x > 0.0) {
    float yw = iG.w * aK.x * 0.55, yh = iG.w * aK.y * 0.45, c = cos(yh), s = sin(yh); mat2 H = gira((-0.36 * iG.z - si * uE.z * 0.42) * aK.y + 0.02 * sin(uTime * 1.3 + 6.2832 * iG.x)), Y = mat2(c, -s, s, c);
    p.zy = uZ[1] + H * (p.zy - uZ[1]); n.zy = H * n.zy; p.xz = vec2(0.0, uZ[1].x) + Y * (p.xz - vec2(0.0, uZ[1].x)); n.xz = Y * n.xz;
    c = cos(yw); s = sin(yw); Y = mat2(c, -s, s, c); H = gira((iG.z - si * uE.z * 0.5 - ga * 0.16 * sin(6.2832 * fase)) * aK.x); p.zy = uZ[0] + H * (p.zy - uZ[0]); n.zy = H * n.zy; p.xz = vec2(0.0, uZ[0].x) + Y * (p.xz - vec2(0.0, uZ[0].x)); n.xz = Y * n.xz;
  }
  // el tronco sube, baja y cabecea con el paso; sentado, la grupa va al suelo
  vec2 C = vec2(0.0, alt * 0.75), S = uJ[0]; mat2 Bs = gira(si * uE.z), Bp = gira(ga * 0.20 * sin(6.2832 * (fase - 0.05)) + an * (1.0 - ga) * 0.02 * sin(12.566 * fase + 1.0)), B = Bp * Bs; float bob = an * (1.0 - ga) * 0.014 * alt * sin(12.566 * fase) + ga * alt * uZ[6].x * (0.5 - 0.5 * cos(12.566 * (fase - 0.165)));
  #define TRONCO(q) (C + Bp * (S + Bs * ((q) - S) - C) + vec2(0.0, bob))
  vec2 q0 = TRONCO(p.zy), m0 = B * n.zy; int k = int(aH.x + 0.5); if (aH.x < -0.5) { p.zy = q0; n.zy = m0; return; }
  // pata: el pie manda. Apoyado va hacia atrás a la velocidad del suelo; en el aire se recoge y vuelve
  bool tr = k > 1; int j = tr ? 4 : 0; vec4 paso = mix(vec4(0.75, 0.25, 0.0, 0.5), vec4(0.5, 0.0, 0.0, 0.5), uE.y), gal = vec4(0.5, 0.42, 0.0, 0.92); float P = fract(fase + mix(paso[k], gal[k], ga)), be = mix(0.62, 0.27, ga), A = mix(uZ[4].x, uZ[4].y, ga) * be * 0.5, sw = clamp((P - be) / (1.0 - be), 0.0, 1.0), al = sin(3.14159 * pow(sw, 0.8)), dz = (P < be ? 1.0 - 2.0 * P / be : -1.0 + 2.0 * smoothstep(0.0, 1.0, sw)) * A * an;
  float l1 = distance(uJ[j], uJ[j + 1]), l2 = distance(uJ[j + 1], uJ[j + 2]), l3 = distance(uJ[j + 2], uJ[j + 3]), x = k == 0 || k == 2 ? uE.x : -uE.x; vec2 F = uJ[j + 3] + vec2(dz + (tr ? si * alt * 0.24 : si * 0.02), 0.0); F.y += F.x * iE.x + x * iE.y + al * an * mix(uZ[5].x, uZ[5].y, ga);
  vec2 d3 = uJ[j + 2] - uJ[j + 3]; float t3 = atan(d3.x, d3.y) - dz / alt * 0.9 + al * an * (tr ? 0.75 : 1.05) * (0.6 + 0.5 * ga) - (tr ? si * 1.05 : 0.0);
  vec2 H0 = TRONCO(uJ[j]), T = F + l3 * vec2(sin(t3), cos(t3)), D = T - H0; float d = length(D), e = clamp(d, abs(l1 - l2) + 0.01, (l1 + l2) * 0.995); D *= e / max(d, 1e-4); float ca = clamp((l1 * l1 + e * e - l2 * l2) / (2.0 * l1 * e), -1.0, 1.0), a = atan(D.y, D.x) + (tr ? acos(ca) : -acos(ca)); vec2 H1 = H0 + l1 * vec2(cos(a), sin(a)), H2 = H0 + D;
  #define ANG(v) atan((v).y, (v).x)
  mat2 R1 = gira(a - ANG(uJ[j + 1] - uJ[j])), R2 = gira(ANG(H2 - H1) - ANG(uJ[j + 2] - uJ[j + 1])), R3 = gira(atan(d3.x, d3.y) - t3); vec3 w = aH.yzw; float w0 = 1.0 - w.x - w.y - w.z; vec2 r = p.zy, m = n.zy;
  p.zy = w0 * q0 + w.x * (H0 + R1 * (r - uJ[j])) + w.y * (H1 + R2 * (r - uJ[j + 1])) + w.z * (H2 + R3 * (r - uJ[j + 2])); n.zy = w0 * m0 + w.x * (R1 * m) + w.y * (R2 * m) + w.z * (R3 * m);
}
`;

const FS = LIT + /* glsl */ `
in vec3 vN, vW, vO, vR; flat in float vK, vV; uniform float uEsp;
float man(vec3 o, float k){ return texture(uNoiseT, o.zy * k + o.x * 0.7).g; }
float elip(vec3 o, vec3 c, vec3 r){ return 1.0 - smoothstep(0.75, 1.15, length((o - c) / r)); }
void main(){
  vec3 o = vO, n = normalize(vN), r = normalize(vR), a; float ax = abs(o.x), ro = 0.92, sp = 0.05, ao = 0.72 + 0.28 * smoothstep(-0.9, 0.3, r.y), fu = 1.0; int k = int(vK + 0.5), e = int(uEsp + 0.5);
  if (e == 0) { // rebeco de invierno: casi negro, con la cara y la garganta claras y el antifaz
    a = mix(vec3(0.040, 0.026, 0.019), vec3(0.088, 0.058, 0.040), smoothstep(-0.2, 0.7, man(o, 1.9) - 0.25 + r.y * 0.2)); a = mix(a, vec3(0.022, 0.016, 0.013), smoothstep(0.40, 0.30, o.y)); a = mix(a, vec3(0.018, 0.013, 0.011), smoothstep(0.03, 0.012, ax) * step(0.55, r.y) * step(o.z, 0.42));
    vec3 cla = vec3(0.46, 0.36, 0.25); a = mix(a, cla, elip(o, vec3(0.0, 0.86, 0.52), vec3(0.058, 0.13, 0.075))); a = mix(a, cla, elip(o, vec3(0.0, 0.60, -0.52), vec3(0.075, 0.11, 0.075)));
    float car = smoothstep(0.470, 0.525, o.z - (o.y - 1.0) * 0.25) * smoothstep(0.885, 0.93, o.y + (o.z - 0.55) * 0.3); if (car > 0.0) { vec2 s = o.zy - vec2(0.585, 1.052), u = normalize(vec2(0.18, -0.10)); float t = clamp(dot(s, u), -0.07, 0.17), b = 1.0 - smoothstep(0.016, 0.026, distance(s, u * t)); a = mix(a, mix(cla * (0.9 + 0.2 * smoothstep(1.02, 0.98, o.y)), vec3(0.030, 0.020, 0.015), max(b * smoothstep(0.012, 0.022, ax), smoothstep(1.080, 1.105, o.y))), car); } }
  else if (e == 1) { a = mix(vec3(0.46, 0.155, 0.032), vec3(0.30, 0.085, 0.022), smoothstep(0.35, 0.75, man(o, 3.0)) * step(-0.25, o.z)); vec3 bl = vec3(0.62, 0.59, 0.55); a = mix(a, bl, smoothstep(-0.35, -0.75, r.y) * step(0.12, o.y)); a = mix(a, bl, max(elip(o, vec3(0.0, 0.34, 0.27), vec3(0.055, 0.075, 0.075)), smoothstep(0.450, 0.432, o.y + (o.z - 0.40) * 0.25) * smoothstep(0.285, 0.345, o.z + (o.y - 0.42) * 0.5) * smoothstep(0.36, 0.39, o.y))); a = mix(a, bl, smoothstep(-0.585, -0.625, o.z)); a = mix(a, vec3(0.018, 0.014, 0.013), max(smoothstep(0.185, 0.135, o.y) * step(-0.24, o.z), step(0.515, o.y) * step(r.z, 0.1))); }
  else if (e == 2) { fu = 0.45; a = vec3(0.70, 0.71, 0.73) * (0.92 + 0.16 * man(o, 5.0)); a = mix(a, vec3(0.32, 0.29, 0.26), 0.55 * elip(o, vec3(0.0, 0.275, 0.225), vec3(0.05, 0.03, 0.04))); a = mix(a, vec3(0.012), smoothstep(0.405, 0.415, o.y)); }
  else if (e == 3) { vec3 bl = vec3(0.60, 0.575, 0.535), ca = mix(vec3(0.30, 0.105, 0.030), vec3(0.17, 0.055, 0.020), smoothstep(0.3, 0.7, man(o, 2.3))); float w = (man(o, 2.0) - 0.5) * 0.22; a = mix(bl, ca, smoothstep(0.50, 0.58, o.y + w + 0.10 * r.y - 0.25 * smoothstep(0.12, 0.30, o.z)) * step(o.z, 0.40)); a = mix(a, bl, smoothstep(0.17, 0.25, o.z + w * 0.6) * step(o.z, 0.40)); a = mix(a, bl, smoothstep(-0.60, -0.68, o.z));
    float car = smoothstep(0.43, 0.47, o.z - (o.y - 0.85) * 0.35) * smoothstep(0.74, 0.79, o.y + (o.z - 0.55) * 0.15); if (car > 0.0) { float lis = smoothstep(0.036, 0.020, ax - 0.03 * smoothstep(0.90, 0.98, o.y)) * smoothstep(0.52, 0.56, o.z), mor = smoothstep(0.615, 0.655, o.z + w * 0.15); vec3 b = mix(ca, bl, max(lis, mor)); b = mix(b, vec3(0.022, 0.016, 0.014), 0.90 * max(elip(o, vec3(sign(o.x) * 0.076, 0.882, 0.598), vec3(0.036, 0.034, 0.050)), max(smoothstep(0.785, 0.765, o.y) * smoothstep(0.64, 0.67, o.z) * smoothstep(0.012, 0.03, ax) * 0.8, smoothstep(0.150, 0.165, ax) * 0.8))); a = mix(a, b, car); } }
  else { a = mix(vec3(0.016, 0.018, 0.024), vec3(0.66, 0.66, 0.66), smoothstep(0.10, 0.45, r.z) * smoothstep(0.135, 0.115, ax) * step(o.y, 0.60)); a = mix(a, vec3(0.80, 0.40, 0.03), elip(o, vec3(sign(o.x) * 0.060, 0.665, 0.020), vec3(0.030, 0.042, 0.036)) + 0.55 * elip(o, vec3(0.0, 0.565, 0.10), vec3(0.09, 0.04, 0.05))); ro = 0.8; sp = 0.08; fu = 0.25; }
  float h = texture(uNoiseT, vec2(o.x * 9.0 + o.y * 7.0, o.z * 2.2 - o.y * 1.4)).r + texture(uNoiseT, vec2(o.x * 17.0 + o.y * 15.0, o.z * 5.0)).g * 0.6; n = normalize(n + fu * 0.22 * (h - 0.8) * vec3(1.0, 0.6, -0.7)); a *= mix(1.0, 0.66 + 0.42 * h, fu); vec3 luz = vec3(0.0), V = normalize(uCam - vW);
  if (k == ${CUERNO}) { a = e == 4 ? (o.y > 0.6 ? vec3(0.42, 0.16, 0.03) : vec3(0.03, 0.028, 0.03)) : vec3(0.016, 0.014, 0.013); ro = 0.4; sp = 0.35; fu = 0.0; } else if (k == ${OJO}) { a = vec3(0.012, 0.008, 0.006); ro = 0.05; sp = 0.95; fu = 0.0; luz = uSunCol * 0.10 * smoothstep(0.90, 0.97, dot(n, normalize(V + vec3(0.25, 0.75, 0.0)))) + vec3(0.55, 1.0, 0.45) * uNight * uHead.w * pow(max(dot(normalize(uHead.xyz - vW), n), 0.0), 3.0) * (e == 4 ? 0.0 : 1.4); }
  else if (k == ${MADERA}) { float t = fract(atan(o.y - 0.462, o.z - 0.600) * 1.5915); a = mix(vec3(0.33, 0.165, 0.062), vec3(0.19, 0.085, 0.030), man(o.yxz * vec3(1.0, 3.0, 1.0), 2.0)) * (0.55 + 0.45 * smoothstep(0.0, 0.09, min(t, 1.0 - t))); float x = max(1.0 - smoothstep(0.005, 0.010, abs(o.x)), 1.0 - smoothstep(0.005, 0.010, abs(o.y - 0.468))) * step(abs(o.x), 0.024) * step(abs(o.y - 0.468), 0.024) * step(0.62, o.z); a = mix(a, vec3(0.70, 0.02, 0.02), x); ro = 0.5; sp = 0.2; fu = 0.0; } else if (k == ${LENGUA}) { a = vec3(0.62, 0.16, 0.15); ro = 0.35; sp = 0.3; fu = 0.0; } else if (k == ${CUERO}) { a = vec3(0.42, 0.030, 0.022); ro = 0.5; sp = 0.22; fu = 0.0; } else if (k == ${METAL}) { a = vec3(0.50, 0.36, 0.13); ro = 0.22; sp = 0.8; fu = 0.0; }
  vec3 c = lit(a * (0.92 + 0.16 * vV), n, vW, 1.0, ao, ro, sp, fu * 0.35) + luz; c += (uZen * 0.5 + uSunCol * 0.06) * fu * (a + 0.04) * pow(1.0 - max(dot(n, V), 0.0), 3.0) * ao; outColor = finish(applyFog(c, vW), 1.0);
}`;

/** Un lote por especie: con detalle de cerca, ligero de lejos y la sombra siempre ligera. Solo se dibujan los animales apuntados en el fotograma. */
export class Bicho {
  constructor(nombre) {
    const F = (this.f = FICHAS[nombre]), z = (a) => new THREE.Vector2(a[1], a[0]), [cerca, lejos] = [1, 1.9].map((q) => { const c = new Cuerpo(q); F.hace(c); return c.geo(); }); this.nombre = nombre; this.group = new THREE.Group();
    const uniforms = { uEsp: { value: F.n }, uJ: { value: [...F.J, ...F.K].map(z) }, uZ: { value: [z(F.cu), z(F.ca), z(F.co), z(F.or), new THREE.Vector2(...F.zan), new THREE.Vector2(...F.alza), new THREE.Vector2(F.salto, F.alt)] }, uE: { value: new THREE.Vector3(F.x, F.trote, F.sienta) } };
    const m = mat({ uniforms, vs: VS + 'out vec3 vN, vW, vO, vR; flat out float vK, vV; void main(){ vec3 p, n; posa(p, n); vec4 w = instanceMatrix * vec4(p, 1.0); vW = w.xyz; vN = mat3(instanceMatrix) * n; vO = position; vR = normal; vK = aK.w; vV = fract(instanceMatrix[1][1] * 7.3); gl_Position = projectionMatrix * viewMatrix * w; }', fs: FS });
    const d = mat({ uniforms, side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, defines: { SHADOWS: 0 }, vs: VS + 'void main(){ vec3 p, n; posa(p, n); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p, 1.0); }', fs: 'void main(){ outColor = vec4(1.0); }' });
    this.lotes = [cerca, lejos].map((g) => { const A = [16, 4, 4].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(F.max * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; }), s = new THREE.BufferGeometry(); for (const k in lejos.attributes) s.setAttribute(k, lejos.attributes[k]); s.setIndex(lejos.index); const L = [[g, m], [s, d]].map(([ge, ma], i) => { ge.setAttribute('iG', A[1]); ge.setAttribute('iE', A[2]); const o = new THREE.InstancedMesh(ge, ma, F.max); o.instanceMatrix = A[0]; o.frustumCulled = false; o.visible = false; if (i) o.layers.set(SHADOW_LAYER); this.group.add(o); return o; }); return { A, L, n: 0 }; });
  }
  begin() { for (const l of this.lotes) l.n = 0; }
  /** m: matriz; fase; marcha 0 quieto, 1 al paso, 2 al galope; cuello (cabeceo) y giro de la cabeza; pendiente a lo largo y a lo ancho; sentado; cola. */
  pon(m, lejos, fase, marcha, cuello, giro, lar, anc, sentado, cola) { const l = this.lotes[lejos ? 1 : 0]; if (l.n >= this.f.max) return; const i = l.n++, [M, g, e] = l.A.map((a) => a.array), o = i * 4; m.toArray(M, i * 16); g[o] = fase; g[o + 1] = marcha; g[o + 2] = cuello; g[o + 3] = giro; e[o] = lar; e[o + 1] = anc; e[o + 2] = sentado; e[o + 3] = cola; }
  end() { for (const l of this.lotes) { for (const o of l.L) { o.visible = l.n > 0; o.count = l.n; } if (l.n) for (const a of l.A) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * a.itemSize); a.needsUpdate = true; } } }
}
