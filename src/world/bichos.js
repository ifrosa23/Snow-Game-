// Animales de papel plegado: un cuerpo, un cuello con su cabeza y cuatro patas que giran en la cadera. Metros, morro hacia +z.
import { Forma, matiz } from '../motor/forma.js';
import { Matrix4 } from '../motor/mates.js';
import { TAU, clamp } from '../core/util.js';

/** J y K: alto y fondo de los hombros y de las caderas; x: separación; cu: dónde nace el cuello; alt: alzada; zan: zancada al paso y al galope; vel: metros por segundo. */
export const FICHAS = {
  rebeco: { J: [0.60, 0.24], K: [0.60, -0.33], x: 0.10, cu: [0.68, 0.28], alt: 0.78, zan: [0.95, 3.1], salto: 0.30, vel: [1.1, 7.6], trote: 0, sienta: 0.75 },
  zorro: { J: [0.29, 0.17], K: [0.29, -0.19], x: 0.055, cu: [0.335, 0.2], alt: 0.38, zan: [0.62, 1.7], salto: 0.17, vel: [2.6, 9], trote: 1, sienta: 0.75 },
  liebre: { J: [0.17, 0.1], K: [0.17, -0.12], x: 0.045, cu: [0.21, 0.13], alt: 0.27, zan: [0.7, 1.9], salto: 0.3, vel: [0.7, 9.5], trote: 0, sienta: 0.5 },
  perro: { J: [0.50, 0.27], K: [0.50, -0.33], x: 0.13, cu: [0.62, 0.31], alt: 0.72, zan: [0.95, 2.5], salto: 0.17, vel: [1.6, 9.5], trote: 1, sienta: 0.8, cola: [0.60, -0.46] },
  pinguino: { J: [0.12, 0.02], K: [0.12, 0], x: 0.062, cu: [0.6, 0], alt: 0.3, zan: [0.24, 0.6], salto: 0, vel: [0.5, 1.6], trote: 1, sienta: 0 },
};
/** Tronco de caras por secciones [z, y, medio ancho, medio alto, color, color de abajo]. */
function lomo(f, S, n = 7) { const p = ([z, y, w, h], i) => { const a = ((i + 0.5) / n) * TAU; return [Math.sin(a) * w, y - Math.cos(a) * h, z]; }; for (let k = 0; k + 1 < S.length; k++) for (let i = 0; i < n; i++) { const c = Math.cos(((i + 1) / n) * TAU); f.cara([p(S[k], i), p(S[k], i + 1), p(S[k + 1], i + 1), p(S[k + 1], i)].reverse(), c > 0.55 && S[k][5] ? S[k][5] : S[k][4]); } const A = [], B = []; for (let i = 0; i < n; i++) { A.push(p(S[0], i)); B.push(p(S[S.length - 1], n - 1 - i)); } f.cara(A, S[0][4]).cara(B, S[S.length - 2][4]); return f; }
const pata = (l, r0, r1, col, pie, zarpa = 0) => { const f = new Forma().barra([0, 0.04, 0], [0, -l * 0.5, -0.01], r0, col, 5, { r1: (r0 + r1) / 2 }).barra([0, -l * 0.5, -0.01], [0, -l + 0.03, 0], (r0 + r1) / 2, col, 5, { r1, tapas: false }); return f.caja(r1 * 2.3, 0.05 + zarpa * 0.4, r1 * 2.6 + zarpa, 0, -l + 0.025 + zarpa * 0.2, r1 * 0.3 + zarpa * 0.3, pie, { ax: 0.8, az: 0.8 }); };

const HAZ = {
  rebeco() {
    const o = 0x5b4232, c = 0xd9c3a0, n = 0x33261f, C = lomo(new Forma(), [[-0.50, 0.66, 0.06, 0.08, c], [-0.42, 0.64, 0.14, 0.15, o, matiz(o, 0.85)], [-0.18, 0.61, 0.15, 0.17, o, matiz(o, 0.8)], [0.14, 0.60, 0.15, 0.19, matiz(o, 0.92), matiz(o, 0.75)], [0.32, 0.62, 0.11, 0.16, matiz(o, 0.92)], [0.40, 0.66, 0.05, 0.08, o]]); C.caja(0.05, 0.05, 0.14, 0, 0.73, -0.50, n, { rx: 0.5 });
    const K = new Forma(); K.barra([0, -0.04, -0.02], [0, 0.32, 0.18], 0.115, o, 6, { r1: 0.07 }).barra([0, 0.02, 0.09], [0, 0.26, 0.21], 0.05, c, 5, { r1: 0.04 }); K.pon(0, 0.36, 0.22, 0, 0.42).caja(0.115, 0.13, 0.17, 0, 0, 0, c, { az: 0.9 }).caja(0.08, 0.085, 0.16, 0, -0.018, 0.15, c, { ax: 0.9 }).caja(0.05, 0.045, 0.02, 0, 0.01, 0.235, n); for (const s of [1, -1]) K.caja(0.012, 0.045, 0.2, s * 0.058, 0.01, 0.06, n).caja(0.05, 0.10, 0.02, s * 0.075, 0.07, -0.07, o, { rz: -s * 0.8 }).tubo([[s * 0.03, 0.06, -0.01], [s * 0.04, 0.22, 0.0], [s * 0.05, 0.27, -0.05], [s * 0.055, 0.235, -0.09]], 0.012, 0x201a18, 4); K.quita(); return { C, K, P: pata(0.6, 0.06, 0.026, matiz(o, 0.8), n) };
  },
  zorro() {
    const o = 0xd9732c, b = 0xf4ece0, n = 0x2e2320, C = lomo(new Forma(), [[-0.27, 0.315, 0.04, 0.05, o], [-0.2, 0.31, 0.08, 0.085, o, b], [0.0, 0.305, 0.08, 0.085, o, b], [0.17, 0.31, 0.085, 0.10, o, b], [0.26, 0.33, 0.04, 0.06, o]]); lomo(C, [[-0.80, 0.26, 0.015, 0.02, b], [-0.70, 0.27, 0.06, 0.06, b], [-0.60, 0.28, 0.085, 0.08, o], [-0.40, 0.31, 0.065, 0.06, o], [-0.25, 0.33, 0.03, 0.03, o]], 6);
    const K = new Forma(); K.barra([0, -0.03, -0.02], [0, 0.10, 0.10], 0.07, o, 6, { r1: 0.055 }); K.caja(0.12, 0.10, 0.11, 0, 0.125, 0.14, o, { ax: 0.8 }).caja(0.115, 0.045, 0.10, 0, 0.09, 0.15, b).barra([0, 0.115, 0.18], [0, 0.10, 0.29], 0.038, o, 5, { r1: 0.014 }).caja(0.025, 0.02, 0.02, 0, 0.105, 0.29, n); for (const s of [1, -1]) K.lamina([[s * 0.015, 0.17, 0.13], [s * 0.065, 0.165, 0.12], [s * 0.05, 0.25, 0.11]], n, o).caja(0.016, 0.016, 0.01, s * 0.032, 0.135, 0.198, n); return { C, K, P: pata(0.29, 0.032, 0.017, n, n, 0.02) };
  },
  liebre() {
    const b = 0xf3f1ee, g = 0xd8d2cc, C = lomo(new Forma(), [[-0.24, 0.17, 0.03, 0.04, b], [-0.18, 0.18, 0.075, 0.09, b, g], [-0.05, 0.19, 0.075, 0.09, b, g], [0.09, 0.18, 0.055, 0.07, b, g], [0.16, 0.2, 0.03, 0.04, b]]); C.bola(0.035, 0, 0.18, -0.255, b, 5, 3);
    const K = new Forma(); K.caja(0.07, 0.07, 0.11, 0, 0.055, 0.045, b, { ax: 0.8, az: 0.8 }).caja(0.02, 0.012, 0.01, 0, 0.055, 0.1, 0xc98d86); for (const s of [1, -1]) K.lamina([[s * 0.008, 0.085, 0.02], [s * 0.035, 0.085, 0.01], [s * 0.045, 0.19, -0.03], [s * 0.022, 0.20, -0.03]], 0xe4b9b0, b).caja(0.012, 0.018, 0.016, s * 0.036, 0.065, 0.06, 0x2a201c).caja(0.03, 0.025, 0.012, s * 0.036, 0.19, -0.031, 0x3a3230); return { C, K, P: pata(0.17, 0.03, 0.017, b, b, 0.05) };
  },
  perro() {
    const b = 0xf6f0e6, o = 0xb5642c, n = 0x38261d, r = 0xe2342c, C = lomo(new Forma(), [[-0.48, 0.56, 0.08, 0.10, o], [-0.38, 0.55, 0.17, 0.18, o, b], [-0.1, 0.54, 0.185, 0.19, o, b], [0.12, 0.55, 0.19, 0.20, b, b], [0.34, 0.58, 0.16, 0.20, b, b], [0.44, 0.62, 0.08, 0.10, b]]);
    const K = new Forma(); K.barra([0, -0.10, -0.04], [0, 0.16, 0.10], 0.15, b, 7, { r1: 0.12 }).barra([0, 0.02, 0.0], [0, 0.07, 0.03], 0.155, r, 8, { r1: 0.15 }).barra([-0.06, -0.10, 0.17], [0.06, -0.10, 0.17], 0.055, 0xa8683a, 8).barra([-0.045, -0.10, 0.17], [-0.03, -0.10, 0.17], 0.059, 0xf5c542, 8).barra([0.03, -0.10, 0.17], [0.045, -0.10, 0.17], 0.059, 0xf5c542, 8);
    lomo(K, [[0.03, 0.235, 0.05, 0.06, o], [0.08, 0.25, 0.115, 0.105, o, b], [0.19, 0.25, 0.128, 0.118, o, b], [0.275, 0.232, 0.095, 0.09, o, b]], 9); lomo(K, [[0.255, 0.195, 0.086, 0.074, b], [0.35, 0.188, 0.078, 0.064, b], [0.422, 0.186, 0.045, 0.045, b]], 8); K.caja(0.05, 0.02, 0.17, 0, 0.352, 0.20, b, { rx: 0.28 }).caja(0.065, 0.045, 0.03, 0, 0.232, 0.425, n).caja(0.06, 0.012, 0.09, 0, 0.115, 0.36, 0xe0776f); for (const s of [1, -1]) { const E = [[0.09, 0.345, 0.15], [0.15, 0.30, 0.09], [0.178, 0.19, 0.10], [0.168, 0.115, 0.145], [0.155, 0.13, 0.20], [0.128, 0.27, 0.215]].map(([x, y, z]) => [s * x, y, z]); K.lamina(E, matiz(o, 0.68)); K.bola(0.02, s * 0.062, 0.272, 0.272, 0x241812, 6, 4); }
    return { C, K, P: pata(0.5, 0.075, 0.05, b, b, 0.05), Q: new Forma().barra([0, 0, 0], [0, 0.10, -0.22], 0.05, o, 5, { r1: 0.075 }).barra([0, 0.10, -0.22], [0, 0.30, -0.36], 0.075, b, 5, { r1: 0.02 }) };
  },
  pinguino() {
    const n = 0x2a313c, b = 0xf7f5ef, a = 0xffa52a, C = new Forma(); C.torno([[0.07, 0.03], [0.14, 0.09], [0.155, 0.24], [0.13, 0.42], [0.085, 0.54], [0.09, 0.62], [0.075, 0.69], [0.02, 0.73]], 10, (j, i) => ((i === 9 || i === 0 || i === 1 || i === 8) && j < 4 ? b : j === 4 && (i === 9 || i === 0) ? a : n), { sz: 0.92 });
    for (const s of [1, -1]) C.caja(0.03, 0.30, 0.10, s * 0.165, 0.33, 0, n, { rz: s * 0.16, ax: 0.8 }).caja(0.075, 0.03, 0.13, s * 0.062, 0.018, 0.07, a).caja(0.02, 0.022, 0.012, s * 0.04, 0.66, 0.079, b); C.barra([0, 0.635, 0.06], [0, 0.615, 0.16], 0.024, a, 4, { r1: 0.005 }); return { C };
  },
};
/** Apunta las piezas de cada especie: C, cuerpo; K, cuello y cabeza; P, pata; Q, cola; y L, entero y quieto para lejos. */
export function formas(K) {
  for (const k in HAZ) { const S = HAZ[k](), F = FICHAS[k]; for (const e in S) K.mete(k + e, S[e]); const L = new Forma().mete(S.C); if (S.K) { L.pon(0, F.cu[0], F.cu[1]).mete(S.K).quita(); for (const [q, s] of [[F.J, 1], [F.J, -1], [F.K, 1], [F.K, -1]]) L.pon(s * F.x, q[0], q[1]).mete(S.P).quita(); } K.mete(k + 'L', L); }
}

const h = new Matrix4(), H = h.elements;
/** Una pieza colgada de otra: giro rx (cabeceo) y ry (a los lados) alrededor de (x, y, z), estirada sy en alto. */
function cuelga(E, x, y, z, rx, ry = 0, sy = 1) {
  const c = Math.cos(rx), s = Math.sin(rx), a = Math.cos(ry), b = Math.sin(ry), A = [a, 0, -b, b * s * sy, c * sy, a * s * sy, b * c, -s, a * c]; // columnas: izquierda, arriba y morro
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) H[j * 4 + i] = E[i] * A[j * 3] + E[4 + i] * A[j * 3 + 1] + E[8 + i] * A[j * 3 + 2]; for (let i = 0; i < 3; i++) H[12 + i] = E[i] * x + E[4 + i] * y + E[8 + i] * z + E[12 + i]; return h;
}
const PASO = [0.75, 0.25, 0.0, 0.5], TROTE = [0.5, 0.0, 0.0, 0.5], GALOPE = [0.5, 0.42, 0.0, 0.92], m2 = new Matrix4();
/** Dibuja uno. m: su sitio; fase y marcha: 0 quieto, 1 al paso, 2 al galope; cue y gir: cabeza arriba o abajo y a los lados; lar: lo que la ladera se inclina de más; si: sentado; cola. */
export function dibuja(K, e, m, lejos, fase, marcha, cue, gir, lar, si, cola, s = 1) {
  if (lejos) { K.copia(e + 'L', m, -1, -1, 0, 1, s); return; } if (e === 'pinguino') { K.copia('pinguinoC', m, -1, -1, 0, 1, s); return; }
  const F = FICHAS[e], an = Math.min(marcha, 1), ga = clamp(marcha - 1), E0 = m.elements, bob = ga * F.alt * F.salto * (0.5 - 0.5 * Math.cos(TAU * (fase - 0.165))) + an * (1 - ga) * 0.015 * F.alt * Math.sin(2 * TAU * fase), pi = -ga * 0.2 * Math.sin(TAU * (fase - 0.05)) - si * F.sienta, baja = si * F.K[0] * 0.55;
  m2.copy(cuelga(E0, 0, F.K[0] - baja + bob, F.K[1], pi)); const E = m2.elements, y0 = -F.K[0], z0 = -F.K[1]; for (let i = 0; i < 3; i++) E[12 + i] += E[4 + i] * y0 + E[8 + i] * z0; // el tronco gira en la cadera
  K.copia(e + 'C', m2, -1, -1, 0, 1, s); K.copia(e + 'K', cuelga(E, 0, F.cu[0], F.cu[1], -cue - pi * 0.6, gir * 0.9), -1, -1, 0, 1, s); if (F.cola) K.copia(e + 'Q', cuelga(E, 0, F.cola[0], F.cola[1], -0.3 + ga * 0.5, cola * Math.sin(performance.now() * 0.012)), -1, -1, 0, 1, 0);
  const zan = F.zan[0] + (F.zan[1] - F.zan[0]) * ga, be = 0.62 - 0.35 * ga, A = Math.atan((zan * be * 0.5) / F.alt) * an;
  for (let k = 0; k < 4; k++) {
    const q = k < 2 ? F.J : F.K, P = (fase + (F.trote ? TROTE : PASO)[k] * (1 - ga) + GALOPE[k] * ga) % 1, t = P < be ? 1 - (2 * P) / be : -1 + 2 * ((P - be) / (1 - be)), al = P < be ? 0 : Math.sin(Math.PI * ((P - be) / (1 - be))), x = (k & 1 ? -1 : 1) * F.x; // el pie va hacia atrás con el suelo y vuelve recogido
    const hx = E[8] * q[1] + E[4] * q[0] + E[12] + E[0] * x, hy = E[9] * q[1] + E[5] * q[0] + E[13] + E[1] * x, hz = E[10] * q[1] + E[6] * q[0] + E[14] + E[2] * x, dy = (hx - E0[12]) * E0[4] + (hy - E0[13]) * E0[5] + (hz - E0[14]) * E0[6], esc = E0[4] * E0[4] + E0[5] * E0[5] + E0[6] * E0[6], alto = dy / esc - lar * q[1], sen = k > 1 ? si : 0; // de la cadera al suelo
    const sy = clamp((alto / F[k < 2 ? 'J' : 'K'][0]) / Math.max(0.6, Math.cos(t * A)) * (1 - 0.32 * al * an) * (1 - 0.25 * sen), 0.3, 1.35); H[12] = hx; cuelga(E0, 0, 0, 0, -t * A - sen * 0.9 + lar * 0.3, 0, sy); H[12] = hx; H[13] = hy; H[14] = hz; K.copia(e + 'P', h, -1, -1, 0, 1, 0);
  }
}
