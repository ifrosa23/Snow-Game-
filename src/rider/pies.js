// Botas: la de invierno (puntera, cordones y suela de tacos) y la de esquí (casco de plástico, ganchos y suela normalizada). Se hace la izquierda y la otra es su espejo.
import { cone, ell, box, shape, nets } from './sdf.js';
import { curva, junta, rejilla, cinta } from './casco.js';

const st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const par = (m) => junta(m, { P: m.P.map((v, i) => (i % 3 ? v : -v)), N: m.N.map((v, i) => (i % 3 ? v : -v)), I: m.I.map((_, i, a) => a[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]) });
/** Volumen que vale para los dos pies. */
const doble = (s) => ({ lo: [-s.hi[0], s.lo[1], s.lo[2]], hi: s.hi, f: (x, y, z) => s.f(Math.abs(x), y, z) });
/** La puntera se levanta un poco, como en cualquier bota andada. */
const sube = (z) => 0.012 * st(0.085, 0.178, z);

// ---------------------------------------------------------------- Bota de invierno
const CANA = (() => {
  const s = shape([
    ell([0.1470, 0.050, 0.119], [0.0450, 0.0405, 0.0550]), ell([0.1510, 0.046, 0.074], [0.0495, 0.0500, 0.0780]), // puntera y planta
    cone([0.1500, 0.064, 0.058], [0.1490, 0.128, -0.006], 0.0385, 0.0465), ell([0.1490, 0.060, -0.058], [0.0385, 0.0620, 0.0500]), // empeine y talón
    cone([0.1490, 0.125, -0.022], [0.1490, 0.235, -0.015], 0.0490, 0.0540), cone([0.1490, 0.100, 0.052], [0.1490, 0.225, 0.030], 0.0130, 0.0190), // caña y lengüeta
  ], 0.020, { clip: (x, y) => Math.max(0.029 - y, y - 0.226) }); return { ...s, hi: [s.hi[0], 0.24, s.hi[2]], f: (x, y, z) => s.f(x, y - sube(z), z) };
})();
export const volBota = () => doble(CANA);
export const bota = (h) => par(nets(CANA, h > 0.03 ? 0.021 : h > 0.025 ? 0.0120 : 0.0102));

const ANCHO = curva([[-0.112, 0.001], [-0.106, 0.0185], [-0.094, 0.0305], [-0.075, 0.0375], [-0.045, 0.0400], [-0.010, 0.0375], [0.030, 0.0405], [0.070, 0.0490], [0.100, 0.0510], [0.128, 0.0470], [0.150, 0.0390], [0.166, 0.0265], [0.1745, 0.0140], [0.178, 0.001]]);
const EJE = curva([[-0.112, 0.1490], [-0.030, 0.1490], [0.060, 0.1515], [0.110, 0.1495], [0.178, 0.1440]]), canto = (z, s) => EJE(z) + s * ANCHO(z);
/** Losa con un contorno en planta, anillos [altura, cuánto sale] y tapa por debajo. */
function losa(L, anillos, sub = () => 0) {
  const n = L.length, nor = L.map((_, i) => { const a = L[(i + n - 1) % n], b = L[(i + 1) % n], x = b[1] - a[1], z = a[0] - b[0], l = Math.hypot(x, z) || 1; return [x / l, z / l]; }), c = L.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]), sg = Math.sign(L.reduce((s, p, i) => s + (p[0] - c[0]) * nor[i][0] + (p[1] - c[1]) * nor[i][1], 0)) || 1;
  const F = anillos.map(([y, o]) => L.map(([x, z], i) => [x + nor[i][0] * o * sg, y + sub(z), z + nor[i][1] * o * sg])), m = rejilla(F, n, true); let s = 0; for (let i = 0; i < m.P.length; i += 3) s += m.N[i] * (m.P[i] - c[0]) + m.N[i + 2] * (m.P[i + 2] - c[1]); if (s < 0) { m.N = m.N.map((v) => -v); for (let i = 0; i < m.I.length; i += 3) [m.I[i + 1], m.I[i + 2]] = [m.I[i + 2], m.I[i + 1]]; }
  const t = { P: [], N: [], I: [] }, B = F[F.length - 1]; for (const p of B) { t.P.push(...p); t.N.push(0, -1, 0); } let ar = 0; for (let i = 0; i < n; i++) { const a = L[i], b = L[(i + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; } for (let i = 0; i < n / 2 - 1; i++) { const a = i, b = i + 1, d = (n - i) % n, e = n - i - 1, q = ar > 0 ? [a, b, e, a, e, d] : [a, e, b, a, d, e]; for (let k = 0; k < 6; k += 3) if (new Set(q.slice(k, k + 3)).size === 3) t.I.push(...q.slice(k, k + 3)); } return junta(m, t);
}
/** Taco de seis caras con esquinas dadas: planta a, b, c, d (en orden) entre dos alturas. */
function taco(Q, y0, y1, sub) {
  const o = { P: [], N: [], I: [] }, V = [...Q.map(([x, z]) => [x, y0 + sub(z), z]), ...Q.map(([x, z]) => [x, y1 + sub(z), z])], m = V.reduce((s, p) => s.map((v, i) => v + p[i] / 8), [0, 0, 0]); for (const c of [[0, 1, 2, 3], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
    const [a, b, d] = [V[c[0]], V[c[1]], V[c[3]]], u = b.map((v, i) => v - a[i]), w = d.map((v, i) => v - a[i]); let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n), f = n[0] * (a[0] - m[0]) + n[1] * (a[1] - m[1]) + n[2] * (a[2] - m[2]) < 0; n = n.map((v) => (f ? -v : v) / l); const k = o.P.length / 3; for (const i of c) { o.P.push(...V[i]); o.N.push(...n); } o.I.push(...(f ? [k, k + 2, k + 1, k, k + 3, k + 2] : [k, k + 1, k + 2, k, k + 2, k + 3]));
  } return o;
}
/** Suela de goma: contorno del pie, tacón separado y tacos por el borde. */
export function suela(h) {
  const Z = h > 0.03 ? [-0.112, -0.094, -0.03, 0.06, 0.12, 0.158, 0.178] : [-0.112, -0.1085, -0.100, -0.087, -0.068, -0.040, -0.008, 0.026, 0.056, 0.082, 0.106, 0.130, 0.149, 0.163, 0.172, 0.1768, 0.178], L = [...Z.map((z) => [canto(z, 1), z]), ...Z.slice(1, -1).reverse().map((z) => [canto(z, -1), z])];
  const m = [losa(L, [[0.0385, -0.0040], [0.0380, 0.0012], [0.0330, 0.0034], [0.0225, 0.0030], [0.0135, 0.0004]], sube)], bajo = [];
  if (h > 0.03) bajo.push([-0.106, -0.036], [0.012, 0.150]); else for (let i = 0; i < 3; i++) bajo.push([-0.1045 + i * 0.0245, -0.1045 + i * 0.0245 + 0.0175]); if (h <= 0.03) for (let i = 0; i < 6; i++) bajo.push([0.012 + i * 0.0250, 0.012 + i * 0.0250 + 0.0178]);
  for (const [a, b] of bajo) for (const s of [1, -1]) { const w = (z) => Math.min(0.024, ANCHO(z) * 0.72), g = s * 0.0030; m.push(taco([[canto(a, s) + g, a], [canto(b, s) + g, b], [canto(b, s) - s * w(b), b + 0.003], [canto(a, s) - s * w(a), a + 0.003]], 0.0005, 0.0165, sube)); } return par(junta(...m));
}
export const volSuela = () => { const s = shape([box([0.1495, 0.020, 0.033], [0.048, 0.0175, 0.143], 0.012)], 0.01); return doble(s); };

// ---------------------------------------------------------------- Bota de esquí
const PLAST = shape([
  box([0.1500, 0.0640, 0.1060], [0.0490, 0.0375, 0.0745], 0.0290), cone([0.1500, 0.0760, 0.0880], [0.1500, 0.1480, 0.0020], 0.0425, 0.0480), // caja de los dedos y empeine
  box([0.1500, 0.0600, 0.0200], [0.0460, 0.0330, 0.1000], 0.0260), box([0.1500, 0.0720, -0.0560], [0.0425, 0.0460, 0.0590], 0.0300), ell([0.1500, 0.1240, -0.0160], [0.0535, 0.0560, 0.0590]), // puente, talón y tobillo
], 0.018, { clip: (x, y) => 0.0265 - y });
const CUELLO = shape([cone([0.1500, 0.1500, -0.0150], [0.1490, 0.2600, 0.0170], 0.0585, 0.0560)], 0.01, { clip: (x, y, z) => Math.max(0.124 - 0.30 * Math.max(0, z) + 0.10 * Math.max(0, -z - 0.02) - y, y - 0.236) });
export const volPlast = () => doble(PLAST), volCuello = () => doble(CUELLO);
export const plastico = (h) => par(nets(PLAST, h > 0.03 ? 0.022 : 0.0105)), cuello = (h) => par(nets(CUELLO, h > 0.03 ? 0.024 : 0.0125));
/** Punto del casco en un corte inclinado: a = 0 arriba, positivo hacia fuera. */
function corte(z0, inc, a, s) { const d = [Math.sin(a), Math.cos(a) * Math.cos(inc), Math.cos(a) * Math.sin(inc)], o = [0.15, 0.062, z0]; let r = 0.02; for (let i = 0; i < 60; i++) { const e = s.f(o[0] + d[0] * r, o[1] + d[1] * r, o[2] + d[2] * r); if (e > -2e-4) break; r += Math.max(3e-4, -e * 0.8); } return o.map((v, i) => v + d[i] * (r + 0.0006)); }
/** Ganchos: palanca por fuera, tirante de alambre por encima y cremallera por dentro. */
export function ganchos(h) {
  const m = []; for (const [z0, inc, k] of [[0.112, 0.10, 1], [0.072, 0.42, 1.06]]) {
    const L = (a0, a1, n) => Array.from({ length: n }, (_, i) => corte(z0, inc, (a0 + ((a1 - a0) * i) / (n - 1)) * k, PLAST)), c = [0.15, 0.062, z0], f = h > 0.03 ? 3 : 7;
    m.push(cinta(L(-1.30, -0.62, f), 0.0125, 0.0036, c), cinta(L(0.52, 1.28, f), (t) => 0.0175 - 0.0050 * t, 0.0078, c)); if (h > 0.03) m.push(cinta(L(-0.72, 0.60, 4), 0.012, 0.003, c)); else for (const d of [-0.0062, 0.0062]) m.push(cinta(L(-0.72, 0.60, 9).map((p) => [p[0], p[1], p[2] + d]), 0.0032, 0.0034, c));
  } return par(junta(...m));
}
export const volGanchos = () => doble(shape([ell([0.15, 0.09, 0.09], [0.03, 0.01, 0.03])], 0.01));
/** Suela normalizada: tacón y puntera, con el puente hueco. */
export function normal(h) {
  const n = h > 0.03 ? 3 : 7, arco = (z, r, s) => Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + (Math.PI * i) / (n - 1); return [0.15 + Math.sin(a) * 0.0345, z + s * (Math.cos(a) ** 0.7) * r]; }), T = [[0.15 - 0.0345, 0.098], ...arco(0.150, 0.038, 1), [0.15 + 0.0345, 0.098]], C = [[0.15 + 0.0345, -0.052], ...arco(-0.088, 0.036, -1).reverse(), [0.15 - 0.0345, -0.052]], A = [[0.0290, -0.0030], [0.0285, 0], [0.0075, 0], [0.0045, -0.0025]];
  const V = [[0.15 - 0.040, -0.075], [0.15 - 0.044, 0.02], [0.15 - 0.046, 0.12], [0.15 + 0.046, 0.12], [0.15 + 0.044, 0.02], [0.15 + 0.040, -0.075]]; return par(junta(losa(T, A), losa(C, A), losa(V, [[0.034, 0], [0.0185, -0.002]])));
}
export const volNormal = () => doble(shape([box([0.15, 0.017, 0.14], [0.034, 0.012, 0.046], 0.008), box([0.15, 0.017, -0.085], [0.034, 0.012, 0.036], 0.008)], 0.006));
