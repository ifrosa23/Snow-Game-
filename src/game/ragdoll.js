// Muñeco de trapo con integración de Verlet: partículas unidas por distancias que ruedan ladera abajo.
import { Vector3, Quaternion } from '../../vendor/three/three.module.min.js';
import { G } from './sports.js';

// 0 pelvis, 1 pecho, 2 cabeza, 3-5 brazo izq., 6-8 brazo der., 9-11 pierna izq., 12-14 pierna der. (x + = izquierda)
export const REST = [
  [0, 0.95, 0], [0, 1.32, 0], [0, 1.62, 0.02],
  [0.19, 1.42, 0], [0.42, 1.24, 0], [0.62, 1.05, 0.06], [-0.19, 1.42, 0], [-0.42, 1.24, 0], [-0.62, 1.05, 0.06],
  [0.1, 0.9, 0], [0.13, 0.5, 0.03], [0.15, 0.09, 0], [-0.1, 0.9, 0], [-0.13, 0.5, 0.03], [-0.15, 0.09, 0],
];
const RAD = [0.16, 0.17, 0.14, 0.09, 0.07, 0.06, 0.09, 0.07, 0.06, 0.1, 0.08, 0.08, 0.1, 0.08, 0.08];
const LINKS = [
  [0, 1], [1, 2], [1, 3], [1, 6], [3, 6], [3, 4], [4, 5], [6, 7], [7, 8], [0, 9], [0, 12], [9, 12], [9, 10], [10, 11], [12, 13], [13, 14],
  [3, 9], [6, 12], [3, 12], [6, 9], [2, 3], [2, 6], [0, 2, 0.4],
];
const LEN = LINKS.map(([a, b]) => Math.hypot(...REST[a].map((v, i) => v - REST[b][i])));
// Topes blandos: que rodillas y codos no se plieguen del todo.
const MIN = [[3, 5, 0.2], [6, 8, 0.2], [9, 11, 0.32], [12, 14, 0.32], [5, 8, 0.12], [11, 14, 0.14], [2, 0, 0.5], [1, 10, 0.34], [1, 13, 0.34]];
const v = new Vector3(), a = new Vector3(), q = new Quaternion(), hit = {};

export class Ragdoll {
  constructor(rider, joints = null) {
    this.W = rider.W;
    this.x = []; this.o = []; this.center = new Vector3(); this.vel = new Vector3();
    const w = new Vector3(rider.flipV || 0, rider.spinV || 0, 0).applyQuaternion(rider.q), dt = 1 / 120; let src = joints || rider.joints;
    if (src && src[0].distanceToSquared(rider.p) > 6) src = null; // fuera de cámara la pose no se actualiza
    const vel = rider.v.clone(); if (rider.n && vel.dot(rider.n) < 0) vel.addScaledVector(rider.n, -vel.dot(rider.n) * 1.25);
    w.x += (Math.random() - 0.5) * 5; w.y += (Math.random() - 0.5) * 5; w.z += (Math.random() - 0.5) * 5;
    REST.forEach((r, i) => {
      const p = src ? src[i].clone() : new Vector3(...r).applyQuaternion(q.copy(rider.q)).add(rider.p);
      p.y += 0.12;
      a.copy(p).sub(rider.p); v.crossVectors(w, a).add(vel);
      this.x.push(p); this.o.push(p.clone().addScaledVector(v, -dt));
    });
    this.dt = dt; this.t = 0; this.hitV = 0;
    this._center();
  }
  _center() { this.center.set(0, 0, 0); for (const i of [0, 1, 9, 12]) this.center.addScaledVector(this.x[i], 0.25); }
  step(dt) {
    const { x, o, W } = this, k = Math.pow(0.997, dt * 120), s = dt / this.dt;
    this.t += dt;
    const c0 = v.copy(this.center);
    for (let i = 0; i < x.length; i++) {
      const p = x[i], q2 = o[i], vx = (p.x - q2.x) * k * s, vy = (p.y - q2.y) * k * s, vz = (p.z - q2.z) * k * s;
      q2.copy(p); p.x += vx; p.y += vy - G * dt * dt; p.z += vz;
    }
    this.dt = dt; this.hitV = 0;
    for (let it = 0; it < 5; it++) {
      for (let j = 0; j < LINKS.length; j++) {
        const L = LINKS[j], A = x[L[0]], B = x[L[1]], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6, e = ((d - LEN[j]) / d) * 0.5 * (L[2] || 1);
        A.x += dx * e; A.y += dy * e; A.z += dz * e; B.x -= dx * e; B.y -= dy * e; B.z -= dz * e;
      }
      for (const [i, j, m] of MIN) {
        const A = x[i], B = x[j], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
        if (d < m) { const e = ((d - m) / d) * 0.4; A.x += dx * e; A.y += dy * e; A.z += dz * e; B.x -= dx * e; B.y -= dy * e; B.z -= dz * e; }
      }
    }
    // Suelo y troncos
    const c = this.center, e = 0.7, h0 = W.h(c.x, c.z), nx = -(W.h(c.x + e, c.z) - W.h(c.x - e, c.z)) / (2 * e), nz = -(W.h(c.x, c.z + e) - W.h(c.x, c.z - e)) / (2 * e), l = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
    for (let i = 0; i < x.length; i++) {
      const p = x[i], q2 = o[i], h = (i % 3 === 0 || Math.abs(p.y - h0) < 4) ? h0 - nx * (p.x - c.x) - nz * (p.z - c.z) : W.h(p.x, p.z);
      const pen = h + RAD[i] - p.y;
      if (pen > 0) {
        // La corrección mueve también la posición anterior: así sacar a la partícula del suelo no le regala velocidad.
        const m = Math.min(pen * l, 0.5), vx = p.x - q2.x, vy = p.y - q2.y, vz = p.z - q2.z, vn = (vx * nx + vy + vz * nz) * l;
        p.x += nx * l * m; p.y += l * m; p.z += nz * l * m; q2.x += nx * l * m; q2.y += l * m; q2.z += nz * l * m;
        this.hitV = Math.max(this.hitV, -vn / dt);
        // Rozamiento sobre el plano de la ladera y un rebote pequeño.
        const mu = 1 - Math.pow(0.988, dt * 120);
        q2.x += (vx - nx * l * vn) * mu; q2.y += (vy - l * vn) * mu; q2.z += (vz - nz * l * vn) * mu;
        if (vn < 0) { const b = vn * 1.3; q2.x += nx * l * b; q2.y += l * b; q2.z += nz * l * b; }
      }
    }
    this._center();
    const t = W.hit(c.x, c.y, c.z, 0.25, hit);
    if (t) {
      const m = Math.min(t.d, 0.6), X = t.nx * m, Z = t.nz * m;
      for (let i = 0; i < x.length; i++) { const p = x[i], q2 = o[i], vn = (p.x - q2.x) * t.nx + (p.z - q2.z) * t.nz; p.x += X; p.z += Z; q2.x += X; q2.z += Z; if (vn < 0) { q2.x += t.nx * vn * 1.35; q2.z += t.nz * vn * 1.35; this.hitV = Math.max(this.hitV, -vn / dt); } }
      this._center();
    }
    this.vel.copy(this.center).sub(c0).multiplyScalar(1 / dt);
    if (this.vel.length() > 45) this.vel.setLength(45);
  }
}
