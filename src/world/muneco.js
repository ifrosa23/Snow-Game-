// Muñeco de nieve: tres bolas hechas a mano, nada redondas, sobre un montón de nieve apretada; carbones, zanahoria, brazos de rama, bufanda de rayas y chistera con su poco de nieve.
import { ACABADO as K, rgb } from '../gfx/geo.js';
import { TAU } from '../core/util.js';

const PI = Math.PI, NIEVE = [0.60, 0.62, 0.66], FIELTRO = rgb(0x17181d), CARBON = rgb(0x1a1b1f), RAMA = rgb(0x4b3423), LANA = rgb(0xe6e2d8);
const zana = (t, i) => { const k = (i & 1 ? 0.80 : 1.0) * (1 - 0.15 * t); return [0.76 * k, 0.17 * k, 0.012 * k]; };

/** Bola de nieve apretada con las manoplas. */
function bola(b, R, x, y, z, s, nu, nv, { sy = 1 } = {}) {
  b.mat(K.NIEVE).grid(nu, nv, (u, v) => {
    const a = u * TAU - PI / 2, e = (v - 0.5) * PI, c = Math.cos(e), q = 1 + (0.045 * Math.sin(3 * a + s) * Math.cos(2.6 * e + s * 1.7) + 0.030 * Math.sin(5 * a - 3.1 * e + s * 2.3) * c + 0.014 * Math.sin(11 * a + 7 * e + s * 4.1) * c);
    return [x + Math.cos(a) * c * R * q, y + Math.sin(e) * R * q * sy, z + Math.sin(a) * c * R * q];
  }, NIEVE, { up: [0, 0, 1] }).mat(0);
}
/** Zanahoria a lo largo de y, algo torcida. */
export function zanahoria(b, n = 8) { b.tube(Array.from({ length: 8 }, (_, i) => { const t = i / 7; return [0.02 * Math.sin(t * 2.6), t * 0.36 - 0.16, 0.014 * t]; }), (t) => 0.050 * Math.pow(1 - t, 0.75) + 0.004, n, zana); }
/** Chistera; el origen queda en la base del ala. T = color de la cinta. */
export function chistera(b, T, n = 20) {
  b.lathe([[0, 0], [0.29, 0], [0.365, 0.014], [0.385, 0.034], [0.362, 0.046], [0.25, 0.040], [0.224, 0.055], [0.214, 0.10], [0.208, 0.34], [0.220, 0.375], [0.205, 0.395], [0, 0.40]], n, FIELTRO); b.cyl(0.222, 0.216, 0.075, n, 0, 0.055, 0, T, { cap: false });
  b.mat(K.NIEVE).lathe([[0.206, 0.385], [0.196, 0.425], [0.14, 0.452], [0.06, 0.462], [0, 0.464]], n, NIEVE);
  b.grid(n, 4, (u, v) => { const a = u * TAU - PI / 2, g = 0.5 + 0.5 * Math.sin(2 * a + 1), R = 0.362 - 0.075 * g * g, r = 0.220 + (R - 0.220) * v; return [Math.cos(a) * r, 0.040 + (0.020 + 0.024 * g + 0.006 * Math.sin(5 * a)) * Math.sin(PI * (0.12 + 0.88 * v)) + 0.006 * v, Math.sin(a) * r]; }, NIEVE).mat(0); // lo que ha cuajado en el ala
}
/** Nieve amontonada al pie, a mano, que muere en el suelo: (u, v) → [x, metros sobre el suelo, z]. hondo: cuánto se mete el borde bajo la nieve (más donde el suelo hace ondas). */
export function falda(u, v, hondo = 0.05) {
  const a = u * TAU - PI / 2, w = 1 + 0.12 * Math.sin(2 * a + 0.6) + 0.10 * Math.sin(3 * a + 1) + 0.05 * Math.sin(7 * a + 2), r = 1.52 * w * v, q = v * v, l = 1 + v * (0.30 * Math.sin(3 * a + 2.2) + 0.14 * Math.sin(5 * a) + 0.10 * Math.sin(9 * a + v * 8));
  return [Math.cos(a) * r, 0.40 * l * Math.pow(1 - q, 2.4) - hondo * q * q, Math.sin(a) * r];
}
/** Ojos y boca de carbón, en el sitio de la cabeza del muñeco entero. */
function cara(b, fino) {
  const cab = (x, y, h) => Math.sqrt(Math.max(0, 0.311 * 0.311 - x * x - (y - 1.86) ** 2)) + 0.01 + h; for (const x of [-0.105, 0.105]) b.ball(0.040, x, 1.945, cab(x, 1.945, -0.004), CARBON, { seg: fino ? 7 : 5, sy: 0.86 });
  if (fino) for (let i = 0; i < 6; i++) { const t = i / 2.5 - 1, x = 0.125 * t, y = 1.742 + 0.050 * t * t; b.ball(0.021 + 0.004 * Math.sin(i * 5), x, y, cab(x, y, -0.004), CARBON, { seg: 5, sy: 0.85 }); }
}
function rama(b, s, fino) {
  const P = [[s * 0.34, 1.36, 0.02], [s * 0.58, 1.47, 0.06], [s * 0.78, 1.63, 0.08], [s * 0.96, 1.74 + s * 0.05, 0.13]]; b.tube(P, (t) => 0.028 * (1 - 0.55 * t), fino ? 6 : 4, RAMA);
  const q = P[3], m = P[2]; if (fino) for (const [o, x, y, z] of [[q, 0.13, 0.09, 0.05], [q, 0.17, 0.0, -0.02], [q, 0.08, 0.15, -0.05], [m, 0.06, 0.15, 0.04]]) b.bar(o, [o[0] + s * x, o[1] + y, o[2] + z], 0.010, RAMA, 4);
}
/** Dónde cae el centro de un gajo de bola de radio R y ángulo a, medido desde el eje. */
const centro = (R, a) => (0.589 * R * Math.sin(a / 2)) / (a / 2);
/** Gajo de bola de nieve: la piel de fuera, alisada a mano, y dos caras rotas e irregulares por dentro. El origen es su centro; la piel mira a +z. */
function gajo(b, R, a, s, sy) {
  const q = (g, e) => 1 + (0.045 * Math.sin(3 * g + s) * Math.cos(2.6 * e + s * 1.7) + 0.030 * Math.sin(5 * g - 3.1 * e + s * 2.3) * Math.cos(e)), z0 = centro(R, a), P = (g, e, k) => { const r = R * q(g, e) * k, c = Math.cos(e); return [Math.sin(g) * c * r, Math.sin(e) * r * sy, Math.cos(g) * c * r - z0]; };
  b.mat(K.NIEVE).grid(9, 8, (u, v) => P(a / 2 - u * a, (v - 0.5) * PI, 1), NIEVE, { up: [0, 0, 1] });
  for (const l of [1, -1]) b.grid(7, 8, (u, v) => { const k = l > 0 ? u : 1 - u, e = (v - 0.5) * PI, y = Math.sin(e) * R * sy * q(0, e), g = (l * a) / 2, x = Math.cos(e) * R * q(g, e) * k, h = l * R * 0.34 * k * (1 - k) * Math.cos(e) * (0.5 + Math.sin(7 * k + 5 * v + s) + 0.6 * Math.sin(17 * k * v + s * 3)); return [Math.sin(g) * x + Math.cos(g) * h, y, Math.cos(g) * x - Math.sin(g) * h - z0]; }, (u, v) => { const k = 0.93 + 0.10 * Math.sin(23 * u + 19 * v + s); return [NIEVE[0] * k, NIEVE[1] * k, NIEVE[2] * k * 1.02]; }, { up: [l * Math.cos(a / 2), 0, -Math.sin(a / 2)] });
  b.mat(0);
}
/** En qué se rompe: [clave, malla, centro en el muñeco entero (x, y, z), giro, puntos con los que toca el suelo, medio tamaño]. T(k) = color de la bufanda. */
export const TROZOS = (() => {
  const L = [], cascara = (R, a, sy) => { const z0 = centro(R, a), P = [[0, R * sy, -z0], [0, -R * sy, -z0]]; for (const g of [-0.5, 0, 0.5]) for (const e of [-0.95, 0, 0.95]) P.push([Math.sin(g * a) * Math.cos(e) * R, Math.sin(e) * R * sy, Math.cos(g * a) * Math.cos(e) * R - z0]); return P; };
  const bolo = [], aro = Array.from({ length: 6 }, (_, i) => [Math.cos(i * 1.047) * 0.34, i & 1 ? 0.1 : -0.1, Math.sin(i * 1.047) * 0.34]); for (let i = 0; i < 14; i++) { const y = 1 - (2 * i + 1) / 14, a = i * 2.4, c = Math.sqrt(1 - y * y); bolo.push([Math.cos(a) * c * 0.31, y * 0.305, Math.sin(a) * c * 0.31]); }
  L.push(['cabeza', (b) => { bola(b, 0.315, 0, 0, 0, 4.4, 18, 10, { sy: 0.97 }); b.push(0, -1.86, -0.01); cara(b, true); b.pop(); }, [[-0.01, 1.86, 0.01, 0]], bolo, [0.24, 0.24, 0.24]]);
  L.push(['pecho', (b) => gajo(b, 0.445, PI, 2.1, 0.97), [0.5, 0.5 + PI].map((g) => [Math.sin(g) * centro(0.445, PI), 1.28, Math.cos(g) * centro(0.445, PI), g]), cascara(0.445, PI, 0.97), [0.33, 0.33, 0.2]]);
  L.push(['base', (b) => gajo(b, 0.62, TAU / 3, 0.4, 0.92), [0.2, 0.2 + TAU / 3, 0.2 - TAU / 3].map((g) => [Math.sin(g) * centro(0.62, TAU / 3), 0.53, Math.cos(g) * centro(0.62, TAU / 3), g]), cascara(0.62, TAU / 3, 0.92), [0.4, 0.42, 0.25]]);
  L.push(['brazo', (b) => { b.push(-0.66, -1.55, -0.07); rama(b, 1, true); b.pop(); }, [[0.66, 1.55, 0.07, 0], [-0.66, 1.55, -0.07, PI]], [[-0.32, -0.19, -0.05], [0, 0, 0.03], [0.30, 0.24, 0.06], [0.43, 0.33, 0.1], [0.46, 0.25, 0.04], [0.38, 0.39, 0]], [0.12, 0.3, 0.3]]);
  L.push(['bufanda', (b, T) => { const raya = (i, n) => (i % n < n / 2 ? T(1) : LANA); for (const [R, y, r, w] of [[0.300, 0.035, 0.078, 0.5], [0.345, -0.035, 0.062, -0.8]]) b.tube(Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU; return [Math.cos(a) * R, y + 0.03 * Math.sin(a * 2 + w), Math.sin(a) * R * 0.86]; }), r, 7, (t, i) => raya(i, 4), { closed: true }); for (const [x, l] of [[0.16, 0.55], [0.02, 0.36]]) b.tube(Array.from({ length: 9 }, (_, i) => { const u = i / 8; return [x + 0.09 * Math.sin(u * 4), 0.03 * Math.sin(u * 7), 0.27 + u * l]; }), (t) => 0.05, 6, (t, i) => raya(i, 2)); }, [[0, 1.58, 0, 0]], [...aro, [0.18, 0, 0.8]], [0.3, 0.1, 0.4]]);
  L.push(['hat', null, [[0.02, 2.2, -0.02, 0.4]], [[0.37, -0.09, 0], [-0.37, -0.09, 0], [0, -0.09, 0.37], [0, -0.09, -0.37], [0.2, 0.28, 0], [-0.2, 0.28, 0], [0, 0.28, 0.2], [0, 0.28, -0.2]], [0.25, 0.16, 0.25]]);
  L.push(['carrot', null, [[0, 1.86, 0.44, 0]], [[0, 0.20, 0.014], [0.05, -0.15, 0], [-0.05, -0.15, 0], [0, -0.15, 0.05], [0, -0.15, -0.05]], [0.05, 0.16, 0.05]]);
  return L;
})();
/** El muñeco entero, sin el montón del pie: 2,3 m, mira a +z, la base en el origen. T(k) = color de la bufanda, más o menos claro. fino = de cerca. */
export function muneco(b, T, fino = true) {
  const f = (a, c) => (fino ? a : c);
  bola(b, 0.62, 0, 0.52, 0, 0.4, f(26, 13), f(15, 7), { sy: 0.92 }); bola(b, 0.445, 0.01, 1.28, 0, 2.1, f(24, 12), f(13, 7), { sy: 0.97 }); bola(b, 0.315, -0.01, 1.86, 0.01, 4.4, f(22, 11), f(12, 6), { sy: 0.97 });
  const aro = (R, y, r, n, seg, col, w = 0) => b.tube(Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return [Math.cos(a) * R, y + 0.014 * Math.sin(a * 2 + w) + w * 0.02 * Math.cos(a), Math.sin(a) * R]; }), r, seg, col, { closed: true });
  if (fino) b.mat(K.NIEVE), aro(0.335, 1.00, (t) => 0.058 + 0.016 * Math.sin(t * 31), 18, 7, NIEVE), b.mat(0); // nieve apretada en la junta
  // Cara y botones.
  const tri = (x, y) => Math.sqrt(Math.max(0, 0.44 * 0.44 - x * x - (y - 1.28) ** 2)) + 0.004; cara(b, fino); for (const y of [1.13, 1.30, 1.46]) b.ball(0.036, 0.01 * Math.sin(y * 9), y, tri(0, y), CARBON, { seg: f(7, 5), sx: 1.1, sy: 0.9 });
  b.push(0, 1.855, 0.44, 0.05, PI / 2 + 0.10, 0); zanahoria(b, f(8, 5)); b.pop();
  // Brazos de rama con sus ramillas.
  for (const s of [1, -1]) rama(b, s, fino);
  // Bufanda de rayas: dos vueltas y dos cabos que caen por delante, con flecos.
  const raya = (i, n) => (i % n < n / 2 ? T(1) : LANA); aro(0.300, 1.615, 0.078, f(28, 10), f(8, 5), (t, i) => raya(i, 4), 0.5); aro(0.345, 1.545, 0.062, f(28, 10), f(7, 4), (t, i) => raya(i + 2, 4), -0.8);
  const cabo = (x0, x1, y1, n) => {
    const Z = (x, y) => (y > 1.26 ? tri(x, y) + 0.035 + 0.10 * Math.max(0, y - 1.46) : tri(x, 1.26) + 0.035), pt = (u, v) => { const y = 1.57 + (y1 - 1.57) * v, x = x0 + (x1 - x0) * v, e = Math.abs(u * 2 - 1); return [x + (u - 0.5) * 0.155, y, Z(x, y) + 0.012 * Math.sin(v * 7 + u * 3) + 0.014 - 0.034 * Math.pow(e, 5)]; };
    b.grid(f(6, 2), f(n * 2, n), pt, (u, v) => raya(Math.min(n - 1, Math.floor(v * n * 0.999)), 2), { up: [0, 0, 1] }); if (fino) for (let i = 0; i < 6; i++) { const p = pt((i + 0.5) / 6, 1); b.bar([p[0], p[1] + 0.01, p[2] - 0.004], [p[0] + 0.006 * Math.sin(i * 7), p[1] - 0.075, p[2] - 0.004], 0.008, i & 1 ? T(1) : LANA, 4); }
  };
  cabo(0.15, 0.20, 0.99, 8); cabo(0.03, -0.03, 1.20, 6);
  b.push(0.03, 2.105, -0.02, 0.4, -0.10, 0.12); chistera(b, T(1), f(20, 10)); b.pop();
}
