// Lo que se suelta en una caída: los esquís y los bastones saltan y la moto, la bici o el trineo siguen solos ladera abajo. Al levantarse, cada cosa vuelve a su sitio.
import { Vector3, Quaternion } from '../../vendor/three/three.module.min.js';
import { Suelto, forma } from '../game/suelto.js';
import { roza } from '../game/ragdoll.js';
import { smooth } from '../core/util.js';
import { BIKE } from './gear.js';

const R = Math.random, S = () => R() - 0.5, v = new Vector3(), w = new Vector3(), dv = new Vector3(), dq = new Quaternion(), dos = (x, y, z) => [[x, y, z], [-x, y, z]];
const F = { // c: centro de gravedad, desde el origen con el que se dibuja cada pieza
  ski: { c: [0, 0.01, 0.02], f: (k) => forma([...dos(0.045, -0.062, 0.86).map(k), ...dos(0.045, -0.062, -0.74).map(k), [0, 0.10, 0.14], [0, 0.10, -0.18]], 0.08, 0.06, 0.8, { roza: 2.1, bota: 0.2 }) },
  pole: { c: [0, -0.52, 0], f: (k) => forma([[0, -1.13, 0], [0, 0.07, 0], ...dos(0.045, -1.04, 0), [0, -1.04, 0.045]].map(k), 0.09, 0.6, 0.09, { roza: 2 }) },
  bike: { c: [0, 0.5, 0.05], f: (k) => forma([[0, 0, BIKE.front[2]], [0, 0, BIKE.rear[2]], [0, 0.72, BIKE.front[2]], [0, 0.72, BIKE.rear[2]], ...dos(0.38, 1.04, 0.36), ...dos(0.2, 0.32, 0.02), [0, 0.95, -0.28]].map(k), 0.2, 0.42, 0.7, { roza: 1.3, bota: 0.3 }) },
  moto: { c: [0, 0.4, 0], f: (k) => forma([...dos(0.5, 0.02, 0.95), ...dos(0.24, 0.02, -0.95), ...dos(0.42, 1.0, 0.26), [0, 1.1, 0.5], [0, 0.78, -0.8]].map(k), 0.42, 0.42, 1.05, { roza: 1.35, bota: 0.15 }) },
  sled: { c: [0, 0.14, 0], f: (k) => forma([...dos(0.23, 0.0, 0.52), ...dos(0.23, 0.0, -0.52), ...dos(0.2, 0.3, 0.4), ...dos(0.2, 0.3, -0.45)].map(k), 0.24, 0.16, 0.55, { roza: 0.8, bota: 0.25 }) },
};
for (const k in F) { const c = F[k].c; F[k].f = F[k].f((p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]]); F[k].c = new Vector3(...c); }

/** Pieza i (de la clase k) de s. P y Q llegan con su sitio en el cuerpo y salen con el que le toca: pegada, por los suelos o volviendo. */
export function suelta(s, i, k, P, Q, dt, crash) {
  const E = (s.sue ||= {}), { c, f } = F[k], r = s.r; let e = E[i];
  if (crash) {
    if (!e || e.vu !== undefined) e = E[i] = { en: k === 'ski' ? 0.05 + R() * 0.32 : k === 'pole' ? 0.1 + R() * 0.45 : 0, S: null };
    if (!e.S) {
      if ((e.en -= dt) > 0 || dt < 1e-4) return; const n = r.n, m = Math.min(1, r.v.length() / 9), u = k === 'ski' ? 1.5 + 2.4 * R() : k === 'pole' ? 1 + 2 * R() : 0.4 + 1.4 * R() * m;
      v.copy(r.v).multiplyScalar(k === 'ski' || k === 'pole' ? 0.75 + 0.35 * R() : 1).addScaledVector(n, u); v.x += S() * 2.6; v.z += S() * 2.6; w.set(S(), S() * 1.6, S()).multiplyScalar(k === 'ski' || k === 'pole' ? 9 : 3 + 5 * m); e.S = new Suelto(f, w.clone().copy(c).applyQuaternion(Q).add(P), Q, v, w); if (k !== 'ski' && k !== 'pole') w.set(r.v.z, 0, -r.v.x).normalize(), e.S.w.addScaledVector(w, 1.5 + 2.5 * R() * m);
    }
    const W = r.W, py = W.py; W.py = e.S.p.y; e.S.step(dt, (x, z) => W.h(x, z), roza(r.sf), 0.06 * r.sf.pow); W.py = py; Q.copy(e.S.q); P.copy(c).applyQuaternion(Q).negate().add(e.S.p); return;
  }
  if (!e) return; if (!e.S) { fin(s, i); return; }
  if (e.vu === undefined) { e.vu = 1; e.q = e.S.q.clone(); e.d = v.copy(c).applyQuaternion(e.q).negate().add(e.S.p).sub(P).clone(); const l = Math.hypot(e.d.x, e.d.z); if (l > 40) { fin(s, i); return; } const m = k === 'ski' || k === 'pole' ? 1.5 : 2.4; if (l > m) { e.d.x *= m / l; e.d.z *= m / l; }
    v.set(0, 0, 1).applyQuaternion(r.q); w.set(0, 0, 1).applyQuaternion(e.q); const n = r.n; w.addScaledVector(n, -w.dot(n)); v.addScaledVector(n, -v.dot(n)); e.g = k === 'pole' || w.lengthSq() < 0.04 ? 0 : Math.atan2(dv.crossVectors(v, w).dot(n), v.dot(w)); } // la que quedó lejos llega desde cerca
  if ((e.vu -= dt / 0.55) <= 0) { fin(s, i); return; } const x = 1 - smooth(0, 1, 1 - e.vu), al = l0(r, P); P.x += e.d.x * x; P.z += e.d.z * x; P.y = r.W.h(P.x, P.z) + al + (0.06 - al) * x; if (k === 'pole') { Q.slerp(e.q, x); return; }
  Q.copy(dq.copy(r.q).slerp(Q, smooth(0.5, 1, 1 - x))).premultiply(dq.setFromAxisAngle(r.n, e.g * x)).slerp(e.q, smooth(0.7, 1, e.vu)); // gira sobre la nieve, sin clavarse en ella
}
/** Una pieza ya está en su sitio; con la última se olvida la caída. */
function fin(s, i) { delete s.sue[i]; for (const k in s.sue) if (k) return; s.sue = null; }
const l0 = (r, P) => P.y - r.W.h(P.x, P.z);
