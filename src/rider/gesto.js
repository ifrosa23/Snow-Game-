// Lo que la cara y el pelo hacen solos: parpadeo, mirada, sonrisa, susto, gafas arriba o abajo y el vaivén de una coleta.
import { clamp, damp, smooth } from '../core/util.js';

export class Gesto {
  constructor(sem = Math.random()) { this.sem = sem; this.pa = 0; this.tp = 1 + sem * 3; this.mx = this.my = this.gx = this.gy = 0; this.tm = sem * 2; this.so = this.bo = this.ce = 0; this.gaf = 0; this.risa = 0; this.susto = 0; this.arriba = false; }
  /** r: física; dt: segundos; quieto: parado y a pie. */
  mueve(r, dt, quieto) {
    if ((this.tp -= dt) < 0) { this.tp = Math.random() < 0.18 ? 0.22 : 1.8 + Math.random() * 3.8; this.pp = 0.17; } this.pp = Math.max(0, (this.pp || 0) - dt); const x = this.pp / 0.17; this.pa = x > 0 ? smooth(0, 0.35, x) * smooth(1, 0.62, x) : 0;
    if ((this.tm -= dt) < 0) { this.tm = 0.5 + Math.random() * 2.4; this.mx = Math.random() < 0.35 ? 0 : (Math.random() - 0.5) * 0.5; this.my = (Math.random() - 0.6) * 0.18; } this.gx = damp(this.gx, this.mx, 26, dt); this.gy = damp(this.gy, this.my, 26, dt);
    const v = r.speed || 0, cae = r.mode === 'crash', aire = r.mode === 'air' && r.airT > 0.35; this.risa = Math.max(0, this.risa - dt); this.susto = Math.max(0, this.susto - dt);
    this.so = damp(this.so, cae ? 0 : this.risa > 0 ? 0.95 : 0.16 + 0.16 * Math.sin(this.sem * 40) + (quieto ? 0.10 : 0), 6, dt); this.bo = damp(this.bo, cae ? 0.62 : this.susto > 0 ? 0.55 : aire ? 0.2 : this.risa > 0 ? 0.16 : clamp((v - 10) / 60) * 0.12, cae ? 14 : 7, dt); this.ce = damp(this.ce, cae ? 0.8 : quieto ? 0.05 : clamp((v - 4) / 22) * 0.55, 6, dt);
    this.gaf = damp(this.gaf, this.arriba ? 1 : 0, 7, dt);
  }
  escribe(B, o, persona) { B[o] = this.gx; B[o + 1] = this.gy; B[o + 2] = this.pa; B[o + 3] = this.so; B[o + 4] = this.bo; B[o + 5] = this.ce; B[o + 6] = this.gaf < 0.004 ? 0 : this.gaf; B[o + 7] = persona; }
}

export class Vaiven {
  constructor() { this.x = this.y = this.z = this.vx = this.vy = this.vz = 0; this.p = null; }
  mueve(p, v, dt, t, sem) { // p: cabeza en el mundo; v: velocidad del personaje
    if (dt < 1e-4) return; const P = this.p || (this.p = { x: p.x, y: p.y, z: p.z, ux: v.x, uy: v.y, uz: v.z }), d = Math.min(dt, 0.05), ux = (p.x - P.x) / dt, uy = (p.y - P.y) / dt, uz = (p.z - P.z) / dt, k = 95, c = 7.5; let ax = -(ux - P.ux) / dt, ay = -(uy - P.uy) / dt, az = -(uz - P.uz) / dt; const l = Math.hypot(ax, ay, az), m = l > 45 ? 45 / l : 1; ax *= m; ay *= m; az *= m; P.x = p.x; P.y = p.y; P.z = p.z; P.ux = ux; P.uy = uy; P.uz = uz;
    const s = Math.hypot(ux, uy, uz), dr = Math.min(1.05, s * 0.045), r = s > 2 ? 1 + 0.35 * Math.sin(t * 17 + sem * 9) + 0.2 * Math.sin(t * 29 + sem * 5) : 1, f = s > 0.1 ? (-dr * r * k * 0.16) / s : 0;
    this.vx += (ax * 0.32 + ux * f - k * this.x - c * this.vx) * d; this.vy += (ay * 0.22 + uy * f + (s > 3 ? dr * 2.6 : 0) - k * this.y - c * this.vy) * d; this.vz += (az * 0.32 + uz * f - k * this.z - c * this.vz) * d;
    this.x += this.vx * d; this.y += this.vy * d; this.z += this.vz * d; const q = Math.hypot(this.x, this.y, this.z), mx = 0.24; if (q > mx) { const e = mx / q; this.x *= e; this.y *= e; this.z *= e; }
  }
  escribe(B, o, gorro) { B[o] = this.x; B[o + 1] = this.y; B[o + 2] = this.z; B[o + 3] = gorro; }
}
