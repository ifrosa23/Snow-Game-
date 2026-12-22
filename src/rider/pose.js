// Animación procedural: cada deporte describe dónde van caderas, manos y pies; la cinemática inversa hace el resto.
import { Vector3, Quaternion, Matrix4 } from '../../vendor/three/three.module.min.js';
import { clamp, lerp, smooth, damp, PI, TAU } from '../core/util.js';
import { BONES, J } from './body.js';
import { BIKE } from './gear.js';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), Q = () => new Quaternion();
const X = V(1, 0, 0), Yv = V(0, 1, 0), Zv = V(0, 0, 1);
const JV = J.map((p) => V(...p)), D = (a, b) => JV[b].clone().sub(JV[a]);
const OFF = { sp: D(0, 1), ch: D(1, 2), he: D(2, 3), shL: D(2, 4), shR: D(2, 7), hiL: D(0, 10), hiR: D(0, 13) };
const L = { ua: D(4, 5).length(), fa: D(5, 6).length(), th: D(10, 11).length(), sh: D(11, 12).length() };
const _m = new Matrix4(), _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _q = Q(), _q2 = Q(), _q3 = Q();

function basis(d, n, out) { _c.crossVectors(d, n); return out.setFromRotationMatrix(_m.makeBasis(d, n, _c)); }
/** Marco de reposo (inverso) de cada segmento de brazo y pierna. */
function rest(a, b, c, pole) {
  const du = D(a, b).normalize(), dl = D(b, c).normalize(), u = D(a, c).normalize(), w = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(), n = V().crossVectors(w, u);
  const nu = n.clone().addScaledVector(du, -n.dot(du)).normalize(), nl = n.clone().addScaledVector(dl, -n.dot(dl)).normalize();
  return { u: basis(du, nu, Q()).invert(), l: basis(dl, nl, Q()).invert() };
}
const RE = { aL: rest(4, 5, 6, V(0, 0, -1)), aR: rest(7, 8, 9, V(0, 0, -1)), lL: rest(10, 11, 12, V(0, 0, 1)), lR: rest(13, 14, 15, V(0, 0, 1)) };

/** Dos huesos: de A hacia T, con la articulación apuntando a `pole`. */
function limb(A, T, a, b, pole, R, qU, qL, E, end) {
  _a.copy(T).sub(A); let d = _a.length() || 1e-4; _a.multiplyScalar(1 / d);
  d = clamp(d, Math.abs(a - b) + 0.05, (a + b) * 0.9985);
  _b.copy(pole).addScaledVector(_a, -pole.dot(_a));
  if (_b.lengthSq() < 1e-5) _b.set(_a.y, -_a.x, 0.1); _b.normalize();
  const c = (a * a + d * d - b * b) / (2 * a * d), s = Math.sqrt(Math.max(0, 1 - c * c));
  E.copy(A).addScaledVector(_a, a * c).addScaledVector(_b, a * s); end.copy(A).addScaledVector(_a, d);
  _d.crossVectors(_b, _a);
  _e.copy(E).sub(A).multiplyScalar(1 / a); qU.copy(basis(_e, _d, _q)).multiply(R.u);
  _e.copy(end).sub(E).multiplyScalar(1 / b); qL.copy(basis(_e, _d, _q)).multiply(R.l);
}
const rot = (q, x, y, z) => { q.setFromAxisAngle(Yv, y); if (x) q.multiply(_q3.setFromAxisAngle(X, x)); if (z) q.premultiply(_q3.setFromAxisAngle(Zv, z)); return q; }; // Rz·Ry·Rx

const VK = ['pel', 'hL', 'hR', 'eL', 'eR', 'fL', 'fR', 'kL', 'kR', 'pdL', 'pdR'], QK = ['pq', 'cq', 'hq', 'fqL', 'fqR'];
const blank = () => { const o = { rp: 0, rr: 0, gy: 0 }; for (const k of VK) o[k] = V(); for (const k of QK) o[k] = Q(); return o; };

/** Manera propia de moverse: anchura de pies, flexión, brazos y tronco. La de quien juega es neutra. */
const manera = (ai) => { const n = (a, b) => (ai ? a + Math.random() * (b - a) : 0); return { w: 1 + n(-0.12, 0.22), c: n(-0.09, 0.14), o: n(-0.05, 0.09), h: n(-0.07, 0.1), b: n(-0.06, 0.1) }; };

export class Avatar {
  constructor() {
    this.P = blank(); this.T = blank(); this.first = true;
    this.q = Array.from({ length: BONES }, Q); this.p = Array.from({ length: BONES }, () => V());
    this.O = V(); this.R = Q(); this.off = V(); this.mode = ''; this.joints = Array.from({ length: 15 }, () => V());
    this.endL = V(); this.endR = V(); this.footL = V(); this.footR = V(); this.kick = 0; this.wheel = 0; this.crank = 0; this.steer = 0; this.snow = 0; this.cq = Q(); this.can = 0;
    this.seed = Math.random() * 10; this.wave = 0; this.esc = 1; // esc: talla (la chiquillería va a menos de 1)
    this.s = V(); this.sv = V(); this.pv = V(); this.sl = V(); this.kh = 0; this.sty = null; this.l0 = 0; this.dl = 0; this.pl = 9; this.plS = 1; this.idl = 0; this.rie = 1; this.rT = 1; this.fp = false;
  }
  /** Inercia: brazos, tronco y caderas cuelgan de un muelle que recibe las aceleraciones de verdad (baches, recepciones, giros). */
  _inercia(r, dt) {
    const { s, sv, pv } = this; if (this.first || dt < 1e-4) { if (this.first) { s.set(0, 0, 0); sv.set(0, 0, 0); } pv.copy(r.v); return; }
    _a.copy(r.v).sub(pv).multiplyScalar(1 / dt); pv.copy(r.v); const m = _a.length(); if (m > 260) _a.multiplyScalar(260 / m);
    if (r.mode === 'ground' && r.speed > 9) { const k = (r.speed - 9) * 0.55 * (1 - 0.7 * r.sf.pow) * Math.min(1.6, Math.sqrt(1 / 60 / dt)); _a.x += (Math.random() - 0.5) * k; _a.y += (Math.random() - 0.5) * k * 2.4; _a.z += (Math.random() - 0.5) * k; } // traqueteo de la nieve dura
    const n = Math.min(6, Math.ceil(dt / 0.02)), h = dt / n; for (let i = 0; i < n; i++) { sv.addScaledVector(_a, -0.5 * h).addScaledVector(s, -200 * h).multiplyScalar(Math.max(0, 1 - 13 * h)); s.addScaledVector(sv, h); }
    const l = s.length(); if (l > 0.2) { s.multiplyScalar(0.2 / l); sv.multiplyScalar(0.7); }
  }
  /** Clavada de bastón: al pasar de un canto al otro, la mano de dentro del giro nuevo se adelanta y pica. */
  _clavada(r, dt) {
    this.pl += dt; if (dt < 1e-4) return; const v = (r.lean - this.l0) / dt; this.l0 = r.lean; this.dl += (v - this.dl) * Math.min(1, dt * 14);
    if (r.mode === 'ground' && this.pl > 0.75 && r.lean * this.dl < 0 && Math.abs(r.lean) < 0.42 && Math.abs(this.dl) > 1.3 && r.speed > 3 && r.speed < 27 && r.tuck < 0.4 && Math.abs(r.skid) < 0.5) { this.pl = 0; this.plS = this.dl > 0 ? -1 : 1; }
  }
  // ---------- Posturas. T = objetivo; todo en el marco del deportista (z adelante, x izquierda, y arriba)
  _base() {
    const T = this.T;
    T.rp = 0; T.rr = 0; T.gy = 0;
    T.eL.set(0.55, -0.35, -0.75); T.eR.set(-0.55, -0.35, -0.75); T.kL.set(0.12, 0, 1); T.kR.set(-0.12, 0, 1);
    T.pdL.set(0.1, -0.8, -0.58); T.pdR.set(-0.1, -0.8, -0.58);
    T.fqL.identity(); T.fqR.identity();
  }
  _ski(r, t) {
    const T = this.T, air = r.mode === 'air', sp = r.speed, co = clamp(r.comp, -0.5, 1), ph = r.lean, gy = (T.gy = r.skid * 1.2), aw = Math.abs(ph);
    const E = this.sty; let c = 0.24 + E.c + r.tuck * 0.6 + r.charge * 0.45 + co * 0.75 + aw * 0.03 + Math.abs(r.skid) * 0.3; c = clamp(c, 0.05, 1.12);
    let h = 0.92 - c * 0.33;
    const cg = Math.cos(gy), sg = Math.sin(gy), w = (0.15 + 0.035 * aw) * E.w;
    if (air) {
      const sv = clamp(r.spinV / 8, -1, 1), fv = clamp(Math.abs(r.flipV) / 5.6), g = r.grab ? 1 : 0, land = 1 - smooth(0.1, 0.55, r.pred.T);
      const pop = 1 - smooth(0.04, 0.34, r.airT), lib = (1 - Math.abs(sv)) * (1 - fv), vu = smooth(0.5, 1.5, r.airT + r.pred.T); // al despegar se estira; en los saltos largos bracea para equilibrarse
      h = lerp(0.76 - 0.13 * Math.abs(sv) - 0.16 * fv, 0.9, land) + 0.09 * pop; c = lerp(0.35 + 0.35 * fv + 0.1 * Math.abs(sv), 0.12, land) * (1 - 0.6 * pop);
      T.pel.set(0, h, -0.06 - 0.12 * c); rot(T.pq, 0.15 + 0.4 * c, sv * 0.18, 0); rot(T.cq, 0.2 + 0.75 * c, sv * 0.55, 0); rot(T.hq, 0.22 + 0.2 * fv, sv * 0.95, 0);
      const wob = Math.sin(t * 5.3 + this.seed) * (0.05 + 0.07 * vu) * lib, up = 0.32 + 0.16 * pop, tj = Math.sin(t * 2.6 + this.seed) * 0.06 * vu * lib * (1 - land);
      T.hL.set(0.52 - 0.22 * Math.max(0, sv) - 0.2 * fv, h + up + wob, 0.2 + 0.18 * Math.abs(sv) + wob * 0.8); T.hR.set(-0.52 + 0.22 * Math.max(0, -sv) + 0.2 * fv, h + up - wob, 0.2 + 0.18 * Math.abs(sv) - wob * 0.8);
      T.fL.set(0.11, 0.14 + 0.04 * fv, 0.02 + tj); T.fR.set(-0.11, 0.14 + 0.04 * fv, -0.02 - tj); T.pdL.set(0.35, -0.5, -0.8); T.pdR.set(-0.35, -0.5, -0.8);
      if (g) this._grabSki(r.grab, T);
      return;
    }
    const cr = Math.cos(ph), sr = Math.sin(ph), back = -0.05 - 0.24 * c - 0.1 * Math.abs(r.skid);
    T.pel.set(-sr * h * 0.86 + sg * back * 0.4, cr * h + 0.02, back + clamp(-r.accel * 0.006, -0.05, 0.09));
    // Angulación: la cadera entra en el giro y el tronco se queda más derecho, abierto hacia el esquí de fuera; la cabeza busca la salida.
    const id = this.idl, mira = id * 0.6 * Math.sin(t * 0.43 + this.seed) * smooth(0.1, 0.7, Math.abs(Math.sin(t * 0.19 + this.seed * 2)));
    const F = this.fp; // en primera persona el pecho acompaña a la vista para que el hombro no la tape
    rot(T.pq, 0.12 + 0.42 * c, gy * 0.75, ph * (F ? 0.74 : 0.62)); rot(T.cq, 0.2 + E.b + 0.86 * c, ph * (F ? -0.12 : 0.17) + gy * 0.18 + mira * 0.25, ph * (F ? 0.42 : 0.24)); rot(T.hq, 0.08 + 0.32 * r.tuck, r.sw ? 2.3 : -ph * 0.5 + mira, ph * (F ? 0.18 : 0.1));
    if (r.sw) { rot(T.cq, 0.16 + 0.5 * c, 0.6, ph * (F ? 0.42 : 0.28)); }
    const lift = 0.14;
    const foot = (x, z, v, q, y) => { v.set(x * cg + z * sg - sr * lift, cr * lift + y, -x * sg + z * cg); rot(q, 0, gy, ph * 0.98); };
    foot(w, -0.085 * ph - 0.02, T.fL, T.fqL, 0); foot(-w, 0.085 * ph + 0.02, T.fR, T.fqR, 0); // el esquí de dentro va adelantado
    T.kL.set(0.12 - sr * 0.7, 0, 1); T.kR.set(-0.12 - sr * 0.7, 0, 1);
    const hy = T.pel.y + 0.3 - 0.14 * c + E.h + 0.07 * Math.sin(aw), out = 0.36 + E.o + 0.05 * aw, cx = T.pel.x - sr * 0.12, oL = Math.max(0, ph), oR = Math.max(0, -ph);
    T.hL.set(cx + out + 0.1 * oL, hy - 0.06 * oL + 0.05 * oR, 0.36 + 0.05 * oL + 0.03 * oR - 0.05 * c); T.hR.set(cx - out - 0.1 * oR, hy - 0.06 * oR + 0.05 * oL, 0.36 + 0.05 * oR + 0.03 * oL - 0.05 * c);
    if (id > 0.01) { T.hL.lerp(_f.set(0.34, 0.96, 0.25), id); T.hR.lerp(_f.set(-0.34, 0.96, 0.25), id); T.pdL.lerp(_f.set(0.13, -1, 0.05), id); T.pdR.lerp(_f.set(-0.13, -1, 0.05), id); T.pel.x += Math.sin(t * 0.7 + this.seed) * 0.022 * id; }
    if (this.pl < 0.6) {
      const u = this.pl, k = smooth(0, 0.13, u) * (1 - smooth(0.24, 0.56, u)) * (1 - r.tuck) * (1 - 0.55 * smooth(13, 25, sp)), s = this.plS;
      (s > 0 ? T.hL : T.hR).lerp(_f.set(cx + s * 0.29, hy + 0.1 - 0.12 * smooth(0.1, 0.22, u), 0.62), k); (s > 0 ? T.pdL : T.pdR).lerp(_f.set(s * 0.05, -0.86, 0.36 - 1.0 * smooth(0.15, 0.45, u)), k);
    }
    if (r.tuck > 0.05) { const k = smooth(0.1, 0.8, r.tuck); T.hL.lerp(_f.set(T.pel.x + 0.09, h + 0.18, 0.47), k); T.hR.lerp(_f.set(T.pel.x - 0.09, h + 0.18, 0.47), k); T.pdL.lerp(_f.set(0.16, -0.05, -1), k); T.pdR.lerp(_f.set(-0.16, -0.05, -1), k); T.eL.lerp(_f.set(0.35, -1, -0.2), k); T.eR.lerp(_f.set(-0.35, -1, -0.2), k); }
    // Remada con bastones a poca velocidad
    if (r.in.fwd > 0.1 && sp < (r.S.pushV || 9) - 0.6 && r.mode === 'ground') {
      const u = (t * (1.15 + E.w * 0.4 - 0.4) + this.seed) % 1, a = u < 0.38 ? smooth(0, 0.38, u) : 1 - smooth(0.38, 1, u), k = smooth(0, 1, r.in.fwd);
      T.hL.lerp(_f.set(0.3, lerp(1.25, 0.72, a), lerp(0.5, -0.34, a)), k); T.hR.lerp(_f.set(-0.3, lerp(1.25, 0.72, a), lerp(0.5, -0.34, a)), k);
      T.pdL.lerp(_f.set(0.08, -0.9, lerp(-0.25, -0.95, a)), k); T.pdR.lerp(_f.set(-0.08, -0.9, lerp(-0.25, -0.95, a)), k);
      rot(T.cq, lerp(0.2, 1.0, a), 0, 0); T.pel.y -= 0.12 * a; T.pel.z -= 0.1 * a;
    }
  }
  _grabSki(g, T) {
    T.pel.set(0, 0.66, -0.12); T.fL.set(0.1, 0.27, 0.05); T.fR.set(-0.1, 0.27, -0.02); rot(T.pq, 0.55, 0, 0);
    if (g === 1) { rot(T.cq, 1.25, 0.35, 0); rot(T.fqL, -0.35, -0.22, 0); rot(T.fqR, -0.25, 0.2, 0); T.hR.set(0.12, 0.3, 0.36); T.hL.set(0.62, 1.1, -0.1); }
    else if (g === 2) { rot(T.cq, 1.15, -0.25, 0); rot(T.fqL, -0.3, 0.05, 0); rot(T.fqR, -0.3, -0.05, 0); T.hR.set(-0.2, 0.32, 0.1); T.hL.set(0.6, 1.15, 0.05); }
    else if (g === 3) { rot(T.cq, 1.05, 0.45, 0); T.fL.set(0.14, 0.34, -0.2); T.fR.set(-0.08, 0.2, 0.06); rot(T.fqL, 0.5, 0.35, 0); rot(T.fqR, -0.1, 0.1, 0); T.hR.set(0.05, 0.42, -0.02); T.hL.set(0.62, 1.05, 0.2); }
    else { rot(T.cq, 0.85, -0.7, 0); T.fR.set(-0.1, 0.42, -0.28); T.fL.set(0.1, 0.14, 0.08); rot(T.fqR, 1.05, 0, 0); T.hR.set(-0.14, 0.62, -0.62); T.hL.set(0.55, 1.15, 0.3); }
    rot(T.hq, 0.5, 0, 0);
  }
  _board(r, t) {
    const T = this.T, air = r.mode === 'air', co = clamp(r.comp, -0.5, 1), ph = r.lean, aw = Math.abs(ph), gy = (T.gy = Math.abs(r.skid) * 1.35), grind = r.mode === 'grind';
    const E = this.sty; let c = clamp(0.3 + E.c + r.tuck * 0.4 + r.charge * 0.45 + co * 0.7 + aw * 0.1 + Math.abs(r.skid) * 0.25, 0.05, 1.05), h = (0.9 - c * 0.34) * (1 - 0.05 * Math.sin(aw));
    const face = -1.45, look = r.sw ? -2.75 : -0.22, yb = face + gy;
    let sv = 0, fv = 0, pop = 0;
    if (air) {
      sv = clamp(r.spinV / 8, -1, 1); fv = clamp(Math.abs(r.flipV) / 5.4); const land = 1 - smooth(0.1, 0.55, r.pred.T);
      pop = 1 - smooth(0.04, 0.34, r.airT); h = lerp(0.7 - 0.1 * Math.abs(sv) - 0.14 * fv, 0.86, land) + 0.1 * pop; c = lerp(0.45 + 0.3 * fv, 0.2, land) * (1 - 0.6 * pop);
    }
    const cr = Math.cos(ph), sr = Math.sin(ph), cg = Math.cos(gy), sg = Math.sin(gy), butt = 0.06 + 0.16 * c;
    // El culo hacia el lado del talón (+x girado con la tabla)
    T.pel.set(-sr * h * 0.88 + butt * cg, cr * h + 0.02, -butt * sg - 0.03 - Math.abs(r.skid) * 0.06);
    rot(T.pq, 0.1 + 0.32 * c, yb + sv * 0.2, ph * 0.72); const id = this.idl, mira = id * 0.7 * Math.sin(t * 0.43 + this.seed) * smooth(0.1, 0.7, Math.abs(Math.sin(t * 0.19 + this.seed * 2)));
    rot(T.cq, 0.22 + E.b + 0.62 * c, face + 0.42 + gy * 0.6 + sv * 0.6 - (this.fp ? 0 : ph * 0.22), ph * (this.fp ? 0.42 : 0.3)); rot(T.hq, 0.1 + 0.1 * c, air ? look + sv * 0.9 : look - ph * 0.3 + mira, ph * 0.08);
    const foot = (z, duck, v, q) => { v.set(z * sg - sr * 0.13, cr * 0.13, z * cg); rot(q, 0, yb + duck, ph * 0.98); };
    foot(0.255, 0.22, T.fL, T.fqL); foot(-0.255, -0.1, T.fR, T.fqR);
    T.kL.set(-1 * cg + 0.35 * sg - sr, 0, 0.35 * cg + sg); T.kR.set(-1 * cg - 0.35 * sg - sr, 0, -0.35 * cg + sg);
    const hy = T.pel.y + (air || grind ? 0.32 : 0.17) + E.h, sw = Math.sin(t * 2.1) * 0.02;
    T.hL.set(T.pel.x - 0.2 - ph * 0.2, hy + sw + aw * 0.12, 0.54 + E.o); T.hR.set(T.pel.x - 0.1 - ph * 0.12, hy + 0.05 - sw + aw * 0.18, -0.56 - E.o);
    if (id > 0.01) { T.hL.lerp(_f.set(T.pel.x - 0.2, 0.9, 0.36), id); T.hR.lerp(_f.set(T.pel.x - 0.16, 0.9, -0.38), id); }
    T.eL.set(0.2, -0.9, -0.1); T.eR.set(0.2, -0.9, 0.1);
    if (r.tuck > 0.1 && !air) { const k = smooth(0.1, 0.9, r.tuck); T.hL.lerp(_f.set(T.pel.x - 0.24, h + 0.12, 0.42), k); T.hR.lerp(_f.set(T.pel.x + 0.02, h + 0.14, -0.38), k); }
    if (air || grind) { const br = Math.sin(t * 6 + this.seed) * (grind ? 0.08 : 0.055) * (1 - fv); T.hL.y += 0.1 + br + 0.14 * pop; T.hR.y += 0.12 - br + 0.14 * pop; T.hL.x -= 0.1 * Math.max(0, sv); T.hR.x -= 0.1; }
    if (air && r.grab) {
      T.pel.set(0.12, 0.58, -0.02); const g = r.grab; T.fL.y = T.fR.y = 0.2;
      if (g === 1) { rot(T.cq, 1.15, face + 0.1, 0); T.hR.set(-0.17, 0.19, -0.03); T.hL.set(-0.1, 1.1, 0.62); }
      else if (g === 2) { rot(T.cq, 0.95, face + 0.75, -0.25); T.hL.set(0.17, 0.2, 0.03); T.hR.set(-0.05, 1.1, -0.62); }
      else if (g === 3) { rot(T.cq, 0.1, face + 0.7, -0.35); rot(T.pq, -0.35, yb, 0); T.pel.set(0.02, 0.62, 0); T.fL.set(0.24, 0.32, 0.25); T.fR.set(0.24, 0.32, -0.25); T.hL.set(0.38, 0.36, 0.1); T.hR.set(-0.35, 1.35, -0.45); rot(T.fqL, 0, yb + 0.22, -0.7); rot(T.fqR, 0, yb - 0.1, -0.7); }
      else { rot(T.cq, 0.95, face - 0.7, -0.2); T.hR.set(0.17, 0.2, -0.05); T.hL.set(-0.2, 1.15, 0.55); }
    }
  }
  _sled(r, t) {
    const T = this.T, air = r.mode === 'air', ph = r.lean * 0.5, co = clamp(r.comp, -0.4, 0.8), k = smooth(0.1, 0.9, r.tuck), br = Math.max(0, -r.in.fwd) * (air ? 0 : 1);
    T.rr = r.lean * 0.22; T.pel.set(-ph * 0.14, 0.43 - co * 0.05, -0.25); rot(T.pq, -0.42 - 0.75 * k, 0, ph * 0.7); rot(T.cq, -0.12 - 0.95 * k + co * 0.4, 0, ph * 0.9); rot(T.hq, 0.12 + 0.12 * k, -ph * 0.5, ph * 0.4);
    // Riendas: las dos manos juntas delante del pecho; al girar tira de la de dentro y al frenar recoge las dos.
    const hz = 0.02 - 0.24 * k - 0.1 * br, hy = 0.7 - 0.08 * k + 0.05 * br, tL = Math.max(0, -r.lean), tR = Math.max(0, r.lean); this.rT = air && r.grab ? 0 : 1;
    T.hL.set(0.115 + 0.07 * tL - ph * 0.12, hy + 0.03 * tL - 0.03 * tR, hz - 0.13 * tL + 0.05 * tR); T.hR.set(-0.115 - 0.07 * tR - ph * 0.12, hy + 0.03 * tR - 0.03 * tL, hz - 0.13 * tR + 0.05 * tL); T.eL.set(0.85, -0.6, -0.25); T.eR.set(-0.85, -0.6, -0.25);
    T.fL.set(0.17 + br * 0.14, lerp(0.38, 0.13, br), 0.6 + 0.06 * k + br * 0.05); T.fR.set(-0.17 - br * 0.14, lerp(0.38, 0.13, br), 0.6 + 0.06 * k + br * 0.05); rot(T.fqL, lerp(-0.75, 0.25, br), 0.12, 0); rot(T.fqR, lerp(-0.75, 0.25, br), -0.12, 0);
    T.kL.set(0.25, 1, 0.3); T.kR.set(-0.25, 1, 0.3);
    if (!air && r.speed < (r.S.pushV || 6) - 1 && r.in.fwd > 0.1) { this.rT = 0; const a = Math.sin(t * 7) * 0.5 + 0.5; T.hL.set(0.42, 0.2 + 0.25 * (1 - a), lerp(0.25, -0.45, a)); T.hR.set(-0.42, 0.2 + 0.25 * (1 - a), lerp(0.25, -0.45, a)); }
    if (air) {
      T.hL.y += 0.03; const g = r.grab;
      if (g === 1) { T.pel.set(0, 0.62, -0.5); rot(T.pq, 1.35, 0, 0); rot(T.cq, 1.4, 0, 0); rot(T.hq, 0.2, 0, 0); T.fL.set(0.12, 0.75, -1.25); T.fR.set(-0.12, 0.75, -1.25); rot(T.fqL, 1.5, 0, 0); rot(T.fqR, 1.5, 0, 0); T.kL.set(0, -1, 0); T.kR.set(0, -1, 0); }
      else if (g === 2) { T.hL.set(0.5, 1.45, 0); T.hR.set(-0.5, 1.45, 0); rot(T.cq, -0.2, 0, 0); }
      else if (g === 3) { T.pel.set(0, 1.1, -0.1); rot(T.pq, 0, 0, 0); rot(T.cq, 0, 0, 0); T.fL.set(0.12, 0.38, 0.05); T.fR.set(-0.12, 0.38, -0.1); rot(T.fqL, 0, 0, 0); rot(T.fqR, 0, 0, 0); T.kL.set(0.1, 0, 1); T.kR.set(-0.1, 0, 1); T.hL.set(0.75, 1.45, 0); T.hR.set(-0.75, 1.45, 0); }
      else if (g === 4) { T.hL.set(0.72, 1.1, 0.1); T.hR.set(-0.72, 1.1, 0.1); T.fL.set(0.6, 0.62, 0.55); T.fR.set(-0.6, 0.62, 0.55); }
    }
  }
  _bike(r, t) {
    const T = this.T, air = r.mode === 'air', co = clamp(r.comp, -0.5, 0.9), sp = r.speed, ped = r.in.fwd > 0.1 && sp < r.S.pushV - 0.5 && !air, a = this.crank, st = this.steer;
    const lvl = ped ? 0 : 1, y0 = 0.34, cl = Math.cos(a), sl = Math.sin(a), fr = [Math.sin(st), Math.cos(st)];
    const px = 0.135, R = 0.17;
    T.fL.set(px, y0 + 0.09 - sl * R, 0.02 + cl * R - 0.03); T.fR.set(-px, y0 + 0.09 + sl * R, 0.02 - cl * R - 0.03); rot(T.fqL, 0.12 + sl * 0.2, 0.06, 0); rot(T.fqR, 0.12 - sl * 0.2, -0.06, 0);
    const k = r.tuck, c = 0.35 + 0.35 * k + r.charge * 0.4 + co * 0.7, ang = air || this.fp ? 0 : r.lean; // la bici se tumba más que quien la lleva
    T.rr = r.lean * 0.92; T.pel.set(ped ? Math.sin(a) * 0.05 : 0, 1.16 - 0.2 * clamp(c, 0, 1.1), -0.26 - 0.12 * c + (ped ? 0.12 : 0)); rot(T.pq, 0.55 + 0.25 * k, 0, 0); rot(T.cq, 0.85 + 0.3 * k + 0.1 * c, -st * 0.3, -ang * 0.3); rot(T.hq, 0.18, -st * 0.8 - ang * 0.25, -ang * 0.45); T.pel.x += ang * 0.07;
    const [hx, hy, hz] = BIKE.bar, bw = 0.31;
    T.hL.set(hx + bw * fr[1], hy + 0.015, hz - bw * fr[0]); T.hR.set(hx - bw * fr[1], hy + 0.015, hz + bw * fr[0]); T.eL.set(0.95, 0.1, -0.45); T.eR.set(-0.95, 0.1, -0.45); T.kL.set(0.3, 0.2, 1); T.kR.set(-0.3, 0.2, 1);
    if (!air && Math.abs(r.lean) > 0.35 && sp > 5) { if (r.lean > 0) { T.fR.set(-0.4, 0.2, 0.3); T.kR.set(-0.9, 0, 1); } else { T.fL.set(0.4, 0.2, 0.3); T.kL.set(0.9, 0, 1); } } // saca el pie en las curvas
    const rest = air || ped ? 0 : 1 - smooth(0.35, 1.1, sp);
    if (rest > 0) { // parado: bici tumbada hacia la derecha y pie en el suelo
      const f = 0.2 * rest; T.rr = lerp(T.rr, f, rest); T.pel.lerp(_f.set(-0.13, 0.95, -0.08), rest); rot(T.pq, lerp(0.55, 0.3, rest), 0, 0); rot(T.cq, lerp(0.85, 0.42, rest), -0.12 * rest, 0); rot(T.hq, 0.1, -0.35 * rest, 0);
      T.fR.lerp(_f.set(-0.37, 0.165, 0.05), rest); rot(T.fqR, 0, -0.3 * rest, -f); T.kR.set(-0.5, 0.1, 1);
    }
    this._gripTricks(r, T, 1.02); void lvl;
  }
  _gripTricks(r, T, y) {
    if (r.mode !== 'air' || !r.grab) return;
    const g = r.grab;
    if (g === 1) { T.hL.set(0.72, y + 0.4, -0.05); T.hR.set(-0.72, y + 0.4, -0.05); rot(T.cq, 0.05, 0, 0); T.pel.y += 0.05; }
    else if (g === 2) { T.pel.set(0, y + 0.18, -0.52); rot(T.pq, 1.35, 0, 0); rot(T.cq, 1.4, 0, 0); T.fL.set(0.14, y + 0.4, -1.28); T.fR.set(-0.14, y + 0.4, -1.28); rot(T.fqL, 1.6, 0, 0); rot(T.fqR, 1.6, 0, 0); T.kL.set(0, -1, 0); T.kR.set(0, -1, 0); }
    else if (g === 3) { T.fL.set(0.62, 0.72, 0.18); T.fR.set(-0.62, 0.72, 0.18); T.kL.set(1, 0.4, 0.5); T.kR.set(-1, 0.4, 0.5); }
    else { T.fL.set(0.16, 0.95, 0.72); T.fR.set(-0.16, 0.95, 0.72); T.pel.set(0, y - 0.1, -0.34); rot(T.cq, 0.3, 0, 0); T.kL.set(0.4, 1, 0.2); T.kR.set(-0.4, 1, 0.2); }
  }
  _moto(r) {
    const T = this.T, co = clamp(r.comp, -0.5, 0.9), st = this.steer, ph = r.lean, air = r.mode === 'air', up = air ? 0.16 : clamp(co, 0, 0.4) * 0.2 + smooth(9, 25, r.speed) * 0.05;
    T.rr = ph * 0.3; T.pel.set(-ph * 0.2, 0.9 + up - co * 0.06, -0.3); rot(T.pq, 0.12, 0, ph * 0.35); rot(T.cq, 0.42 + 0.2 * r.tuck, -st * 0.15, ph * 0.55); rot(T.hq, 0.08, -st * 0.7, ph * 0.3);
    const fc = Math.cos(st), fs = Math.sin(st);
    T.hL.set(0.31 * fc, 1.0, 0.25 - 0.31 * fs); T.hR.set(-0.31 * fc, 1.0, 0.25 + 0.31 * fs); T.eL.set(0.9, -0.1, -0.5); T.eR.set(-0.9, -0.1, -0.5);
    T.fL.set(0.27, 0.38, 0.1); T.fR.set(-0.27, 0.38, 0.1); rot(T.fqL, 0, 0.1, 0); rot(T.fqR, 0, -0.1, 0); T.kL.set(0.35, 0.5, 1); T.kR.set(-0.35, 0.5, 1);
    this._gripTricks(r, T, 1.0);
  }
  _foot(r, t, canopy) {
    const T = this.T, sp = Math.hypot(r.v.x, r.v.z), air = r.mode === 'air', run = smooth(3.4, 5.6, sp), go = smooth(0.15, 1.4, sp);
    if (air) {
      const T0 = r.pred.T, land = 1 - smooth(0.1, 0.5, T0), k = Math.sin(t * 11) * 0.1 * smooth(0.8, 2.5, T0);
      T.pel.set(0, 0.92, 0); rot(T.pq, 0.06, 0, 0); rot(T.cq, 0.12, 0, 0); rot(T.hq, 0.15, 0, 0);
      T.hL.set(0.62, 1.35 + k * 2, 0.1); T.hR.set(-0.62, 1.35 - k * 2, 0.1); T.fL.set(0.14, lerp(0.25, 0.12, land) + k, 0.16); T.fR.set(-0.14, lerp(0.3, 0.12, land) - k, -0.14); rot(T.fqL, 0.2, 0, 0); rot(T.fqR, 0.35, 0, 0);
      if (r.grab) { T.fL.set(0.5, 0.45, 0); T.fR.set(-0.5, 0.45, 0); T.hL.set(0.72, 1.6, 0); T.hR.set(-0.72, 1.6, 0); }
      return;
    }
    const spr = smooth(5.8, 9.5, sp), st = lerp(1.35, 2.7, run) + 0.6 * spr, a = (r.dist / st) * TAU, A = (lerp(0.3, 0.52, run) + 0.1 * spr) * go, H = (lerp(0.1, 0.3, run) + 0.12 * spr) * go;
    const f = (o, s, v, q, k) => { const c = Math.cos(a + o), u = Math.sin(a + o), up = Math.max(0, u); v.set(s * lerp(0.13, 0.08, run), 0.09 + up * H + (c < 0 ? -c * 0.05 * go : 0), c * A * (1 + 0.12 * run) - 0.04 * run); rot(q, (c < -0.2 ? (-c - 0.2) * 0.75 : 0) * go + up * 0.45 * go - (c > 0.7 ? 0.25 * go : 0), s * 0.12, 0); void k; };
    f(0, 1, T.fL, T.fqL); f(PI, -1, T.fR, T.fqR);
    const bob = Math.cos(a * 2) * 0.025 * go, br = Math.sin(t * 1.7 + this.seed) * 0.006;
    const id = this.idl, mira = id * 0.7 * Math.sin(t * 0.43 + this.seed) * smooth(0.1, 0.7, Math.abs(Math.sin(t * 0.19 + this.seed * 2)));
    T.pel.set(Math.sin(t * 0.7 + this.seed) * 0.025 * id, 0.92 - 0.05 * go - 0.02 * spr + bob * (1 + 0.6 * run) - clamp(r.comp, -0.2, 0.7) * 0.35, -0.04 * run); rot(T.pq, 0.05 + 0.13 * run + 0.08 * spr, -Math.cos(a) * 0.14 * go, r.lean * 0.5); rot(T.cq, 0.06 + 0.27 * run + 0.12 * spr + 0.05 * go + br, Math.cos(a) * (0.2 + 0.14 * run) * go + mira * 0.3, r.lean); rot(T.hq, 0.03 - 0.05 * spr, mira, r.lean * 0.4);
    const s1 = -Math.cos(a) * go, y0 = lerp(0.92, 1.12, run) + br, z0 = lerp(0.04, 0.2, run);
    const br2 = (0.3 + 0.07 * spr) * run + 0.2 * (1 - run), up = (0.1 + 0.08 * spr) * run; // el puño sube al adelantarse y pasa junto a la cadera al volver
    T.hL.set(lerp(0.3, 0.22, run) - 0.05 * run * Math.max(0, s1), y0 + s1 * up + Math.abs(s1) * 0.05 * run, z0 + s1 * br2); T.hR.set(-lerp(0.3, 0.22, run) + 0.05 * run * Math.max(0, -s1), y0 - s1 * up + Math.abs(s1) * 0.05 * run, z0 - s1 * br2);
    T.eL.set(0.45, -0.2, -1); T.eR.set(-0.45, -0.2, -1);
    if (canopy) { T.hL.set(0.3, 1.72, 0.05); T.hR.set(-0.3, 1.72, 0.05); T.eL.set(1, -0.4, 0.2); T.eR.set(-1, -0.4, 0.2); }
  }
  _wing(r, t, rocket) {
    const T = this.T, st = clamp(r.lean / (r.S.roll || 1), -1, 1), dive = smooth(1, 0.3, r.cl), pull = smooth(1, 1.8, r.cl), fl = Math.sin(t * 23 + this.seed) * 0.008 * smooth(20, 60, r.speed);
    T.rp = 1.46 - pull * 0.35 + dive * 0.1;
    // Cuerpo "de pie" girado boca abajo: brazos en cruz caída, piernas abiertas
    T.pel.set(0, 0.95, 0); rot(T.pq, -0.05, 0, 0); rot(T.cq, 0.06 - pull * 0.2, 0, -st * 0.12); rot(T.hq, -0.75 + dive * 0.25, 0, st * 0.25);
    const sweep = rocket ? 0.95 : 0.78, ax = lerp(0.66, 0.42, dive), ay = lerp(1.42 - 0.66 * Math.cos(sweep) * 0.62, 0.95, dive);
    T.hL.set(ax + 0.05, ay + fl + st * 0.13, -0.02 + st * 0.1); T.hR.set(-ax - 0.05, ay - fl - st * 0.13, -0.02 - st * 0.1); T.eL.set(0.1, 0.25, -1); T.eR.set(-0.1, 0.25, -1);
    const lg = lerp(0.35, 0.12, dive); T.fL.set(lg, 0.16, -0.05 - pull * 0.1); T.fR.set(-lg, 0.16, -0.05 - pull * 0.1); rot(T.fqL, 1.0, 0.1, 0); rot(T.fqR, 1.0, -0.1, 0); T.kL.set(0.3, 0, 1); T.kR.set(-0.3, 0, 1);
  }
  _para(r, t) {
    const T = this.T, st = clamp(r.lean / (r.S.roll || 1), -1, 1), br = Math.max(0, -r.in.fwd), low = r.agl !== undefined ? 1 - smooth(3, 14, r.agl) : 0, sw = Math.sin(t * 0.9 + this.seed) * 0.03, sp = Math.max(0, r.in.fwd);
    T.pel.set(0, 0.93, -0.03); rot(T.pq, lerp(-0.62, -0.05, low), 0, 0); rot(T.cq, lerp(-0.32, 0.05, low), 0, -st * 0.1); rot(T.hq, 0.12, -st * 0.6, 0);
    T.fL.set(0.12, lerp(0.68, 0.16, low) + sw, lerp(0.62 + 0.1 * sp, 0.12, low)); T.fR.set(-0.12, lerp(0.68, 0.16, low) - sw, lerp(0.62 + 0.1 * sp, -0.02, low)); rot(T.fqL, lerp(-0.75, 0, low), 0, 0); rot(T.fqR, lerp(-0.75, 0, low), 0, 0); T.kL.set(0.1, 1, 0.5); T.kR.set(-0.1, 1, 0.5);
    const pl = Math.max(br, Math.max(0, -st)), pr = Math.max(br, Math.max(0, st));
    T.hL.set(0.3, 1.78 - pl * 0.62, -0.05 + pl * 0.05); T.hR.set(-0.3, 1.78 - pr * 0.62, -0.05 + pr * 0.05); T.eL.set(1, -0.5, 0.1); T.eR.set(-1, -0.5, 0.1);
  }

  // ---------- Resolución
  update(r, dt, t) {
    const T = this.T, P = this.P;
    if (r.mode === 'crash' && r.rag) { this._ragdoll(r.rag); this.first = false; this.mode = 'crash'; this.snow = Math.min(1, this.snow + dt * 0.9); return this; }
    this._base(); this.sty ||= manera(r.ai); this._inercia(r, dt); this._clavada(r, dt);
    const sport = r.sport, fly = r.S.kind === 'fly'; this.idl = damp(this.idl, (r.mode === 'ground' || r.mode === 'foot') && r.speed < 0.6 && Math.abs(r.in.fwd) < 0.1 && Math.abs(r.in.steer) < 0.1 ? 1 : 0, 2.6, dt);
    if (sport === 'bike' || sport === 'moto') {
      this.steer = damp(this.steer, clamp(-r.w * (1 - smooth(6, 30, r.speed) * 0.75) * 0.5 - (r.mode === 'air' ? r.in.steer * 0 : 0), -0.6, 0.6) * -1, 9, dt);
      this.wheel += ((r.mode === 'air' ? r.vT || r.speed : r.speed) * dt) / 0.36;
      if (r.in.fwd > 0.1 && r.speed < (r.S.pushV || 9) - 0.5 && r.mode !== 'air') this.crank += dt * (3 + r.speed * 0.55); else this.crank = damp(this.crank, Math.round(this.crank / PI) * PI, 8, dt);
    }
    if (r.mode === 'foot') this._foot(r, t, r.S.canopy);
    else if (sport === 'speed') { this._ski(r, t); T.hL.set(0.3, 1.62 - Math.max(0, -r.in.fwd) * 0.5, 0.05); T.hR.set(-0.3, 1.62 - Math.max(0, -r.in.fwd) * 0.5, 0.05); T.eL.set(1, -0.4, 0); T.eR.set(-1, -0.4, 0); if (r.mode === 'fly') { T.pel.set(0, 0.86, -0.05); T.fL.set(0.12, 0.2, 0.12); T.fR.set(-0.12, 0.22, 0.02); rot(T.fqL, -0.15, 0, 0); rot(T.fqR, -0.1, 0, 0); rot(T.pq, 0, 0, 0); rot(T.cq, 0.1, 0, 0); } }
    else if (r.mode === 'fly') sport === 'para' ? this._para(r, t) : this._wing(r, t, sport === 'rocket');
    else if (fly) this._foot(r, t, r.S.canopy);
    else this['_' + sport] ? this['_' + sport](r, t) : this._foot(r, t);
    if (sport === 'sled') this.rie = damp(this.rie, this.wave > 0 ? 0 : this.rT, 11, dt);
    r.gesto?.(T, t, rot);
    if (this.wave > 0) { this.wave -= dt; T.hR.set(-0.42 + Math.sin(t * 13) * 0.12, 1.85, 0.05); T.eR.set(-1, -0.2, 0); }

    // Amortiguación hacia el objetivo
    const quick = r.mode === 'foot' ? 26 : r.grab ? 9 : 13, k = this.first ? 1 : 1 - Math.exp(-quick * dt), kr = this.first ? 1 : 1 - Math.exp(-6 * dt);
    for (const n of VK) P[n].lerp(T[n], k);
    for (const n of QK) P[n].slerp(T[n], k);
    P.rp += (T.rp - P.rp) * kr; P.rr += (T.rr - P.rr) * k; P.gy += (T.gy - P.gy) * k;

    // Marco raíz: en el aire gira alrededor del centro de masas
    const R = this.R.copy(r.q), O = _f;
    if (Math.abs(P.rp) > 0.001) R.multiply(_q2.setFromAxisAngle(X, P.rp));
    if (Math.abs(P.rr) > 0.001) R.multiply(_q2.setFromAxisAngle(Zv, P.rr));
    O.set(0, 0.95, 0).applyQuaternion(R).negate();
    if (r.mode === 'air') { _a.set(0, 1, 0).applyQuaternion(r.B); O.addScaledVector(_a, 0.95).add(r.p); }
    else if (r.mode === 'fly') { if (sport === 'para' || sport === 'speed') O.add(r.p).addScaledVector(Yv, 0.95); else O.add(r.p).addScaledVector(Yv, 0.55); }
    else O.copy(r.p);
    if (this.mode !== r.mode && !this.first) { this.off.copy(this.O).sub(O).addScaledVector(r.v, dt); if (this.off.lengthSq() > 9) this.off.set(0, 0, 0); }
    this.off.multiplyScalar(Math.exp(-9 * dt)); O.add(this.off); this.O.copy(O);
    this.mode = r.mode; this.first = false;
    this.snow = Math.max(0, this.snow - dt * 0.05);
    // Lo que cuelga del muelle, en el marco del cuerpo.
    this.sl.copy(this.s).applyQuaternion(_q2.copy(R).invert()); const agarra = sport === 'bike' || sport === 'moto' || sport === 'sled' || r.S.canopy, suelta = r.mode === 'fly' ? 0 : 1;
    this.kh = (agarra ? 0 : r.grab ? 0.3 : 1 - 0.65 * r.tuck) * suelta; this.kb = suelta * (sport === 'sled' ? 0.25 : agarra ? 0.6 : 0.45); this.kc = suelta;
    this._solve(P, R, O);
    return this;
  }
  /** Coloca los pies sobre el relieve fino real bajo cada bota. */
  _solve(P, R, O) {
    const { q, p, joints: j } = this, w = (v, out) => out.copy(v).applyQuaternion(R).add(O), g = (v, out) => out.copy(v).applyQuaternion(R);
    const s = this.s, sl = this.sl, kh = this.kh; q[0].copy(R).multiply(P.pq); w(P.pel, p[0]); p[0].addScaledVector(s, this.kb);
    q[1].copy(P.pq).slerp(P.cq, 0.5).premultiply(R); p[1].copy(OFF.sp).applyQuaternion(q[0]).add(p[0]);
    _q3.set(clamp(-sl.y * 0.55 + sl.z * 0.7, -0.16, 0.16) * this.kc, 0, clamp(-sl.x * 0.6, -0.12, 0.12) * this.kc, 1).normalize(); q[2].copy(R).multiply(_q3).multiply(P.cq); p[2].copy(OFF.ch).applyQuaternion(q[1]).add(p[1]);
    q[3].copy(R).multiply(P.hq); p[3].copy(OFF.he).applyQuaternion(q[2]).add(p[2]);
    const T = V0, E = V1;
    p[4].copy(OFF.shL).applyQuaternion(q[2]).add(p[2]); p[7].copy(OFF.shR).applyQuaternion(q[2]).add(p[2]);
    limb(p[4], w(P.hL, T).addScaledVector(s, kh), L.ua, L.fa, g(P.eL, E), RE.aL, q[4], q[5], p[5], p[6]); q[6].copy(q[5]);
    limb(p[7], w(P.hR, T).addScaledVector(s, kh), L.ua, L.fa, g(P.eR, E), RE.aR, q[7], q[8], p[8], p[9]); q[9].copy(q[8]);
    p[10].copy(OFF.hiL).applyQuaternion(q[0]).add(p[0]); p[13].copy(OFF.hiR).applyQuaternion(q[0]).add(p[0]);
    limb(p[10], w(P.fL, T), L.th, L.sh, g(P.kL, E), RE.lL, q[10], q[11], p[11], p[12]); q[12].copy(R).multiply(P.fqL);
    limb(p[13], w(P.fR, T), L.th, L.sh, g(P.kR, E), RE.lR, q[13], q[14], p[14], p[15]); q[15].copy(R).multiply(P.fqR);
    j[0].copy(p[0]); j[1].copy(p[2]); j[2].copy(p[3]).addScaledVector(_a.set(0, 1, 0).applyQuaternion(q[3]), 0.12);
    j[3].copy(p[4]); j[4].copy(p[5]); j[5].copy(p[6]); j[6].copy(p[7]); j[7].copy(p[8]); j[8].copy(p[9]); j[9].copy(p[10]); j[10].copy(p[11]); j[11].copy(p[12]); j[12].copy(p[13]); j[13].copy(p[14]); j[14].copy(p[15]);
  }
  _ragdoll(rag) {
    const x = rag.x, { q, p } = this, fr = (l, r, up, out) => { _d.copy(up).normalize(); _a.copy(l).sub(r); _a.addScaledVector(_d, -_a.dot(_d)).normalize(); _b.crossVectors(_a, _d); return out.setFromRotationMatrix(_m.makeBasis(_a, _d, _b)); };
    fr(x[9], x[12], _e.copy(x[1]).sub(x[0]), q[0]); p[0].copy(x[9]).add(x[12]).multiplyScalar(0.5).addScaledVector(_e.set(0, 0.05, 0).applyQuaternion(q[0]), 1);
    fr(x[3], x[6], _e.copy(x[3]).add(x[6]).multiplyScalar(0.5).sub(p[0]), q[2]); q[1].copy(q[0]).slerp(q[2], 0.5);
    p[1].copy(OFF.sp).applyQuaternion(q[0]).add(p[0]); p[2].copy(OFF.ch).applyQuaternion(q[1]).add(p[1]); p[3].copy(OFF.he).applyQuaternion(q[2]).add(p[2]);
    fr(x[3], x[6], _e.copy(x[2]).sub(x[1]), q[3]);
    const seg = (a, b, c, R, i, hinge) => {
      _e.copy(x[b]).sub(x[a]).normalize(); _f.copy(x[c]).sub(x[b]).normalize(); V0.crossVectors(_e, _f);
      if (V0.lengthSq() < 0.01) V0.copy(hinge); V0.normalize();
      V1.copy(V0).addScaledVector(_e, -V0.dot(_e)).normalize(); q[i].copy(basis(_e, V1, _q)).multiply(R.u);
      V1.copy(V0).addScaledVector(_f, -V0.dot(_f)).normalize(); q[i + 1].copy(basis(_f, V1, _q)).multiply(R.l);
      p[i].copy(x[a]); p[i + 1].copy(x[b]); p[i + 2].copy(x[c]); q[i + 2].copy(q[i + 1]);
    };
    _q2.copy(q[2]);
    seg(3, 4, 5, RE.aL, 4, V2.set(-0.62, -0.79, 0).applyQuaternion(q[2])); seg(6, 7, 8, RE.aR, 7, V2.set(-0.62, 0.79, 0).applyQuaternion(q[2]));
    seg(9, 10, 11, RE.lL, 10, V2.set(1, 0, 0).applyQuaternion(q[0])); seg(12, 13, 14, RE.lR, 13, V2.set(1, 0, 0).applyQuaternion(q[0]));
    this.O.copy(x[0]); this.R.copy(q[0]);
    // La postura de pie arranca de cero al levantarse.
    this.first = true;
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
const V0 = V(), V1 = V(), V2 = V();
void TAU;
