// Lo que se monta para cada evento: arcos, puertas, aros, dianas, vallas con patrocinadores del valle y muñecos de nieve.
import { Forma, T1, tono, matiz } from '../motor/forma.js';
import { Obra } from '../motor/piezas.js';
import { Rotulos } from '../motor/letras.js';
import { M, programa, usa, malla, tira, bufer, pinta, mezcla, pegado, LUZ, SUELO } from '../motor/gl.js';
import { Vector3, Matrix4, Quaternion } from '../motor/mates.js';
import { M as HUELLA } from '../motor/surcos.js';
import { rng, clamp, TAU } from '../core/util.js';
import { Suelto, forma } from '../game/suelto.js';
import { sopla } from './viento.js';
import { NIEVE } from './casas.js';

const HEX = { red: 0xe23b30, blue: 0x2d7de0, green: 0x2fae62, orange: 0xff7a2a, black: 0x262a32, yellow: 0xffc52e }, BLANCO = 0xf6f8fb, NEGRO = 0x23272e, ACERO = 0xa3b0bb;
export const TINT = { rojo: 0xf0402f, azul: 0x2f86f5, amarillo: 0xffcc22, verde: 0x35c46a, naranja: 0xff7a2a, gris: 0x97a3b2 };
const tinte = (c) => (0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255)) >>> 0, css = (c) => '#' + c.toString(16).padStart(6, '0');
export const SPONSORS = [['QUESOS ROYA', '#f0b429', '#22180a'], ['HOTEL IBÓN HELADO', '#12497a', '#eaf6ff'], ['CHOCOLATES UMBRÍA', '#4a2413', '#ffe2b8'], ['ESQUÍS LOBATO', '#f2f4f5', '#c3162b'], ['RADIO VALDENIEVE 97.3', '#c3162b', '#fff'], ['CALDO DE LA ABUELA', '#2f7d4c', '#fff4cf'], ['GUANTES MARMOTA', '#e8590c', '#fff'], ['SOCORRO ALUD 112', '#14233c', '#ffd23a']];
const m4 = new Matrix4(), q4 = new Quaternion(), v3 = new Vector3(), s3 = new Vector3(1, 1, 1), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), UNO = new Vector3(1, 1, 1), m5v = new Vector3();

// ----- Muñecos de nieve: tres bolas, bufanda, chistera, zanahoria y ramas. 2,3 m, mira a +z.
const CABEZA = (f, n) => { f.bola(0.315, 0, 0, 0, NIEVE, n, 5).barra([0, -0.01, 0.28], [0, -0.03, 0.62], 0.055, 0xff8a2a, 5, { r1: 0.008 }); for (const s of [-1, 1]) f.bola(0.042, s * 0.12, 0.08, 0.275, NEGRO, 5, 3); for (let i = -2; i <= 2; i++) f.bola(0.022, i * 0.055, -0.13 + i * i * 0.012, 0.275, NEGRO, 4, 2); };
const CHISTERA = (f) => f.torno([[0.36, -0.1], [0.36, -0.06], [0.22, -0.055], [0.205, 0.08]], 10, (j) => (j === 2 ? T1 : NEGRO)).torno([[0.205, 0.08], [0.22, 0.28]], 10, NEGRO), BUFANDA = (f) => { f.torno([[0.3, -0.07], [0.37, -0.03], [0.37, 0.04], [0.28, 0.09]], 10, T1).caja(0.15, 0.46, 0.05, 0.14, -0.22, 0.37, tono(T1, 0.92), { rx: -0.18 }).caja(0.15, 0.1, 0.055, 0.14, -0.4, 0.40, BLANCO, { rx: -0.18 }); }, RAMA = (f) => f.tubo([[-0.32, -0.19, -0.05], [0, 0, 0.03], [0.3, 0.24, 0.06]], 0.024, 0x6b4a34, 4).barra([0.16, 0.13, 0.05], [0.38, 0.12, 0.02], 0.014, 0x6b4a34, 3).barra([0.22, 0.18, 0.05], [0.28, 0.42, 0.05], 0.014, 0x6b4a34, 3);
const gajo = (f, R, a, sy) => { const n = 4, p = (i, j) => { const g = (i / n - 0.5) * a, e = -Math.PI / 2 + (j / 4) * Math.PI, c = Math.cos(e); return [Math.sin(g) * c * R, Math.sin(e) * R * sy, Math.cos(g) * c * R - R * 0.4]; }, A = [0, 1, 2, 3, 4]; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) f.cara([p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)], NIEVE); f.cara([[0, -R * sy, -R * 0.4], ...A.slice(1, 4).map((j) => p(0, j)), [0, R * sy, -R * 0.4]], 0xe4ebf8).cara([[0, R * sy, -R * 0.4], ...A.slice(1, 4).reverse().map((j) => p(n, j)), [0, -R * sy, -R * 0.4]], 0xe4ebf8); };
function muneco(n) { const f = new Forma(); f.bola(0.62, 0, 0.52, 0, NIEVE, n + 1, 6, { sy: 0.92 }).bola(0.445, 0.01, 1.28, 0, NIEVE, n, 5).torno([[1.05, -0.12], [0.7, 0.05], [0.5, 0.16]], n, NIEVE); f.pon(-0.01, 1.86, 0.01); CABEZA(f, n); f.quita().pon(0.02, 2.2, -0.02, 0.4, -0.08); CHISTERA(f); f.quita().pon(0, 1.6, 0); BUFANDA(f); f.quita(); for (const s of [1, -1]) { f.pon(s * 0.66, 1.55, s * 0.07, s > 0 ? 0 : Math.PI); RAMA(f); f.quita(); } for (let i = 0; i < 3; i++) f.bola(0.04, 0, 1.05 + i * 0.2, 0.43 - Math.abs(i - 1) * 0.03, NEGRO, 5, 3); return f; }
const cascara = (R, a, sy) => { const z0 = R * 0.4, P = [[0, R * sy, -z0], [0, -R * sy, -z0]]; for (const g of [-0.5, 0, 0.5]) for (const e of [-0.95, 0, 0.95]) P.push([Math.sin(g * a) * Math.cos(e) * R, Math.sin(e) * R * sy, Math.cos(g * a) * Math.cos(e) * R - z0]); return P; }, bolo = Array.from({ length: 14 }, (_, i) => { const y = 1 - (2 * i + 1) / 14, a = i * 2.4, c = Math.sqrt(1 - y * y); return [Math.cos(a) * c * 0.31, y * 0.305, Math.sin(a) * c * 0.31]; }), aroP = Array.from({ length: 6 }, (_, i) => [Math.cos(i * 1.047) * 0.34, i & 1 ? 0.1 : -0.1, Math.sin(i * 1.047) * 0.34]);
/** En qué se rompe: [clave, forma, centros en el muñeco (x, y, z) y giro, puntos con los que toca el suelo, medio tamaño, cuántos a la vez, si es ligero]. */
const TROZOS = [
  ['mCabeza', (f) => CABEZA(f, 9), [[-0.01, 1.86, 0.01, 0]], bolo, [0.24, 0.24, 0.24], 9, 0],
  ['mPecho', (f) => gajo(f, 0.445, Math.PI, 0.97), [0.5, 0.5 + Math.PI].map((g) => [Math.sin(g) * 0.18, 1.28, Math.cos(g) * 0.18, g]), cascara(0.445, Math.PI, 0.97), [0.33, 0.33, 0.2], 16, 0],
  ['mBase', (f) => gajo(f, 0.62, TAU / 3, 0.92), [0.2, 0.2 + TAU / 3, 0.2 - TAU / 3].map((g) => [Math.sin(g) * 0.25, 0.53, Math.cos(g) * 0.25, g]), cascara(0.62, TAU / 3, 0.92), [0.4, 0.42, 0.25], 24, 0],
  ['mRama', RAMA, [[0.66, 1.55, 0.07, 0], [-0.66, 1.55, -0.07, Math.PI]], [[-0.32, -0.19, -0.05], [0, 0, 0.03], [0.30, 0.24, 0.06], [0.38, 0.12, 0.02], [0.28, 0.42, 0.05]], [0.12, 0.3, 0.3], 14, 1],
  ['mBufanda', BUFANDA, [[0, 1.6, 0, 0]], [...aroP, [0.14, -0.44, 0.4]], [0.3, 0.1, 0.4], 8, 1],
  ['mChistera', CHISTERA, [[0.02, 2.2, -0.02, 0.4]], [[0.37, -0.09, 0], [-0.37, -0.09, 0], [0, -0.09, 0.37], [0, -0.09, -0.37], [0.2, 0.28, 0], [-0.2, 0.28, 0], [0, 0.28, 0.2], [0, 0.28, -0.2]], [0.25, 0.16, 0.25], 10, 1],
];
/** Las piezas que comparten todos los eventos; se apuntan una vez, antes de cerrar las cosas del mundo. */
export function kit(K) {
  const palo = new Forma(); palo.barra([0, -0.4, 0], [0, 0.14, 0], 0.05, NEGRO, 6).barra([0, 0.14, 0], [0, 2.02, 0], 0.036, T1, 6).barra([0, 0.5, 0], [0, 0.58, 0], 0.039, BLANCO, 6).barra([0, 1.86, 0], [0, 1.94, 0], 0.039, BLANCO, 6); K.mete('palo', palo);
  const pie = new Forma(); pie.torno([[0.5, -0.12], [0.36, 0.04], [0.16, 0.13]], 7, NIEVE); K.mete('pie', pie, null, { sombra: false });
  const pano = new Forma(), n = 6, P = (i, y) => { const u = i / n, s = Math.sin(Math.PI * u); return [u - 0.5, y, s * (0.10 + 0.03 * Math.sin(u * 9))]; }; for (let i = 0; i < n; i++) for (const [a, b, c] of [[0, 0.3, T1], [0.3, 0.72, BLANCO], [0.72, 1, T1]]) pano.lamina([P(i, a), P(i + 1, a), P(i + 1, b), P(i, b)], c); // la montaña del emblema, en la franja blanca
  for (const s of [1, -1]) { const L = [[-0.2, 0.36], [0.02, 0.36], [-0.09, 0.66]], L2 = [[-0.02, 0.36], [0.2, 0.36], [0.09, 0.58]], z = (x) => Math.sin(Math.PI * (x + 0.5)) * 0.115 + 0.012 * s; for (const [T, c] of [[L, T1], [L2, tono(T1, 0.7)]]) { const Q = T.map(([x, y]) => [x, y, z(x)]); pano.cara(s > 0 ? Q : Q.reverse(), c); } } K.mete('pano', pano);
  const aro = (G, S) => { const f = new Forma(), p = (i, j) => { const a = (i / G) * TAU, h = (j / S) * TAU, r = 0.056; return [Math.cos(a) * (1 + r * Math.cos(h)), Math.sin(a) * (1 + r * Math.cos(h)), r * Math.sin(h)]; }; for (let i = 0; i < G; i++) for (let j = 0; j < S; j++) f.cara([p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)], i % 3 === 2 ? BLANCO : T1); return f; }; K.mete('aro', aro(36, 7), aro(24, 4), { sombra: false });
  K.mete('muneco', muneco(9), muneco(6)); for (const [k, fn] of TROZOS) { const f = new Forma(); fn(f); K.mete(k, f); } K.mete('terron', new Forma().bola(0.5, 0, 0, 0, NIEVE, 6, 4)); const c = new Forma(); // cencerro
  c.torno([[0.23, 0], [0.17, 0.1], [0.15, 0.24], [0.1, 0.33], [0.02, 0.34]], 8, 0xffc52e).bola(0.05, 0, -0.01, 0, ACERO, 5, 3).tubo([[-0.1, 0.34, 0], [-0.08, 0.42, 0], [0.08, 0.42, 0], [0.1, 0.34, 0]], 0.02, ACERO, 4); K.mete('cencerro', c);
}

const DVS = LUZ + SUELO + 'uniform vec4 uD; layout(location=0) in vec2 aP; out highp vec3 vP; out highp vec2 vQ; void main(){ vec2 p = uD.xy + aP * uD.z; vP = vec3(p.x, distance(p, uCam.xz) < 90.0 ? liso(p) : alto(p), p.y); vQ = aP; float d = distance(vP, uCam.xyz); gl_Position = uVP * vec4(vP + vec3(0.0, 0.03 + d * 0.0012, 0.0), 1.0); }';
const DFS = LUZ + SUELO + 'in highp vec3 vP; in highp vec2 vQ; void main(){ float r = length(vQ), e = fwidth(r); vec3 c = r < 0.12 ? vec3(1.0, 0.80, 0.16) : r < 0.34 ? vec3(0.92, 0.24, 0.20) : r < 0.56 ? vec3(0.97) : r < 0.78 ? vec3(0.20, 0.50, 0.92) : vec3(0.97); vec3 n = normalize(vec3(-cuesta(vP.xz), 1.0).xzy); float a = 0.86 * (1.0 - smoothstep(1.0 - e * 1.5, 1.0, r)); sale = vec4(bruma(tinta(c, dia(n) * solar(vP) * uSol.w, n.y), vP) * a, a); }';
/** Conjunto de piezas de un evento. dispose() lo libera todo. */
/** Deja listo el programa que solo hace falta en algunas pruebas. */
export const calienta = () => programa('diana', DVS, DFS);
export class Course {
  /** W: el mundo donde se apuntan los bultos con los que se choca. */
  constructor(hf, W) { this.hf = hf; this.W = W; this.K = W.props.cosas; this.letras = W.props.letras; this.obra = new Obra(); this.rot = new Rotulos(); this.gl = this.rl = this.palos = this.diana = null; this.t = 0; this.next = -1; this.arcos = []; this.marca = this.letras.marca(); this.listo = false; }
  _solido(L) { if (!L.length) return; let x = 0, z = 0, r = 0; for (const t of L) { x += t.x / L.length; z += t.z / L.length; } for (const t of L) r = Math.max(r, Math.hypot(t.x - x, t.z - z) + (t.l || t.R) + 2); this.W.vallas.push({ x, z, r, L, c: this }); }
  /** Arco hinchable de lado a lado, con vientos, ventilador y rótulo por las dos caras. */
  arch(x, z, yaw, w, text, col = 'red', bg = null) {
    const { hf } = this, rx = -Math.cos(yaw), rz = Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw), h = clamp(w * 0.34, 5.6, 8), A = HEX[col] || HEX.red, f = new Forma(), R = 0.74, N = 22, S = 9;
    const yl = hf.at(x - (rx * w) / 2, z - (rz * w) / 2), yr = hf.at(x + (rx * w) / 2, z + (rz * w) / 2), top = Math.max(hf.at(x, z), (yl + yr) / 2) + h, P = [], at = (t) => { const a = t * Math.PI, cx = -Math.cos(a), sx = Math.sign(cx) * Math.pow(Math.abs(cx), 0.42), sy = Math.pow(Math.sin(a), 0.5), g = t < 0.5 ? yl : yr; return [x + (rx * sx * w) / 2, g - 0.6 + (top - g + 0.6) * sy, z + (rz * sx * w) / 2]; };
    { const M = 160, s = [0], Q = [at(0)]; for (let i = 1; i <= M; i++) { Q.push(at(i / M)); s.push(s[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1], Q[i][2] - Q[i - 1][2])); } for (let k = 0, i = 0; k <= N; k++) { const l = (s[M] * k) / N; while (i < M - 1 && s[i + 1] < l) i++; const e = clamp((l - s[i]) / Math.max(1e-6, s[i + 1] - s[i])); P.push(Q[i].map((v, j) => v + (Q[i + 1][j] - v) * e)); } }
    const an = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(N, i + 1)], T = b.map((v, j) => v - a[j]), l = Math.hypot(...T); T.forEach((v, j) => (T[j] = v / l)); const B = [T[1] * fz, T[2] * fx - T[0] * fz, -T[1] * fx]; return Array.from({ length: S }, (_, j) => { const g = ((j + 0.5) / S) * TAU, c = Math.cos(g) * R, s = Math.sin(g) * R; return [p[0] + B[0] * c + fx * s, p[1] + B[1] * c, p[2] + B[2] * c + fz * s]; }); });
    for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { const q = (j + 1) % S, k = Math.abs((i + 0.5) / N - 0.5); f.cara([an[i][j], an[i + 1][j], an[i + 1][q], an[i][q]], k > 0.41 ? NEGRO : k > 0.31 ? BLANCO : i & 1 ? A : matiz(A, 0.93)); }
    for (const t of [0.24, 0.76]) for (const d of [-1, 1]) { const q = P[Math.round(t * N)], o = t < 0.5 ? -1 : 1, ex = q[0] + rx * o * 2.6 + fx * d * 5, ez = q[2] + rz * o * 2.6 + fz * d * 5; f.barra([q[0] + fx * d * R * 0.9, q[1], q[2] + fz * d * R * 0.9], [ex, hf.at(ex, ez) + 0.1, ez], 0.02, HEX.orange, 3, { tapas: false }); }
    { const vx = x - rx * (w / 2 + 1.5), vz = z - rz * (w / 2 + 1.5), vy = hf.at(vx, vz); f.pon(vx, vy, vz, yaw).barra([0, 0.42, -0.25], [0, 0.42, 0.25], 0.32, HEX.yellow, 9).caja(0.6, 0.1, 0.5, 0, 0.06, 0, NEGRO).quita().barra([vx, vy + 0.4, vz], [vx + rx, vy + 0.42, vz + rz], 0.17, NEGRO, 6); }
    this.obra.mete(f, { lejos: 2200, sombra: 1 }); const arco = { fx, fz, rx, rz, va: 0, vb: 0 }; this.arcos.push(arco); this._solido([[-1, yl], [1, yr]].map(([k, y]) => ({ x: x + (rx * w * k) / 2, z: z + (rz * w * k) / 2, y, R, h: top - y - 1.5, arco })));
    const bw = Math.min(w * 0.62, 13), bh = 1.5, r = this.letras.pon(text, { w: 512, h: Math.round((512 * bh) / bw), k: 0.88, bg: bg || css(A), fg: col === 'yellow' ? '#17191c' : '#fff' }), y = P[N / 2][1], g = new Forma().pon(x, y - 0.04, z, yaw).caja(bw + 0.3, bh + 0.24, R * 2 + 0.1, 0, 0, 0, BLANCO, { sin: '' }); this.obra.mete(g, { lejos: 2200 }); for (const e of [0, Math.PI]) this.rot.placa(x, y - 0.04, z, yaw + e, bw, bh, r, { sep: R + 0.07 }); this.sube = true; return top;
  }
  /** Vallas publicitarias a ambos lados entre s0 y s1 de un trazado. */
  boards(track, s0, s1, half, seed = 1) {
    const r = rng(seed), q = {}, T = [], at = (s, sd) => { track.at(clamp(s, 0, track.length), q); const x = q.x - q.dz * half * sd, z = q.z + q.dx * half * sd; return [x, this.hf.at(x, z), z, q.dz * sd, -q.dx * sd]; };
    for (const sd of [-1, 1]) { const f = new Forma(); for (let s = s0; s < s1;) { // se avanza midiendo sobre la propia fila: en las curvas no se montan unas encima de otras
      const a = at(s, sd); let e = s + 1, c = at(e, sd); while (Math.hypot(c[0] - a[0], c[2] - a[2]) < 5.8 && e < s + 24) { e += 0.25; c = at(e, sd); } if (Math.hypot(c[0] - a[0], c[2] - a[2]) < 1.5) break; const [t, bg, fg] = SPONSORS[(r() * SPONSORS.length) | 0], R = this.letras.pon(t, { w: 384, h: 64, bg, fg, k: 0.62 }), P = (k, y, d = 0) => [a[0] + (c[0] - a[0]) * k + a[3] * d, a[1] + (c[1] - a[1]) * k + y, a[2] + (c[2] - a[2]) * k + a[4] * d]; s = e + 0.45;
      for (const k of [0.03, 0.97]) f.barra(P(k, -0.3, -0.04), P(k, 1.16, -0.04), 0.035, ACERO, 4).barra(P(k, 0.95, -0.04), P(k, -0.1, -0.6), 0.025, ACERO, 3, { tapas: false }); f.barra(P(0, 1.13), P(1, 1.13), 0.045, BLANCO, 5);
      const l = Math.hypot(c[0] - a[0], c[2] - a[2]), ux = (c[0] - a[0]) / l, uz = (c[2] - a[2]) / l, g = uz * a[3] - ux * a[4] < 0 ? -1 : 1, t2 = { x: a[0], z: a[2], ux, uz, l, nx: uz * g, nz: -ux * g, y: a[1], k: (c[1] - a[1]) / l, sd }; T.push(t2); const F = [P(0, 0.12), P(1, 0.12), P(1, 1.1), P(0, 1.1)], uv = [[0, 1], [1, 1], [1, 0], [0, 0]], dir = g > 0; // cada cara se lee desde su lado
      const cara = (Q, n) => this.rot.poli(Q, uv, R, n); cara(dir ? F : [F[1], F[0], F[3], F[2]], [t2.nx, 0, t2.nz]); const d = 0.03, G = F.map((p) => [p[0] - t2.nx * d, p[1], p[2] - t2.nz * d]); cara(dir ? [G[1], G[0], G[3], G[2]] : G, [-t2.nx, 0, -t2.nz]);
    } this.obra.mete(f, { lejos: 700, sombra: 1 }); } for (const sd of [-1, 1]) this._solido(T.filter((t) => t.sd === sd)); this.sube = true;
  }
  /** list: [{ x, z, yaw, w }] — dos paños por puerta. */
  setGates(list) {
    this.gl = list; this.palos = []; const H = this.hf, e = 0.9;
    list.forEach((o, i) => { o.col = tinte(TINT[i & 1 ? 'azul' : 'rojo']); for (const [j, sd] of [[0, -1], [1, 1]]) { const c = Math.cos(o.yaw), s = Math.sin(o.yaw), x = o.x - (c * sd * o.w) / 2, z = o.z + (s * sd * o.w) / 2, a = H.at(x + e, z) - H.at(x - e, z), b = H.at(x, z + e) - H.at(x, z - e), y = H.at(x, z); void j; this.palos.push({ x, y, z, c, s, gx: (a * c - b * s) / (2 * e), gz: (a * s + b * c) / (2 * e), f: new Float32Array(4), w: new Float32Array(4), on: false, o, pies: [-0.71, 0.71].map((l) => { const X = x + c * l, Zz = z - s * l; return H.at(X, Zz) - y; }), q: [0, 1, 2].map(() => ({ s: null, x: 0, dx: 0, dz: 0 })) }); } });
  }
  gate(i, c) { if (this.gl?.[i] && TINT[c]) this.gl[i].col = tinte(TINT[c]); }
  /** list: [{ x, y, z, r, dir: [x, y, z] }] */
  setRings(list) { this.rl = list; list.forEach((o) => { o.col = tinte(TINT.azul); o.Q = new Quaternion().setFromUnitVectors(Z, new Vector3(...o.dir).normalize()); }); }
  ring(i, c) { if (this.rl?.[i] && TINT[c]) this.rl[i].col = tinte(TINT[c]); }
  /** Diana pintada sobre la nieve. */
  target(x, z, R = 24) { const g = [0, 0], ix = [], A = 48, B = 14; for (let i = 1; i <= B; i++) for (let j = 0; j < A; j++) { const a = (j / A) * TAU; g.push((Math.cos(a) * i) / B, (Math.sin(a) * i) / B); } const k = (i, j) => (i ? 1 + (i - 1) * A + (j % A) : 0); for (let i = 0; i < B; i++) for (let j = 0; j < A; j++) { if (i) ix.push(k(i, j), k(i, j + 1), k(i + 1, j)); ix.push(k(i, j + 1), k(i + 1, j + 1), k(i + 1, j)); } this.diana = { x, z, R, v: malla([[0, bufer(new Float32Array(g)), 2]], new Uint16Array(ix)), n: ix.length, P: programa('diana', DVS, DFS) }; }
  /** Quién se apoya ahora en las vallas y en los arcos: lo lee el sonido y la nieve que salta. */
  _tocan(slots, dt) { if (this.W.vallas.length) for (const s of slots) { const r = s.r; if (s.hide || r.static || s.dist > 160) continue; const m = (s.roza ||= { o: null, d: 0, s: 1, nx: 0, nz: 0, kind: '' }); this.W.blando(r.p, r.v, 0.34, dt, m); } }
  /** Puertas: quien pasa por encima se lleva palos y paño por delante hasta tumbarlos; al soltarlos vuelven con un par de oscilaciones. No frenan ni tiran a nadie. */
  _palos(slots, dt) {
    const { palos: L } = this; if (!L) return; const u = Math.min(dt, 0.04), A = 0.713, C = 0.34, H = 0.95; // A: medio ancho; C: medio cuerpo; H: a qué altura les da, contada desde la bisagra
    for (const s of slots) {
      const { p, v, static: fijo } = s.r, sp = Math.hypot(v.x, v.z); if (s.hide || fijo || sp < 0.4 || s.dist > 140 || s.ghost !== undefined) continue; const g = dt + 0.26 / sp, X = p.x + v.x * g, Z = p.z + v.z * g; // manos y pecho van por delante de los pies
      for (const q of L) {
        const dx = X - q.x, dz = Z - q.z; if (dx * dx + dz * dz > 9) continue; const al = p.y - q.y; if (al > 2.1 || al < -2) continue;
        const x = dx * q.c - dz * q.s, z = dx * q.s + dz * q.c, vx = v.x * q.c - v.z * q.s, vz = v.x * q.s + v.z * q.c, x0 = x - vx * dt, z0 = z - vz * dt; let k = null, h = null; for (const e of q.q) if (e.s === s) k = e; else if (!e.s) h = e; if (k || !h) continue;
        const xm = z * z0 < 0 ? x0 + ((x - x0) * z0) / (z0 - z) : Math.abs(z) < Math.abs(z0) ? x : x0, zm = z * z0 < 0 ? 0 : Math.min(Math.abs(z), Math.abs(z0)); if (Math.hypot(Math.max(0, Math.abs(xm) - A), zm) > C) continue;
        h.s = s; h.x = xm; h.dx = vx / sp; h.dz = vz / sp; q.on = true; this.avisa?.(s, sp, q);
      }
    }
    for (const q of L) if (q.on) {
      const { f, w } = q; let vivo = false;
      for (let j = 0; j < 4; j += 2) {
        const m = Math.hypot(f[j], f[j + 1]); for (const e of [j, j + 1]) { w[e] -= (f[e] * 165 + w[e] * 7.6) * u; f[e] += w[e] * u; } const M = 1.4 - 0.95 * Math.atan((q.gx * f[j] + q.gz * f[j + 1]) / (m || 1)); if (m > M) { const k = M / m; f[j] *= k; f[j + 1] *= k; w[j] *= -0.2; w[j + 1] *= -0.2; } // tumbado del todo: la nieve no deja más, y ladera abajo hay más sitio
        if (Math.abs(f[j]) + Math.abs(f[j + 1]) + (Math.abs(w[j]) + Math.abs(w[j + 1])) * 0.07 > 0.006) vivo = true;
      }
      for (const e of q.q) if (e.s) {
        const { p, v } = e.s.r, g = dt + 0.26 / Math.max(1, Math.hypot(v.x, v.z)), dx = p.x + v.x * g - q.x, dz = p.z + v.z * g - q.z, x = dx * q.c - dz * q.s - e.x, z = dx * q.s + dz * q.c, l = x * e.dx + z * e.dz + C, h = p.y - q.y + H, a = Math.min(1.4 - 0.95 * Math.atan(q.gx * e.dx + q.gz * e.dz), Math.atan2(Math.max(0, l), h)); vivo = true;
        for (let j = 0; j < 4; j += 2) { const k = clamp(1.35 - Math.abs(e.x - (j ? A : -A)) * 0.5, 0.5, 1) * a, y = f[j] * e.dx + f[j + 1] * e.dz; if (y < k) { f[j] += e.dx * (k - y); f[j + 1] += e.dz * (k - y); const g = Math.min(9, (k - y) / u); w[j] = e.dx * g; w[j + 1] = e.dz * g; } }
        if (l * l + h * h > 4.4 || l < -0.15 || Math.abs(x * e.dz - z * e.dx) > 0.9 || e.s.hide) e.s = null; // la punta ya se le escapa por debajo, o se ha apartado
      }
      if (!vivo) { q.on = false; f.fill(0); w.fill(0); }
    }
  }
  update(dt, next = -1, slots = null) { this.t += dt; this.next = next; if (slots && dt > 1e-4) { this._tocan(slots, dt); this._palos(slots, dt); } }
  /** Apunta en las cosas del mundo lo que se ve ahora. */
  copias(c, suelo) {
    const { K } = this; if (!this.listo) { this.listo = true; this.obra.cierra(); this.rot.cierra(); if (this.sube) this.letras.sube(); }
    if (this.palos) for (const q of this.palos) {
      const d = Math.hypot(q.x - c.x, q.z - c.z); if (d > 900 || !suelo.ve(q.x - 1.6, q.y - 1, q.z - 1.6, q.x + 1.6, q.y + 2.8, q.z + 1.6)) continue; const lej = d > 90, T = []; const { f } = q, k = 1.15, col = q.o.col;
      for (let j = 0; j < 2; j++) { const fx = f[j * 2], fz = f[j * 2 + 1], a = Math.hypot(fx, fz), l = (j ? 0.713 : -0.713), S = Math.sin(a), C = Math.cos(a), ux = a > 1e-4 ? (fx * q.c + fz * q.s) / a : 0, uz = a > 1e-4 ? (-fx * q.s + fz * q.c) / a : 0, x = q.x + q.c * l, z = q.z - q.s * l, y = q.y + q.pies[j]; // el palo gira por su bisagra
        const D = [ux * S, C, uz * S]; T.push([x, y + 0.16, z, D]); m4.compose(v3.set(x, y, z), a > 1e-3 ? q4.setFromUnitVectors(Y, m5v.set(...D)) : q4.identity(), s3.set(k, k, k)); K.copia('palo', m4, col, -1, 0, 1, d < 120); if (!lej) { m4.compose(v3.set(x, y, z), q4.identity(), UNO); K.copia('pie', m4); } }
      const [A, B] = T, h = 0.74, H = 1.12, so = Math.min(14, sopla(q.x, q.z)), on = 0.6 + 0.09 * so + (0.3 + 0.05 * so) * Math.sin(this.t * 5.5 + q.x), p = (e, u) => [e[0] + e[3][0] * u, e[1] + e[3][1] * u, e[2] + e[3][2] * u], a0 = p(A, h), b0 = p(B, h), a1 = p(A, h + H), b1 = p(B, h + H), E = m4.elements; for (let i = 0; i < 3; i++) { E[i] = (b0[i] - a0[i] + b1[i] - a1[i]) / 2; E[4 + i] = (a1[i] - a0[i] + b1[i] - b0[i]) / 2; E[12 + i] = (a0[i] + b0[i]) / 2; } E[8] = q.s * on; E[9] = 0; E[10] = q.c * on; E[3] = E[7] = E[11] = 0; E[15] = 1; K.copia('pano', m4, col, -1, 0, 1, d < 120);
    }
    if (this.rl) for (let i = 0; i < this.rl.length; i++) { const o = this.rl[i], r = o.r * 1.06; if (!suelo.ve(o.x - r, o.y - r, o.z - r, o.x + r, o.y + r, o.z + r)) continue; const d = Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z); m4.compose(v3.set(o.x, o.y, o.z), o.Q, s3.setScalar(o.r * (i === this.next ? 1 + 0.05 * Math.sin(this.t * 5) : 1))); K.copia('aro', m4, o.col, -1, d > o.r * 16); } s3.set(1, 1, 1);
  }
  pinta(cam, suelo) { this.obra.pinta(cam, suelo); this.rot.pinta(); }
  sombras(cam, suelo) { this.obra.sombras(cam, suelo); const d = this.diana; if (d) { const { gl } = M; const u = usa(d.P); gl.uniform4f(u.uD, d.x, d.z, d.R, 0); gl.bindVertexArray(d.v); mezcla('velo'); pegado(2); gl.disable(gl.CULL_FACE); pinta(d.n); gl.enable(gl.CULL_FACE); pegado(0); mezcla(''); } }
  dispose() { this.W.vallas = this.W.vallas.filter((g) => g.c !== this); this.obra.fuera(); this.rot.fuera(); if (this.diana) tira(this.diana.v); this.diana = this.palos = this.gl = this.rl = null; this.letras.vuelve(this.marca); }
}

/** Muñecos de nieve que se rompen, y los trozos que saltan. */
export class Snowmen {
  constructor(world, list, fx) {
    this.W = world; this.K = world.props.cosas; this.fx = fx; this.list = list; this.fell = []; this.left = list.length; const cols = Object.values(TINT);
    list.forEach((o, i) => { o.y = world.hf.at(o.x, o.z); o.n = new Vector3(); world.hf.normal(o.x, o.z, 1.2, o.n); o.on = true; o.s ||= 1; o.col = tinte(cols[i % cols.length]); });
    this.pools = [['terron', 90, null], ...TROZOS.map((q) => [q[0], q[5], q])].map(([id, n, q]) => ({ id, n, i: 0, it: Array(n).fill(null), q, F: new Map() }));
  }
  _bit(x, y, z, vx, vy, vz, s) { const P = this.pools[0], i = P.i; P.i = (i + 1) % P.n; P.it[i] = { x, y, z, vx, vy, vz, s, t: 0, a: Math.random() * 6, w: (Math.random() - 0.5) * 14, ax: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize() }; }
  /** Se parte por donde se hizo: la cabeza rueda entera, el pecho se abre en dos y la bola de abajo en tres; ramas, bufanda, chistera y zanahoria salen cada una por su lado. Lo de abajo se lleva el golpe y lo de arriba cae detrás. */
  smash(o, v) {
    o.on = false; this.left--; const R = () => Math.random() - 0.5, s = o.s, sp = Math.hypot(v.x, v.z), ux = sp > 0.1 ? v.x / sp : 0, uz = sp > 0.1 ? v.z / sp : 1, a = o.yaw || 0, S = Math.sin(a), C = Math.cos(a), f = Math.min(1, sp / 16), baja = (x, z) => -Math.max(0, (o.n.x * x + o.n.z * z) / Math.max(0.4, o.n.y)); // el golpe va ladera abajo: lo que sale, también
    for (const P of this.pools) if (P.q) for (const [x0, y0, z0, g] of P.q[2]) {
      const x = (x0 * C + z0 * S) * s, z = (z0 * C - x0 * S) * s, h = y0 / 2, leve = !!P.q[6], k = (leve ? 0.5 : 0.58) * (0.8 + 0.4 * Math.random()), l = Math.hypot(x, z) || 1, r = (1 + 2.2 * f) * (0.5 + Math.random()), al = ((x * ux + z * uz) / l) * r * 0.4, la = (x * uz - z * ux) / l, lz = (la < 0 ? -1 : 1) * r * (0.6 + 0.8 * Math.abs(la)), sig = P.i; P.i = (sig + 1) % P.n; let F = P.F.get(s); if (!F) P.F.set(s, (F = forma(P.q[3].map((c) => c.map((e) => e * s)), ...P.q[4].map((e) => e * s), { roza: leve ? 1.7 : 1.25, bota: leve ? 0.25 : 0.05 })));
      v3.set(v.x * k + ux * al + uz * lz + R() * 1.2, (0.5 + 1.1 * h) * (1 + 1.9 * f) * (0.7 + 0.6 * Math.random()) + (leve ? 1.4 : 0) + baja(v.x, v.z) * k * 0.9, v.z * k + uz * al - ux * lz + R() * 1.2); // se abren hacia los lados: delante no estorban la vista
      s3.set(uz, 0, -ux).multiplyScalar((leve ? 3 : 1.5 + 3 * h) * f * (0.4 + Math.random())); s3.x += R() * 4; s3.y += R() * 5; s3.z += R() * 4;
      q4.setFromAxisAngle(Y, a + g); P.it[sig] = { S: new Suelto(F, m5v.set(o.x + x, o.y - 0.08 + y0 * s, o.z + z), q4, v3, s3), s, leve, col: o.col, t: 0 };
    }
    for (let i = 0; i < 9; i++) this._bit(o.x + R() * 0.6, o.y + (0.3 + Math.random() * 1.6) * s, o.z + R() * 0.6, v.x * (0.5 + Math.random() * 0.6) + R() * 6, 1.5 + Math.random() * 4 + baja(v.x, v.z) * 0.7, v.z * (0.5 + Math.random() * 0.6) + R() * 6, (0.05 + 0.15 * Math.random() ** 2) * s);
    s3.set(1, 1, 1); this.fx.burst(o.x, o.y + 0.7, o.z, v.x, v.z, 1.1, 1, 0.8);
  }
  /** Devuelve los que toca el deportista en este paso. */
  touch(r, rad = 1.0) {
    const h = this.fell; this.fell = [];
    for (const o of this.list) if (o.on) { const dx = o.x - r.p.x, dz = o.z - r.p.z; if (dx * dx + dz * dz < (rad + 0.5 * o.s) ** 2 && r.p.y - o.y < 2.4 * o.s && r.p.y - o.y > -1.5) { this.smash(o, r.v); h.push(o); this._domino(o, r.v); } }
    return h;
  }
  /** El que revienta se lleva por delante a los que tiene pegados: bolos y muros caen en cadena. */
  _domino(o, v) { for (const b of this.list) if (b.on && !b.due) { const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz); if (d < 2.7 && dx * v.x + dz * v.z > -0.25 * d * Math.hypot(v.x, v.z)) { b.due = 0.05 + d * 0.035; b.dv = { x: v.x * 0.72 + (dx / d) * 5, z: v.z * 0.72 + (dz / d) * 5 }; } } }
  reset() { this.fell = []; this.list.forEach((o) => (o.due = 0)); this.left = this.list.length; for (const o of this.list) o.on = true; for (const P of this.pools) P.it.fill(null); }
  update(dt) {
    for (const o of this.list) if (o.due) { o.due -= dt; if (o.due <= 0) { o.due = 0; if (o.on) { this.smash(o, o.dv); this.fell.push(o); if (Math.hypot(o.dv.x, o.dv.z) > 4) this._domino(o, o.dv); } } }
    const hf = this.W.hf, h = (x, z) => hf.at(x, z);
    for (const P of this.pools) for (let i = 0; i < P.n; i++) {
      const b = P.it[i]; if (!b) continue; b.t += dt; const fin = b.S ? 16 : 7; if (b.t > fin) { P.it[i] = null; continue; } b.baja = Math.max(0, b.t - fin + 1.5) * 0.4;
      if (b.S) {
        const S = b.S, p = S.p; if (S.quieto > 0.5) continue; const pol = 1 - hf.mask(p.x, p.z, 1); S.step(dt, h, 0.5 + 0.35 * pol, 0.05 * pol);
        if (S.golpe > 1.6 && dt > 1e-4) { const w = 0.34 * b.s, vh = Math.hypot(S.v.x, S.v.z) || 1; this.fx.tr.stamp(p.x, p.z, S.v.x / vh, S.v.z / vh, w * 1.5, w, (b.leve ? 0.015 : 0.05) * (0.5 + pol), 0.02 * (0.3 + pol), 1, HUELLA.GOLPE); if (!b.leve && S.golpe > 4.6 && P.id !== 'mCabeza' && Math.random() < 0.5) { P.it[i] = null; for (let j = 0; j < 4; j++) this._bit(p.x, p.y, p.z, S.v.x * 0.7 + (Math.random() - 0.5) * 4, 1 + Math.random() * 2.4, S.v.z * 0.7 + (Math.random() - 0.5) * 4, (0.09 + 0.12 * Math.random()) * b.s); this.fx.burst(p.x, p.y, p.z, S.v.x * 0.5, S.v.z * 0.5, 0.22, 1, 0.4); } } // el gajo que cae fuerte se deshace en terrones
        continue;
      }
      b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt; const y = hf.at(b.x, b.z) + b.s * 0.5; if (b.y < y) { b.y = y; if (b.vy < 0) b.vy *= -0.32; const k = Math.exp(-2.4 * dt); b.vx *= k; b.vz *= k; b.w *= k; }
    }
  }
  copias(c, suelo) {
    const { K } = this; for (const o of this.list) { if (!o.on) continue; const d = Math.hypot(o.x - c.x, o.z - c.z); if (d > 1100 || !suelo.ve(o.x - 1.5, o.y - 1, o.z - 1.5, o.x + 1.5, o.y + 3, o.z + 1.5)) continue; m4.compose(v3.set(o.x, o.y - 0.08, o.z), q4.setFromAxisAngle(Y, o.yaw || 0), s3.setScalar(o.s)); K.copia('muneco', m4, o.col, -1, d > 40, 1, d < 150); }
    for (const P of this.pools) for (const b of P.it) { if (!b) continue; const p = b.S ? b.S.p : b; K.copia(P.id, m4.compose(v3.set(p.x, p.y - b.baja, p.z), b.S ? b.S.q : q4.setFromAxisAngle(b.ax, b.a), s3.setScalar(b.s)), b.col ?? -1); } s3.set(1, 1, 1);
  }
  dispose() {}
}
