// Vida en la montaña: gente bajando por las pistas, público en las metas y cencerros escondidos.
import { P } from '../motor/polvo.js';
import { Matrix4, Quaternion, Vector3 } from '../motor/mates.js';
import { Track, rng, clamp, damp } from '../core/util.js';
import { Driver } from './driver.js';
import { randomOutfit } from '../rider/outfits.js';
import { TINT } from '../world/course.js';
import { tinte } from '../world/props.js';
import { GESTOS } from '../world/gente.js';

const AMARILLO = tinte(TINT.amarillo), q = {}, R = Math.random, m4 = new Matrix4(), q4 = new Quaternion(), v = new Vector3(), s = new Vector3(1, 1, 1), Y = new Vector3(0, 1, 0);

export class Ambient {
  constructor(G) {
    this.G = G; this.list = []; this.crowd = []; this.folk = []; this.on = true; const w = G.hf.world;
    this.lines = w.pistes.map((p) => ({ t: new Track(p.pts), w: p.w, id: p.id })); for (const k of ['circo', 'sendero']) this.lines.push({ t: new Track(w.routes[k]), w: 24, id: k });
    this.lines.forEach((l) => { const a = l.t.at(l.t.length / 2, {}); l.x = a.x; l.z = a.z; }); this._bells();
  }
  _sport() { const r = R(); return r < 0.52 ? 'ski' : r < 0.84 ? 'board' : r < 0.93 ? 'sled' : 'bike'; }
  /** Mantiene n paseantes cerca de la cámara, siempre aparecidos fuera de la vista. */
  fill(n) { while (this.list.length > n) this.G.removeBot(this.list.pop()); while (this.list.length < n) { const b = this.G.spawnBot('', randomOutfit(R, 0.1), this._sport()); if (!b) break; b.amb = true; b.skill = 0.25 + R() * 0.55; this.list.push(b); this._put(b, true); } }
  clear() { this.fill(0); }
  /** Aparta a quien esté encima de donde va a aparecer el jugador. */
  sweep(x, z) { for (const b of this.list) if (Math.hypot(b.r.p.x - x, b.r.p.z - z) < 40) this._put(b, true); }
  _put(b, first = false) {
    const c = this.G.player.r.p, L = this.lines.map((l) => { l.t.nearest(c.x, c.z, -1, 0, q); return [Math.abs(q.d), l, q.s]; }).sort((a, z) => a[0] - z[0]).slice(0, 3), [, l, s0] = L[(R() * R() * L.length) | 0];
    let k = 0, S = 0; do { S = clamp(s0 + (R() - (first ? 0.5 : 0.62)) * 900, 4, l.t.length - 60); l.t.at(S, q); } while (Math.hypot(q.x - c.x, q.z - c.z) < (first ? 45 : 110) && ++k < 8);
    b.r.mode = 'ground'; b.r.rag = null; this.G.forceSport(b.r, this._sport());
    const o = (R() - 0.5) * l.w * 0.5; b.r.place(q.x - q.dz * o, q.z + q.dx * o, Math.atan2(q.dx, q.dz), 5 + R() * 6); b.drv = new Driver(l.t, { lane: o, skill: b.skill, seed: (R() * 1e4) | 0, tricks: 0.35 }); b.drv.reset(S); b.line = l; b.far = 0; b.rest = R() < 0.12 ? 6 + R() * 10 : 0;
  }
  drive(b, dt) {
    const c = this.G.player.r.p, d = Math.hypot(b.r.p.x - c.x, b.r.p.z - c.z); b.d = d;
    if (b.drv.s > b.line.t.length - 25 || d > 1100) { b.far += dt; if (b.far > 0.5 && (d > 120 || b.far > 14)) { this._put(b); return; } b.r.in.fwd = -1; b.r.in.steer = 0; return; }
    if (b.rest > 0) { b.rest -= dt; b.r.in.fwd = -1; b.r.in.steer = b.r.speed > 1 ? 0.4 : 0; return; }
    // Rodea al jugador con holgura en vez de rozarlo.
    if (d < 70) { const e = b.r, x = c.x - e.p.x, z = c.z - e.p.z, sy = Math.sin(e.yaw), cy = Math.cos(e.yaw), side = z * sy - x * cy; if (x * sy + z * cy > -3 && Math.abs(side) < 7) b.drv.dodge = clamp(b.drv.dodge + (side >= 0 ? -16 : 16) * dt, -9, 9); }
    b.drv.drive(b.r, dt); if (b.r.speed > 9 + b.skill * 14) b.r.in.fwd = Math.min(b.r.in.fwd, 0);
  }
  /** Público a ambos lados del trazado alrededor de s. */
  cheer(track, S, half, n, one = false) {
    const G = this.G; n = Math.round(n * (G.quality.q?.crowd ?? 1));
    for (let i = 0; i < n; i++) {
      const sd = one ? 1 : i & 1 ? 1 : -1, sp = one ? (i - n / 2) * 1.5 : -((i >> 1) + R() * 0.5) * 1.9 - 1, b = G.spawnBot('', randomOutfit(R, 0.35), 'foot'); if (!b) return; track.at(clamp(S + sp, 0.1, track.length - 0.1), q);
      const o = (half + R() * 1.6) * sd, x = q.x - q.dz * o, z = q.z + q.dx * o; b.static = true; b.r.place(x, z, Math.atan2(-(x - q.x) || q.dz, -(z - q.z) || -q.dx) + (R() - 0.5) * 0.5, 0); b.r.gesto = GESTOS.anima; b.r.semilla = R() * 10; this.crowd.push(b);
    }
  }
  /** Vecinos y visitantes en la plaza de Valdenieve. */
  _plaza(on) {
    if (!on) { for (const b of this.folk) this.G.removeBot(b); this.folk = []; return; } const G = this.G, n = Math.round(11 * (G.quality.q?.crowd ?? 1)), T = [-112, 2104];
    // Clientes de los puestos (miran hacia fuera), corrillo junto al árbol y gente en la fuente.
    const P = [[3.35, 8.3, 1], [4.05, 8.6, 1], [4.9, 8.4, 1], [2.45, 6.2, 0], [2.68, 6.9, 0], [5.55, 8.5, 1], [0.5, 6.4, 0], [0.75, 6.9, 0], [3.5, 8.1, 1], [1.6, 9.4, 0], [4.2, 8.4, 1]];
    P.slice(0, n).forEach(([a, r, out], i) => { const b = G.spawnBot('', randomOutfit(R, 0.12), 'foot'); if (!b) return; const x = T[0] + Math.cos(a) * r, z = T[1] + Math.sin(a) * r; b.static = true; b.r.place(x, z, Math.atan2(Math.cos(a), Math.sin(a)) + (out ? 0 : i & 1 ? 1.7 : -1.5) + (R() - 0.5) * 0.4, 0); this.folk.push(b); });
    for (const b of this.folk) { let d = 5; for (const e of this.folk) { const l = b === e ? 9 : b.r.p.distanceToSquared(e.r.p); if (l < d) { d = l; b.par = e.r.p; } } b.r.charla = !!b.par; } // quien tiene a alguien al lado, charla
  }
  clearCrowd() { for (const b of this.crowd) this.G.removeBot(b); this.crowd = []; }

  // ----- Cencerros
  _bells() {
    const { hf, save } = this.G, r = rng(77), P = []; for (const [k, l] of [...this.lines.map((x) => [x.id, x]), ...Object.entries(hf.world.routes).filter(([k]) => k !== 'circo' && k !== 'sendero').map(([k, p]) => [k, { t: new Track(p), w: 26 }])]) for (let i = 0; i < (l.t.length > 2000 ? 2 : 1); i++) { l.t.at(l.t.length * (0.2 + 0.6 * r()), q); const o = (l.w * 0.5 + 5 + r() * 12) * (r() < 0.5 ? 1 : -1), x = q.x - q.dz * o, z = q.z + q.dx * o; if (Math.max(Math.abs(x), Math.abs(z)) < 3900) P.push({ id: `${k}${i}`, x, z }); }
    this.bells = P; P.forEach((b, i) => { b.i = i; b.y = hf.at(b.x, b.z) + 1.1; b.on = !save.d.bells.includes(b.id); });
  }
  /** Vuelve a esconder los cencerros al borrar la partida. */
  reset() { for (const b of this.bells) { b.on = !this.G.save.d.bells.includes(b.id); } }
  update(dt, t) {
    const G = this.G, p = G.player.r.p, dp = Math.hypot(p.x + 112, p.z - 2104), free = G.state === 'free' || G.state === 'photo' || G.state === 'pause'; if (!this.folk.length && dp < 110 && free && !G.run) this._plaza(true); else if (this.folk.length && (dp > 160 || G.run)) this._plaza(false);
    for (const b of this.folk) { const c = Math.hypot(b.r.p.x - p.x, b.r.p.z - p.z) < 7; b.slot.av.wave = c ? 1 : 0; b.r.ojo = c && b.slot.av.sc < 4 ? p : b.par; } // saludan y vuelven a lo suyo
    for (const b of this.crowd) { const d = Math.hypot(b.r.p.x - p.x, b.r.p.z - p.z); b.r.animo = damp(b.r.animo || 0, d < 60 ? 1 : 0, 2.5, dt); }
    if (dt > 0 && dp < 420) for (const h of G.props.humos) { if ((h.t = (h.t ?? h[3] * 0.4) - dt) > 0) continue; h.t = 0.42 + Math.random() * 0.3; const L = G.light; G.parts.emit(P.HUMO, h[0], h[1], h[2], L.windX * 0.10 + (Math.random() - 0.5) * 0.3, 0.9 + Math.random() * 0.5, L.windZ * 0.10 + (Math.random() - 0.5) * 0.3, 0.34 + Math.random() * 0.16, 5 + Math.random() * 2.5, 1.5); } // las chimeneas
    for (const b of this.bells) {
      if (b.on && Math.hypot(b.x - p.x, b.z - p.z) < 3 && Math.abs(p.y + 0.8 - b.y) < 3.2 && G.state !== 'map') { b.on = false; G.gotBell(b); }
    }
  }
  /** Los cencerros que quedan por encontrar, girando. */
  copias(c, suelo, t) { const K = this.G.props.cosas; for (const b of this.bells) if (b.on && Math.hypot(b.x - c.x, b.z - c.z) < 700 && suelo.ve(b.x - 1, b.y - 1, b.z - 1, b.x + 1, b.y + 2, b.z + 1)) K.copia('cencerro', m4.compose(v.set(b.x, b.y + Math.sin(t * 2 + b.i) * 0.12, b.z), q4.setFromAxisAngle(Y, t * 1.6 + b.i), s.setScalar(2.1)), AMARILLO, AMARILLO); }
}
