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
const v = new Vector3(), a = new Vector3(), b = new Vector3(), q = new Quaternion(), hit = {}, bajo = { x: 0, y: 0, z: 0 }, UP = new Vector3(0, 1, 0), PUNTAS = [2, 5, 11, 8, 14], DOBLA = [[9, 10, 11, 1], [12, 13, 14, 1], [3, 4, 5, -1], [6, 7, 8, -1]];
/** Lo que agarra la nieve a un cuerpo tumbado: el hielo apenas, la pista algo, y el polvo lo frena y lo hunde. */
export const roza = (sf) => 0.32 * sf.groom + 0.60 * sf.pow + 0.09 * sf.ice + 0.72 * sf.rock * (1 - sf.groom);

export class Ragdoll {
  constructor(rider, joints = null) {
    this.W = rider.W;
    this.x = []; this.o = []; this.center = new Vector3(); this.vel = new Vector3();
    const w = new Vector3(rider.flipV || 0, rider.spinV || 0, 0).applyQuaternion(rider.q), dt = 1 / 120; let src = joints || rider.joints;
    if (src && src[0].distanceToSquared(rider.p) > 6) src = null; // fuera de cámara la pose no se actualiza
    const vel = rider.v.clone(); if (rider.n && vel.dot(rider.n) < 0) vel.addScaledVector(rider.n, -vel.dot(rider.n) * 1.25);
    w.x += (Math.random() - 0.5) * 5; w.y += (Math.random() - 0.5) * 5; w.z += (Math.random() - 0.5) * 5;
    const vu = new Vector3(), cm = src ? src[0] : v.set(0, 0.95, 0).applyQuaternion(rider.q).add(rider.p).clone(), sv = vel.length(); if (sv > 3) vu.crossVectors(rider.n || UP, vel).normalize().multiplyScalar(Math.min(6, sv * 0.24 + (rider.sport === 'foot' ? 1.6 : 0))); // el equipo se clava y el cuerpo sigue: sale volteando hacia delante
    REST.forEach((r, i) => {
      const p = src ? src[i].clone() : new Vector3(...r).applyQuaternion(q.copy(rider.q)).add(rider.p);
      p.y += 0.12;
      a.copy(p).sub(rider.p); v.crossVectors(w, a).add(vel); a.copy(p).sub(cm); a.y -= 0.12; v.add(b.crossVectors(vu, a));
      this.x.push(p); this.o.push(p.clone().addScaledVector(v, -dt));
    });
    this.roce = { ...(rider.roce || { o: null, s: 1 }), nx: 0, nz: 0, d: 0 }; // la valla o el arco en que ya venía apoyado
    this.dt = dt; this.t = 0; this.hitV = 0; this.nt = 0.35 + Math.random() * 0.3; this.golpe = 0; this.sf = { groom: 1, pow: 0, ice: 0, rock: 0, ...rider.sf }; this.nc = 3; this.paso = 0; this.tabla = rider.sport === 'board'; // atada a los dos pies: siempre a la misma distancia
    this._center();
  }
  _center() { this.center.set(0, 0, 0); for (const i of [0, 1, 9, 12]) this.center.addScaledVector(this.x[i], 0.25); }
  /** Otra vuelta: empuja el cuerpo a girar hacia delante, algo torcido, a costa de un poco de velocidad. */
  _voltea(k, nx, ny, nz) {
    const { x, o, center: c, vel } = this, sp = vel.length(); v.set(ny * vel.z - nz * vel.y, nz * vel.x - nx * vel.z, nx * vel.y - ny * vel.x).multiplyScalar(k / sp); v.x += (Math.random() - 0.5) * k * 0.9; v.y += (Math.random() - 0.5) * k * 1.1; v.z += (Math.random() - 0.5) * k * 0.9;
    for (let i = 0; i < x.length; i++) { a.copy(x[i]).sub(c); const ax = v.y * a.z - v.z * a.y - vel.x * 0.09 + nx * k * 0.13, ay = v.z * a.x - v.x * a.z - vel.y * 0.09 + ny * k * 0.13, az = v.x * a.y - v.y * a.x - vel.z * 0.09 + nz * k * 0.13; o[i].x -= ax * this.dt; o[i].y -= ay * this.dt; o[i].z -= az * this.dt; }
  }
  /** Lonas y arcos: el cuerpo entero se queda del lado por el que llegó y cada parte se hunde lo que dan de sí. */
  _valla(dt) {
    const { x, o, center: c, vel, roce: m } = this; bajo.x = c.x; bajo.y = c.y - 0.55; bajo.z = c.z; if (!this.W.blando(bajo, vel, 0.8, dt, m)) return;
    const t = m.o, nx = m.nx, nz = m.nz, T2 = dt * dt;
    for (let i = 0; i < x.length; i++) {
      const p = x[i], q2 = o[i], e = t.R ? Math.hypot(p.x - t.x, p.z - t.z) - t.R : (p.x - t.x) * nx + (p.z - t.z) * nz, pen = RAD[i] - e; if (pen <= 0) continue;
      const vn = (p.x - q2.x) * nx + (p.z - q2.z) * nz, dura = pen - 0.32; let k = Math.max(0, Math.min(pen, 0.32) * 420 * T2 - vn * 9 * dt); this.hitV = Math.max(this.hitV, (-vn / dt) * 0.5);
      if (dura > 0) { const j = Math.min(dura, 0.6); p.x += nx * j; p.z += nz * j; q2.x += nx * j; q2.z += nz * j; k = Math.max(k, -vn); }
      q2.x -= nx * k; q2.z -= nz * k;
    }
    this._center();
  }
  step(dt) {
    if (dt < 1e-3) return; // un fotograma casi nulo dispararía las correcciones
    const { x, o, W } = this, k = Math.pow(0.997, dt * 120), s = dt / this.dt;
    this.t += dt;
    const c0 = v.copy(this.center); if (this.paso++ % 8 === 0) W.surf?.(c0.x, c0.z, this.sf);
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
      if (this.tabla) { const A = x[11], B = x[14], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6, e = ((d - 0.51) / d) * 0.5; A.x += dx * e; A.y += dy * e; A.z += dz * e; B.x -= dx * e; B.y -= dy * e; B.z -= dz * e; }
      for (const [i, j, m] of MIN) {
        const A = x[i], B = x[j], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
        if (d < m) { const e = ((d - m) / d) * 0.4; A.x += dx * e; A.y += dy * e; A.z += dz * e; B.x -= dx * e; B.y -= dy * e; B.z -= dz * e; }
      }
    }
    { // rodillas hacia delante y codos hacia atrás, que no doblen al revés
      a.copy(x[9]).sub(x[12]); b.copy(x[1]).sub(x[0]); a.cross(b).normalize(); for (const [i, j, m, s] of DOBLA) { const A = x[i], B = x[j], C = x[m], d = (((A.x + C.x) * 0.5 - B.x) * a.x + ((A.y + C.y) * 0.5 - B.y) * a.y + ((A.z + C.z) * 0.5 - B.z) * a.z) * s + 0.015; if (d <= 0) continue; const k = d * 0.3 * s; B.addScaledVector(a, k); A.addScaledVector(a, -k * 0.5); C.addScaledVector(a, -k * 0.5); }
    }
    // Suelo y troncos
    const c = this.center, e = 0.7, h0 = W.h(c.x, c.z), nx = -(W.h(c.x + e, c.z) - W.h(c.x - e, c.z)) / (2 * e), nz = -(W.h(c.x, c.z + e) - W.h(c.x, c.z - e)) / (2 * e), l = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
    // Cada apoyo carga con su parte del peso y roza en proporción: donde se clava, el resto del cuerpo le pasa por encima y rueda; en llano se para y en lo empinado sigue patinando.
    const { pow, ice } = this.sf, mu = roza(this.sf), cede = 0.075 * pow, peso = mu * G * l * dt * dt * (x.length / Math.max(2, this.nc)), surco = 0.011 * pow * (x.length / Math.max(3, this.nc)); let toca = 0;
    for (let i = 0; i < x.length; i++) {
      const p = x[i], q2 = o[i], h = (i % 3 === 0 || Math.abs(p.y - h0) < 4) ? h0 - nx * (p.x - c.x) - nz * (p.z - c.z) : W.h(p.x, p.z);
      const pen = h + RAD[i] - p.y;
      if (pen > 0) {
        toca++;
        // La corrección mueve también la posición anterior: así sacar a la partícula del suelo no le regala velocidad.
        const e = pen * l, m = Math.min(e > cede ? e - cede * 0.7 : e * 0.3, 0.5), vx = p.x - q2.x, vy = p.y - q2.y, vz = p.z - q2.z, vn = (vx * nx + vy + vz * nz) * l;
        p.x += nx * l * m; p.y += l * m; p.z += nz * l * m; q2.x += nx * l * m; q2.y += l * m; q2.z += nz * l * m;
        this.hitV = Math.max(this.hitV, -vn / dt);
        const tx = vx - nx * l * vn, ty = vy - l * vn, tz = vz - nz * l * vn, vt = Math.sqrt(tx * tx + ty * ty + tz * tz), f = vt > 1e-7 ? Math.min(1, (peso + mu * 0.7 * Math.max(0, -vn) + surco * vt * vt) / vt) : 0;
        q2.x += tx * f; q2.y += ty * f; q2.z += tz * f;
        if (vn < 0) { const b = vn * (1.26 - 0.26 * pow + 0.08 * ice); q2.x += nx * l * b; q2.y += l * b; q2.z += nz * l * b; } // rebote pequeño; en polvo, ninguno
      }
    }
    if (this.tabla) for (const [i, j] of [[11, 14], [14, 11]]) { const A = x[i], B = x[j], X = A.x * 2 - B.x, Y = A.y * 2 - B.y, Z = A.z * 2 - B.z, pen = Math.min(0.4, h0 - nx * (X - c.x) - nz * (Z - c.z) - Y); if (pen > 0) { A.y += pen * 0.6; o[i].y += pen * 0.6; B.y -= pen * 0.2; o[j].y -= pen * 0.2; } } // la punta se apoya y levanta el pie
    this.nc += (toca - this.nc) * 0.25;
    this._center();
    const t = W.hit(c.x, c.y, c.z, 0.25, hit);
    if (t) {
      const m = Math.min(t.d, 0.6), X = t.nx * m, Z = t.nz * m;
      for (let i = 0; i < x.length; i++) { const p = x[i], q2 = o[i], vn = (p.x - q2.x) * t.nx + (p.z - q2.z) * t.nz; p.x += X; p.z += Z; q2.x += X; q2.z += Z; if (vn < 0) { q2.x += t.nx * vn * 1.35; q2.z += t.nz * vn * 1.35; this.hitV = Math.max(this.hitV, -vn / dt); } }
      this._center();
    }
    { const j = PUNTAS[this.paso % 5], p = x[j], q2 = o[j], g = W.hit(p.x, p.y, p.z, RAD[j], hit); if (g) { const m = Math.min(g.d, 0.3), vn = Math.min(0, (p.x - q2.x) * g.nx + (p.z - q2.z) * g.nz); p.x += g.nx * m; p.z += g.nz * m; q2.x += g.nx * (m + vn * 1.2); q2.z += g.nz * (m + vn * 1.2); } } // cabeza, manos y pies tampoco atraviesan troncos ni paredes
    if (W.vallas.length) this._valla(dt);
    this.vel.copy(this.center).sub(c0).multiplyScalar(1 / dt);
    if (this.vel.length() > 45) this.vel.setLength(45);
    this.golpe = Math.max(this.golpe, this.hitV); // golpe más fuerte desde la última vez que lo miraron los efectos
    if (toca && this.t > this.nt) { const sp = this.vel.length(); this.nt = this.t + 0.34 + Math.random() * 0.4 + this.t * 0.16; if (sp > 5.5 && Math.random() > ice * 0.7) this._voltea(Math.min(7.5, 1.2 + sp * 0.32) * (0.75 + Math.random() * 0.5) * (0.85 + 0.25 * pow) * Math.max(0.3, Math.min(1, 1.3 - this.t * 0.38)), nx * l, l, nz * l); } // se engancha un brazo o un esquí
  }
}
