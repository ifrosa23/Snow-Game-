// Animación procedural: cada deporte describe dónde van caderas, manos y pies; la cinemática inversa hace el resto.
import { Vector3, Quaternion, Matrix4 } from '../motor/mates.js';
import { clamp, lerp, smooth, damp, wrapPi, PI, TAU } from '../core/util.js';
import { BONES, J } from './huesos.js';
import { BIKE } from './gear.js';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), Q = () => new Quaternion(), AZ = Math.random;
const X = V(1, 0, 0), Yv = V(0, 1, 0), Zv = V(0, 0, 1);
const JV = J.map((p) => V(...p)), D = (a, b) => JV[b].clone().sub(JV[a]);
const OFF = { sp: D(0, 1), ch: D(1, 2), he: D(2, 3), shL: D(2, 4), shR: D(2, 7), hiL: D(0, 10), hiR: D(0, 13) };
const L = { ua: D(4, 5).length(), fa: D(5, 6).length(), th: D(10, 11).length(), sh: D(11, 12).length() };
const _m = new Matrix4(), _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _q = Q(), _q2 = Q(), _q3 = Q(), V0 = V(), V1 = V(), V2 = V(), V3 = V(), V4 = V(), V5 = V();

const HIJOS = [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [5, 6], [2, 7], [7, 8], [8, 9], [0, 10], [10, 11], [11, 12], [0, 13], [13, 14], [14, 15]], BAJOS = [[0, 0.14], [2, 0.12], [3, 0.08], [6, -0.10], [9, -0.10], [11, 0.05], [14, 0.05], [12, 0.07], [15, 0.07]]; // de qué hueso cuelga cada uno, y lo que abulta cada parte que puede tocar el suelo
function basis(d, n, out) { _c.crossVectors(d, n); return out.setFromRotationMatrix(_m.makeBasis(d, n, _c)); }
/** Marco de reposo (inverso) de cada segmento de brazo y pierna. */
function rest(a, b, c, pole) {
  const du = D(a, b).normalize(), dl = D(b, c).normalize(), u = D(a, c).normalize(), w = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(), n = V().crossVectors(w, u);
  const nu = n.clone().addScaledVector(du, -n.dot(du)).normalize(), nl = n.clone().addScaledVector(dl, -n.dot(dl)).normalize();
  return { u: basis(du, nu, Q()).invert(), l: basis(dl, nl, Q()).invert() };
}
const RE = { aL: rest(4, 5, 6, V(0, 0, -1)), aR: rest(7, 8, 9, V(0, 0, -1)), lL: rest(10, 11, 12, V(0, 0, 1)), lR: rest(13, 14, 15, V(0, 0, 1)) };
/** Mano en reposo: u hacia los nudillos, e eje del puño (del meñique al pulgar), n = u × e (palma en la izquierda, dorso en la derecha), g por dónde pasa lo que agarra y p centro de la palma. */
const mano = (s) => { const u = V(0.708 * s, -0.673, 0.2125).normalize(), e = V(-0.154 * s, 0.146, 0.977); e.addScaledVector(u, -e.dot(u)).normalize(); const n = V().crossVectors(u, e); return { s, i: s > 0 ? 4 : 7, sh: s > 0 ? OFF.shL : OFF.shR, R: s > 0 ? RE.aL : RE.aR, u, e, n, q: basis(u, e, Q()).invert(), g: V(0.036 * s, -0.072, 0.017), p: u.clone().multiplyScalar(0.066).addScaledVector(n, 0.042 * s) }; };
export const MANO = { L: mano(1), R: mano(-1) }, GRIP = MANO.L.g;

/** Punto de la articulación intermedia para llegar de A a T doblando hacia `pole`; deja en _a la dirección, en _b el lado del codo y devuelve la distancia. Cerca del brazo estirado frena poco a poco, para que no dé un tirón. */
function dobla(A, T, a, b, min, pole, E) {
  _a.copy(T).sub(A); let d = _a.length() || 1e-4; _a.multiplyScalar(1 / d); const g = (a + b) * 0.022, M = (a + b) * 0.998 - g; if (d > M) d = M + g * (1 - Math.exp((M - d) / g)); else if (d < min + 0.05) d = min + 0.05 * Math.exp((d - min) / 0.05 - 1);
  _b.copy(pole).addScaledVector(_a, -pole.dot(_a)); if (_b.lengthSq() < 1e-5) _b.set(_a.y, -_a.x, 0.1); _b.normalize();
  const c = (a * a + d * d - b * b) / (2 * a * d), s = Math.sqrt(Math.max(0, 1 - c * c)); E.copy(A).addScaledVector(_a, a * c).addScaledVector(_b, a * s); return d;
}
/** El codo y la rodilla giran alrededor del miembro sin dar la vuelta de golpe: K, hacia dónde deberían caer; k0, dónde quedaron (en el marco de `Q`); m, cuánto pueden girar en este fotograma. */
function polo(A, T, K, k0, Q, m) {
  _a.copy(T).sub(A).normalize(); K.addScaledVector(_a, -K.dot(_a)).normalize(); _b.copy(k0).applyQuaternion(Q); _b.addScaledVector(_a, -_b.dot(_a)); if (_b.lengthSq() < 1e-6) return; _b.normalize();
  const c = clamp(_b.dot(K), -1, 1); if (Math.acos(c) > m) { _c.copy(K).addScaledVector(_b, -c); if (_c.lengthSq() < 1e-6) _c.crossVectors(_a, _b); K.copy(_b).multiplyScalar(Math.cos(m)).addScaledVector(_c.normalize(), Math.sin(m)); }
}
/** Dos huesos: de A hacia T, con la articulación apuntando a `pole`. */
function limb(A, T, a, b, min, pole, R, qU, qL, E, end) {
  const d = dobla(A, T, a, b, min, pole, E); end.copy(A).addScaledVector(_a, d); _d.crossVectors(_b, _a);
  _e.copy(E).sub(A).multiplyScalar(1 / a); qU.copy(basis(_e, _d, _q)).multiply(R.u);
  _e.copy(end).sub(E).multiplyScalar(1 / b); qL.copy(basis(_e, _d, _q)).multiply(R.l);
}
/** Muelle con el freno justo: lleva x hacia t arrancando y llegando suave, sin pasarse. v guarda la velocidad, w es la rapidez (rad/s) y e = exp(−w·dt); vale para cualquier dt. */
const muelle = (x, v, t, w, dt, e) => {
  let d = x.x - t.x, a = (v.x + w * d) * dt; v.x = (v.x - w * a) * e; x.x = t.x + (d + a) * e; d = x.y - t.y; a = (v.y + w * d) * dt; v.y = (v.y - w * a) * e; x.y = t.y + (d + a) * e; d = x.z - t.z; a = (v.z + w * d) * dt; v.z = (v.z - w * a) * e; x.z = t.z + (d + a) * e;
};
/** Lo mismo para un giro: se amortigua lo que falta por girar, como un vector. */
const muelleQ = (q, v, t, w, dt, e) => {
  _q.copy(t).conjugate().premultiply(q); const g = _q.w < 0 ? -1 : 1, s = Math.hypot(_q.x, _q.y, _q.z), k = s > 1e-6 ? (g * 2 * Math.atan2(s, _q.w * g)) / s : 2 * g; _a.set(_q.x * k, _q.y * k, _q.z * k); _b.set(0, 0, 0); muelle(_a, v, _b, w, dt, e);
  const m = _a.length(), n = m > 1e-6 ? Math.sin(m * 0.5) / m : 0.5; q.copy(t).premultiply(_q.set(_a.x * n, _a.y * n, _a.z * n, Math.cos(m * 0.5))).normalize();
};
/** De coordenadas de la vista (izquierda, arriba, delante) a dirección del mundo. */
const alMundo = (O, v, out) => out.set(0, 0, 0).addScaledVector(O.l, v.x).addScaledVector(O.u, v.y).addScaledVector(O.f, v.z);
const rot = (q, x, y, z) => { q.setFromAxisAngle(Yv, y); if (x) q.multiply(_q3.setFromAxisAngle(X, x)); if (z) q.premultiply(_q3.setFromAxisAngle(Zv, z)); return q; }; // Rz·Ry·Rx

// Un brazo: h muñeca (o lo que agarra, si ag = 1), e hacia dónde cae el codo, g eje del puño, u hacia dónde van los nudillos, b del puño a la punta del bastón.
// k hacia dónde quedó el codo, en el marco del pecho; w cuánto manda g, n cuánto manda u; cl bastón clavado en la nieve, pm palma apoyada en el pomo, dr bastón colgando de la dragonera.
const VB = ['h', 'e', 'g', 'u', 'b'], NB = ['w', 'n', 'ag', 'cl', 'pm', 'dr'], VK = ['pel', 'fL', 'fR', 'kL', 'kR'], QK = ['pq', 'cq', 'fqL', 'fqR'];
const brazo = () => ({ k: V(0, -1, 0), h: V(), e: V(), g: V(0, 0, 1), u: V(0, -1, 0), b: V(0, -1, 0), w: 0, n: 0, ag: 0, cl: 0, pm: 0, dr: 0, ta: 0, tg: 0, fl: 0.2, de: 0, t0: 0, f0: 0.2, d0: 0 });
const blank = () => { const o = { rp: 0, rr: 0, gy: 0, hom: 0, hq: Q(), L: brazo(), R: brazo() }; for (const k of VK) o[k] = V(); for (const k of QK) o[k] = Q(); o.hL = o.L.h; o.hR = o.R.h; o.eL = o.L.e; o.eR = o.R.e; o.dos = [[o.L, 1], [o.R, -1]]; return o; };
const quieta = () => { const o = { hq: V(), L: {}, R: {} }; for (const k of VK) o[k] = V(); for (const k of QK) o[k] = V(); for (const n of VB) { o.L[n] = V(); o.R[n] = V(); } return o; };
/** Cada parte del cuerpo tiene su rapidez: los pies van con la nieve, la cadera los sigue y el tronco, los brazos y la cabeza llegan después. */
const RAP = { pel: 18, fL: 26, fR: 26, kL: 15, kR: 15, pq: 15, cq: 12, fqL: 26, fqR: 26, hq: 9.5, h: 12, e: 9, g: 14, u: 14, b: 11 };

// ---------- Vocabulario de los brazos. MC: marco del cuerpo en el que se dictan (los mismos gestos valen de frente a pie y de lado en la tabla); SH: hombros de la postura que se está componiendo.
const MC = { c: 1, s: 0, x: 0, y: 0, z: 0 }, SH = { L: V(), R: V() };
/** Vuelve a dictar en el marco de la raíz. */
export const raiz = () => { MC.c = 1; MC.s = MC.x = MC.y = MC.z = 0; };
const gira = (v) => v.set(v.x * MC.c + v.z * MC.s, v.y, v.z * MC.c - v.x * MC.s);
/** Lleva un brazo hacia una postura con peso k: muñeca en (x, y, z) y codo hacia (a, b, c). */
export const pon = (B, k, x, y, z, a, b, c) => { gira(_f.set(x, y, z)); _f.x += MC.x; _f.y += MC.y; _f.z += MC.z; B.h.lerp(_f, k); B.e.lerp(gira(_f.set(a, b, c)), k); B.ag *= 1 - k; };
/** Lo mismo, midiendo desde el hombro. */
export const desde = (B, s, k, x, y, z, a, b, c) => { B.h.lerp(gira(_f.set(x, y, z)).add(s > 0 ? SH.L : SH.R), k); B.e.lerp(gira(_f.set(a, b, c)), k); B.ag *= 1 - k; };
const eje = (B, k, v, n) => { B.g.multiplyScalar(B.w * (1 - k)).addScaledVector(v, k); if (B.g.lengthSq() < 1e-6) B.g.copy(v); B.g.normalize(); B.w += (1 - B.w) * k; B.n += (n - B.n) * k; };
/** El puño se cierra sobre un eje, del meñique al pulgar. */
export const puno = (B, k, x, y, z) => eje(B, k, gira(_f.set(x, y, z)).normalize(), 0);
/** Orienta la mano: nudillos hacia (x, y, z) y palma hacia (a, b, c). */
export const palma = (B, s, k, x, y, z, a, b, c) => { gira(_e.set(x, y, z)).normalize(); gira(_f.set(a, b, c)); s > 0 ? _f.cross(_e) : _f.crossVectors(_e, _f); B.u.multiplyScalar(B.n * B.w * (1 - k)).addScaledVector(_e, k); eje(B, k, _f.normalize(), 1); };
/** Brazo que cuelga: ángulo del hombro hacia delante, flexión del codo y separación del cuerpo. */
export const cuelga = (B, s, k, an, co, ab) => { const m = an + co * 0.5, l = Math.sin(ab) * s, c = Math.cos(ab); desde(B, s, k, l * (L.ua + 0.35 * L.fa), -c * Math.cos(an) * L.ua - Math.cos(an + co) * L.fa, c * Math.sin(an) * L.ua + Math.sin(an + co) * L.fa, s * 0.3, -Math.sin(m), -Math.cos(m)); B.w *= 1 - k; };
/** Agarra algo pegado a un pie (tabla, esquí): punto en el marco del pie y eje del puño. */
const pilla = (B, f, q, x, y, z, a, b, c) => { B.h.set(x, y, z).applyQuaternion(q).add(f); B.ag = B.w = 1; B.n = 0; B.g.set(a, b, c).applyQuaternion(q).normalize(); };

/** Primera persona, por deporte: dónde se ve cada mano (s: 1 izquierda, −1 derecha) desde los ojos, en metros a la izquierda, arriba y delante. h muñeca, e codo, u nudillos, p palma, b bastón. */
const VISTA = {
  ski(A, r, t, s, h, e, u, p, b) {
    const tk = smooth(0.1, 0.85, r.tuck), ph = r.lean, fu = Math.max(0, s * ph), de = Math.max(0, -s * ph), id = A.idl, aire = r.mode === 'air' ? 1 : 0, w = Math.sin(t * 4.6 + A.seed + s) * 0.022 * aire;
    h.set(lerp(0.25, 0.135, tk) + 0.03 * de + 0.05 * aire, lerp(-0.205, -0.185, tk) - 0.035 * fu + 0.04 * de - 0.05 * id + 0.05 * aire + w * s, lerp(0.46, 0.43, tk) + 0.03 * fu - 0.03 * id);
    b.set(s * lerp(0.16, 0.13, tk), lerp(-0.62, -0.16, tk), lerp(-0.77, -1, tk)); e.set(s * lerp(0.6, 0.3, tk), lerp(-0.72, -1, tk), -0.35);
    if (A.pl < 0.6 && s === A.plS && !aire) { const q = A.pl, k = smooth(0, 0.13, q) * (1 - smooth(0.24, 0.56, q)) * (1 - tk); h.z += 0.09 * k; h.y -= 0.05 * k; b.lerp(_c.set(s * 0.05, -0.92, 0.42 - 1.05 * smooth(0.15, 0.45, q)), k); } // clavada
    if (r.in.fwd > 0.1 && r.speed < 6.6 && r.mode === 'ground') { const q = (r.remo || 0) % 1, a = q < 0.5 ? smooth(0, 0.5, q) : 1 - smooth(0.5, 0.98, q), k = smooth(0, 0.7, r.in.fwd) * (1 - smooth(4.6, 6.6, r.speed)); h.x += -0.02 * k; h.y += lerp(0.04, -0.22, a) * k; h.z += lerp(0.05, -0.34, a) * k; b.lerp(_c.set(s * 0.08, -0.95, lerp(-0.12, -1.25, a)), k); } // remada
    h.x *= s;
  },
  board(A, r, t, s, h, e, u, p) {
    const lid = r.sw ? -1 : 1, d = s === lid, ph = r.lean * lid, pu = Math.max(0, ph), ta = Math.max(0, -ph), w = Math.sin(t * 1.9 + A.seed + s) * 0.012, aire = r.mode === 'air' ? 1 : 0;
    if (d) { h.set(lid * (0.17 - 0.10 * pu + 0.05 * ta), -0.20 + w - 0.05 * pu + 0.03 * ta + 0.05 * aire, 0.46); u.set(-lid * 0.22, -0.12, 0.96); p.set(0, -1, -0.15); e.set(lid * 0.7, -0.65, 0); }
    else { h.set(-lid * (0.30 + 0.05 * aire), -0.25 - w - 0.03 * ta + 0.04 * pu + 0.06 * aire, 0.30); u.set(lid * 0.12, 0.02, 0.98); p.set(0, -1, -0.05); e.set(-lid * 0.7, -0.6, -0.3); }
  },
  wing(A, r, t, s, h, e, u, p) {
    const st = clamp(r.lean / (r.S.roll || 1), -1, 1), pic = smooth(1, 0.3, r.cl), f = Math.sin(t * 23 + A.seed + s) * 0.005 * smooth(20, 60, r.speed) + Math.sin(t * 47 + A.seed) * 0.03 * (r.perdida || 0);
    h.set(s * lerp(0.40, 0.34, pic), -0.13 - 0.04 * pic + f + s * st * 0.05, lerp(0.31, 0.29, pic)); u.set(s * 0.62, -0.10, 0.76); p.set(-s * 0.1, -1, 0.1); e.set(s * 0.4, -0.5, -0.75);
  },
  para(A, r, t, s, h, e, u, p) {
    const st = clamp(r.lean / (r.S.roll || 1), -1, 1), q = clamp(Math.max(Math.max(0, -r.in.fwd) * 0.8, Math.max(0, -s * st) * 0.8)), w = Math.sin(t * 1.2 + A.seed + s) * 0.008;
    h.set(s * (0.31 + 0.03 * Math.sin(q * PI)), 0.07 + w - 0.36 * q, 0.42 + 0.03 * Math.sin(q * PI)); u.set(0, lerp(1, 0.25, q), 0.1 + 0.6 * q); p.set(-s * 0.25, -0.3 * q, 1); e.set(s * 0.8, -0.8, -0.1);
  },
};
VISTA.rocket = VISTA.wing; VISTA.speed = VISTA.para;
/** A la carrera, los puños asoman por abajo, uno tras otro. */
VISTA.foot = (A, r, t, s, h, e, u, p) => { const f = -s * Math.cos((A.fase - Math.floor(A.fase)) * TAU - 0.25), d = Math.max(0, f); h.set(s * (0.27 - 0.07 * d), -0.40 + 0.215 * d - 0.05 * Math.max(0, -f), 0.23 + 0.19 * f); u.set(-s * 0.3 * d, 0.35 + 0.35 * d, 0.85); p.set(-s, -0.1, 0.1); e.set(s * 0.4, -0.85, -0.4); };

/** Manera propia de moverse: anchura de pies, flexión, brazos y tronco. La de quien juega es neutra. */
const manera = (ai) => { const n = (a, b) => (ai ? a + AZ() * (b - a) : 0); return { w: 1 + n(-0.12, 0.18), c: n(-0.07, 0.12), o: n(-0.03, 0.06), h: n(-0.05, 0.06), b: n(-0.06, 0.1) }; };
/** Agarres con la tabla: lado (1 izquierda), caderas xyz, altura, desvío y vuelco de los pies, pecho xyz, caída del hombro, pelvis, punto del canto (x, z) y codo. */
const CANTO = [null,
  [-1, 0.21, 0.64, 0, 0.37, 0, 0, 1.24, -0.19, 0, 0.16, 0.62, -0.125, -0.03, 0.46, 0.43, -0.1], // Indy: mano de atrás, puntera
  [1, 0.22, 0.55, -0.06, 0.42, 0, 0, 1.07, 0.41, 0, -0.44, 0.57, 0.125, 0.09, 0.67, 0.51, 0.32], // Melon: la de delante, talón
  [1, 0, 0.77, 0.02, 0.59, 0.3, 1.03, 0.1, 0.54, -0.41, -0.45, -0.18, 0.125, 0.11, 0.52, 0.55, 0.1], // Método: igual, con la tabla a la espalda
  [-1, 0.24, 0.55, 0.05, 0.42, 0, 0, 1.07, -0.4, 0.02, 0.46, 0.57, 0.125, -0.08, 0.98, 0.37, -0.46]]; // Stalefish: la de atrás, talón por fuera
/** Esperas por equipo: [gesto, peso, duración mínima y máxima, 1 si también lo hace quien juega o 2 si hace falta alguien con quien hablar (r.charla)]. */
const ESPERAS = {
  foot: [['nada', 3.2, 4, 9, 1], ['bolsillos', 3, 7, 16, 0], ['jarra', 1.5, 4, 9, 1], ['cruza', 1.5, 6, 13, 0], ['gafas', 0.8, 2.6, 3.4, 1], ['frota', 1, 3.6, 5.2, 1], ['reloj', 0.5, 2.8, 3.6, 0], ['cuello', 0.8, 3.8, 4.8, 1], ['habla', 9, 3.5, 8, 2], ['rie', 3.5, 2.4, 3.2, 2]],
  ski: [['apoya', 4, 7, 15, 1], ['uno', 2.4, 5, 11, 1], ['nada', 1.2, 4, 7, 1], ['gafas', 0.8, 2.6, 3.4, 1], ['cuello', 0.7, 3.8, 4.8, 1], ['habla', 6, 3.5, 8, 2], ['rie', 2.5, 2.4, 3.2, 2]],
  board: [['nada', 3, 4, 8, 1], ['rodillas', 1.6, 4, 8, 1], ['jarra', 1.1, 4, 8, 1], ['cruza', 1.1, 5, 10, 0], ['gafas', 0.8, 2.6, 3.4, 1], ['frota', 0.9, 3.6, 5.2, 1], ['cuello', 0.6, 3.8, 4.8, 1]],
};

export class Avatar {
  constructor() {
    this.P = blank(); this.T = blank(); this.D = quieta(); this.first = true; this.rz = this.tw = 0; this.n1 = this.n2 = this.n3 = this.aco = 0; this.acT = 3; // D: velocidades de P; tw: lo que el tronco se queda mirando adonde se iba; n1–n3: vaivén de quien guarda el equilibrio; aco: acomodarse de vez en cuando
    this.q = Array.from({ length: BONES }, Q); this.p = Array.from({ length: BONES }, () => V());
    this.O = V(); this.R = Q(); this.RU = Q(); this.OU = V(); this.vq = Q(); this.vk = 0; this.N = V(0, 1, 0); this.off = V(); this.mode = ''; this.mT = 9; this.joints = Array.from({ length: 15 }, () => V());
    this.alz = 0; this.yq = Array.from({ length: BONES }, Q); this.yp = V(); this.ej = [V(), V(), V(), V(), V()]; // cuánto le falta para estar de pie, y cómo estaba tumbado
    this.ojo = { on: false, e: V(), l: V(1, 0, 0), u: V(0, 1, 0), f: V(0, 0, 1) }; this.fw = 0; this.fpA = false; this.fb = [0, 1].map(() => ({ h: V(), e: V(), g: V(), u: V(), b: V() })); // en primera persona: ojos y vista de frente, cuánto mandan sobre los brazos y dónde van estos
    this.ro = [V(0, 0, 1), V(0, 0, 1)]; this.sT = 9; this.vuelo = this.caeA = this.amor = 0; this.caeT = 9; this.h = 0; this.wheel = 0; this.crank = this.niv = this.ped = 0; this.steer = 0; this.snow = 0; this.fase = this.go = 0; this.rod = 1;
    this.seed = AZ() * 10; this.wave = 0; this.sk = this.sc = this.alto = 0; this.esc = 1; // esc: talla (la chiquillería va a menos de 1)
    this.s = V(); this.sv = V(); this.pv = V(); this.sl = V(); this.kh = 0; this.sty = null; this.l0 = 0; this.dl = this.hun = 0; this.pl = 9; this.plS = 1; this.idl = 0; this.rie = 1; this.rT = 1; this.fp = false; this.ci = [0.2, 0.2]; // ci: cuánto cierra cada mano
    this.es = { i: -1, a: -1, t: 0, d: 0, ta: 0, s: 1, sa: 1, n: 0, l: AZ() < 0.5 ? 1 : -1, l0: 0, lT: 1, lt: 0, mt: 0, mx: 0, my: 0, x: 0, y: 0, vx: 0, vy: 0, c: 0, oj: 1 };
  }
  /** Inercia: brazos, tronco y caderas cuelgan de un muelle que recibe las aceleraciones de verdad (baches, recepciones, giros). */
  _inercia(r, dt) {
    const { s, sv, pv } = this; if (this.first || dt < 1e-4) { if (this.first) { s.set(0, 0, 0); sv.set(0, 0, 0); } pv.copy(r.v); return; }
    _a.copy(r.v).sub(pv).multiplyScalar(1 / dt); pv.copy(r.v); const m = _a.length(); if (m > 260) _a.multiplyScalar(260 / m);
    if (r.mode === 'ground' && r.speed > 5) { const d = r.dist, k = Math.min(9, (r.speed - 5) * 0.45) * (1 - 0.6 * r.sf.pow) * (1 + r.sf.ice + 1.5 * r.sf.rock) * Math.min(1, r.load || 1); _a.y += (Math.sin(d * 1.31 + this.seed) + Math.sin(d * 2.17 + this.seed * 3)) * k; _a.x += Math.sin(d * 1.07 + this.seed * 5) * k * 0.6; _a.z += Math.sin(d * 0.83 + this.seed * 7) * k * 0.6; } // la nieve no es lisa: las piernas trabajan y el cuerpo lo nota
    const n = Math.min(6, Math.ceil(dt / 0.02)), h = dt / n; for (let i = 0; i < n; i++) { sv.addScaledVector(_a, -0.5 * h).addScaledVector(s, -200 * h).multiplyScalar(Math.max(0, 1 - 13 * h)); s.addScaledVector(sv, h); }
    const l = s.length(); if (l > 0.2) { s.multiplyScalar(0.2 / l); sv.multiplyScalar(0.7); }
  }
  /** Lo que nadie decide: el tronco pesa y tarda en seguir a los esquís, el equilibrio nunca está del todo quieto y cada pocos segundos uno se recoloca. */
  _equilibrio(r, dt, t) {
    const s = this.seed; this.n1 = Math.sin(t * 1.27 + s) * 0.6 + Math.sin(t * 2.09 + s * 2.3) * 0.4; this.n2 = Math.sin(t * 0.93 + s * 1.7) * 0.6 + Math.sin(t * 1.71 + s * 3.1) * 0.4; this.n3 = Math.sin(t * 1.49 + s * 4.1) * 0.6 + Math.sin(t * 2.63 + s) * 0.4;
    if (this.first || r.mode !== 'ground') this.rz = r.yaw; else { const d = wrapPi(r.yaw - this.rz); this.rz += d - clamp(d * Math.exp(-2.3 * dt), -0.62, 0.62); } this.tw = wrapPi(this.rz - r.yaw);
    this.acT -= dt; if (this.acT < 0) { this.aco += dt / 0.95; if (this.aco > 1) { this.aco = 0; this.acT = 3.5 + AZ() * 5; } }
  }
  /** Clavada de bastón: al pasar de un canto al otro, la mano de dentro del giro nuevo se adelanta y pica. */
  _clavada(r, dt) {
    this.pl += dt; if (dt < 1e-4) return; const v = (r.lean - this.l0) / dt; this.l0 = r.lean; this.dl += (v - this.dl) * Math.min(1, dt * 14); const hu = r.mode === 'ground' ? smooth(0.22, 0.72, Math.abs(r.lean)) : 0; this.hun = damp(this.hun, hu, hu > this.hun ? 2.4 : 6, dt); // hun: lo que lleva hundido en la curva
    if (r.mode === 'ground' && this.pl > 0.75 && r.lean * this.dl < 0 && Math.abs(r.lean) < 0.42 && Math.abs(this.dl) > 1.3 && r.speed > 3 && r.speed < 27 && r.tuck < 0.4 && Math.abs(r.skid) < 0.5) { this.pl = 0; this.plS = this.dl > 0 ? -1 : 1; }
  }

  // ---------- Esperas
  /** Parado: la cabeza salta de un sitio a otro y los hombros la siguen con retraso; el peso pasa de una pierna a la otra. r.ojo: a quién atiende. */
  _mirada(r, dt, t) {
    const e = this.es; e.mt -= dt; if (e.mt < 0) { const f = AZ() < 0.3; e.mt = 1.1 + AZ() * 3.4; e.mx = f ? 0 : (AZ() + AZ() - 1) * 1.05; e.my = f ? 0.02 : (AZ() - 0.55) * 0.3; e.oj = +(AZ() < 0.75); }
    let x = e.mx, y = e.my; if (r.ojo && e.oj) { const a = r.ojo.x - r.p.x, c = r.ojo.z - r.p.z, w = wrapPi(Math.atan2(a, c) - r.yaw - (r.sport === 'board' ? -1.25 : 0)); if (Math.abs(w) < 1.9) { x = clamp(w, -1.15, 1.15) + e.mx * 0.08; y = clamp((r.p.y - r.ojo.y) / Math.max(1.5, Math.hypot(a, c)), -0.35, 0.35) + e.my * 0.15 + (r.charla ? 0.3 * Math.max(0, Math.sin(t * 0.9 + this.seed * 7)) ** 6 * Math.max(0, Math.sin(t * 8.5)) : 0); } }
    const h = Math.min(dt, 0.05), k = Math.exp(-2.4 * h); e.vx += ((x - e.x) * 70 - e.vx * 15) * h; e.vy += ((y - e.y) * 70 - e.vy * 15) * h; e.x += e.vx * h; e.y += e.vy * h; e.c = e.x + (e.c - e.x) * k;
    e.lt -= dt; if (e.lt < 0) { e.lt = 5 + AZ() * 5; e.l0 = this.lado(); e.l = -Math.sign(e.l || 1) * (0.65 + AZ() * 0.35); e.lT = 0; } e.lT += dt;
  }
  /** Sobre qué pierna descansa: 1 izquierda, −1 derecha. */
  lado() { const e = this.es; return lerp(e.l0, e.l, smooth(0, 1.3, e.lT)); }
  /** Repertorio de espera: elige gesto y lo funde con el anterior. */
  _espera(r, t, dt, G) {
    const e = this.es, id = this.idl; if (id < 0.003) { e.i = e.a = -1; return; } e.t += dt; e.ta += dt; const fijo = r.espera ? G.findIndex((g) => g[0] === r.espera) : -1; // r.espera: gesto obligado
    if (e.i < 0 || e.i >= G.length || (fijo < 0 ? e.t > e.d : e.i !== fijo)) {
      const n0 = e.i < 0, disc = !r.ai, vale = (i) => i !== e.i && (G[i][4] === 2 ? r.charla : !disc || G[i][4]); let w = 0, i = 0; for (let j = 0; j < G.length; j++) if (vale(j)) w += G[j][1] * this._gusto(j); w *= AZ(); for (let j = 0; j < G.length; j++) if (vale(j)) { i = j; if ((w -= G[j][1] * this._gusto(j)) <= 0) break; } if (disc && (n0 || this.fp)) i = 0; if (fijo >= 0) i = fijo;
      e.a = n0 ? -1 : e.i; e.ta = e.t; e.sa = e.s; e.i = i; e.d = G[i][2] + AZ() * (G[i][3] - G[i][2]); e.t = n0 && r.ai ? AZ() * e.d * 0.6 : 0; e.s = AZ() < 0.5 ? 1 : -1; if (disc && G[i][0] === 'nada') e.d *= 1.6;
    }
    if (e.a >= 0 && e.t < 0.9) this['_e_' + G[e.a][0]](this.T, t, (1 - smooth(0, 0.85, e.t)) * id, e.ta, e.sa, r);
    this['_e_' + G[e.i][0]](this.T, t, smooth(0, 0.9, e.t) * (e.a < 0 && e.t > 0.9 ? 1 : smooth(0, 0.9, e.t)) * id, e.t, e.s, r);
  }
  /** Cada cual tiene sus costumbres. */
  _gusto(i) { const x = Math.sin(this.seed * 91.7 + i * 12.9) * 43758.5; return 0.25 + 1.6 * (x - Math.floor(x)); }
  _cabeza(k, x, y, z) { this.T.hq.multiply(rot(_q, x * k, y * k, z * k)); }
  /** La cara, de frente al cuerpo: hay gestos que la necesitan ahí. */
  _cara(k, x, y = 0) { this.T.hq.slerp(rot(_q, x, Math.atan2(MC.s, MC.c) + y, 0), k); }
  _e_nada() {}
  _e_bolsillos(T, t, k, u, s) { for (const [B, l] of T.dos) { if (s < 0 && l > 0 && this.seed % 3 < 1) continue; pon(B, k, l * 0.178, 1.066, 0.098, l * 0.75, -0.35, -0.8); palma(B, l, k, -l * 0.74, -0.58, -0.34, -l * 0.3, 0, -1); } T.hom += 0.012 * k; }
  _e_jarra(T, t, k, u, s) { const B = s > 0 ? T.L : T.R; pon(B, k, s * 0.262, 1.035, 0.005, s, 0.02, -0.5); palma(B, s, k, -s * 0.3, -0.5, 0.8, -s, 0, -0.2); }
  _e_cruza(T, t, k, u, s) {
    const A = s > 0 ? T.L : T.R, B = s > 0 ? T.R : T.L, z = 0.07 * Math.sin(Math.min(1, k) * PI); // al cruzarlos pasan por delante del pecho
    pon(A, k, -s * 0.085, 1.19, 0.205 + z, s * 0.75, -0.75, 0.05); palma(A, s, k, -s * 0.95, 0.12, -0.12, 0, 0.1, -1); pon(B, k, s * 0.10, 1.25, 0.262 + z, -s * 0.75, -0.75, 0.05); palma(B, -s, k, s * 0.92, 0.18, -0.3, 0, -0.25, -1); T.hom += 0.008 * k;
  }
  _e_gafas(T, t, k, u, s) { const B = s > 0 ? T.L : T.R, w = Math.sin(u * 9) * 0.008 * smooth(0.7, 1, u) * (1 - smooth(1.9, 2.2, u)); k *= 1 - smooth(2.1, 2.9, u); pon(B, k, s * 0.145, 1.525 + w, 0.205 + w, s * 0.75, -0.85, 0.1); palma(B, s, k, -s * 0.28, 0.86, -0.42, -s * 0.4, -0.2, -0.9); B.dr = Math.max(B.dr, k); this._cara(k, 0.2, s * 0.05); }
  _e_frota(T, t, k, u) {
    const so = smooth(1.5, 2.0, u) * (1 - smooth(3.0, 3.5, u)), w = Math.sin(u * 15) * 0.028 * (1 - so), z = 0.05 * Math.sin(Math.min(1, k) * PI);
    for (const [B, l] of T.dos) { pon(B, k, l * 0.052, lerp(1.15, 1.405, so) + w * l, lerp(0.27, 0.205, so) + z + w * l * 0.5, l * 0.75, -0.7, -0.2); palma(B, l, k, -l * 0.16, lerp(0.45, 0.8, so), lerp(0.88, 0.5, so), -l, 0, -0.1 - 0.4 * so); B.dr = Math.max(B.dr, k); }
    T.hom += (0.012 + 0.014 * so) * k; this._cara(k * (0.4 + 0.6 * so), 0.14 + 0.2 * so);
  }
  _e_reloj(T, t, k, u) { k *= 1 - smooth(2.2, 2.9, u); pon(T.L, k, 0.03, 1.235, 0.285, 0.9, -0.4, 0.1); palma(T.L, 1, k, -0.92, 0.12, 0.3, 0, -1, -0.1); pon(T.R, k, -0.055, 1.17, 0.335, -0.75, -0.65, 0); palma(T.R, -1, k, 0.72, 0.4, -0.1, 0.2, 0, -1); this._cara(k, 0.46, 0.06); }
  _e_cuello(T, t, k, u, s) { const c = u * 1.75; this._cabeza(k, 0.12 + 0.13 * Math.cos(c * 2), 0, s * 0.36 * Math.sin(c)); T.hom += 0.022 * k * smooth(0.3, 1, Math.sin(c * 0.5) ** 2); }
  /** Los dos bastones clavados delante y las palmas sobre los pomos. */
  _e_apoya(T, t, k, u, s) {
    const e = this.es, w = this.lado() * 0.02; T.pel.z -= 0.035 * k; T.cq.multiply(rot(_q, 0.12 * k, 0, 0)); this._cabeza(k, -0.04, 0, 0); T.hom += 0.02 * k;
    for (const [B, l] of T.dos) { pon(B, k, l * 0.2 + w, 1.165 - 0.02 * l * this.lado(), 0.31, l * 0.75, -0.75, -0.3); palma(B, l, k, -l * 0.3, -0.32, 0.88, 0, -1, -0.36); B.b.lerp(_f.set(l * (0.1 + 0.05 * (l === s)), -1, 0.26), k); B.cl += (1 - B.cl) * k; B.pm += (1 - B.pm) * k; }
  }
  /** Un bastón clavado y el otro colgando de la mano. */
  _e_uno(T, t, k, u, s) { const B = s > 0 ? T.L : T.R; pon(B, k, s * 0.27 + this.lado() * 0.02, 1.175, 0.25, s * 0.8, -0.75, -0.35); palma(B, s, k, -s * 0.36, -0.32, 0.86, 0, -1, -0.36); B.b.lerp(_f.set(s * 0.22, -1, 0.16), k); B.cl += (1 - B.cl) * k; B.pm += (1 - B.pm) * k; }
  /** Doblado con las manos en las rodillas, para descansar la espalda. */
  _e_rodillas(T, t, k, u) {
    T.pel.y -= 0.12 * k; const b = _f.set(0, 0, -0.17 * k); gira(b); T.pel.x += b.x; T.pel.z += b.z; T.pq.multiply(rot(_q, 0.5 * k, 0, 0)); T.cq.multiply(rot(_q, (0.82 + 0.02 * Math.sin(u * 2.2)) * k, 0, 0)); this._cabeza(k, 0.12, 0, 0);
    for (const [B, l] of T.dos) { pon(B, k, l * 0.25, 0.645, 0.10, l, -0.1, -0.5); palma(B, l, k, -l * 0.1, -0.7, 0.62, -l * 0.15, -0.5, -0.8); }
  }

  /** Hablar con las manos: una lleva la voz cantante y la otra acompaña. */
  _e_habla(T, t, k, u, s) {
    const a = Math.sin(u * 2.3 + s) * 0.6 + Math.sin(u * 3.9) * 0.4, v = smooth(-0.35, 0.4, Math.sin(u * 0.9 + 0.6)); this._cabeza(k, 0.05 * Math.sin(u * 4.6) * v, 0.04 * a, 0.05 * a * s);
    for (const [B, l] of T.dos) { const p = l === s ? v : v * 0.55 * smooth(-0.1, 0.5, Math.sin(u * 0.6)), q = k * smooth(0.02, 0.6, p), c = l === s ? a : -a * 0.6; pon(B, q, l * (0.2 + 0.055 * c), 1.12 + 0.05 * c + 0.05 * p, 0.27 + 0.05 * Math.sin(u * 3.1 + l), l * 0.5, -0.85, -0.45); palma(B, l, q, -l * (0.35 - 0.3 * c), 0.3 + 0.25 * c, 0.85, -l * 0.75, 0.65, 0.1); B.dr = Math.max(B.dr, q); }
  }
  /** Reírse: el pecho se echa atrás y los hombros dan botes. */
  _e_rie(T, t, k, u) { const e = smooth(0.1, 0.5, u) * (1 - smooth(1.7, 2.5, u)) * k, h = Math.sin(u * 26) * e; T.hom += 0.016 * e + 0.011 * h; T.pq.multiply(rot(_q, -0.05 * e, 0, 0)); T.cq.multiply(rot(_q, (0.16 * smooth(0.9, 1.6, u) - 0.13) * e + 0.018 * h, 0, 0)); this._cabeza(e, -0.24 + 0.42 * smooth(0.8, 1.5, u), 0, 0.06); }

  // ---------- Posturas. T = objetivo; todo en el marco del deportista (z adelante, x izquierda, y arriba)
  _base() {
    const T = this.T, A = T.L, B = T.R; T.rp = T.rr = T.gy = T.hom = 0; T.kL.set(0.12, 0, 1); T.kR.set(-0.12, 0, 1); T.fqL.identity(); T.fqR.identity();
    A.e.set(0.5, -0.6, -0.6); B.e.set(-0.5, -0.6, -0.6); A.b.set(0.12, -0.8, -0.58); B.b.set(-0.12, -0.8, -0.58); for (const n of NB) A[n] = B[n] = 0; raiz();
  }
  /** Hombros de la postura objetivo: desde ellos se miden los brazos que acompañan al tronco. Quien mueva caderas o tronco vuelve a llamarla. */
  hombros() { const T = this.T; _q.copy(T.pq).slerp(T.cq, 0.5); _f.copy(OFF.sp).applyQuaternion(T.pq).add(T.pel).add(_e.copy(OFF.ch).applyQuaternion(_q)); SH.L.copy(OFF.shL).applyQuaternion(T.cq).add(_f); SH.R.copy(OFF.shR).applyQuaternion(T.cq).add(_f); }
  /** En una ladera los pies van a escuadra con ella, pero el tronco y sobre todo la cabeza tiran hacia la vertical. N: la vertical, vista desde el cuerpo. */
  _aplomo(k) { const T = this.T, N = this.N; k *= smooth(0.45, 0.8, N.y) * (1 - this.vk); if (k < 0.01) return; _q2.setFromUnitVectors(Yv, N); T.pq.premultiply(_q.identity().slerp(_q2, 0.14 * k)); T.cq.premultiply(_q.identity().slerp(_q2, 0.4 * k)); T.hq.premultiply(_q.identity().slerp(_q2, 0.45 * k)); }
  /** El bastón manda en el puño: su eje va de la punta al pomo. */
  _empuna(k = 1) { for (const B of [this.T.L, this.T.R]) eje(B, k, _f.copy(B.b).normalize().negate(), 0); }

  _ski(r, t) {
    const T = this.T, E = this.sty, A = T.L, B = T.R, sp = r.speed, co = clamp(r.comp, -0.5, 1), lid = r.sw ? -1 : 1, ph = r.lean * lid, aw = Math.abs(ph), gy = (T.gy = r.skid * 1.2), ask = Math.min(1, Math.abs(r.skid)), id = this.idl, F = this.fp, tk = smooth(0.1, 0.85, r.tuck) * (1 - 0.8 * smooth(0.28, 0.7, aw)) * smooth(6, 10, sp); // despacio no hace falta, y en la curva se abre: nadie gira hecho un huevo
    if (r.mode === 'air') { this._skiAire(r, t); return; }
    const an = smooth(3, 10, sp) * (1 - id), dl = this.dl * lid, st = r.in.steer, ch = smooth(0, 0.8, r.charge), brk = Math.max(0, -r.in.fwd), cu = brk * (1 - smooth(0.05, 0.4, ask)) * smooth(0.5, 1.6, sp) * (1 - smooth(4, 6, sp)), th = Math.atan(r.freno || 0) * (0.35 + 0.55 * ask) * lid, rm = r.in.fwd > 0.1 ? smooth(0, 0.7, r.in.fwd) * (1 - smooth(4.6, 6.6, sp)) : 0; // cu: cuña; th: lo que se echa atrás frenando; rm: remando
    // Se estira al pasar de un canto al otro, se hunde al cargar la curva y cada tanto se acomoda.
    const ex = smooth(0.8, 2.8, Math.abs(dl)) * Math.exp(-ph * ph * 9) * smooth(4, 10, sp), ac = Math.sin(this.aco * PI) ** 2 * (1 - smooth(0.1, 0.3, aw)) * an, c = clamp(lerp(0.27 + E.c + aw * 0.24 - ex * 0.22 + ask * (0.12 + 0.3 * Math.abs(th)) + cu * 0.12 + ac * 0.1, 0.05, id) + tk * 0.5 + ch * 0.5 + co * 0.7 + this.amor, 0.03, 1.1), h = 0.985 - c * 0.37;
    // El cuerpo pesa y va por su camino; son los esquís los que pasan por debajo de un lado a otro (pv). Las caderas entran un instante antes que los pies.
    const cr = Math.cos(ph), sr = Math.sin(ph), cg = Math.cos(gy), sg = Math.sin(gy), pv = sr * 0.42 * smooth(4, 12, sp), back = lerp(-0.005, 0.03, id) - 0.25 * c - 0.03 * ask, w = (0.125 + 0.035 * aw + 0.055 * ask + 0.15 * cu) * E.w, l = this.lado() * id, br = Math.sin(t * 1.55 + this.seed) * id, e = this.es, tw = this.tw * (1 - ask), { n1, n2, n3 } = this;
    // Angulación: tobillos, rodillas y cadera entran en el giro y el tronco se queda más derecho, mirando todavía adonde iba; la cabeza busca antes la salida.
    T.pel.set(-Math.sin(ph * 1.03) * h + pv - dl * 0.011 + sg * back * 0.4 + 0.03 * l + 0.012 * n1 * an, Math.cos(ph * 1.03) * h * Math.cos(th), back - Math.sin(th) * h + 0.03 * ex + clamp(-r.accel * 0.006, -0.05, 0.09) * (1 - Math.min(1, Math.abs(th) * 3)));
    rot(T.pq, lerp(0.1, 0.03, id) + 0.38 * c + 0.24 * tk - 0.4 * th, gy * 0.6 + tw * 0.4 + ph * 0.06, ph * 0.64 + 0.06 * l + 0.012 * n2 * an); rot(T.cq, lerp(0.19, 0.05, id) + E.b * (1 - id) + 0.72 * c + 0.42 * tk - 0.55 * th + 0.012 * br + 0.022 * n3 * an, gy * (0.16 + 0.34 * id) + tw + ph * (F ? -0.1 : 0.05) + 0.02 * n2 * an + e.c * 0.3 * id, ph * (F ? 0.42 : 0.3) - dl * 0.01 - 0.035 * l + 0.018 * n1 * an); rot(T.hq, 0.03 + 0.12 * tk + 0.06 * th + 0.02 * n2 * an + e.y * id, r.sw ? 2.3 : -ph * 0.3 - st * 0.2 * an + 0.05 * n3 * an + e.x * id, ph * (F ? 0.18 : 0.08)); // en primera persona el pecho acompaña a la vista para que el hombro no la tape
    if (r.sw) rot(T.cq, 0.16 + 0.6 * c, 0.6, ph * (F ? 0.42 : 0.26)); this._aplomo(1 - 0.5 * tk);
    const foot = (s, z, v, q) => { const x = s * w; v.set(x * cg + z * sg - sr * 0.14 + pv, cr * 0.14, -x * sg + z * cg); rot(q, 0, gy - s * cu * 0.27 - dl * 0.022 * (1 - ask), ph * 0.98 + s * cu * 0.15); if (ask > 0.02) q.multiply(_q3.setFromAxisAngle(Zv, -0.4 * r.skid * lid)); };
    foot(1, -0.085 * ph - 0.02 - 0.05 * l, T.fL, T.fqL); foot(-1, 0.085 * ph + 0.02 + 0.05 * l, T.fR, T.fqR); // el esquí de dentro va adelantado
    { const g = gy * 0.8, a = Math.cos(g), b = Math.sin(g), kx = 0.12 - 0.25 * cu; T.kL.set(kx * a + b - sr * 0.9, 0, a - kx * b); T.kR.set(-kx * a + b - sr * 0.9, 0, a + kx * b); } // las rodillas doblan hacia donde apuntan las botas
    // Manos delante y a los lados, a la altura del ombligo; en la curva la de fuera va baja y adelantada y la de dentro algo más alta. Al volcarse de un lado a otro se levantan y se abren para equilibrar.
    this.hombros(); const oL = Math.max(0, ph), oR = Math.max(0, -ph), vd = Math.min(5, Math.abs(dl)), o = 0.155 + E.o + 0.07 * ask + 0.008 * vd, y = -0.25 + E.h + 0.05 * c + 0.03 * ask + 0.009 * vd;
    desde(A, 1, 1, o + 0.05 * oL, y - 0.05 * oL + 0.07 * oR + 0.018 * n2 * an, 0.34 + 0.04 * oL + 0.02 * n1 * an, 0.55, -0.75, -0.35); desde(B, -1, 1, -o - 0.05 * oR, y - 0.05 * oR + 0.07 * oL + 0.018 * n3 * an, 0.34 + 0.04 * oR - 0.02 * n2 * an, -0.55, -0.75, -0.35);
    if (ch > 0.01) { desde(A, 1, ch * (1 - tk), 0.17, -0.42, -0.1, 0.6, -0.4, -0.8); desde(B, -1, ch * (1 - tk), -0.17, -0.42, -0.1, -0.6, -0.4, -0.8); } // al cargar el salto los brazos se van atrás; al soltar, tiran hacia arriba
    A.b.set(0.14 + 0.22 * oL - 0.08 * oR, -0.82, -0.56 - 0.2 * aw); B.b.set(-0.14 - 0.22 * oR + 0.08 * oL, -0.82, -0.56 - 0.2 * aw);
    if (id > 0.003) { cuelga(A, 1, id, 0.12 + 0.03 * br, 0.5, 0.2); cuelga(B, -1, id, 0.12 - 0.03 * br, 0.5, 0.2); A.b.lerp(_f.set(0.16, -0.72, -0.62), id); B.b.lerp(_f.set(-0.16, -0.72, -0.62), id); }
    if (this.pl < 0.6) { const u = this.pl, k = smooth(0, 0.16, u) * (1 - smooth(0.24, 0.58, u)) * (1 - tk) * (1 - 0.45 * smooth(13, 25, sp)), s = this.plS, C = s > 0 ? A : B; desde(C, s, k, s * 0.08, -0.2 - 0.07 * smooth(0.1, 0.22, u), 0.47, s * 0.5, -0.8, -0.3); C.b.lerp(_f.set(s * 0.06, -0.92, 0.42 - 1.05 * smooth(0.15, 0.45, u)), k); }
    if (tk > 0) for (const [C, s] of T.dos) { desde(C, s, tk, -s * 0.105, 0.03 + 0.008 * n1, 0.33, s * 0.25, -1, 0.05); C.b.lerp(_f.set(s * 0.14, -0.12, -1), tk); } // huevo: puños delante de la barbilla y bastones bajo las axilas
    // Remada con los dos bastones: clava delante, se dobla sobre ellos, empuja hasta detrás de la cadera y se levanta recogiéndolos.
    if (rm > 0.01) {
      const u = (r.remo || 0) % 1, a = u < 0.5 ? smooth(0, 0.5, u) : 1 - smooth(0.5, 0.98, u), sube = Math.sin(PI * smooth(0.5, 1, u));
      T.pel.y -= (0.1 * a - 0.015) * rm; T.pel.z += (0.04 - 0.12 * a) * rm; T.pq.slerp(rot(_q, lerp(0.14, 0.44, a), 0, 0), rm); T.cq.slerp(rot(_q, lerp(0.22, 0.98, a), 0, 0), rm); T.hq.slerp(rot(_q, lerp(0.02, 0.2, a), 0, 0), rm); this.hombros();
      for (const [C, s] of T.dos) { desde(C, s, rm, s * (0.07 + 0.07 * sube), lerp(-0.05, -0.5, a), lerp(0.45, -0.24, a), s * 0.6, -0.6, -0.5); C.b.lerp(_f.set(s * 0.08, -0.95, u < 0.5 ? lerp(-0.08, -1.25, a) : -0.9 - 0.35 * a), rm); C.cl = (1 - smooth(0.36, 0.46, u)) * smooth(0.3, 0.9, rm) * (1 - smooth(4, 6.5, sp)); }
    }
    this._empuna();
  }
  /** Por dónde va el truco, para que el cuerpo haga lo que toca en cada momento: batida, agrupado, buscar la caída con la vista y abrirse. */
  _truco(r) {
    const o = (this.tru ||= {}), T = r.pred.T, all = r.airT + T, qs = r.qS || 0, qf = r.qF || 0, giro = Math.abs(qs), sp = Math.abs(r.spin); o.T = T; o.vu = smooth(0.45, 1.3, all); o.cae = 1 - smooth(0.14, 0.5, T); o.pop = r.popped ? 1 - smooth(0.10, 0.34, r.airT) : 0;
    // s: hacia dónde gira de lado; g: cuánto manda el giro; fin: ya acaba y se abre; e: apretado, más cuantas más vueltas
    o.s = Math.sign(qs || r.spinV); const va = smooth(0.8, 4, Math.abs(r.spinV)); o.fin = giro ? smooth(1.5, 0.35, giro - sp) : 1 - va; o.fin = Math.max(o.fin, o.cae); o.g = (giro ? smooth(0, 0.14, r.airT) : va) * (1 - o.fin); o.e = 0.55 + 0.45 * smooth(PI, 3 * PI, giro);
    // f: hacia dónde da la vuelta; x: por dónde va dentro de ella; set: se estira y tira; kt: hecho una bola; ab: se abre buscando la nieve
    o.f = Math.sign(qf || (Math.abs(r.flipV) > 1 ? r.flipV : 0)); const fl = Math.abs(r.flip), n = Math.max(1, Math.round(Math.abs(qf) / TAU)), pri = fl < TAU * 0.5, ult = fl > (n - 0.62) * TAU, x = (o.x = fl % TAU); o.m = o.f ? 1 : 0;
    o.kt = o.f ? (pri ? smooth(0.45, 1.25, x) : 1) * (ult ? 1 - smooth((n - 1) * TAU + 3.7, (n - 1) * TAU + 5.4, fl) : 1) * (1 - 0.8 * o.cae) : 0; o.set = o.f && pri ? 1 - smooth(0.35, 1.0, x) : 0; o.ab = o.f && ult ? smooth((n - 1) * TAU + 3.5, (n - 1) * TAU + 5.2, fl) : 0; o.lib = (1 - o.g) * (1 - o.m * (1 - o.ab)); return o;
  }
  /** La cabeza busca el punto de caída; no puede girar más de lo que da el cuello respecto al pecho (yp). */
  _buscaCae(r, k, yp = 0) {
    if (k < 0.01) return; const T = Math.max(0.12, r.pred.T); _a.copy(r.v).multiplyScalar(T); _a.y -= 4.9 * T * T + 1.2; _a.applyQuaternion(_q2.copy(r.q).invert()); const h = Math.hypot(_a.x, _a.z); let y = Math.atan2(_a.x, _a.z) - yp; y = wrapPi(y); const v = 1 - smooth(1.7, 2.5, Math.abs(y));
    if (v > 0) this.T.hq.slerp(rot(_q, clamp(Math.atan2(-_a.y, h) * 0.85, -0.75, 0.85), yp + clamp(y, -1.2, 1.2), 0), k * v);
  }
  _skiAire(r, t) {
    const T = this.T, A = T.L, B = T.R, o = this._truco(r), { s, g, e, f, kt, set, ab, m, cae, pop, vu, lib } = o, sd = this.seed, tor = r.tor || 0, abierto = Math.max(ab, s && !m ? o.fin * (1 - lib * 0) : 0) * (Math.abs(r.qS || 0) + Math.abs(r.qF || 0) > 1 ? 1 : 0);
    // rec: piernas recogidas. En la batida se estira entero; en el aire las rodillas suben despacio; antes de tocar, los pies van a buscar la nieve.
    const quieto = vu * lib * (1 - cae), wob = (Math.sin(t * 2.1 + sd) * 0.6 + Math.sin(t * 3.7 + sd * 2) * 0.4) * quieto; let rec = lerp(0.16, 0.62, vu * smooth(0.12, 0.5, r.airT)); rec = lerp(rec, 0.5 + 0.38 * e, g); rec = lerp(rec, 0.12, set); rec = lerp(rec, 1.25, kt); rec = lerp(rec, 0.1, Math.max(cae, ab * 0.75, abierto * 0.55)) * (1 - 0.85 * pop);
    const lead = s * g, cur = 0.10 * (1 - kt) + (f > 0 ? 0.34 : 0.12) * kt; // lead: el tronco va por delante de las piernas y tira de ellas
    T.pel.set(0.01 * wob, 0.985 - 0.17 * rec, 0.02 - 0.17 * rec + 0.05 * set * (f < 0 ? 1 : -1));
    rot(T.pq, 0.06 + 0.40 * rec + cur * 0.6 - (f < 0 ? 0.30 * set : -0.25 * set), lead * 0.16 - tor * 0.35, 0.03 * wob - lead * 0.06);
    rot(T.cq, 0.14 + 0.50 * rec + cur * 1.4 - (f < 0 ? 0.52 * set : -0.75 * set) - 0.12 * g - 0.1 * ab, lead * 0.72 - tor * 0.95 - s * 0.25 * o.fin * (1 - cae) * (m ? 0 : 1) * (Math.abs(r.qS || 0) > 1 ? 1 : 0), -0.04 * wob - lead * 0.12);
    const yh = lead * 1.25 - tor * 0.8; rot(T.hq, 0.08 + (f > 0 ? 0.62 * kt + 0.4 * set : f < 0 ? -0.5 * set - 0.25 * kt : 0), yh, 0); this._buscaCae(r, Math.max(lib * 0.8, ab, o.fin * (1 - m), f < 0 ? smooth(2.6, 3.8, o.x) * 0.9 : 0), lead * 0.6 - tor * 0.7); this._aplomo(lib * (1 - ab));
    // Los esquís: juntos y paralelos en el giro, algo cruzados de altura; las colas caen un poco al recoger.
    const tj = 0.05 * quieto + 0.03 * Math.sin(t * 1.7 + sd) * quieto, w = lerp(0.12, 0.095, Math.max(g, kt)) + 0.05 * abierto, y = 0.1 + 0.15 * rec + 0.10 * kt, ti = -0.13 * rec + 0.10 * cae + (f < 0 ? 0.10 : -0.05) * kt;
    T.fL.set(w, y + 0.03 * lead, 0.03 + tj + 0.10 * kt * (f > 0 ? -0.6 : 1) - 0.05 * lead); T.fR.set(-w, y - 0.03 * lead, -0.02 - tj + 0.10 * kt * (f > 0 ? -0.6 : 1) + 0.05 * lead); rot(T.fqL, ti - tj * 0.6, -lead * 0.10 + 0.03 * quieto, -0.05 * lead); rot(T.fqR, ti + tj * 0.6, -lead * 0.10 - 0.03 * quieto, -0.05 * lead); T.kL.set(0.16 + 0.12 * kt, 0, 1); T.kR.set(-0.16 - 0.12 * kt, 0, 1);
    this.hombros();
    for (const [C, l] of T.dos) {
      const den = Math.max(0, l * s), fue = Math.max(0, -l * s); // den: el brazo del lado hacia el que gira, que tira hacia atrás; fue: el otro, que cruza por delante
      desde(C, l, 1, l * (0.17 + 0.09 * vu + 0.02 * wob), lerp(-0.27, -0.20, vu) + 0.03 * wob * l, 0.36 - 0.05 * vu, l * 0.6, -0.8, -0.25); // tranquilo: manos delante, a la vista
      if (pop > 0) desde(C, l, pop * (1 - g * 0.5) * (1 - set), l * 0.16, -0.02, 0.44, l * 0.7, -0.6, -0.1);
      if (g > 0) desde(C, l, g, den ? l * 0.13 : -l * 0.10, den ? -0.36 : -0.22 - 0.05 * e, den ? -0.10 : 0.31 - 0.05 * e, l * 0.7, -0.5, den ? -0.8 : -0.1);
      if (set > 0) desde(C, l, set, l * 0.16, f < 0 ? 0.40 : 0.32, f < 0 ? 0.20 : 0.36, l * 0.9, -0.1, 0.1); // arriba, a tirar de la vuelta
      if (kt > 0) desde(C, l, kt, l * 0.10, -0.40, 0.27, l * 0.8, -0.45, -0.2); // a las rodillas
      const op = abierto * (1 - 0.35 * cae); if (op > 0) desde(C, l, op, l * 0.40, -0.12 + 0.05 * wob, 0.14 + 0.16 * cae, l * 0.4, -0.85, -0.4); // brazos abiertos para parar el giro
      if (tor) desde(C, l, Math.min(1, Math.abs(tor) * 1.4), l * 0.36, -0.16, 0.18, l * 0.5, -0.8, -0.3);
      const cr = Math.max(g, kt); C.b.set(l * lerp(0.20 + 0.12 * op, 0.10, cr), lerp(-0.72, -0.42, cr) + 0.3 * set, lerp(-0.66, -0.92, cr));
    }
    if (r.grab) { this._grabSki(r.grab, T, r); this._pulso(t); } this._empuna(r.grab ? 0 : 1); if (r.grab) eje(A, 1 - A.ag, _f.copy(A.b).normalize().negate(), 0);
  }
  /** Ni agarrado se queda nadie como una estatua: el tronco busca el equilibrio. */
  _pulso(t) { const s = this.seed; this.T.cq.multiply(rot(_q, 0.035 * Math.sin(t * 2.9 + s), 0.03 * Math.sin(t * 2.2 + s * 2), 0.04 * Math.sin(t * 3.7 + s * 3))); }
  /** Agarres con esquís: la mano llega de verdad al canto, con la espalda doblada y el otro brazo compensando. */
  _grabSki(g, T) {
    const A = T.L, B = T.R; T.pel.set(0, 0.70, -0.16); T.fL.set(0.1, 0.36, 0.06); T.fR.set(-0.1, 0.36, 0); rot(T.pq, 0.72, 0, 0); rot(T.hq, 0.42, 0, 0); T.kL.set(0.35, 0.3, 1); T.kR.set(-0.35, 0.3, 1);
    if (g === 1) { rot(T.cq, 1.3, 0.5, 0.1); rot(T.fqL, -0.3, -0.24, 0.1); rot(T.fqR, -0.16, 0.22, -0.05); T.fL.set(0.05, 0.38, 0.08); this.hombros(); pilla(B, T.fL, T.fqL, 0.05, -0.13, 0.30, 0, 0, 1); desde(A, 1, 1, 0.34, 0.12, -0.12, 0.6, -0.6, -0.5); } // cruzado
    else if (g === 2) { rot(T.cq, 1.22, -0.2, 0.16); rot(T.fqL, -0.22, 0.06, 0); rot(T.fqR, -0.22, -0.06, -0.12); this.hombros(); pilla(B, T.fR, T.fqR, -0.055, -0.135, 0.06, 0, 0, 1); desde(A, 1, 1, 0.36, 0.16, 0.0, 0.6, -0.6, -0.5); } // por fuera, bajo la bota
    else if (g === 3) { T.pel.set(-0.02, 0.71, -0.22); rot(T.pq, 0.67, 0, 0); rot(T.cq, 1.31, 0.57, 0.16); T.fL.set(0.13, 0.5, -0.05); T.fR.set(-0.11, 0.35, 0.07); rot(T.fqL, 0.43, 0.38, 0.1); rot(T.fqR, -0.1, 0.1, 0); this.hombros(); pilla(B, T.fL, T.fqL, -0.05, -0.135, -0.06, 0, 0, 1); B.e.set(-0.53, 0.16, -0.94); desde(A, 1, 1, 0.38, 0.05, 0.16, 0.6, -0.6, -0.4); } // por detrás de la rodilla
    else { rot(T.pq, 0.5, 0, 0); rot(T.cq, 0.72, -0.75, 0.2); T.fR.set(-0.12, 0.46, -0.2); T.fL.set(0.1, 0.3, 0.1); rot(T.fqR, 0.98, 0, 0); rot(T.fqL, -0.12, 0, 0); this.hombros(); pilla(B, T.fR, T.fqR, -0.055, -0.13, -0.6, 0, 0, 1); desde(A, 1, 1, 0.3, 0.1, 0.3, 0.6, -0.6, -0.4); } // cola
    A.b.set(0.3, -0.6, -0.74); B.b.set(-0.3, -0.25, -0.92); B.dr = 0.0;
  }

  _board(r, t) {
    const T = this.T, E = this.sty, A = T.L, B = T.R, air = r.mode === 'air', grind = r.mode === 'grind', nie = air || grind ? 0 : 1, lid = r.sw ? -1 : 1, co = clamp(r.comp, -0.5, 1), id = this.idl, F = this.fp, e = this.es, sp = r.speed, { n1, n2, n3 } = this;
    // q: cuánto va atravesada la tabla. Cruzada, la inclinación ya no es hacia el lado del giro sino hacia atrás, contra la marcha (th); qt de talones, mirando ladera abajo, y qp de punteras, dándole la espalda.
    const q = Math.min(1, Math.abs(r.skid)), sS = r.skid < 0 ? -1 : 1, gy = (T.gy = (nie ? sS : 1) * q * 1.38), qt = sS * lid > 0 ? q : 0, qp = q - qt, fre = Math.min(1, (r.freno || 0) * 1.25) * nie, th = Math.atan(r.freno || 0) * (0.25 + 0.5 * q) * nie, cruz = 1 - 0.85 * q;
    // ph: lo que se tumba el cuerpo (> 0, de punteras); ed: lo que se clava el canto, siempre algo más. El cuerpo no se tumba en bloque: tobillos, rodillas y cadera ponen el resto.
    const lean = r.lean * lid, ph = lean * cruz * (nie ? 0.8 : 1), ed = lean * cruz * (nie ? 1.06 : 0.98), aw = Math.abs(ph), dl = this.dl * lid, an = smooth(3, 10, sp) * (1 - id), pu = Math.max(0, ph), ta = Math.max(0, -ph), hun = this.hun * nie * cruz;
    const tk = smooth(0.1, 0.9, r.tuck) * (1 - 0.7 * smooth(0.28, 0.7, aw)) * smooth(5, 9, sp), rm = r.in.fwd > 0.1 && nie ? smooth(0, 0.7, r.in.fwd) * (1 - smooth(4, 6, sp)) : 0, bo = rm * Math.sin(((r.remo || 0) % 1) * TAU); // bo: a poca velocidad se impulsa a botes, girando los hombros
    // Se estira para soltar un canto, se hunde sobre el otro según aprieta la curva (hun) y vuelve a crecer al salir. Al frenar se sienta de verdad.
    const ex = smooth(0.8, 2.8, Math.abs(dl)) * Math.exp(-ph * ph * 11) * smooth(4, 10, sp) * (1 - q), ac = Math.sin(this.aco * PI) ** 2 * (1 - smooth(0.1, 0.3, aw)) * an; let c = clamp(lerp(0.36 + E.c + pu * 0.30 + ta * 0.50 + 0.20 * hun - ex * 0.26 + qt * (0.10 + 0.32 * fre) + qp * (0.12 + 0.26 * fre) + ac * 0.1 + bo * 0.16, 0.07 + 0.06 * q, id) + tk * 0.4 + smooth(0, 0.8, r.charge) * 0.5 + co * 0.68 + (air ? 0 : this.amor), 0.03, 1.1), sv = 0, fv = 0, pop = 0, cae = 0;
    let o = null, abre = 0, lead = 0, tor = 0; const face = -1.45, abr = face + (0.24 * (1 - id) - 0.35 * qp) * lid, yb = face + gy - this.dl * 0.03 * (1 - q), look = r.sw ? -2.75 : -0.2, tw = this.tw * 0.5 * (1 - q);
    if (air) { sv = clamp(r.spinV / 8, -1, 1); fv = clamp(Math.abs(r.flipV) / 5.4); cae = 1 - smooth(0.12, 0.6, r.pred.T); pop = r.popped ? 1 - smooth(0.12, 0.44, r.airT) : 0; o = this._truco(r); cae = o.cae; pop = o.pop; abre = Math.max(o.ab, o.m ? 0 : o.fin) * (Math.abs(r.qS || 0) + Math.abs(r.qF || 0) > 1 ? 1 : 0); lead = o.s * o.g; tor = r.tor || 0; c = lerp(0.22, 0.66, o.vu * smooth(0.12, 0.5, r.airT)); c = lerp(c, 0.52 + 0.36 * o.e, o.g); c = lerp(c, 0.14, o.set); c = lerp(c, 1.12, o.kt); c = lerp(c, 0.16, Math.max(cae, o.ab * 0.75, abre * 0.5)) * (1 - 0.8 * pop); fv = o.kt; sv = lead; }
    // De punteras las rodillas y la cadera entran hacia la nieve con las piernas dobladas y el tronco acompaña, algo más derecho. De talones se sienta detrás del canto y el pecho se echa sobre las rodillas para compensar. La tabla pasa por debajo del cuerpo (pv).
    const h = 0.975 - c * 0.37, cr = Math.cos(ph), sr = Math.sin(ph), ce = Math.cos(ed), se = Math.sin(ed), cg = Math.cos(gy), sg = Math.sin(gy), pv = nie * sr * 0.40 * smooth(4, 12, sp), culo = 0.03 + 0.2 * c - 0.32 * pu - 0.10 * ta + 0.05 * qt * fre - 0.17 * qp * (0.4 + 0.6 * fre), l = this.lado() * id, br = Math.sin(t * 1.55 + this.seed) * id, pq = (0.05 * smooth(0.12, 0.5, aw) * nie - 0.055 * hun) * lid; // pq: carga la puntera al entrar en la curva y se va centrando
    T.pel.set(-sr * h + pv - dl * 0.012 + culo * cg + 0.012 * n1 * an, cr * h * Math.cos(th), -culo * sg - 0.02 + pq + (-Math.sin(th) * h + 0.10 * fre * q) * lid + 0.04 * l + 0.01 * n2 * an);
    const gt = gy * 0.52 - r.lean * cruz * (F ? 0 : 0.30) * nie - r.in.steer * 0.10 * an * (F ? 0 : 1), yc = abr + gt + sv * 0.6 + tw + 0.03 * n1 * an + bo * 0.28 + e.c * 0.25 * id; // los hombros abren el giro y las caderas los siguen; al frenar se quedan mirando adonde iban
    rot(T.pq, 0.05 + 0.36 * c - 0.42 * pu + 0.10 * ta - 0.20 * qp, yb + sv * 0.2 + tw * 0.5 - r.lean * 0.10 * cruz * nie, ph * 0.74 + 0.012 * n2 * an); rot(T.cq, 0.1 + E.b * (1 - id) + 0.52 * c - 0.46 * pu + 0.08 * ta - 0.12 * qt * fre - 0.10 * qp + 0.012 * br + 0.022 * n3 * an, yc, F ? ph * 0.42 : ph * 0.50 - dl * 0.012);
    rot(T.hq, 0.05 + 0.08 * c + 0.02 * n2 * an + e.y * id, lerp(clamp(air ? look + sv * 0.9 : look - r.lean * 0.34 * cruz - r.in.steer * 0.22 * (1 - q) + 0.05 * n3 * an, yc - 1.35, yc + 1.35), -0.75 + e.x, id), ph * 0.16); this._aplomo((1 - Math.abs(sv)) * (1 - fv));
    const tl = (0.26 + 0.30 * fre) * q * lid, alza = nie * 0.075 * Math.min(1, Math.abs(se) + Math.abs(Math.sin(tl))), foot = (z, duck, v, r) => { v.set(z * sg - se * 0.13 + pv, ce * 0.13 + alza, z * cg - Math.sin(tl) * 0.13); rot(r, 0, yb + duck, ed); if (q > 0.02) r.premultiply(_q3.setFromAxisAngle(X, -tl)); }; foot(0.255, 0.22, T.fL, T.fqL); foot(-0.255, -0.1, T.fR, T.fqR); // el canto se apoya y la tabla se levanta con él
    T.kL.set(-1 * cg + 0.42 * sg - sr, 0, 0.42 * cg + sg); T.kR.set(-1 * cg - 0.42 * sg - sr, 0, -0.42 * cg + sg);
    // Brazos sueltos, casi a la altura de la cadera: el de delante apunta a la espátula y el otro acompaña sobre la cola. De punteras el de detrás se abre y sube; de talones cruza por delante; al frenar se abren los dos y suben para no perder el equilibrio.
    { const g = gt - 0.35 * qp * lid; MC.c = Math.cos(g); MC.s = Math.sin(g); } this.hombros(); const vd = Math.min(5, Math.abs(dl)), y = -0.36 + E.h + 0.04 * c + 0.012 * vd + (0.10 * qp - 0.09 * qt) * fre, D = r.sw ? B : A, U = r.sw ? A : B, op = q * (0.3 + 0.7 * fre);
    desde(D, lid, 1, -0.12 - 0.06 * pu - 0.05 * ta - 0.05 * bo - 0.03 * op, y + 0.02 * n1 * an - 0.01 * ta + 0.02 * pu + 0.05 * bo, lid * (0.33 + E.o + 0.06 * aw + 0.006 * vd + 0.10 * op), 0.5, -0.8, 0.05 * lid); desde(U, -lid, 1, -0.12 + 0.06 * pu - 0.22 * ta + 0.02 * n2 * an - 0.1 * bo - 0.05 * op, y + 0.03 + 0.02 * n3 * an + 0.22 * pu + 0.02 * ta - 0.04 * bo + 0.05 * op, -lid * (0.33 + E.o + 0.08 * pu - 0.10 * ta + 0.006 * vd + 0.07 * op), 0.5, -0.8, -0.1 * lid);
    palma(A, 1, 0.75, -0.35, -0.45, 0.82, 0, -1, -0.45); palma(B, -1, 0.75, -0.4, -0.5, -0.76, 0, -1, 0.5);
    if (tk > 0 && !air) { desde(A, 1, tk, -0.12, -0.34, 0.2, 0.8, -0.5, 0.1); desde(B, -1, tk, -0.15, -0.34, -0.05, 0.8, -0.5, -0.5); }
    if (F && nie) desde(A, 1, 1 - id, -0.05 - 0.10 * pu + 0.06 * ta, -0.20 + 0.012 * n1 + 0.05 * ta - 0.10 * pu, 0.42, 0.7, -0.6, 0.1); // con las gafas puestas, la mano de delante señala el camino y se ve
    raiz(); if (nie && !F && aw > 0.62) { const k = smooth(0.62, 0.76, aw) * hun; if (ph > 0) pon(U, k, T.pel.x - 0.40, 0.10, T.pel.z - 0.16 * lid, 0.3, 0.4, -0.9 * lid); else pon(U, k, T.pel.x + 0.20, 0.10, T.pel.z - 0.36 * lid, -0.3, 0.5, -0.8 * lid); palma(U, -lid, k, ph > 0 ? -0.5 : 0.3, -0.6, -0.5 * lid, 0, -1, 0); } // en las curvas más cerradas la mano de detrás roza la nieve
    if (grind) {
      const b = Math.sin(t * 5 + this.seed) * 0.07; desde(A, 1, 1, -0.17, -0.3 + b, 0.31, 0.9, -0.35, 0.1); desde(B, -1, 1, -0.03, -0.17 - b, -0.38, 0.85, -0.45, 0.15); palma(A, 1, 0.8, -0.45, -0.4, 0.75, 0.3, -1, -0.2); palma(B, -1, 0.8, -0.2, -0.3, -0.9, 0.35, -1, 0.2);
    } else if (air) { // de lado sobre la tabla: el pecho mira a −x y los brazos van hacia la puntera (+z) y la cola (−z)
      const { f, kt, set, vu, ab } = o, vl = vu * o.lib * (1 - cae), w = Math.sin(t * 2.2 + this.seed) * 0.03 * vl, gi = o.g;
      rot(T.cq, 0.12 + 0.6 * c + (f > 0 ? 0.45 : 0.1) * kt - (f < 0 ? 0.1 : -0.35) * set, face + 0.24 + lead * 0.75 - tor * 0.9, -0.05 * lead).premultiply(_q2.setFromAxisAngle(X, f * (0.42 * set - 0.10 * kt))); rot(T.pq, 0.05 + 0.38 * c, yb + lead * 0.2 - tor * 0.35, 0).premultiply(_q2.setFromAxisAngle(X, f * 0.24 * set));
      rot(T.hq, 0.05 + 0.1 * c + 0.3 * kt, lerp(look, face + lead * 1.25, Math.max(gi, kt * 0.7)) - tor * 0.5, 0); this._buscaCae(r, Math.max(o.lib * 0.85, ab, o.fin * (1 - o.m), f < 0 ? smooth(2.6, 3.8, o.x) * 0.9 : 0), face + 0.24 + lead * 0.6); this._aplomo(o.lib * (1 - ab)); this.hombros();
      for (const [C, l] of T.dos) { // l = 1: brazo de la puntera
        desde(C, l, 1, -0.16 + 0.02 * l + w, lerp(-0.34, -0.24, vu) + w * l + 0.05 * (l < 0 ? 1 : 0), l * (0.27 + 0.08 * vu), 0.8, -0.6, l * 0.2);
        if (pop > 0) desde(C, l, pop * (1 - gi * 0.5) * (1 - set), -0.16, -0.02, l * 0.36, 0.7, -0.6, l * 0.3);
        if (gi > 0) { const den = lead * l < 0; desde(C, l, gi, den ? 0.10 : -0.30, den ? -0.34 : -0.20, den ? l * 0.12 : l * 0.05, 0.7, -0.6, l * 0.5); } // un brazo cruza el pecho y el otro va por la espalda
        if (set > 0) desde(C, l, set, -0.10, 0.36, l * 0.18 + f * 0.14, 0.5, -0.1, l * 0.9);
        if (kt > 0) desde(C, l, kt, -0.26, -0.38, l * 0.10, 0.5, -0.4, l * 0.8);
        const op = abre * (1 - 0.3 * cae); if (op > 0) desde(C, l, op, -0.10, -0.13 + w * l, l * 0.42, 0.6, -0.8, l * 0.1);
        if (tor) desde(C, l, Math.min(1, Math.abs(tor) * 1.4), -0.05, -0.16, l * 0.40, 0.6, -0.8, l * 0.1);
        palma(C, l, 0.8, -0.35, -0.45, l * 0.8, 0.2, -1, -l * 0.3);
      }
      const y = (0.12 * c + 0.10 * kt) * (1 - cae) * (1 - pop); T.fL.y += y + 0.02 * vl; T.fR.y += y - 0.02 * vl; if (r.grab) { this._grabTabla(r.grab, face, yb); this._pulso(t); }
    }
    if (id > 0.003) { MC.c = Math.cos(face); MC.s = Math.sin(face); MC.x = T.pel.x; MC.y = T.pel.y - 0.945; MC.z = T.pel.z; cuelga(A, 1, id, 0.05 + 0.04 * br, 0.3, 0.2); cuelga(B, -1, id, 0.05 - 0.04 * br, 0.3, 0.2); }
  }
  /** Agarres con la tabla: cuerpo hecho un ovillo, el hombro de la mano que agarra baja hacia el canto y el otro brazo compensa por detrás. */
  _grabTabla(g, face, yb) {
    const [s, px, py, pz, fy, fx, tz, cx, cy, cz, cl, pp, x, z, ex, ey, ez] = CANTO[g] || CANTO[4], T = this.T, B = s > 0 ? T.L : T.R, C = s > 0 ? T.R : T.L;
    T.pel.set(px, py, pz); T.fL.set(fx, fy, 0.255); T.fR.set(fx, fy, -0.255); rot(T.fqL, 0, yb + 0.22, tz); rot(T.fqR, 0, yb - 0.1, tz); rot(T.pq, pp, yb, 0); rot(T.cq, cx, face + cy, cz).multiply(_q3.setFromAxisAngle(Zv, cl)); rot(T.hq, g === 3 ? 0.05 : 0.4, -0.35, g === 3 ? -0.2 : 0); if (g === 3) { T.kL.set(-1, -0.6, 0.5); T.kR.set(-1, -0.6, -0.4); }
    this.hombros(); this._canto(B, x, z, -s); B.e.set(ex, ey, ez); desde(C, -s, 1, -0.08, 0.24, -s * 0.37, 0.6, -0.55, -s * 0.2); palma(C, -s, 1, -0.1, 0.3, -s * 0.9, -0.3, -1, 0);
  }
  /** Mano al canto de la tabla: x a lo ancho (− puntera, + talón) y z a lo largo, entre las dos botas; el puño se cierra a lo largo (s: hacia dónde mira el pulgar). */
  _canto(B, x, z, s) {
    const T = this.T; _a.copy(T.fL).sub(T.fR).normalize(); _b.set(0, 1, 0).applyQuaternion(T.fqL); _c.crossVectors(_b, _a).normalize(); _b.crossVectors(_a, _c);
    B.h.copy(T.fL).add(T.fR).multiplyScalar(0.5).addScaledVector(_c, x).addScaledVector(_b, -0.125).addScaledVector(_a, z); B.ag = B.w = 1; B.n = 0; B.g.copy(_a).multiplyScalar(-s);
  }

  _sled(r, t) {
    const T = this.T, A = T.L, B = T.R, air = r.mode === 'air', ph = r.lean * 0.5, co = clamp(r.comp, -0.4, 0.8), k = smooth(0.1, 0.9, r.tuck) * smooth(4, 8, r.speed), br = Math.max(0, -r.in.fwd) * (air ? 0 : 1), e = this.es, id = this.idl, th = Math.atan(r.freno || 0), tw = this.tw * 0.5, an = smooth(3, 9, r.speed), { n1, n2, n3 } = this, dl = this.dl * 0.5;
    // Se tumba hacia dentro de la curva, los hombros llegan un poco después que el trineo y al frenar el cuerpo se va hacia delante y se echa atrás para aguantarlo.
    T.rr = r.lean * 0.22; T.pel.set(-ph * 0.14 + 0.006 * n1 * an, 0.43 - co * 0.05, -0.25); rot(T.pq, -0.36 - 0.8 * k - 0.22 * th, 0, ph * 0.7); rot(T.cq, 0.02 - 1.05 * k + co * 0.4 - 0.2 * th + 0.03 * n3 * an, e.c * 0.2 * id + tw, ph * 0.9 - dl * 0.03 + 0.03 * n1 * an); rot(T.hq, 0.06 + 0.2 * k + 0.12 * th + e.y * id, -ph * 0.5 - r.in.steer * 0.15 + 0.06 * n2 * an + e.x * id, ph * 0.1);
    // Riendas: los puños juntos delante del vientre; al girar tira de la de dentro y al frenar recoge las dos.
    const hz = 0.1 - 0.26 * k - 0.1 * br, hy = 0.75 - 0.09 * k + 0.05 * br, tL = Math.max(0, -r.lean), tR = Math.max(0, r.lean); this.rT = air && r.grab ? 0 : 1;
    pon(A, 1, 0.1 + 0.07 * tL - ph * 0.12, hy + 0.03 * tL - 0.03 * tR, hz - 0.13 * tL + 0.05 * tR, 0.75, -0.7, -0.3); pon(B, 1, -0.1 - 0.07 * tR - ph * 0.12, hy + 0.03 * tR - 0.03 * tL, hz - 0.13 * tR + 0.05 * tL, -0.75, -0.7, -0.3); A.ag = B.ag = 1; puno(A, 1, -0.2, 0.95, -0.25); puno(B, 1, 0.2, 0.95, -0.25);
    // Los pies, en los patines; para girar clava el talón de dentro, y para frenar los dos.
    for (const [f, q, kn, s, g] of [[T.fL, T.fqL, T.kL, 1, tL], [T.fR, T.fqR, T.kR, -1, tR]]) { const u = air ? 0 : Math.max(br, 0.8 * smooth(0.16, 0.5, g) * smooth(2, 6, r.speed)); f.set(s * (0.16 + u * 0.15), lerp(0.40, 0.13, u) - s * T.rr * 0.3 * u, 0.55 + 0.1 * k + u * 0.05 + 0.008 * n2 * s * an); rot(q, lerp(-0.62, 0.22, u), s * (0.14 + 0.1 * u), 0); kn.set(s * 0.25, 1, 0.3); }
    if (!air && r.speed < 6.4 && r.in.fwd > 0.1) { // empuja la nieve con las manos, inclinándose sobre ellas
      const m = smooth(0, 0.6, r.in.fwd) * (1 - smooth(4.4, 6.4, r.speed)), u = (r.remo || 0) % 1, a = u < 0.5 ? smooth(0, 0.5, u) : 1 - smooth(0.5, 0.98, u), sube = Math.sin(PI * smooth(0.5, 1, u)); if (m > 0.35) this.rT = 0;
      T.pq.slerp(rot(_q, lerp(-0.05, -0.3, a), 0, 0), m); T.cq.slerp(rot(_q, lerp(0.5, 0.1, a), 0, 0), m); T.pel.z += (0.03 - 0.06 * a) * m; for (const [C, s] of T.dos) { pon(C, m, s * (0.4 + 0.07 * sube), 0.13 + 0.26 * sube, lerp(0.24, -0.44, a), s, 0.1, -0.7); palma(C, s, m, 0, -0.55, 0.8 - 0.9 * a, 0, -0.6, -0.8); }
    }
    if (air && r.grab) {
      const g = r.grab, libre = (y, z) => { for (const [C, s] of T.dos) { this.hombros(); desde(C, s, 1, s * 0.42, y, z, s * 0.5, -0.6, -0.6); palma(C, s, 1, s, 0.5, 0.1, 0, -0.5, 1); } };
      if (g === 1) { T.pel.set(0, 0.66, -0.55); rot(T.pq, 1.45, 0, 0); rot(T.cq, 1.3, 0, 0); rot(T.hq, 0.25, 0, 0); T.fL.set(0.12, 0.72, -1.3); T.fR.set(-0.12, 0.66, -1.32); rot(T.fqL, 1.7, 0, 0); rot(T.fqR, 1.7, 0, 0); T.kL.set(0, -1, 0); T.kR.set(0, -1, 0); for (const [C, s] of T.dos) { C.h.set(s * 0.193, 0.265, 0.14); C.ag = 1; C.e.set(s, 0.2, -0.2); puno(C, 1, -s * 0.2, 0, 1); } }
      else if (g === 2) { rot(T.cq, -0.15, 0, 0); libre(0.36, 0.08); }
      else if (g === 3) { T.pel.set(0, 1.12, -0.08); rot(T.pq, 0.12, 0, 0); rot(T.cq, 0.22, 0, 0); T.fL.set(0.12, 0.38, 0.12); T.fR.set(-0.12, 0.38, -0.16); rot(T.fqL, 0, 0.2, 0); rot(T.fqR, 0, -0.3, 0); T.kL.set(0.1, 0, 1); T.kR.set(-0.1, 0, 1); libre(0.02, 0.12); }
      else { libre(0.16, 0.05); T.fL.set(0.6, 0.62, 0.45); T.fR.set(-0.6, 0.62, 0.45); }
    }
  }
  /** Manos en los puños de un manillar: H origen del giro, eje, x a lo ancho, y y z del puño, k peso. */
  _manillar(H, ejeG, an, x, y, z, ex, ey) { const q = _q2.setFromAxisAngle(ejeG, an); for (const s of [1, -1]) { const B = s > 0 ? this.T.L : this.T.R; B.h.set(s * x, y, z).applyQuaternion(q).add(H); B.g.set(-s, -0.05, 0.12).applyQuaternion(q); B.ag = B.w = 1; B.n = 0; B.e.set(s * ex, ey, -0.45); } }
  _bike(r) {
    const T = this.T, air = r.mode === 'air', co = clamp(r.comp, -0.5, 0.9), sp = r.speed, pe = this.ped, a = this.crank, st = this.steer, y0 = 0.34, cl = Math.cos(a), sl = Math.sin(a), px = 0.135, R = 0.17, k = r.tuck * (1 - pe), e = this.es, F = this.fp ? 1 : 0, { n1, n2, n3 } = this, an = smooth(3, 9, sp) * (1 - this.idl), dl = this.dl, th = Math.atan(r.freno || 0), ph = r.lean, cu = air ? 0 : clamp(-this.N.z / Math.max(0.3, this.N.y), -0.35, 0.75) * smooth(1, 5, sp); // cu: cuesta abajo, el peso atrás para no salir por encima del manillar
    T.fL.set(px, y0 + 0.095 - sl * R, 0.02 + cl * R - 0.05); T.fR.set(-px, y0 + 0.095 + sl * R, 0.02 - cl * R - 0.05); rot(T.fqL, 0.05 + sl * 0.22 * pe - 0.12 * th, 0.08, 0); rot(T.fqR, 0.05 - sl * 0.22 * pe - 0.12 * th, -0.08, 0);
    // De pie sobre los pedales. La bici se tumba más que quien la lleva: el cuerpo se queda por fuera de la curva, cargando el pedal bajo, y la bici cabecea debajo.
    const c = 0.35 + 0.35 * k + smooth(0, 0.8, r.charge) * 0.4 + co * 0.7 + (air ? 0 : this.amor) + 0.12 * Math.abs(ph) + 0.15 * th, ang = air || F ? 0 : ph, vai = Math.sin(a) * pe;
    T.rr = ph * 0.92 - vai * 0.07 + 0.006 * n1 * an; T.pel.set(vai * 0.06 + ang * 0.13 - dl * 0.012, 1.17 - 0.2 * clamp(c, 0, 1.1) - 0.09 * th - 0.05 * Math.max(0, cu) - 0.06 * F + 0.02 * pe * Math.abs(cl), -0.26 - 0.13 * c + 0.14 * pe - 0.27 * th - 0.2 * cu - 0.05 * F);
    rot(T.pq, 0.52 + 0.25 * k - 0.3 * F - 0.06 * pe, 0, vai * 0.1 - ang * 0.22); rot(T.cq, 0.8 + (0.32 * k - 0.08 * pe) * (1 - F) + 0.12 * c - 0.38 * F + 0.02 * n3 * an, -st * 0.3 + this.tw * 0.5, -ang * 0.42 + vai * 0.05 + dl * 0.01); /* en primera persona, más erguido, que se vea el manillar */ rot(T.hq, 0.14 - 0.1 * pe, -st * 0.8 - ang * 0.25 - r.in.steer * 0.14 * an + 0.04 * n2 * an, -ang * 0.4);
    T.kL.set(0.28 + 0.3 * Math.max(0, -ang), 0.2, 1); T.kR.set(-0.28 - 0.3 * Math.max(0, ang), 0.2, 1);
    // En una curva fuerte saca el pie de dentro, que va rozando la nieve por si acaso.
    { const u = air ? 0 : smooth(0.42, 0.68, Math.abs(ph)) * smooth(4, 7, sp) * (1 - pe), s = ph > 0 ? -1 : 1; if (u > 0) { const w = Math.abs(T.rr), y = (0.13 + 0.36 * Math.sin(w)) / Math.cos(w); (s > 0 ? T.fL : T.fR).lerp(_f.set(s * 0.36, y, 0.34), u); (s > 0 ? T.fqL : T.fqR).slerp(rot(_q, -0.12, s * 0.25, -T.rr), u); (s > 0 ? T.kL : T.kR).lerp(_f.set(s * 0.8, 0.1, 1), u); } }
    const q = air ? 0 : (1 - pe) * (1 - smooth(0.35, 1.1, sp));
    if (q > 0) { const f = 0.2 * q; T.rr = lerp(T.rr, f, q); T.pel.lerp(_f.set(-0.13, 0.955, -0.1), q); rot(T.pq, lerp(0.52, 0.2, q), 0, 0); rot(T.cq, lerp(0.8, 0.4, q), -0.1 * q + e.c * 0.2 * this.idl, -0.06 * q); rot(T.hq, 0.06 + e.y * this.idl, (-0.2 + e.x) * q, -0.1 * q); T.fR.lerp(_f.set(-0.37, 0.165, 0.05), q); rot(T.fqR, 0, -0.3 * q, -f); T.kR.set(-0.5, 0.1, 1); } // parado: bici tumbada hacia la derecha y pie en el suelo
    this._manillar(HEAD, EJE, st, 0.3125, 0.203, -0.069, 0.95, 0.05); this._gripTricks(r, T, 1.02);
  }
  _gripTricks(r, T, y) {
    if (r.mode !== 'air' || !r.grab) return;
    const g = r.grab;
    if (g === 1) { T.pel.y += 0.05; rot(T.cq, 0.12, 0, 0); this.hombros(); for (const [B, s] of T.dos) { desde(B, s, 1, s * 0.44, 0.24 - 0.08 * s, -0.06, s * 0.4, -0.7, -0.6); palma(B, s, 1, s, 0.45, -0.1, 0, -0.5, 1); } }
    else if (g === 2) { T.pel.set(0, y + 0.18, -0.52); rot(T.pq, 1.35, 0, 0); rot(T.cq, 1.3, 0, 0); rot(T.hq, 0.2, 0, 0); T.fL.set(0.14, y + 0.42, -1.28); T.fR.set(-0.14, y + 0.34, -1.30); rot(T.fqL, 1.7, 0, 0); rot(T.fqR, 1.7, 0, 0); T.kL.set(0, -1, 0); T.kR.set(0, -1, 0); }
    else if (g === 3) { T.fL.set(0.62, 0.72, 0.18); T.fR.set(-0.62, 0.72, 0.18); rot(T.fqL, 0.3, 0.5, 0); rot(T.fqR, 0.3, -0.5, 0); T.kL.set(1, 0.4, 0.5); T.kR.set(-1, 0.4, 0.5); }
    else { T.fL.set(0.16, 0.95, 0.72); T.fR.set(-0.16, 0.95, 0.72); T.pel.set(0, y - 0.1, -0.34); rot(T.cq, 0.3, 0, 0); rot(T.fqL, -0.7, 0, 0); rot(T.fqR, -0.7, 0, 0); T.kL.set(0.4, 1, 0.2); T.kR.set(-0.4, 1, 0.2); }
  }
  _moto(r) {
    const T = this.T, co = clamp(r.comp, -0.5, 0.9), st = this.steer, ph = r.lean, air = r.mode === 'air', id = this.idl, e = this.es, up = air ? 0.16 : clamp(co, 0, 0.4) * 0.2 + smooth(9, 25, r.speed) * 0.05, F = this.fp ? 1 : 0, { n1, n2, n3 } = this, an = smooth(3, 9, r.speed), dl = this.dl, th = Math.atan(r.freno || 0), gas = clamp(r.accel * 0.05, 0, 0.3) * (air ? 0 : 1), ex = air ? 0 : smooth(0.8, 2.6, Math.abs(dl)) * Math.exp(-ph * ph * 9);
    // Se descuelga hacia dentro de la curva: primero la cadera, luego los hombros. Al cambiar de lado se levanta del asiento; acelerando se echa adelante y frenando, atrás.
    T.rr = ph * 0.3; T.pel.set(-ph * 0.22 - dl * 0.016 + 0.006 * n1 * an, 0.9 + up - co * 0.06 - this.amor * 0.1 + 0.035 * ex, -0.32 + 0.1 * gas - 0.09 * th); rot(T.pq, 0.14 - 0.1 * id + 0.3 * gas - 0.12 * th, 0, ph * 0.35); rot(T.cq, 0.44 + (0.2 * r.tuck - 0.16 * id) * (1 - F) - 0.12 * F + 0.5 * gas - 0.3 * th + 0.022 * n3 * an, -st * 0.15 + this.tw * 0.5 + e.c * 0.2 * id, ph * 0.55 + 0.02 * n2 * an); rot(T.hq, 0.06 - 0.25 * gas + 0.1 * th + e.y * id, -st * 0.7 - r.in.steer * 0.15 * an + 0.04 * n2 * an + e.x * id, -ph * 0.12);
    T.fL.set(0.27, 0.38, 0.1); T.fR.set(-0.27, 0.38, 0.1); rot(T.fqL, 0, 0.14, 0); rot(T.fqR, 0, -0.14, 0); T.kL.set(0.3 + 0.3 * Math.max(0, -ph), 0.5, 1); T.kR.set(-0.3 - 0.3 * Math.max(0, ph), 0.5, 1);
    this._manillar(MB, Yv, st, 0.292, 0.014, -0.028, 0.9, -0.15); this._gripTricks(r, T, 1.0);
  }

  _foot(r, t, dt) {
    const T = this.T, E = this.sty, A = T.L, B = T.R, sp = Math.hypot(r.v.x, r.v.z), run = smooth(1.9, 3.3, sp), g1 = smooth(0.08, 0.85, sp), go = (this.go = this.first ? g1 : this.go + clamp(g1 - this.go, -dt / 0.26, dt / 0.16)), spr = smooth(4, 8.5, sp), id = this.idl, e = this.es, vela = r.S.canopy;
    if (r.mode === 'air') { this._saltoPie(r, t); return; }
    // Zancada: cada pie toca con el talón, rueda sobre la planta, despega de puntera y vuelve por el aire. La fase avanza con el suelo, así el pie apoyado no resbala.
    const st = lerp(0.62 + 0.5 * sp, 0.95 + 0.37 * sp, run), D = Math.min(lerp(0.62, lerp(0.38, 0.28, spr), run), lerp(0.84, 0.70, run) / st); if (this.first) this.fase = r.dist / st; else if (g1 < 0.02 && go < 0.02) this.fase = D * 0.5 + (this.lado() > 0 ? 0 : 0.5); else this.fase += (sp * dt) / st; // se arranca adelantando la pierna que no carga
    const u = this.fase - Math.floor(this.fase), a = u * TAU;
    const tr = D * st, zc = tr * lerp(0.41, 0.33, run), t0 = lerp(0.36, 0.1, run), t1 = lerp(0.92, 1.05, run) * go, li = lerp(0.045, lerp(0.17, 0.34, spr), run), l = this.lado() * id, le = Math.max(0, -l), ld = Math.max(0, l);
    this._pie(u, D, tr, zc, t0, t1, li, run, 1, T.fL, T.fqL, go, 0.118 + 0.014 * le, -0.02 + 0.085 * le, 0.2 + 0.12 * le); this._pie((u + 0.5) % 1, D, tr, zc, t0, t1, li, run, -1, T.fR, T.fqR, go, -0.118 - 0.014 * ld, -0.02 + 0.085 * ld, -0.2 - 0.12 * ld);
    T.kL.set(lerp(0.2, 0.06, go), 0, 1); T.kR.set(-lerp(0.2, 0.06, go), 0, 1);
    // Caderas: suben sobre la pierna que apoya, caen del lado que vuela y giran con el paso; los hombros hacen lo contrario y la cabeza va quieta.
    const ap = Math.cos(a - (run ? 0.9 : 1.6)) * go, bo = -Math.cos(a * 2) * 0.017 * (1 - run) * go - Math.cos(a * 2 - TAU * D) * 0.034 * run * go, gi = Math.cos(a) * go, br = Math.sin(t * 1.55 + this.seed), nw = this.N, cu = nw.z / nw.y; // cu > 0: cuesta abajo
    T.pel.set(0.02 * ap + 0.036 * l, lerp(0.943, lerp(0.923, 0.908, run), go) + bo - 0.006 * ld - 0.006 * le - Math.abs(cu) * 0.05 * go - clamp(r.comp, -0.2, 0.7) * 0.35, -0.012 - 0.03 * run); if (!go) T.pel.y -= Math.abs(nw.x / nw.y) * 0.05;
    rot(T.pq, 0.02 + 0.11 * run + 0.05 * spr, -0.1 * gi - 0.05 * l, 0.055 * ap + 0.08 * l + r.lean * 0.5); rot(T.cq, 0.04 + E.b * 0.5 + 0.02 * go + 0.17 * run + 0.09 * spr - cu * 0.22 + 0.012 * br * (1 - go), 0.13 * gi * (1 + 0.4 * run) + e.c * 0.35 * id, -0.03 * ap - 0.05 * l + r.lean); rot(T.hq, 0.03 - cu * 0.1 + e.y * id, e.x * id, 0.015 * l + r.lean * 0.4);
    this.hombros(); T.hom = 0.004 * br * (1 - go) + 0.012 * run;
    // Brazos: péndulo desde el hombro con el codo suelto; al correr, a noventa grados y cruzando un poco por delante.
    const am = lerp(0.36, 0.62 + 0.14 * spr, run) * go, me = lerp(0.05, -0.12, run) * go, co = lerp(0.24, lerp(0.34, 1.5, run), go), ab = lerp(0.17, 0.2, run) + E.o * 0.6, bz = Math.cos(a - 0.25);
    for (const [C, s] of T.dos) { const f = -s * bz; cuelga(C, s, 1, 0.03 * (1 - go) * (1 + br * 0.5 + s * 0.8 * Math.sin(this.seed)) + me + am * f, co + (0.2 + 0.1 * run) * am * f + 0.05 * s * Math.sin(this.seed * 3) * (1 - go), ab); C.h.x -= s * 0.1 * run * Math.max(0, f); }
    if (id > 0.003 && !vela) { MC.x = T.pel.x; MC.y = T.pel.y - 0.945; MC.z = T.pel.z; }
    if (vela) for (const [C, s] of T.dos) this._mando(C, s, 0, 0.34, 1.75, 0.02);
  }
  /** Un pie durante el paso (u de 0 a 1 desde que toca) mezclado con su sitio parado (sx, sz, sg) según go. */
  _pie(u, D, tr, zc, t0, t1, li, run, s, v, q, go, sx, sz, sg) {
    let x, z, y = 0; t0 *= go; if (u < D) { x = t1 * Math.pow(smooth(D * 0.5, D, u), 1.4) - t0 * (1 - smooth(0, D * 0.22, u)); z = zc - (tr * u) / D; } else {
      const w = (u - D) / (1 - D), a = w * w * (3 - 2 * w); x = t1 * (1 - smooth(0, 0.66, w)) - t0 * smooth(0.5, 1, w); z = zc - tr * (1 - a) - Math.min(tr * ((1 - D) / D), 1.05) * w * (1 - w) * (1 - 2 * w); y = li * go * 9.7 * Math.pow(w, 1.5) * Math.pow(1 - w, 1.8);
    }
    const c = Math.cos(x), e = Math.sin(x); z += (x > 0 ? 0.12 : -0.06) * (1 - c) + 0.09 * e; y += 0.09 * c + 0.03 * e + 0.09 * (Math.sqrt(e * e + 0.0064) - 0.08); // rueda sobre el talón o sobre la puntera
    const N = this.N; v.set(lerp(sx, s * lerp(0.078, 0.062, run), go), lerp(0.09, y, go), lerp(sz, z, go)); v.y -= clamp((v.x * N.x + v.z * N.z) / N.y, -0.4, 0.4); // y el relieve bajo cada bota
    rot(q, x * go, lerp(sg, s * 0.1, go), 0).premultiply(_q2.setFromUnitVectors(Yv, N));
  }
  _saltoPie(r, t) {
    const T = this.T, cae = 1 - smooth(0.12, 0.5, r.pred.T), m = Math.sin(t * 10) * smooth(0.8, 2.5, r.pred.T), po = 1 - smooth(0.02, 0.3, r.airT);
    T.pel.set(0, 0.93, -0.03); rot(T.pq, 0.14, 0, 0); rot(T.cq, 0.26, 0.08, 0); rot(T.hq, 0.2 * (1 - po), 0, 0); T.fL.set(0.12, lerp(0.36, 0.12, cae) + m * 0.08, lerp(0.27, 0.1, cae)); T.fR.set(-0.12, lerp(0.23, 0.12, cae) - m * 0.08, lerp(-0.24, -0.04, cae)); rot(T.fqL, 0.1, 0.1, 0); rot(T.fqR, lerp(0.75, 0.1, cae), -0.1, 0); this.hombros();
    desde(T.L, 1, 1, 0.32, -0.2 + 0.14 * po + m * 0.12, -0.1, 0.5, -0.4, -0.7); desde(T.R, -1, 1, -0.24, -0.13 + 0.12 * po - m * 0.12, 0.3, -0.75, -0.6, -0.2); palma(T.L, 1, 0.6, 0.8, -0.35, -0.2, 0, -1, 0.4); palma(T.R, -1, 0.6, -0.4, -0.05, 0.85, 0, -1, 0);
    if (r.grab) { T.fL.set(0.5, 0.45, 0); T.fR.set(-0.5, 0.45, 0); rot(T.fqL, 0.3, 0.5, 0.4); rot(T.fqR, 0.3, -0.5, -0.4); for (const [B, s] of T.dos) { desde(B, s, 1, s * 0.42, 0.34, 0, s * 0.3, -0.8, -0.4); palma(B, s, 1, s * 0.7, 0.7, 0, 0, 0, 1); } }
    if (r.S.canopy) for (const [C, s] of T.dos) this._mando(C, s, 0, 0.34, 1.75, 0.02);
  }
  _wing(r, t, rocket) {
    const T = this.T, st = clamp(r.lean / (r.S.roll || 1), -1, 1), dive = smooth(1, 0.3, r.cl), pull = smooth(1, 1.8, r.cl), fl = Math.sin(t * 23 + this.seed) * 0.006 * smooth(20, 60, r.speed) + Math.sin(t * 47 + this.seed) * 0.03 * (r.perdida || 0); // sin velocidad para sujetarse, tiembla
    T.rp = 1.46 - pull * 0.35 + dive * 0.1;
    // Cuerpo «de pie» girado boca abajo: espalda algo arqueada, brazos en cruz caída y piernas abiertas y tensas
    T.pel.set(0, 0.95, 0.02); rot(T.pq, -0.08, 0, -st * 0.06); rot(T.cq, 0.02 - pull * 0.2, 0, -st * 0.12); rot(T.hq, -0.72 + dive * 0.25, 0, st * 0.25);
    const ax = lerp(0.70, 0.46, dive), ay = lerp(rocket ? 1.14 : 1.08, 0.94, dive);
    for (const [B, s] of T.dos) { pon(B, 1, s * ax, ay + s * (fl + st * 0.13), -0.03 + s * st * 0.1, s * 0.1, 0.25, -1); palma(B, s, 1, s * 0.72, -0.66, 0, 0, 0, 1); }
    const lg = lerp(0.35, 0.12, dive); T.fL.set(lg, 0.16, -0.05 - pull * 0.1); T.fR.set(-lg, 0.16, -0.05 - pull * 0.1); rot(T.fqL, 1.0, 0.1, 0); rot(T.fqR, 1.0, -0.1, 0); T.kL.set(0.3, 0, 1); T.kR.set(-0.3, 0, 1);
  }
  /** Mando de freno de una vela: puño cerrado con la palma al frente; tira = cuánto baja la mano. */
  _mando(B, s, tira, x = 0.31, y = 1.72, z = -0.02) { pon(B, 1, s * (x + 0.05 * Math.sin(tira * PI)), y - tira * 0.7, z + 0.16 * Math.sin(Math.min(1, tira) * PI) * 0.8, s * 0.9, -0.7, -0.15); B.ag = 1; palma(B, s, 1, 0, lerp(1, 0.2, tira), 0.1 + 0.6 * tira, -s * 0.25, -0.3 * tira, 1); }
  _para(r, t) {
    const T = this.T, st = clamp(r.lean / (r.S.roll || 1), -1, 1), br = Math.max(0, -r.in.fwd), low = r.agl !== undefined ? 1 - smooth(3, 14, r.agl) : 0, sw = Math.sin(t * 0.9 + this.seed) * 0.03, sp = Math.max(0, r.in.fwd);
    // Sentado en el arnés: recostado, piernas al frente y cruzadas por el tobillo; cerca del suelo se pone de pie para posarse. En primera persona, más incorporado, que se vean las botas.
    const F = this.fp ? 1 : 0; T.pel.set(0, 0.93, -0.03); rot(T.pq, lerp(-0.62 + 0.2 * F, -0.02, low), 0, st * 0.06); rot(T.cq, lerp(-0.26 + 0.3 * F, 0.06, low), 0, -st * 0.1); rot(T.hq, 0.1, -st * 0.6, 0);
    T.fL.set(lerp(0.05 + 0.05 * F, 0.12, low), lerp(0.66 + 0.2 * F, 0.16, low) + sw, lerp(0.6 + 0.1 * sp + 0.1 * F, 0.12, low)); T.fR.set(-lerp(0.05 + 0.05 * F, 0.12, low), lerp(0.73 + 0.15 * F, 0.16, low) - sw * 0.6, lerp(0.63 + 0.1 * sp + 0.1 * F, -0.02, low)); rot(T.fqL, lerp(-0.55, 0, low), 0.08, 0); rot(T.fqR, lerp(-0.5, 0, low), -0.08, 0); T.kL.set(0.22, 1, 0.5); T.kR.set(-0.22, 1, 0.5);
    this._mando(T.L, 1, Math.max(br, Math.max(0, -st) * 0.8)); this._mando(T.R, -1, Math.max(br, Math.max(0, st) * 0.8));
  }
  _speed(r, t) {
    this._ski(r, t); const T = this.T, fly = r.mode === 'fly', st = fly ? clamp(r.lean / (r.S.roll || 1), -1, 1) : 0, br = Math.max(0, -r.in.fwd) * 0.7;
    if (fly) { const w = Math.sin(t * 1.3 + this.seed) * 0.02; T.pel.set(0, 0.9, -0.05); T.fL.set(0.12, 0.23 + w, 0.14); T.fR.set(-0.12, 0.2 - w, 0.04); rot(T.fqL, -0.16, 0.05, 0); rot(T.fqR, -0.08, -0.05, 0); rot(T.pq, 0.02, 0, 0); rot(T.cq, 0.12, 0, -st * 0.1); rot(T.hq, 0.12, -st * 0.5, 0); T.kL.set(0.14, 0, 1); T.kR.set(-0.14, 0, 1); }
    MC.c = 1; MC.s = 0; MC.x = T.pel.x; MC.y = T.pel.y - 0.92; MC.z = T.pel.z + 0.05; this._mando(T.L, 1, Math.max(br, Math.max(0, -st) * 0.6), 0.32, 1.66, 0.06); this._mando(T.R, -1, Math.max(br, Math.max(0, st) * 0.6), 0.32, 1.66, 0.06);
  }
  /** Primera persona: los brazos van respecto a la vista, que es donde se ven de verdad con unas gafas puestas: bastones delante, mandos de la vela en alto, alas del traje a los lados. */
  _aVista(r, t, dt) {
    const m = r.mode, sp = m === 'foot' ? 'foot' : r.sport, en = m === 'ground' || m === 'air' || m === 'fly' || (m === 'foot' && r.speed > 2.4), vale = this.fp && this.ojo.on && en && !r.gesto && !r.grab && VISTA[sp] && !(sp === 'ski' && r.sw) && this.wave <= 0, corte = this.first || this.fpA !== this.fp; this.fpA = this.fp;
    this.fw = corte ? +!!vale : damp(this.fw, vale ? 1 : 0, 9, dt); if (this.fw < 0.002 || !VISTA[sp]) return; const k = corte ? 1 : 1 - Math.exp(-13 * dt);
    for (const [C] of this.T.dos) { C.pm *= 1 - this.fw; C.dr *= 1 - this.fw; if (sp === 'ski') { C.w = lerp(C.w, 1, this.fw); C.n *= 1 - this.fw; C.ag *= 1 - this.fw; } }
    for (const s of [1, -1]) {
      const B = this.fb[s > 0 ? 0 : 1]; _a.set(s * 0.6, -0.7, -0.35); _d.set(0, 0, 1); _f.set(0, -0.6, -0.8); VISTA[sp](this, r, t, s, V0, _a, _d, _e, _f); // V0 muñeca, _a codo, _d nudillos, _e palma, _f bastón
      if (sp === 'ski') { _f.normalize(); B.b.lerp(_f, k); B.g.copy(B.b).negate(); } else { _d.normalize(); s > 0 ? _e.cross(_d) : _e.crossVectors(_d, _b.copy(_e)); B.g.lerp(_e.normalize(), k); B.u.lerp(_d, k); }
      B.h.lerp(V0, k); B.e.lerp(_a, k);
    }
  }
  /** Hacia dónde apunta un bastón. */
  baston(i, B, out) { out.copy(B.b).normalize().applyQuaternion(this.RU); return this.fw > 0.001 ? out.lerp(alMundo(this.ojo, this.fb[i === 6 ? 0 : 1].b, _a), this.fw).normalize() : out; }
  /** Saludo con el brazo derecho: de cerca, la mano a la altura de la cara; a voces, el brazo en alto. */
  _saluda(T, t, k) { const B = T.R, a = Math.sin(t * 10.5 + this.seed) * (this.alto ? 0.34 : 0.3), y = this.alto ? 1.62 : 1.3; MC.c = 1; MC.s = 0; MC.x = T.pel.x; MC.y = T.pel.y - 0.945; MC.z = T.pel.z; if (T.gy === undefined) return; pon(B, k, -0.37 - 0.27 * Math.sin(a), y + 0.27 * Math.cos(a), 0.17, -0.8, -0.75, -0.1); palma(B, -1, k, -Math.sin(a), Math.cos(a), 0.05, 0.12, 0, 1); B.dr = Math.max(B.dr, k); B.b.lerp(_f.set(0, -1, 0), k); this._cabeza(k, 0, -0.06, -0.05); }

  // ---------- Resolución
  update(r, dt, t) {
    const T = this.T, P = this.P;
    if (r.mode === 'crash' && r.rag) { this._ragdoll(r.rag, dt); this.mode = 'crash'; this.snow = Math.max(this.snow, Math.min(0.46 + 0.22 * r.sf.pow, this.snow + dt * 0.5)); return this; } // rebozado, más en polvo que en pista, sin tapar la ropa
    this._base(); this.sty ||= manera(r.ai); this._inercia(r, dt); this._clavada(r, dt); this._equilibrio(r, dt, t); const cambia = this.mode !== r.mode; this.mT = cambia ? 0 : this.mT + dt; if (r.mode === 'air') this.vuelo = r.airT; else if (cambia && this.mode === 'air' && r.mode === 'ground' && !this.first) { this.caeT = 0; this.caeA = 0.36 * smooth(0.2, 1.3, this.vuelo); } this.caeT += dt; this.amor = this.caeT < 1.5 ? (this.caeA * this.caeT / 0.15) * Math.exp(1 - this.caeT / 0.15) : 0; // amor: al caer, las piernas ceden y se vuelven a estirar, más cuanto más largo fue el vuelo
    const sport = r.sport, fly = r.S.kind === 'fly', quieto = (r.mode === 'ground' || r.mode === 'foot') && Math.hypot(r.v.x, r.v.z) < 0.6 && Math.abs(r.in.fwd) < 0.1 && Math.abs(r.in.steer) < 0.1 && !r.in.jump; this.idl = this.first ? +quieto : damp(this.idl, quieto ? 1 : 0, quieto ? 2.8 : 8, dt); if (!quieto && this.idl < 0.02) this.idl = 0; if (this.idl > 0) this._mirada(r, dt, t);
    if (sport === 'bike' || sport === 'moto') {
      this.steer = damp(this.steer, clamp(r.w * (1 - smooth(6, 30, r.speed) * 0.75) * 0.5 - (r.mode === 'ground' ? Math.sign(r.w) * Math.max(0, r.beta - 0.06) * 1.3 : 0), -0.6, 0.6), 9, dt); // derrapando, contravolante
      this.wheel += ((r.mode === 'air' ? r.vT || r.speed : r.speed) * dt) / 0.36;
      const da = r.in.fwd > 0.1 && r.speed < (r.S.pushV || 9) - 0.5 && r.mode !== 'air'; this.ped = this.first ? +da : damp(this.ped, da ? 1 : 0, 7, dt);
      if (da) { this.crank += dt * (3 + r.speed * 0.55); this.niv = Math.round(this.crank / PI) * PI; } else this.crank = damp(this.crank, this.niv + (Math.round(this.niv / PI) % 2 ? -1 : 1) * Math.sign(r.lean) * (PI / 2) * smooth(0.12, 0.45, Math.abs(r.lean)) * (r.mode === 'air' ? 0 : 1), 8, dt); // sin pedalear, bielas a nivel; en las curvas baja el pedal de fuera
    }
    // Parado y a pie manda la vertical, no la perpendicular a la ladera.
    const pie = r.mode === 'foot'; this.vk = this.first ? (pie ? 1 : r.gesto?.suelo ? 0 : this.idl) : damp(this.vk, pie ? 1 : r.mode === 'ground' && !r.S.wheels && !r.S.engine && sport !== 'sled' && !r.gesto?.suelo ? this.idl * 0.9 : 0, 5, dt); _q2.copy(r.q).invert(); this.N.copy(pie ? r.n : Yv).applyQuaternion(_q2);
    if (this.vk > 0.004) { this.vq.setFromUnitVectors(Yv, _a.copy(Yv).applyQuaternion(_q2)); if (this.vk < 1) this.vq.slerp(_q.identity(), 1 - this.vk); } else this.vq.identity(); if (pie) this.N.applyQuaternion(_q2.copy(this.vq).invert());
    if (pie || (fly && r.mode !== 'fly' && sport !== 'speed')) this._foot(r, t, dt);
    else if (sport === 'speed') this._speed(r, t);
    else if (r.mode === 'fly') sport === 'para' ? this._para(r, t) : this._wing(r, t, sport === 'rocket');
    else this['_' + sport] ? this['_' + sport](r, t, dt) : this._foot(r, t, dt);
    const G = ESPERAS[sport], libre = !r.gesto || r.gesto(T, t, rot, this) === false; // r.gesto: postura propia de quien la lleva; si devuelve false, espera como los demás
    if (G && libre && (r.mode === 'foot' || r.mode === 'ground')) this._espera(r, t, dt, G); if (sport === 'ski' && this.idl > 0.003 && libre) for (const B of [T.L, T.R]) if (B.pm + B.dr < 1) eje(B, this.idl * (1 - Math.max(B.pm, B.dr)), _f.copy(B.b).normalize().negate(), 0);
    if (sport === 'sled') this.rie = damp(this.rie, this.wave > 0 ? 0 : this.rT, 11, dt);
    if (this.wave > 0) { if (this.sk < 0.02) this.alto = +(this.wave > 1.2); this.wave -= dt; if (r.ai) this.sc = Math.min(6, this.sc + dt); } else this.sc = Math.max(0, this.sc - dt * 0.5); this.sk = damp(this.sk, this.wave > 0 && this.sc < 2.8 ? 1 : 0, 8, dt); if (this.sk > 0.01) this._saluda(T, t, this.sk); // quien saluda se cansa y baja el brazo

    this._aVista(r, t, dt);
    if (this.alz > 0) { const lejos = this.yp.distanceToSquared(r.p); if (lejos > 30 || (this.first && (lejos > 9 || r.mode === 'air' || r.mode === 'fly' || r.v.lengthSq() > 93))) this.alz = 0; else if (pie && !r.S.canopy) { // a pie: una rodilla en la nieve, las manos en la otra y arriba
      const s = this.alz * 0.36 * smooth(0, 0.45, this.alz) + 0.64 * smooth(0, 0.6, this.alz), l = this.first ? (this.rod = this.lado() > 0 ? 1 : -1) : this.rod, A = l > 0 ? 'L' : 'R', B = l > 0 ? 'R' : 'L'; T.pel.y -= 0.45 * s; T.pel.z -= 0.04 * s; T.pq.multiply(_q.setFromAxisAngle(X, 0.3 * s)); T.cq.multiply(_q.setFromAxisAngle(X, 0.3 * s)); T.hq.multiply(_q.setFromAxisAngle(X, 0.22 * Math.sin(PI * s)));
      T['f' + A].lerp(_f.set(l * 0.14, 0.1, 0.25), s); T['f' + B].lerp(_f.set(-l * 0.13, 0.17, -0.36), s); T['fq' + A].slerp(rot(_q, 0, l * 0.12, 0), s); T['fq' + B].slerp(rot(_q, 1.05, -l * 0.06, 0), s); T['k' + A].lerp(_f.set(l * 0.12, 0.5, 1), s); T['k' + B].lerp(_f.set(-l * 0.15, -0.6, 0.8), s);
      pon(T[A], s, l * 0.22, 0.6, 0.34, l, -0.1, -0.5); pon(T[B], s, l * 0.04, 0.6, 0.4, -l, -0.1, -0.4);
    } else if (r.S.kind === 'snow' && sport !== 'sled') { const s = this.alz * 0.36 * smooth(0, 0.45, this.alz) + 0.64 * smooth(0, 0.6, this.alz); T.pel.y -= 0.37 * s; T.pel.z -= 0.07 * s; T.cq.multiply(_q.setFromAxisAngle(X, 0.42 * s)); for (const [B, l] of T.dos) pon(B, s, l * 0.36, 0.34, 0.34, l, 0.3, -0.5); } } // se levanta: primero recoge las piernas y se apoya en las manos
    // Cada parte llega al objetivo a su ritmo. Andando, pies y caderas van clavados al paso en cuanto acaba la transición.
    const cero = this.first, D = this.D, k = cero ? 1 : 1 - Math.exp(-(pie ? 20 : r.grab ? 9 : 13) * dt), kr = cero ? 1 : 1 - Math.exp(-6 * dt);
    if (cero) { for (const n of VK) { P[n].copy(T[n]); D[n].set(0, 0, 0); } for (const n of QK) { P[n].copy(T[n]); D[n].set(0, 0, 0); } P.hq.copy(T.hq); D.hq.set(0, 0, 0); for (const n of VB) { P.L[n].copy(T.L[n]); P.R[n].copy(T.R[n]); D.L[n].set(0, 0, 0); D.R[n].set(0, 0, 0); } }
    else if (dt > 0) {
      if (r.grab) this.gs = r.grab; this.sT = r.grab ? 0 : this.sT + dt; const ag = r.mode === 'air' && this.sT < 0.4, f = pie && !r.gesto ? lerp(20, 420, smooth(0.05, 0.45, this.mT)) : ag ? (sport !== 'sled' ? 12 : this.gs === 1 ? 6.2 : 9) : r.mode === 'air' ? 16 : 0, b = pie ? 22 : ag ? 12 : 0, br = r.mode === 'air' && !pie && r.popped ? 1 + 0.6 * (1 - smooth(0.12, 0.4, this.mT)) : 1; // br: el brío del despegue
      for (const n of VK) { const w = pie || ag ? f || RAP[n] : n === 'pel' ? RAP.pel * br : f || RAP[n]; muelle(P[n], D[n], T[n], w, dt, Math.exp(-w * dt)); } for (const n of QK) { const w = pie || ag ? f || RAP[n] : n === 'cq' || n === 'pq' ? RAP[n] * br : f || RAP[n]; muelleQ(P[n], D[n], T[n], w, dt, Math.exp(-w * dt)); } { const w = pie ? 24 : RAP.hq; muelleQ(P.hq, D.hq, T.hq, w, dt, Math.exp(-w * dt)); }
      for (const n of VB) { const w = b || RAP[n] * br, e = Math.exp(-w * dt); muelle(P.L[n], D.L[n], T.L[n], w, dt, e); muelle(P.R[n], D.R[n], T.R[n], w, dt, e); }
    }
    for (const n of NB) { P.L[n] += (T.L[n] - P.L[n]) * k; P.R[n] += (T.R[n] - P.R[n]) * k; }
    P.rp += (T.rp - P.rp) * kr; P.rr += (T.rr - P.rr) * k; P.gy += (T.gy - P.gy) * k; P.hom += (T.hom - P.hom) * k;

    // Marco raíz: en el aire gira alrededor del centro de masas
    const R = this.R.copy(r.q), O = _f;
    if (Math.abs(P.rp) > 0.001) R.multiply(_q2.setFromAxisAngle(X, P.rp));
    if (Math.abs(P.rr) > 0.001) R.multiply(_q2.setFromAxisAngle(Zv, P.rr));
    O.set(0, 0.95, 0).applyQuaternion(R).negate();
    if (r.mode === 'air') { _a.set(0, 1, 0).applyQuaternion(r.B); O.addScaledVector(_a, 0.95).add(r.p); }
    else if (r.mode === 'fly') { if (sport === 'para' || sport === 'speed') O.add(r.p).addScaledVector(Yv, 0.95); else O.add(r.p).addScaledVector(Yv, 0.55); }
    else O.copy(r.p);
    if (cambia && !this.first) { this.off.copy(this.O).sub(O).addScaledVector(r.v, dt); if (this.off.lengthSq() > 9) this.off.set(0, 0, 0); }
    this.off.multiplyScalar(Math.exp(-9 * dt)); O.add(this.off); this.O.copy(O);
    this.mode = r.mode; this.h = this.first ? 0 : dt; this.first = false;
    this.snow = Math.max(0, this.snow - dt * 0.05);
    // Lo que cuelga del muelle, en el marco del cuerpo.
    this.sl.copy(this.s).applyQuaternion(_q2.copy(R).invert()); const agarra = sport === 'bike' || sport === 'moto' || sport === 'sled' || r.S.canopy, suelta = r.mode === 'fly' ? 0 : 1;
    this.kh = (agarra ? 0 : r.grab ? 0.3 : 1 - 0.65 * r.tuck) * suelta * (1 - 0.8 * this.idl); this.kb = suelta * (sport === 'sled' ? 0.25 : agarra ? 0.6 : 0.45); this.kc = suelta;
    this._solve(P, R, O); if (this.alz > 0) this._levanta(r, dt); this._cierra(r, dt);
    return this;
  }
  /** Dedos: puño sobre lo que se agarra, media mano sobre el pomo y sueltos lo demás. */
  _cierra(r, dt) {
    const v = Math.hypot(r.v.x, r.v.z), a = r.mode === 'fly' && (r.sport === 'wing' || r.sport === 'rocket') ? 0.85 : r.mode === 'foot' ? 0.12 + 0.6 * smooth(2.2, 4, v) : 0.14, k = 1 - Math.exp(-11 * dt);
    for (let i = 0; i < 2; i++) { const B = i ? this.P.R : this.P.L, g = B.w * Math.max(B.ag, 1 - B.n), c = Math.max(lerp(a, a * 0.4, B.n * B.w * (a < 0.8 ? 1 : 0)), g * (1 - B.pm), 0.70 * B.pm) * (1 - 0.8 * B.dr); this.ci[i] += (c - this.ci[i]) * k; }
  }
  /** Del pecho a los pies: los pies van en el marco de la ladera y el cuerpo en el suyo, que parado busca la vertical. */
  _solve(P, R, O) {
    const { q, p, s, sl } = this, U = this.RU.copy(R).multiply(this.vq), C = this.OU.copy(O).add(_a.set(0, 0.1, 0).applyQuaternion(R)).sub(_b.set(0, 0.1, 0).applyQuaternion(U));
    q[0].copy(U).multiply(P.pq); p[0].copy(P.pel).applyQuaternion(U).add(C).addScaledVector(s, this.kb);
    q[1].copy(P.pq).slerp(P.cq, 0.5).premultiply(U); p[1].copy(OFF.sp).applyQuaternion(q[0]).add(p[0]);
    _q3.set(clamp(-sl.y * 0.55 + sl.z * 0.7, -0.16, 0.16) * this.kc, 0, clamp(-sl.x * 0.6, -0.12, 0.12) * this.kc, 1).normalize(); q[2].copy(U).multiply(_q3).multiply(P.cq); p[2].copy(OFF.ch).applyQuaternion(q[1]).add(p[1]);
    q[3].copy(U).multiply(P.hq); p[3].copy(OFF.he).applyQuaternion(q[2]).add(p[2]);
    this._brazo(P.L, MANO.L, U, C, P.hom); this._brazo(P.R, MANO.R, U, C, P.hom);
    p[10].copy(OFF.hiL).applyQuaternion(q[0]).add(p[0]); p[13].copy(OFF.hiR).applyQuaternion(q[0]).add(p[0]);
    this._pierna(P.fL, P.kL, P.fqL, this.ro[0], RE.lL, 10, R, O); this._pierna(P.fR, P.kR, P.fqR, this.ro[1], RE.lR, 13, R, O);
    this._juntas();
  }
  _pierna(f, k, fq, ro, M, i, R, O) {
    const { q, p } = this, T = V0.copy(f).applyQuaternion(R).add(O), K = V1.copy(k).applyQuaternion(R); { _a.copy(T).sub(p[i]); const d = _a.length(), m = 0.42; if (d < m) T.addScaledVector(_b.set(i === 10 ? 0.6 : -0.6, -0.8, 0).applyQuaternion(q[0]), m - d); } /* ni el pie atraviesa la cadera */ if (this.h > 0) polo(p[i], T, K, ro, q[0], this.h * 9); limb(p[i], T, L.th, L.sh, 0.24, K, M, q[i], q[i + 1], p[i + 1], p[i + 2]); ro.copy(K).applyQuaternion(_q2.copy(q[0]).invert()); q[i + 2].copy(R).multiply(fq);
  }
  _juntas() {
    const { q, p, joints: j } = this; j[0].copy(p[0]); j[1].copy(p[2]); j[2].copy(p[3]).addScaledVector(_a.set(0, 1, 0).applyQuaternion(q[3]), 0.12);
    j[3].copy(p[4]); j[4].copy(p[5]); j[5].copy(p[6]); j[6].copy(p[7]); j[7].copy(p[8]); j[8].copy(p[9]); j[9].copy(p[10]); j[10].copy(p[11]); j[11].copy(p[12]); j[12].copy(p[13]); j[13].copy(p[14]); j[14].copy(p[15]);
  }
  /** Un brazo entero: el hombro acompaña al húmero, el codo cae hacia donde toca y la mano se orienta sola. Si agarra algo, el objetivo es lo agarrado y se descuenta la mano. */
  _brazo(B, M, U, C, hom) {
    const { q, p } = this, i = M.i, S = p[i], E = p[i + 1], W = p[i + 2], T = V0.copy(B.h).applyQuaternion(U).add(C).addScaledVector(this.s, this.kh), K = V1.copy(B.e).applyQuaternion(U), G = V2.copy(B.g).applyQuaternion(U), N = V3.copy(B.u).applyQuaternion(U);
    if (this.fw > 0.001) { const Z = this.fb[M.s > 0 ? 0 : 1], O = this.ojo, w = this.fw; T.lerp(alMundo(O, Z.h, _a).add(O.e).addScaledVector(this.s, 0.45), w); K.lerp(alMundo(O, Z.e, _a), w); G.lerp(alMundo(O, Z.g, _a), w); if (B.n > 0.01) N.lerp(alMundo(O, Z.u, _a), w); }
    S.copy(M.sh).applyQuaternion(q[2]).add(p[2]); B.t0 = B.tg; B.f0 = B.fl; B.d0 = B.de;
    { _a.copy(T).sub(S); const d = _a.length(), m = 0.33; if (d < m) T.addScaledVector(_b.set(M.s * 0.45, -0.35, 0.82).applyQuaternion(q[2]), m - d); } // la mano no pasa por dentro del hombro: lo rodea por delante
    if (this.h > 0) polo(S, T, K, B.k, q[2], this.h * 8); B.k.copy(K).applyQuaternion(_q2.copy(q[2]).invert()); dobla(S, T, L.ua, L.fa, 0.17, K, V4); V4.sub(S).multiplyScalar(1 / L.ua).applyQuaternion(_q2.copy(q[2]).invert());
    const up = smooth(-0.5, 0.95, V4.y), de = Math.max(0, V4.z), at = Math.max(0, -V4.z), cr = Math.max(0, -V4.x * M.s); S.add(V4.set(-M.s * (0.022 * up + 0.012 * de + 0.02 * cr), 0.042 * up + hom, 0.028 * de + 0.02 * cr - 0.016 * at).applyQuaternion(q[2])); // sube al levantarlo y se adelanta al alargarlo
    limb(S, T, L.ua, L.fa, 0.17, K, M.R, q[i], q[i + 1], E, W); this._mano(B, M, G, N); const ag = B.ag * B.w;
    if (ag > 0.01) for (let k = 0; k < 2; k++) { V5.copy(M.g).applyQuaternion(q[i + 2]).multiplyScalar(-ag).add(T); limb(S, V5, L.ua, L.fa, 0.17, K, M.R, q[i], q[i + 1], E, W); this._mano(B, M, G, N); }
  }
  /** Muñeca: busca el eje G (y los nudillos hacia N) sin pasar de lo que da una de verdad; el antebrazo pone la mitad del giro. */
  _mano(B, M, G, N) {
    const F = this.q[M.i + 1], H = this.q[M.i + 2], s = M.s, w = B.w; let gi = s * 0.3, fl = 0.2, de = -0.06; // suelta: algo vuelta hacia el muslo y con los dedos caídos
    if (w > 0.001) {
      _e.copy(M.u).applyQuaternion(F); if (B.n > 0.001) _e.lerp(_b.copy(N).normalize(), B.n); _d.copy(G).normalize(); _e.addScaledVector(_d, -_e.dot(_d)); if (_e.lengthSq() < 1e-4) _e.copy(M.e).applyQuaternion(F).addScaledVector(_d, -_d.dot(_a.copy(M.e).applyQuaternion(F))).negate(); _e.normalize();
      _q2.copy(F).invert().multiply(basis(_e, _d, _q)).multiply(M.q); let a = 2 * Math.atan2(_q2.x * M.u.x + _q2.y * M.u.y + _q2.z * M.u.z, _q2.w); if (a > PI) a -= TAU; else if (a < -PI) a += TAU; { const v = s * B.ta; if (a - v > PI + 0.8) a -= TAU; else if (v - a > PI + 0.8) a += TAU; } B.ta = s * a; // al borde de la media vuelta se queda del lado en que estaba
      _q3.setFromAxisAngle(M.u, -a).multiply(_q2); const m = Math.hypot(_q3.x, _q3.y, _q3.z), k = m > 1e-5 ? (2 * Math.atan2(m, Math.abs(_q3.w)) * (_q3.w < 0 ? -1 : 1)) / m : 2; _a.set(_q3.x, _q3.y, _q3.z).multiplyScalar(k);
      gi = lerp(gi, s * clamp(s * a, -1.4, 1.5), w); fl = lerp(fl, clamp(-s * _a.dot(M.e), -1.05, 1.05), w); de = lerp(de, clamp(_a.dot(M.n), -0.61, 0.35), w);
    }
    if (this.h > 0) { const m = this.h * 11; gi = B.t0 + clamp(gi - B.t0, -m, m); fl = B.f0 + clamp(fl - B.f0, -m, m); de = B.d0 + clamp(de - B.d0, -m, m); } B.tg = gi; B.fl = fl; B.de = de; // ninguna muñeca gira más deprisa
    _q3.setFromAxisAngle(M.u, gi * 0.5); F.multiply(_q3); H.copy(F).multiply(_q3); _a.copy(M.e).multiplyScalar(-s * fl).addScaledVector(M.n, de); const m = _a.length(); if (m > 1e-5) H.multiply(_q3.setFromAxisAngle(_a.multiplyScalar(1 / m), m));
  }
  /** De tumbado a de pie: recoge las piernas, planta los pies, endereza el tronco y al final suelta las manos. Los huesos se encadenan de nuevo, así nada se estira, y nada queda bajo la nieve. */
  _levanta(r, dt) {
    const { q, p, yq: y, yp } = this, da = dt / (r.mode === 'foot' && r.speed < 1 ? 1.35 : 0.95); this.alz = Math.max(0, this.alz - da); const e = 1 - this.alz, w = (a, b) => smooth(a, b, e), a0 = Math.max(0, e - da), k = (a, b) => { const g0 = smooth(a, b, a0); return g0 > 0.999 ? 1 : (w(a, b) - g0) / (1 - g0); }, t = k(0.04, 0.6), g = k(0, 0.46), m = k(0.12, 0.72); p[0].copy(yp.addScaledVector(r.v, dt).lerp(p[0], k(0, 0.56)));
    for (let i = 0; i < BONES; i++) q[i].copy(y[i].slerp(q[i], i < 3 ? t : i === 3 ? g : i < 10 ? m : g)); // siempre desde donde está: así no cambia de lado a medio camino
    const cose = () => { for (const [a, b] of HIJOS) p[b].copy(JV[b]).sub(JV[a]).applyQuaternion(q[a]).add(p[a]); }; cose(); let s = 0; for (const [i, o] of BAJOS) s = Math.max(s, r.W.h(p[i].x, p[i].z) + o - p[i].y); if (s > 0) { p[0].y += Math.min(s, 0.8) * (1 - w(0.7, 1)); cose(); } this._juntas();
  }
  _ragdoll(rag, dt = 0) {
    const x = rag.x, { q, p } = this, fr = (l, r, up, out) => { _d.copy(up).normalize(); _a.copy(l).sub(r); _a.addScaledVector(_d, -_a.dot(_d)).normalize(); _b.crossVectors(_a, _d); return out.setFromRotationMatrix(_m.makeBasis(_a, _d, _b)); };
    fr(x[9], x[12], _e.copy(x[1]).sub(x[0]), q[0]); p[0].copy(x[9]).add(x[12]).multiplyScalar(0.5).addScaledVector(_e.set(0, 0.05, 0).applyQuaternion(q[0]), 1);
    fr(x[3], x[6], _e.copy(x[3]).add(x[6]).multiplyScalar(0.5).sub(p[0]), q[2]); q[1].copy(q[0]).slerp(q[2], 0.5);
    p[1].copy(OFF.sp).applyQuaternion(q[0]).add(p[0]); p[2].copy(OFF.ch).applyQuaternion(q[1]).add(p[1]); p[3].copy(OFF.he).applyQuaternion(q[2]).add(p[2]);
    fr(x[3], x[6], _e.copy(x[2]).sub(x[1]), q[3]);
    const seg = (a, b, c, R, i, hinge) => {
      _e.copy(x[b]).sub(x[a]).normalize(); _f.copy(x[c]).sub(x[b]).normalize(); V0.crossVectors(_e, _f);
      V0.addScaledVector(hinge, 0.22); const ej = this.ej[i / 3 | 0]; if (this.mode === 'crash') V0.addScaledVector(ej, 0.35); if (V0.lengthSq() < 1e-4) V0.copy(hinge); ej.copy(V0.normalize()); // casi estirado manda la bisagra natural, y nunca se da la vuelta de golpe
      V1.copy(V0).addScaledVector(_e, -V0.dot(_e)).normalize(); q[i].copy(basis(_e, V1, _q)).multiply(R.u);
      V1.copy(V0).addScaledVector(_f, -V0.dot(_f)).normalize(); q[i + 1].copy(basis(_f, V1, _q)).multiply(R.l);
      q[i + 2].copy(q[i + 1]);
    };
    seg(3, 4, 5, RE.aL, 4, V2.set(-0.62, -0.79, 0).applyQuaternion(q[2])); seg(6, 7, 8, RE.aR, 7, V2.set(-0.62, 0.79, 0).applyQuaternion(q[2]));
    seg(9, 10, 11, RE.lL, 10, V2.set(1, 0, 0).applyQuaternion(q[0])); seg(12, 13, 14, RE.lR, 13, V2.set(1, 0, 0).applyQuaternion(q[0]));
    if (this.mode === 'crash' && dt > 1e-4) for (let i = 4, m = dt * 38; i < BONES; i++) { const g = 2 * Math.acos(Math.min(1, Math.abs(q[i].dot(this.yq[i])))); if (g > m) q[i].copy(_q.copy(this.yq[i]).slerp(q[i], m / g)); } // ningún hueso gira más deprisa de lo que puede
    // Del trapo solo salen los giros: los huesos se encadenan con su medida, por mucho que tire el golpe.
    for (const [g, h] of HIJOS) if (h > 3) p[h].copy(JV[h]).sub(JV[g]).applyQuaternion(q[g]).add(p[g]);
    this.O.copy(x[0]); this.R.copy(q[0]); this.ci[0] = this.ci[1] = 0.25;
    // La postura de pie arranca de cero al levantarse, y desde cómo quedó tumbado.
    this.first = true; this.alz = 1; this.yp.copy(p[0]); for (let i = 0; i < BONES; i++) this.yq[i].copy(q[i]);
  }
  /** Adelanta d metros el cuerpo ya compuesto, sin tocar la postura. */
  lleva(d, out, o) {
    for (const v of this.p) v.add(d); for (const v of this.joints) v.add(d); this.O.add(d); for (let b = 0; b < BONES; b++, o += 12) { out[o + 3] += d.x; out[o + 7] += d.y; out[o + 11] += d.z; }
  }
  /** Escribe las matrices de piel (3 filas por hueso) en la textura compartida. */
  write(out, o) {
    const C = this.O;
    for (let b = 0; b < BONES; b++) {
      const { x, y, z, w } = this.q[b], j = JV[b], P = this.p[b], e = this.esc, k = b === 3 && e < 1 ? e * 1.22 : e, X = C.x + (P.x - C.x) * e, Yy = C.y + (P.y - C.y) * e, Zz = C.z + (P.z - C.z) * e, xx = x * x, yy = y * y, zz = z * z;
      const a00 = k * (1 - 2 * (yy + zz)), a01 = k * 2 * (x * y - z * w), a02 = k * 2 * (x * z + y * w), a10 = k * 2 * (x * y + z * w), a11 = k * (1 - 2 * (xx + zz)), a12 = k * 2 * (y * z - x * w), a20 = k * 2 * (x * z - y * w), a21 = k * 2 * (y * z + x * w), a22 = k * (1 - 2 * (xx + yy));
      out[o++] = a00; out[o++] = a01; out[o++] = a02; out[o++] = X - (a00 * j.x + a01 * j.y + a02 * j.z);
      out[o++] = a10; out[o++] = a11; out[o++] = a12; out[o++] = Yy - (a10 * j.x + a11 * j.y + a12 * j.z);
      out[o++] = a20; out[o++] = a21; out[o++] = a22; out[o++] = Zz - (a20 * j.x + a21 * j.y + a22 * j.z);
    }
  }
}
const HEAD = V(...BIKE.head), EJE = V(0, 0.27, -0.1).normalize(), MB = V(0, 0.98, 0.26); // tubo de dirección de la bici y centro del manillar de la moto
