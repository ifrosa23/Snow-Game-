// Piloto automático: sigue un trazado frenando para las curvas y esquivando árboles. Lo usan los rivales y las pruebas.
import { clamp, wrapPi, smooth, rng } from '../core/util.js';

const H = {};
export class Driver {
  /** track: Track 2D. skill 0..1 ajusta riesgo y limpieza. */
  constructor(track, { lane = 0, skill = 0.7, seed = 1, tricks = 0.4 } = {}) {
    this.track = track; this.lane = lane; this.baseLane = lane; this.skill = skill; this.r = rng(seed * 7919 + 13); this.tricks = tricks;
    this.s = 0; this.hint = -1; this.stuck = 0; this.q = {}; this.a = {}; this.b = {}; this.t = 0; this.dodge = this.hueco = 0; this.wob = this.r() * 6; this.plan = null; this.look = 0;
  }
  reset(s = 0) { this.s = s; this.hint = s || -1; this.stuck = 0; this.dodge = this.hueco = 0; this.lane = this.baseLane; }

  drive(rider, dt) {
    const { track, a, b } = this, I = rider.in, p = rider.p, sp = rider.speed;
    this.t += dt;
    track.nearest(p.x, p.z, this.hint, 14, this.q); this.s = this.hint = this.q.s;
    I.boost = false; I.grab = 0;
    if (rider.mode === 'crash') { I.jump = false; return; }
    if (rider.mode === 'air') { this._air(rider); return; }
    this.plan = null; I.jump = false;
    if (rider.mode === 'grind') { I.steer = 0; I.fwd = 0; return; }
    const look = clamp(6 + sp * 0.74, 7, 40);
    track.at(Math.min(track.length, this.s + look), a);
    const off = clamp(this.lane + (this.line ? this.line(this.s + look) : 0) + this.dodge + this.hueco + Math.sin(this.t * 0.5 + this.wob) * 1.2, -13, 13); // hueco: lo que se abre para no echarse encima de otro
    // Derecha de la marcha = (−dz, dx)
    const tx = a.x - a.dz * off, tz = a.z + a.dx * off, want = Math.atan2(tx - p.x, tz - p.z);
    let err = wrapPi(want - rider.yaw); if (sp > 6 && rider.mode === 'ground') err += wrapPi(rider.yaw - Math.atan2(rider.v.x, rider.v.z)) * 0.5; // derrapando cuenta también hacia dónde se va, no solo hacia dónde se mira
    // Velocidad segura según la curvatura que viene.
    let vmax = 60;
    for (let k = 1; k <= 5; k++) {
      const d = 4 + k * sp * 0.42;
      track.at(this.s + d, a); track.at(this.s + d + 14, b);
      const th = Math.abs(wrapPi(Math.atan2(b.dx, b.dz) - Math.atan2(a.dx, a.dz))) / 14, vc = Math.sqrt((rider.S.aC || 12) * (rider.S.wheels ? 0.84 : 1) * (0.42 + 0.3 * this.skill) / Math.max(th, 1e-3));
      vmax = Math.min(vmax, Math.sqrt(vc * vc + 2 * 3.8 * d));
    }
    if (this._see(rider, sp)) vmax = Math.min(vmax, 15);
    if (Math.abs(this.q.d) > 14) vmax = Math.min(vmax, 17);
    vmax *= 0.82 + 0.26 * this.skill;
    I.steer = clamp(-err * 4.6 + rider.w * 0.26, -1, 1);
    I.fwd = sp > vmax + 1.5 ? -clamp((sp - vmax) * 0.22, 0.25, 1) : Math.abs(err) < 0.35 || sp < 8 ? 1 : 0.25;
    if (rider.mode === 'foot') { I.mx = Math.sin(want); I.mz = Math.cos(want); }
    // Atasco: se recoloca en el trazado.
    this.stuck = sp < 1.4 || (Math.abs(this.q.d) > 24 && sp < 9) || Math.abs(this.q.d) > 60 ? this.stuck + dt : 0;
    if (this.stuck > 1.4) { this.respawn(rider); }
  }
  respawn(rider) {
    this.track.at(Math.min(this.track.length - 5, this.s + 6), this.a);
    rider.place(this.a.x, this.a.z, Math.atan2(this.a.dx, this.a.dz), 7); this.stuck = 0; this.dodge = 0;
  }
  _see(rider, sp) {
    const { p, v, W } = rider;
    if (sp < 4) return false;
    const hs = Math.hypot(v.x, v.z), dx = v.x / hs, dz = v.z / hs;
    this.dodge *= 0.985;
    for (const k of [0.35, 0.75, 1.2]) {
      const x = p.x + dx * sp * k, z = p.z + dz * sp * k, h = W.hit(x, W.h(x, z) + 0.4, z, 1.1, H);
      if (h) { const side = -dz * h.nx + dx * h.nz; this.dodge = clamp(this.dodge + (side >= 0 ? 0.5 : -0.5) * (k < 0.5 ? 2 : 1), -9, 9); return true; }
    }
    return false;
  }
  _air(rider) {
    const I = rider.in, T = rider.pred.T;
    I.fwd = 0; I.steer = 0;
    if (!this.plan) {
      const all = rider.airT + T;
      this.plan = { spin: 0, flip: 0, grab: 0 };
      if (all > 1.1 && this.r() < this.tricks && rider.popped !== null) {
        // Solo lo que da tiempo a cerrar: una moto gira a la mitad que unos esquís, y lo que no cae ni de frente ni de espaldas tiene que dar la vuelta entera.
        const k = this.r(), { spin: vs, flip: vf, two } = rider.S, m = two === false ? 2 : 1, ns = Math.floor(((all - 0.75) * vs) / 4.05 / m) * m || (vs && (m * 3.14) / vs + 0.5 < all ? m : 0), nf = Math.floor(((all - 0.35) * vf) / 7) || (vf && 6.28 / vf + 0.3 < all ? 1 : 0);
        if (k < 0.45 && ns) { this.plan.spin = this.r() < 0.5 ? -1 : 1; this.plan.n = ns; } else if (k >= 0.45 && k < 0.75 && nf) { this.plan.flip = this.r() < 0.6 ? -1 : 1; this.plan.n = nf; } else this.plan.grab = 1 + ((this.r() * 4) | 0);
      }
    }
    const P = this.plan;
    if (P.grab && T > 0.45) I.grab = P.grab;
    if (P.spin && Math.abs(rider.spin) < P.n * Math.PI - 1.5 && T > 0.5) I.steer = P.spin;
    if (P.flip && Math.abs(rider.flip) < Math.min(P.n, 2) * 2 * Math.PI - 2.6 && T > 0.6) I.fwd = P.flip;
    if (rider.popped === false) rider.popped = true;
  }
}

/** Piloto de vuelo: enlaza puntos 3D (aros). */
export class FlyDriver {
  constructor(pts, { skill = 0.7, seed = 1, boost = true } = {}) { this.pts = pts; this.i = 0; this.skill = skill; this.r = rng(seed * 31 + 5); this.boost = boost; this.off = [(this.r() - 0.5) * 7, (this.r() - 0.5) * 5]; this.s = 0; this.hueco = 0; }
  reset() { this.i = 0; }
  drive(rider) {
    const I = rider.in, { p, v } = rider;
    I.grab = 0; I.jump = false; I.boost = false;
    if (rider.mode === 'crash') return;
    let g = this.pts[this.i];
    if (!g) { I.steer = 0; I.fwd = 0; return; }
    const hs = Math.hypot(v.x, v.z) || 1, l = (this.off[0] + this.hueco) / hs, dx = g[0] - v.z * l - p.x, dy = g[1] - p.y, dz = g[2] + v.x * l - p.z, hd = Math.hypot(dx, dz); // cada uno cruza el aro por su lado
    if (hd < Math.max(14, rider.speed * 0.4) || (dx * v.x + dz * v.z < 0 && hd < 90)) { this.i++; this.off = [(this.r() - 0.5) * 7, (this.r() - 0.5) * 5]; }
    const err = wrapPi(Math.atan2(dx, dz) - rider.yaw);
    I.steer = clamp(-err * 2.4, -1, 1);
    const wantA = Math.atan2(dy + this.off[1], hd), cur = Math.atan2(v.y, hs);
    let up = 0;
    // No estrellarse contra la ladera que viene.
    for (const k of [0.6, 1.2, 2]) { const x = p.x + v.x * k, z = p.z + v.z * k, gap = p.y + v.y * k - rider.W.hf.base(x, z); if (gap < 14) up = Math.max(up, smooth(14, 2, gap)); }
    I.fwd = clamp((cur - wantA) * 3.2, -1, 1);
    if (up > 0) I.fwd = Math.min(I.fwd, -up);
    if (rider.S.thrust && this.boost) I.boost = Math.abs(err) < 0.3 && rider.fuel > 0.25 + (1 - this.skill) * 0.4;
    if (rider.mode === 'foot') { I.mx = dx / hd; I.mz = dz / hd; I.jump = rider.speed > 4; }
  }
}
void smooth;
