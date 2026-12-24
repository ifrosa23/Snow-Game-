// Cosas sueltas que caen, resbalan ladera abajo y se quedan tumbadas: esquís, bastones, vehículos sin nadie encima y los trozos de lo que se rompe.
import { Vector3, Quaternion } from '../../vendor/three/three.module.min.js';

const G0 = 9.81, r = new Vector3(), n = new Vector3(), t = new Vector3(), rn = new Vector3(), a = new Vector3(), dv = new Vector3(), dq = new Quaternion(), qi = new Quaternion();
/** Giro que provoca un par b, en el marco del mundo: la inercia inversa va por ejes del cuerpo. */
const gira = (S, b, out) => out.copy(b).applyQuaternion(qi).multiply(S.f.ii).applyQuaternion(S.q);

/** Forma de una cosa: los puntos con los que toca el suelo y lo que le cuesta girar en cada eje (medio tamaño x, y, z). */
export const forma = (pts, hx, hy, hz, { roza = 1, bota = 0.12 } = {}) => ({ pts: pts.map((p) => new Vector3(...p)), ii: new Vector3(3 / (hy * hy + hz * hz), 3 / (hx * hx + hz * hz), 3 / (hx * hx + hy * hy)), roza, bota, R: Math.max(...pts.map((p) => Math.hypot(...p))) });
/** Puntos de contacto de una caja, con su centro en c. */
export const caja = (hx, hy, hz, c = [0, 0, 0]) => { const L = []; for (const x of [-hx, hx]) for (const y of [-hy, hy]) for (const z of [-hz, hz]) L.push([c[0] + x, c[1] + y, c[2] + z]); return L; };

/** Cuerpo rígido de masa uno que choca con la ladera en unos pocos puntos. h(x, z): altura del suelo. */
export class Suelto {
  constructor(f, p, q, v, w) { this.f = f; this.p = new Vector3().copy(p); this.q = new Quaternion().copy(q); this.v = new Vector3().copy(v); this.w = new Vector3().copy(w); this.t = 0; this.quieto = 0; this.golpe = 0; this.toca = 0; this.nx = 0; this.ny = 1; this.nz = 0; }
  /** mu: cuánto roza la nieve (0,1 hielo … 0,8 polvo). blando: metros que cede. */
  step(dt, h, mu = 0.35, blando = 0) {
    this.t += dt; this.golpe = 0; if (this.quieto > 0.5) return; const k = Math.max(1, Math.min(3, Math.ceil(dt * 90))), u = Math.min(dt, 0.05) / k; mu *= this.f.roza;
    for (let i = 0; i < k; i++) {
      const { p, q, v, w, f } = this; v.y -= G0 * u; const h0 = h(p.x, p.z); this.toca = 0;
      if (p.y - f.R < h0 + 0.6) {
        const e = Math.max(0.25, f.R * 0.7), gx = (h(p.x + e, p.z) - h(p.x - e, p.z)) / (2 * e), gz = (h(p.x, p.z + e) - h(p.x, p.z - e)) / (2 * e), l = 1 / Math.sqrt(gx * gx + gz * gz + 1); n.set(-gx * l, l, -gz * l); this.nx = n.x; this.ny = l; this.nz = n.z; qi.copy(q).conjugate(); let hondo = 0;
        for (const c of f.pts) {
          r.copy(c).applyQuaternion(q); const pen = (h0 + gx * r.x + gz * r.z - p.y - r.y) * l; if (pen <= 0) continue; this.toca++; if (pen > hondo) hondo = pen;
          t.crossVectors(w, r).add(v); const vn = t.dot(n); rn.crossVectors(r, n); gira(this, rn, a); const kn = 1 / (1 + rn.dot(a)), jn = Math.max(0, -vn * (vn < -1.2 ? 1 + f.bota : 1) + Math.max(0, Math.min(pen - blando - 0.004, 0.1)) * 6) * kn; if (jn <= 0) continue; if (-vn > this.golpe) this.golpe = -vn;
          t.addScaledVector(n, -vn); const vt = t.length(); dv.copy(n).multiplyScalar(jn); if (vt > 1e-4) { t.multiplyScalar(-1 / vt); rn.crossVectors(r, t); gira(this, rn, a); dv.addScaledVector(t, Math.min(mu * jn, vt / (1 + rn.dot(a)))); }
          v.add(dv); rn.crossVectors(r, dv); w.add(gira(this, rn, a));
        }
        if (hondo > blando + 0.004) p.addScaledVector(n, Math.min(0.3, (hondo - blando) * 0.5)); if (this.toca) { const d = Math.exp(-(1.4 + 5 * blando) * u); w.multiplyScalar(d * d); v.multiplyScalar(1 - (1 - d) * 0.12); }
      }
      const wl = w.length(); if (wl > 26) w.multiplyScalar(26 / wl); if (wl > 1e-4) { dq.setFromAxisAngle(a.copy(w).multiplyScalar(1 / wl), Math.min(wl, 26) * u); q.premultiply(dq).normalize(); } p.addScaledVector(v, u);
    }
    this.quieto = this.toca && this.v.lengthSq() < 0.05 && this.w.lengthSq() < 0.3 ? this.quieto + dt : 0;
  }
}
