// Motor de eventos: salida, puertas, clasificación, puntuación, meta y estrellas. Una clase por tipo de evento.
import { Vector3 } from '../../vendor/three/three.module.min.js';
import { Track, rng, clamp, lerp, smooth, wrapPi, damp } from '../core/util.js';
import { Course, Snowmen } from '../world/course.js';
import { SPORTS } from './sports.js';
import { Driver, FlyDriver } from './driver.js';
import { Avalanche } from './avalanche.js';
import { goalMet, RIVALS } from './events.js';
import { randomOutfit, OUTFITS } from '../rider/outfits.js';
import { THERMALS } from './world.js';
import { VP } from '../core/pantalla.js';

const q = {}, q2 = {}, q3 = {};
export const BRUJA = { start: [-2763.5, 636, -Math.PI / 2] };
const ARCH = { ski: 'ESQUÍS', board: 'TABLA', sled: 'TRINEO', bike: 'BICI', moto: 'MOTO', wing: 'TRAJE AÉREO', rocket: 'COHETE', para: 'PARAPENTE', speed: 'SPEED RIDING' };

/** Convierte la descripción de un tramo en geometría: eje, puertas o aros. */
export function buildLeg(L, hf, ev, i) {
  const w = hf.world, o = { sport: L.sport, i, fly: false, gates: [] }, r = rng(ev.id.length * 97 + i * 31 + 5);
  if (L.on) {
    const p = w.pistes.find((x) => x.id === L.on), pts = p ? p.pts : w.routes[L.on]; o.track = new Track(pts); o.w = p ? p.w : 30; o.s0 = L.from; o.s1 = L.to > 0 ? L.to : o.track.length + L.to;
    const n = Math.max(2, Math.round((o.s1 - o.s0 - 90) / (p ? 118 : 150))), A = Math.min(10, o.w * 0.2) * (ev.swing || 0.8), gw = ev.mass ? 19 : ev.swing ? 11.5 : 14;
    for (let k = 0; k < n; k++) { const s = o.s0 + 90 + (k * (o.s1 - o.s0 - 140)) / Math.max(1, n - 1), off = (k & 1 ? 1 : -1) * A * (0.45 + 0.55 * r()); o.track.at(s, q); o.gates.push({ s, off, w: gw, x: q.x - q.dz * off, z: q.z + q.dx * off, yaw: Math.atan2(q.dx, q.dz) }); }
    // Los rivales siguen la línea que une las puertas.
    o.line = (s) => { const g = o.gates; let a = { s: o.s0, off: 0 }; for (const b of g) { if (s < b.s) return lerp(a.off, b.off, smooth(0, 1, (s - a.s) / (b.s - a.s))); a = b; } return a.off * (1 - smooth(a.s, o.s1, s)); };
  } else {
    let P;
    if (L.gorge) { const g = new Track(w.gorge), n = 26; P = []; for (let k = 0; k <= n; k++) { const s = g.length * lerp(L.gorge[0], L.gorge[1], k / n); g.at(s, q); P.push([q.x + (r() - 0.5) * 10, q.z + (r() - 0.5) * 10, 20 + r() * 16]); } } else if (L.base) P = null; else P = L.fly;
    o.fly = true;
    if (P) {
      let y = null; const ys = P.map(([x, z, a]) => hf.base(x, z) + a);
      for (let pass = 0; pass < 3; pass++) for (let k = 1; k < ys.length - 1; k++) ys[k] = Math.max(hf.base(P[k][0], P[k][1]) + P[k][2] * 0.6, (ys[k - 1] + ys[k] * 2 + ys[k + 1]) / 4); void y;
      o.pts = P.map((p, k) => [p[0], ys[k], p[1]]);
    } else o.pts = WALL.map((p) => [...p]);
    o.track = new Track(o.pts.map((p) => [p[0], p[2]])); o.s0 = 0; o.s1 = o.track.length; o.w = 24;
    o.pts.forEach((p, k) => { if (k === 0 && !L.base) return; const a = o.pts[Math.max(0, k - 1)], b = o.pts[Math.min(o.pts.length - 1, k + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); if (k < o.pts.length - 1) o.gates.push({ s: o.track.s[k], ring: true, x: p[0], y: p[1], z: p[2], r: L.sport === 'rocket' ? 14 : 12.5, dir: d.map((v) => v / l) }); });
    o.end = o.pts[o.pts.length - 1];
  }
  o.len = o.s1 - o.s0; return o;
}
/** Aros del Muro de la Bruja, sacados de un vuelo real del simulador: pegado a la pared, por encima del collado y en picado al valle. */
export let WALL = [[-2816, 2108, 636], [-2868, 2076, 650], [-2874, 2022, 714], [-2839, 1980, 787], [-2814, 1936, 875], [-2794, 1890, 969], [-2760, 1834, 1089], [-2707, 1780, 1207], [-2657, 1744, 1326], [-2671, 1725, 1443], [-2690, 1702, 1546], [-2709, 1656, 1645], [-2731, 1599, 1753], [-2753, 1540, 1871], [-2778, 1481, 1995], [-2800, 1276, 2150]];
export const setWall = (w) => { WALL = w; };

class Run {
  constructor(G, ev) {
    this.G = G; this.ev = ev; this.P = G.player; this.r = this.P.r; this.hf = G.hf; this.group = null; this.c = null; this.state = 'intro'; this.t = 0; this.time = 0; this.pen = 0; this.falls = 0; this.missed = 0; this.bots = []; this.res = null; this.score = 0; this.msgs = 0; this.away = 0; this.gi = 0;
  }
  get T() { return this.G.tricks; }
  setup() {
    const { G, ev } = this; G.light.setWeather(ev.weather || 'despejado', true); G.light.setHour(ev.hour ?? 10); G.light.rate = 0; this.c = new Course(this.hf, G.world); this.c.avisa = (s, v, q) => G.onPalo(s, v, q); G.scene.add(this.c.group);
    this.known = G.save.d.best[ev.id] !== undefined || (G.save.d.stars[ev.id] || []).some(Boolean); // la primera vez hay que dar tiempo a leer los objetivos
    this.build(); this.begin(true);
  }
  build() {}
  /** Coloca a todo el mundo en la salida. */
  begin(first = false) {
    const { G, r } = this; this.state = first ? 'intro' : 'count'; this.t = 0; this.time = 0; this.pen = 0; this.falls = 0; this.missed = 0; this.score = 0; this.gi = 0; this.away = this.gnd = 0; this.res = null; this.beep = 4; this.endT = 0;
    G.tricks.reset(); G.tricks.on = true; G.flow = 0.35; G.trails.clear(); G.est.clear(); G.clearRewind(); G.rep.clear(); r.dragK = 1; r.pushK = 1; if (r.mode === 'crash') { r.mode = 'ground'; r.rag = null; }
    this.place(); G.cam.setOrbit(null); G.cam.cut(); G.settle(); G.fan.begin(this);
    if (first) { const y = r.yaw; G.cam.setOrbit({ az: y + 2.5, el: 0.2, dist: 7.5, spin: 0.62, up: 1.1, fov: 50 }, true); }
  }
  place() {}
  restart() { this.begin(false); this.G.ui.toast(null); }
  get hold() { return this.state === 'intro' || this.state === 'count'; }
  sport(id) { const r = this.r; if (r.sport !== id) { r.sport = id; r.S = SPORTS[id]; if (r.S.kind !== 'fly') r.last = id; } }

  update(dt) {
    const { G } = this; this.t += dt;
    if (this.state === 'intro') { if (this.t > (this.known ? 2.7 : 5.5) || G.input.hit('jump') || G.input.hit('use')) { this.state = 'count'; this.t = 0; G.cam.setOrbit(null); G.cam.cut(); G.input.keys.delete('jump'); } } else if (this.state === 'count') {
      const n = 3 - Math.floor(this.t / 0.72); if (n !== this.beep && n > 0) { this.beep = n; G.ui.count(n); G.audio.beep(false); }
      if (this.t > 2.16) { this.state = 'go'; this.t = 0; G.ui.count(0); G.audio.beep(true); this.go(); }
    } else if (this.state === 'go') { this.time += dt; this.tick(dt); } else if (this.state === 'end') { this.endT += dt; this.post(dt); if (this.endT > 1.7 && !this.shown) { this.shown = true; G.showResults(this); } }
    this.c.update(dt, this.nextRing ?? -1, this.G.riders.slots); this.view?.(dt); this.G.fan.update(this, dt);
  }
  go() {}
  tick() {}
  post() {}
  event(type) { if (type === 'crash' && this.state === 'go') this.falls++; }
  finish(res = {}) {
    if (this.state !== 'go') return; const { G, ev } = this; this.state = 'end'; this.endT = 0; this.shown = false; G.tricks.bank(); if (this.r.mode !== 'crash') this.r.invul = 7; // ya ha llegado: nada lo tira antes de ver el resultado
    this.res = { ended: true, time: this.time + this.pen, pos: 1, score: Math.round(this.score || G.tricks.total), falls: this.falls, missed: this.missed, hits: 0, kmh: 0, dist: 999, run: 0, alt: 0, best: G.tricks.best, bestName: G.tricks.bestName, ...res };
    this.res.stars = ev.goals.map((g) => goalMet(g, this.res)); G.onRunEnd(this);
  }
  hud() { return { }; }
  marker() { return null; }
  dispose() { for (const b of this.bots) this.G.removeBot(b); this.bots = []; this.G.riders.number(this.P.slot, 0); this.G.fan.fuera(); this.c?.dispose(); this.G.cam.setOrbit(null); }

  // ----- utilidades
  /** Lejos del trazado un buen rato: de vuelta a él, que estas pruebas no tienen otro final. */
  stray(dt, tr, s, d, lim = 62) {
    const { r, G } = this; if (Math.abs(d) < lim || r.mode === 'crash') { this.away = 0; return; } this.away += dt; if (this.away < 3.2) return;
    this.away = 0; tr.at(clamp(s, 1, tr.length - 2), q3); r.place(q3.x, q3.z, Math.atan2(q3.dx, q3.dz), 9); this.hint = -1; G.cam.cut(); G.clearRewind(); G.settle(); G.ui.toast('Recolocado en el recorrido');
  }
  addBots(n, sport, seed = 1) {
    const { ev, G } = this, r = rng(seed * 131 + 7), names = [...RIVALS].sort(() => r() - 0.5);
    for (let i = 0; i < n; i++) { const boss = ev.boss && i === 0, o = boss ? OUTFITS[ev.boss] : randomOutfit(r, ev.silly ?? 0.14), b = G.spawnBot(boss ? 'El Yeti' : names[i % names.length], o, sport); if (!b) break; b.skill = clamp((ev.skill ?? 0.6) + (r() - 0.55) * 0.3 + (i === 0 ? 0.1 : 0), 0.15, 1.05); b.pace = 1 + (r() - 0.5) * 0.09; b.seed = i * 17 + 3; b.boss = boss; this.bots.push(b); G.riders.number(b.slot, boss ? 1 : 2 + ((i * 7 + seed * 5) % 97)); }
    if (n) G.riders.number(this.P.slot, 23);
  }
  /** Parrilla: filas a partir de s0, con el jugador en el centro de la segunda. */
  grid(tr, s0, list, per = 6, gap = 2.3) {
    list.forEach((a, i) => { const row = Math.floor(i / per), n = Math.min(per, list.length - row * per), c = (i % per) - (n - 1) / 2, s = Math.max(1, s0 - row * 3.1); tr.at(s, q); const l = c * gap + (row & 1 ? gap * 0.5 : 0); a.r.place(q.x - q.dz * l, q.z + q.dx * l, Math.atan2(q.dx, q.dz), 0); a.r.invul = 2.5; });
  }
}

// ---------------------------------------------------------------- Carreras
export class RaceRun extends Run {
  build() {
    const { ev, hf, c, G } = this; this.legs = ev.legs.map((l, i) => buildLeg(l, hf, ev, i)); let b = 0; for (const l of this.legs) { l.base = b; b += l.len; } this.total = b;
    const gates = [], rings = [];
    this.legs.forEach((l, i) => {
      for (const g of l.gates) { if (g.ring) { g.id = rings.length; rings.push(g); } else { g.id = gates.length; gates.push(g); } g.leg = i; }
      const last = i === this.legs.length - 1;
      if (l.fly) { const n = l.pts.length, a = l.pts[n - 2], e = l.end, d = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], L = Math.hypot(...d); l.fin = { id: rings.length, ring: true, x: e[0], y: e[1], z: e[2], r: 17, dir: d.map((v) => v / L), s: l.s1, fin: true, leg: i }; rings.push(l.fin); } else { l.track.at(l.s1, q); c.arch(q.x, q.z, Math.atan2(q.dx, q.dz), Math.min(l.w * 0.8, 26), last ? 'META' : ARCH[this.legs[i + 1].sport], last ? 'black' : 'orange'); if (last) c.boards(l.track, l.s1 - 74, l.s1 + 22, Math.min(l.w * 0.45, 15), ev.id.length); }
    });
    const f = this.legs[0]; if (!f.fly) { f.track.at(f.s0 + 7, q); c.arch(q.x, q.z, Math.atan2(q.dx, q.dz), Math.min(f.w * 0.75, 25), 'SALIDA', 'red'); c.boards(f.track, f.s0 - 12, f.s0 + 34, Math.min(f.w * 0.45, 15), ev.id.length + 3); }
    if (gates.length) c.setGates(gates); if (rings.length) c.setRings(rings);
    this.addBots(ev.bots || 0, f.sport, ev.id.length); this.all = [this.P, ...this.bots];
    const gl = this.legs[this.legs.length - 1]; if (!gl.fly) { gl.track.at(gl.s1 + 6, q); G.crowd(gl.track, gl.s1 - 6, Math.min(gl.w * 0.45, 15) + 1.6, ev.mass ? 14 : 10); }
  }
  place() {
    const f = this.legs[0], { r, ev } = this; this.sport(f.sport); for (const b of this.bots) { b.r.sport = f.sport; b.r.S = SPORTS[f.sport]; if (b.r.S.kind !== 'fly') b.r.last = f.sport; b.r.mode = 'ground'; b.r.rag = null; }
    // El jugador sale en medio del pelotón.
    const list = [...this.bots], at = ev.mass ? Math.floor(list.length * 0.7) : Math.min(list.length, 2 + (list.length >> 2)); list.splice(at, 0, this.P);
    if (f.fly && !ev.legs[0].base) {
      f.track.at(1, q); const yaw = Math.atan2(q.dx, q.dz), y = f.pts[0][1];
      list.forEach((a, i) => { const l = (i - (list.length - 1) / 2) * 4.2, b = Math.abs(i - (list.length - 1) / 2) * 1.6; a.r.place(q.x - q.dz * l - q.dx * (14 + b), q.z + q.dx * l - q.dz * (14 + b), yaw, 24, y + 3); a.r.flyT = 1; a.r.invul = 3; });
    } else if (ev.legs[0].base) { const [x, z, yaw] = BRUJA.start; r.place(x, z, yaw, 0); } else this.grid(f.track, f.s0, list, ev.mass ? 8 : 5, ev.mass ? 2.5 : 2.6);
    for (const a of this.all) { a.leg = 0; a.s = f.s0; a.ps = f.s0; a.done = 0; a.prog = 0; a.rank = 1; a.hint = -1; a.w8 = a === this.P ? 0 : Math.random() * 0.4 * (1.2 - (a.skill || 0.5)); if (a !== this.P) this._drv(a); }
    this.gi = 0; this.gl = this.legs.flatMap((l) => l.gates.concat(l.fin ? [l.fin] : [])); this._paint(true); this.order = this.all.slice();
  }
  _drv(b) { const l = this.legs[b.leg], sk = b.skill; b.drv = l.fly ? new FlyDriver(l.pts.slice(b.leg === 0 ? 1 : 0), { skill: sk, seed: b.seed }) : new Driver(l.track, { lane: ((b.seed * 0.618) % 1 - 0.5) * (this.ev.mass ? 9 : 5), skill: sk, seed: b.seed, tricks: 0.5 }); if (!l.fly) { b.drv.line = l.line; b.drv.reset(b.leg === 0 ? l.s0 : l.s0); } }
  /** Color de las puertas con n superadas; la repetición lo usa para volver a verlas como estaban. */
  _paint(all, n = this.gi) {
    if (all) this.gl.forEach((g, i) => this.c[g.ring ? 'ring' : 'gate'](g.id, i < n && g.res || (g.fin ? 'rojo' : g.ring || g.id & 1 ? 'azul' : 'rojo')));
    const g = this.gl[n]; this.nextRing = -1; if (g) { if (g.ring) { this.nextRing = g.id; if (!g.fin) this.c.ring(g.id, 'amarillo'); } else this.c.gate(g.id, 'amarillo'); }
  }
  /** Avance de un corredor y cambio de tramo. */
  _adv(a) {
    const l = this.legs[a.leg], p = a.r.p; l.track.nearest(p.x, p.z, a.hint, 16, q2); a.ps = a.s; a.s = a.hint = q2.s; a.d = q2.d; a.prog = l.base + clamp(a.s - l.s0, 0, l.len);
    if (a.s >= l.s1 - 0.5) {
      if (a.leg < this.legs.length - 1) {
        a.leg++; const n = this.legs[a.leg]; a.hint = -1; n.track.nearest(p.x, p.z, -1, 0, q2); a.s = a.ps = a.hint = Math.max(n.s0 - 20, q2.s); a.r.canopy = 0;
        a.r.setSport(n.sport); if (a !== this.P) this._drv(a); else this.G.onLeg(n.sport);
      } else { a.done = this.time + (a === this.P ? this.pen : 0); return true; }
    }
    return false;
  }
  /** Sitio alrededor de cada corredor: nadie atraviesa a otro, y quien viene por detrás del jugador se abre para adelantarlo en vez de meterse en la cámara. */
  _sitio(dt) {
    const { bots, P, G } = this, n = bots.length, cam = G.cam, ojo = cam.mode !== 2 && !cam.orbit;
    for (let i = 0; i < n; i++) {
      const b = bots[i], D = b.drv, r = b.r, p = r.p; if (b.done || r.mode === 'crash' || r.mode === 'foot') continue;
      const vuela = r.mode === 'fly', ancho = vuela ? 2.6 : r.S.engine || r.S.wheels ? 1.7 : 1.4, sp = Math.hypot(r.v.x, r.v.z), fx = sp > 2 ? r.v.x / sp : Math.sin(r.yaw), fz = sp > 2 ? r.v.z / sp : Math.cos(r.yaw); let k = 0;
      for (let j = 0; j < n + (ojo ? 2 : 1); j++) { // los demás, el jugador y, detrás de él, la cámara
        if (j === i) continue; const c = j > n, o = j < n ? bots[j].r : P.r, q = c ? cam.pos : o.p, dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz; if (d2 > 900 || Math.abs(q.y - p.y) > (c ? 3.4 : 2.4)) continue;
        if (j > i && j < n) { const R = vuela ? 1.5 : ancho * 0.56; if (d2 < R * R && d2 > 1e-6) { const d = Math.sqrt(d2), e = ((R - d) / d) * 0.5 * Math.min(1, dt * 12); p.x -= dx * e; p.z -= dz * e; o.p.x += dx * e; o.p.z += dz * e; } }
        const al = dx * fx + dz * fz, L = 2.6 + Math.max(0, sp - Math.sqrt(o.v.x * o.v.x + o.v.z * o.v.z)) * 1.6, w = c ? ancho + 0.8 : ancho, la = dz * fx - dx * fz, m = Math.abs(la); if (al < -1.7 || al > L || m >= w) continue;
        const e = (la > 0 || (la === 0 && i & 1) ? 1 : -1) * (1 - m / w); k -= e * (al > 0 ? 1 - (0.6 * al) / L : 1);
        if (c && r.mode === 'ground') { p.x += fz * e * 3.2 * dt; p.z -= fx * e * 3.2 * dt; } // con el esquí no llega a tiempo: se echa a un lado
      }
      D.hueco = clamp(D.hueco * Math.exp(-0.7 * dt) + k * 14 * dt, -7, 7);
    }
  }
  botInput(b, dt) {
    const I = b.r.in;
    if (this.state !== 'go' && this.state !== 'end') return;
    if (b.w8 > 0) { b.w8 -= dt; I.fwd = 0; I.steer = 0; return; }
    if (b.done) { I.fwd = -1; I.steer = Math.sin(b.seed) * 0.3; I.jump = false; I.grab = 0; I.boost = false; return; }
    b.drv.drive(b.r, dt);
    // Goma elástica suave: nadie se escapa del todo ni se queda descolgado.
    const gap = b.prog - this.P.prog, k = clamp(gap / 130, -1, 1), e = b.boss ? 0.45 : 1; b.r.dragK = (1.04 + 0.6 * Math.max(0, k) * e - 0.4 * Math.max(0, -k)) / b.pace; b.r.pushK = (1 + 0.6 * Math.max(0, -k) - 0.25 * Math.max(0, k) * e) * b.pace;
  }
  post(dt) { this._sitio(dt); }
  tick(dt) {
    const { P, G } = this; this._sitio(dt);
    for (const b of this.bots) if (!b.done) { if (this._adv(b) && b.r.S.kind === 'fly') b.r.setSport('ski'); }
    this._gates(); if (this._adv(P)) { this._rank(); this.finish({ time: P.done, pos: P.rank, of: this.all.length }); G.fx.confetti(P.r.p.x, P.r.p.y + 1, P.r.p.z); G.rep.note('meta'); return; }
    this._rank();
    // Perdido: aviso y recolocación.
    const lim = this.legs[P.leg].fly ? 170 : 62; if (Math.abs(P.d) > lim && P.r.mode !== 'crash') { this.away += dt; if (this.away > 3.2) { this.back(); G.ui.toast('Recolocado en el recorrido'); } } else this.away = 0;
    if (this.legs[P.leg].fly && (P.r.S.kind !== 'fly' || P.r.mode === 'foot') && P.r.mode !== 'crash' && P.s > this.legs[P.leg].s0 + 30 && this.time > 4) { this.gnd = (this.gnd || 0) + dt; if (this.gnd > 1.2) { this.gnd = 0; this.back(); } } else this.gnd = 0;
  }
  /** Vuelve a la última puerta superada. */
  back() {
    const P = this.P, l = this.legs[P.leg], g = this.gl[this.gi - 1], r = P.r; this.away = 0; r.rag = null; if (r.mode === 'crash') r.mode = 'ground'; this.sport(l.sport);
    if (l.fly) { const a = g && g.leg === P.leg ? g : { x: l.pts[0][0], y: l.pts[0][1], z: l.pts[0][2], dir: [l.pts[1][0] - l.pts[0][0], 0, l.pts[1][2] - l.pts[0][2]] }; r.place(a.x, a.z, Math.atan2(a.dir[0], a.dir[2]), 26, Math.max(a.y + 4, this.hf.base(a.x, a.z) + 8)); r.flyT = 1.5; } else { const s = g && g.leg === P.leg ? g.s : l.s0; l.track.at(s, q); const off = g && g.leg === P.leg ? g.off : 0; r.place(q.x - q.dz * off, q.z + q.dx * off, Math.atan2(q.dx, q.dz), 9); }
    P.hint = -1; this.G.cam.cut(); this.G.clearRewind(); this.G.settle();
  }
  _gates() {
    const g = this.gl[this.gi], P = this.P, r = this.r; if (!g || g.leg !== P.leg) { if (g && g.leg < P.leg) { this.gi++; this._paint(); this.G.rep.note('puerta', { n: this.gi }); } this.px = r.p.x; this.py = r.p.y; this.pz = r.p.z; return; }
    let hit = null;
    if (g.ring) {
      const a = (r.p.x - g.x) * g.dir[0] + (r.p.y - g.y) * g.dir[1] + (r.p.z - g.z) * g.dir[2], b = (this.px - g.x) * g.dir[0] + (this.py - g.y) * g.dir[1] + (this.pz - g.z) * g.dir[2];
      if (b < 0 && a >= 0) { const u = -b / Math.max(1e-4, a - b), x = lerp(this.px, r.p.x, u) - g.x, y = lerp(this.py, r.p.y, u) + 0.8 - g.y, z = lerp(this.pz, r.p.z, u) - g.z; hit = Math.hypot(x, y, z) < g.r * (g.fin ? 9 : 1) + 1; } else if (P.s > g.s + 45) hit = false;
    } else { this.legs[g.leg].track.nearest(r.p.x, r.p.z, P.hint, 16, q); if (q.s >= g.s) hit = Math.abs(q.d - g.off) < g.w / 2 + 0.9; }
    this.px = r.p.x; this.py = r.p.y; this.pz = r.p.z; if (hit === null) return;
    g.res = !hit ? 'gris' : g.fin ? 'rojo' : 'verde'; if (hit) { if (!g.fin) { if (g.ring) this.c.ring(g.id, 'verde'); else this.c.gate(g.id, 'verde'); } this.G.onGate(true, g); } else { this.missed++; const s = g.ring ? 3 : 2; this.pen += s; if (g.ring) this.c.ring(g.id, 'gris'); else this.c.gate(g.id, 'gris'); this.G.onGate(false, g, s); }
    this.gi++; this._paint(); this.G.rep.note('puerta', { n: this.gi, ok: hit, ring: g.ring });
  }
  _rank() { this.order.sort((a, b) => (a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.prog - a.prog)); this.order.forEach((a, i) => (a.rank = i + 1)); }
  post() {
    for (const b of this.bots) if (!b.done) this._adv(b); this._rank(); const r = this.r;
    if (this.endT > 0.6 && r.mode === 'fly' && !r.S.canopy) r.setSport('para'); // quien llega volando abre la vela: con los resultados delante nadie frena
  }
  hud() {
    const P = this.P, n = this.gl.length, solo = this.all.length < 2; return { kind: 'race', time: this.time + this.pen, pos: solo ? 0 : P.rank, of: this.all.length, gate: Math.min(this.gi, n), gates: n, prog: P.prog / this.total, list: solo ? null : this.order, pen: this.pen, dif: this.G.fan.dif, dots: this.all.length < 12 ? [...(this.G.fan.slot ? [[2, this.G.fan.prog]] : []), ...this.all.map((a) => [a === P, a.prog / this.total])] : null };
  }
  marker() { const g = this.gl[this.gi]; if (g) return { x: g.x, y: g.y ?? this.hf.at(g.x, g.z) + 3.4, z: g.z, ring: g.ring }; const l = this.legs[this.legs.length - 1]; if (l.fly) return null; l.track.at(l.s1, q); return { x: q.x, y: this.hf.at(q.x, q.z) + 6, z: q.z, fin: true }; }
}

// ---------------------------------------------------------------- Trucos
export class ScoreRun extends Run {
  build() {
    const { ev, hf, c } = this, w = hf.world;
    if (ev.on === 'park') { const P = w.park, L = Math.hypot(P.to[0] - P.from[0], P.to[1] - P.from[1]), dx = (P.to[0] - P.from[0]) / L, dz = (P.to[1] - P.from[1]) / L, o = ev.lat || 0, pt = (s) => [P.from[0] + dx * s - dz * o, P.from[1] + dz * s + dx * o]; this.track = new Track(Array.from({ length: 40 }, (_, i) => pt((i / 39) * L))); this.s0 = ev.s0 ?? 6; this.s1 = L * (ev.stop || 0.93); this.loop = true; } else { const p = w.pistes.find((x) => x.id === ev.on); this.track = new Track(p ? p.pts : w.routes[ev.on]); this.s0 = ev.from; this.s1 = ev.to > 0 ? ev.to : this.track.length + ev.to; }
    this.track.at(this.s0 + 5, q); c.arch(q.x, q.z, Math.atan2(q.dx, q.dz), 15, 'SALIDA', 'blue');
    if (!this.loop) { this.track.at(this.s1, q); c.arch(q.x, q.z, Math.atan2(q.dx, q.dz), 20, 'META', 'black'); this.G.crowd(this.track, this.s1 - 6, 12, 10); } else this.G.crowd(this.track, Math.min(this.s1, this.track.length * 0.62), 14, 12);
  }
  place() { this.sport(this.ev.sport); this.track.at(this.s0, q); this.r.place(q.x, q.z, Math.atan2(q.dx, q.dz), 0); this.hint = -1; this.left = this.ev.time; this.laps = 0; }
  go() { const r = this.r, k = 4; r.v.x += Math.sin(r.yaw) * k; r.v.z += Math.cos(r.yaw) * k; }
  tick(dt) {
    const { r, G } = this; this.track.nearest(r.p.x, r.p.z, this.hint, 20, q); this.hint = q.s; this.s = q.s; this.left -= dt;
    const busy = r.mode === 'air' || r.mode === 'grind' || G.tricks.pot > 0;
    if (this.loop && this.left > 0 && (q.s > this.s1 || Math.abs(q.d) > 90)) { this.lap(); return; }
    if ((this.left <= 0 && (!busy || this.left < -6)) || (!this.loop && q.s >= this.s1)) this.finish();
  }
  /** Vuelta arriba al instante: el parque es corto y lo divertido son los saltos. */
  lap() { const { G, r } = this; G.tricks.bank(); G.flash(); this.track.at(this.s0, q); r.rag = null; if (r.mode === 'crash') r.mode = 'ground'; r.place(q.x, q.z, Math.atan2(q.dx, q.dz), 8); this.hint = -1; this.laps++; G.cam.cut(); G.clearRewind(); G.settle(); }
  hud() { return { kind: 'score', left: Math.max(0, this.left), score: this.G.tricks.total, goals: this.ev.goals.map((g) => g.v), prog: this.loop ? null : this.s / this.s1 }; }
  marker() { if (this.loop) return null; this.track.at(this.s1, q); return { x: q.x, y: this.hf.at(q.x, q.z) + 6, z: q.z, fin: true }; }
}

export class AirRun extends Run {
  build() {
    const f = this.hf.world.features[this.ev.mesa], a = f.a; this.f = f; this.dx = Math.sin(a); this.dz = Math.cos(a); this.x0 = f.x - this.dx * 96; this.z0 = f.z - this.dz * 96; this.yaw = a; this.tr = new Track([[this.x0, this.z0], [f.x + this.dx * 120, f.z + this.dz * 120]]);
    this.c.arch(this.x0 + this.dx * 5, this.z0 + this.dz * 5, a, 14, 'SALIDA', 'blue'); this.c.boards(this.tr, 40, 92, 9.5, 5); this.G.crowd(this.tr, 118, 13, 14); this.tries = this.ev.tries; this.bestS = 0; this.log = [];
  }
  begin(f) { this.n = 0; this.bestS = 0; this.bestN = ''; this.log = []; super.begin(f); }
  place() { this.sport(this.ev.sport); this.r.place(this.x0, this.z0, this.yaw, 0); this.fly = false; this.wait = 0; }
  go() { const r = this.r; r.v.x += this.dx * 10.4; r.v.z += this.dz * 10.4; r.pushK = 1.6; }
  event(type, d) {
    super.event(type, d); if (this.state !== 'go') return;
    if (type === 'leave' && d.T > 0.7) this.fly = true;
    if ((type === 'land' && this.fly) || type === 'crash') { this.fly = false; this.wait = 1.5; this.bad = type === 'crash'; }
  }
  tick(dt) {
    const { r, G } = this, u = (r.p.x - this.x0) * this.dx + (r.p.z - this.z0) * this.dz; r.pushK = u < 92 ? 1.7 : 1; r.dragK = u < 92 ? 0.6 : 1;
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this._mark(); } else if (u > 230 || Math.abs((r.p.x - this.x0) * -this.dz + (r.p.z - this.z0) * this.dx) > 45) { this.bad = true; this._mark(); }
    void G;
  }
  _mark() {
    const T = this.T; if (!this.bad) T.bank(); const v = this.bad ? 0 : T.best; this.log.push(v); if (v > this.bestS) { this.bestS = v; this.bestN = T.bestName; } this.n++; T.reset();
    if (this.n >= this.tries) { this.score = this.bestS; T.best = this.bestS; T.bestName = this.bestN; this.finish({ score: this.bestS }); } else { this.G.flash(); this.r.rag = null; if (this.r.mode === 'crash') this.r.mode = 'ground'; this.place(); this.state = 'count'; this.t = 0.72; this.beep = 3; this.G.cam.cut(); this.G.clearRewind(); this.G.settle(); }
  }
  hud() { return { kind: 'air', n: Math.min(this.n + 1, this.tries), tries: this.tries, best: this.bestS, log: this.log, goals: this.ev.goals.map((g) => g.v) }; }
}

// ---------------------------------------------------------------- Vuelo
export class ProxRun extends Run {
  place() { const p = this.G.spots[this.ev.from]; this.sport(this.ev.sport); this.r.place(p.x, p.z, p.yaw, 0); this.left = this.ev.time; this.gnd = 0; }
  go() { const r = this.r; r.v.set(Math.sin(r.yaw) * 13, 0, Math.cos(r.yaw) * 13); r.setSport('ski'); r.mode = 'ground'; r.speed = 14; r.setSport(this.ev.sport); }
  event(type, d) {
    super.event(type, d); if (this.state !== 'go') return;
    if (type === 'crash') { this.T.reset(); this.finish({ ended: false, score: 0, fail: 'Te has estrellado: los puntos solo cuentan si abres el parapente a tiempo.' }); } else if ((type === 'land' && d.fly) || (type === 'sport' && d.auto && this.time > 6)) this.finish();
  }
  tick(dt) {
    const m = this.r.mode; if (this.r.sport !== 'para') this.open = 0; // se ha rebobinado: vuelve a volar sin red
    if (m === 'ground' || m === 'foot') { this.gnd += dt; if (this.gnd > 0.9) { this.begin(false); this.G.ui.toast('Despegue fallido: otra vez desde arriba', 'warn'); return; } } else this.gnd = 0;
    this.left -= dt; if (this.r.mode === 'fly' && this.r.sport === 'wing' && (this.left < 0 || (this.r.agl > 0 && this.r.p.y < 1330))) { if (!this.warn) { this.warn = true; this.G.ui.toast('Abre el parapente para asegurar los puntos', 'warn'); } } if (this.r.sport === 'para' && this.r.mode === 'fly') { this.warn = true; this.open += dt; if (this.open > 2.4) this.finish(); } }
  begin(f) { this.warn = false; this.open = 0; super.begin(f); }
  hud() { return { kind: 'prox', score: this.G.tricks.total + this.G.tricks.pot * this.G.tricks.mult + this.G.tricks.prox, goals: this.ev.goals.map((g) => g.v), prox: this.r.prox, tip: this.warn, safe: this.open > 0 }; }
}
export class LandRun extends Run {
  build() { const [x, z] = this.ev.at; this.c.target(x, z, 24); this.tx = x; this.tz = z; this.G.crowd(new Track([[x - 30, z - 34], [x + 30, z - 34]]), 30, 0.1, 10, true); }
  place() { const p = this.G.spots[this.ev.from]; this.sport('wing'); this.r.place(p.x, p.z, Math.atan2(this.tx - p.x, this.tz - p.z), 12, p.y); this.r.flyT = 1; }
  event(type, d) {
    super.event(type, d); if (this.state !== 'go') return; const e = Math.hypot(this.r.p.x - this.tx, this.r.p.z - this.tz);
    if (type === 'land' || (type === 'sport' && d.auto)) this.finish({ dist: e, ended: true }); else if (type === 'crash') this.finish({ ended: false, dist: 999, fail: 'Aterrizaje forzoso. Frena tirando hacia atrás justo antes de tocar.' });
  }
  tick() { const r = this.r; if (r.sport === 'wing' && r.agl < 130 && !this.warn) { this.warn = true; this.G.ui.toast('¡Abre el parapente ya!', 'warn'); } }
  begin(f) { this.warn = false; super.begin(f); }
  hud() { return { kind: 'land', dist: Math.hypot(this.r.p.x - this.tx, this.r.p.z - this.tz), alt: this.r.p.y - this.hf.world.lake.y, canopy: this.r.sport === 'para' }; }
  marker() { return { x: this.tx, y: this.hf.world.lake.y + 2, z: this.tz, fin: true }; }
}
export class ClimbRun extends Run {
  build() { this.th = THERMALS[this.ev.th]; this.G.thermalsOn = true; }
  place() { const [x, z] = this.ev.from, t = this.th; this.sport('para'); const y = this.hf.at(x, z); this.r.place(x, z, Math.atan2(t.x - x, t.z - z), 9, y + 46); this.r.canopy = 1; this.y0 = this.r.p.y; this.left = this.ev.time; this.top = 0; }
  event(type, d) { super.event(type, d); if (this.state === 'go' && (type === 'land' || type === 'crash')) this.finish({ alt: this.top }); }
  tick(dt) { this.left -= dt; this.top = Math.max(this.top, this.r.p.y - this.y0); if (this.left <= 0 || this.top >= this.ev.goals[2].v + 1) this.finish({ alt: this.top }); }
  hud() { return { kind: 'climb', left: Math.max(0, this.left), alt: this.r.p.y - this.y0, top: this.top, goals: this.ev.goals.map((g) => g.v), vz: this.r.v.y }; }
  marker() { const t = this.th; return { x: t.x, y: Math.max(this.r.p.y, this.hf.at(t.x, t.z) + 40), z: t.z, label: 'Térmica' }; }
  dispose() { this.G.thermalsOn = false; super.dispose(); }
}

// ---------------------------------------------------------------- Especiales
export class AludRun extends Run {
  build() {
    const w = this.hf.world, p = w.pistes.find((x) => x.id === this.ev.on); this.track = new Track(p ? p.pts : w.routes[this.ev.on]); this.s0 = this.ev.from; this.s1 = Math.min(this.track.length - 20, this.s0 + this.ev.len);
    this.av = new Avalanche(this.G.world, this.track, { density: this.G.parts.k, vol: this.G.clouds.vol }); this.G.scene.add(this.av.group); this.track.at(this.s1, q); this.c.arch(q.x, q.z, Math.atan2(q.dx, q.dz), 24, 'A SALVO', 'green'); this.G.crowd(this.track, this.s1 + 6, 14, 8);
  }
  place() { this.sport(this.ev.sport); this.track.at(this.s0, q); this.r.place(q.x, q.z, Math.atan2(q.dx, q.dz), 0); this.hint = -1; this.av.reset(this.s0 - (this.ev.gap || 62)); this.near = this.G.frost = 0; this.s = this.s0; this.d = 0; this.gap = this.ev.gap || 62; this.broke = false; }
  begin(first) { super.begin(first); if (first) this.G.cam.setOrbit({ az: this.r.yaw + 0.3, el: -0.36, dist: 8.5, spin: -0.1, up: 2.9, fov: 58, side: VP.w > 700 ? -0.12 : 0 }, true); }
  go() { const r = this.r; r.v.x += Math.sin(r.yaw) * 7; r.v.z += Math.cos(r.yaw) * 7; this.av.on = true; this.av.v = 11; this.G.audio.boom(0.8); this.G.cam.bump(0.9); this.G.ui.toast('¡CORRE!', 'warn'); }
  view(dt) {
    const go = this.state === 'go'; this.gap = Math.max(0, this.s - this.av.s - this.av.flank(this.d));
    // En la presentación la placa se rompe a la espalda y empieza a hincharse.
    if (this.hold && (this.t > 0.25 || this.state === 'count')) { if (!this.broke) { this.broke = true; this.av.on = true; this.av.v = 6; this.G.audio.boom(1); this.G.cam.bump(0.8); } this.av.update(dt, this.s, 0, true); if (this.state === 'count' || this.t < 2.7) this.av.s += dt * 1.5; }
    if (go || this.state === 'end') this.av.update(dt, this.s, clamp(this.ev.push + this.time * 0.004), this.state === 'end' && this.res && !this.res.ended, this.d); const g = this.av.on ? clamp(1 - this.gap / 110) : 0; this.near = damp(this.near || 0, g, 4, dt); this.G.audio.rumble(this.near * (this.state === 'end' ? Math.max(0, 1 - this.endT * 0.3) : 1)); if (go) { this.G.cam.shake = Math.max(this.G.cam.shake, this.near * this.near * 0.75); this.G.frost = Math.max(0, this.near - 0.72) * 2.2; } else this.G.frost = damp(this.G.frost, 0, 1.5, dt);
  }
  tick(dt) {
    const r = this.r; this.track.nearest(r.p.x, r.p.z, this.hint, 24, q); this.hint = q.s; this.s = q.s; this.d = q.d; this.track.at(this.s, q3);
    if (this.av.hit(r.p)) { r.stab -= 18; this.G.cam.bump(0.5); this.G.fx.burst(r.p.x, r.p.y + 0.6, r.p.z, r.v.x, r.v.z, 0.6); this.G.audio.thud(0.6); r.v.multiplyScalar(0.94); }
    if (this.s >= this.s1) { this.finish({ run: this.s - this.s0 }); this.G.fx.confetti(r.p.x, r.p.y + 1, r.p.z); return; }
    const c = this.s - this.av.s, e = c - this.av.flank(this.d);
    if (c < 1.5 || e < -13) {
      this.G.fx.burst(r.p.x, r.p.y + 1, r.p.z, r.v.x, r.v.z, 2.2, 1, 3); this.G.cam.bump(1.2); this.finish({ ended: false, run: this.s - this.s0, fail: c < 1.5 ? 'El alud te ha alcanzado. Agáchate más y arriesga en las palas.' : 'Te ha tragado un brazo del alud. Quédate por el centro del valle.' }); if (r.mode !== 'crash') r.crash('alud');
    } else if (e < 2 && r.mode !== 'crash') {
      // Roce con un brazo: zarandea y empuja hacia dentro, pero deja escapar.
      const k = 1 - Math.max(0, e) / 2, s = this.d > this.av.cen ? 1 : -1, f = 17 * k * dt; r.v.x += q3.dz * s * f; r.v.z -= q3.dx * s * f; r.stab -= 26 * k * dt; r.v.multiplyScalar(1 - 0.12 * k * dt); this.G.cam.shake = Math.max(this.G.cam.shake, 0.7 * k); if (Math.random() < dt * 9) this.G.fx.burst(r.p.x, r.p.y + 0.5, r.p.z, r.v.x, r.v.z, 0.5);
    }
  }
  hud() { return { kind: 'alud', gap: this.gap, left: this.s1 - this.s, run: this.s - this.s0, prog: (this.s - this.s0) / (this.s1 - this.s0), near: this.near }; }
  marker() { this.track.at(this.s1, q); return { x: q.x, y: this.hf.at(q.x, q.z) + 8, z: q.z, fin: true }; }
  dispose() { this.av.dispose(); this.G.audio.rumble(0); this.G.frost = 0; super.dispose(); }
}
export class SmashRun extends Run {
  build() {
    const w = this.hf.world, p = w.pistes.find((x) => x.id === this.ev.on), r = rng(21); this.track = new Track(p.pts); this.s0 = this.ev.from; this.s1 = this.track.length + this.ev.to; const L = [], put = (s, l) => { this.track.at(s, q); L.push({ x: q.x - q.dz * l, z: q.z + q.dx * l, yaw: Math.atan2(-q.dx, -q.dz) + (r() - 0.5) * 0.7, s: 0.9 + r() * 0.35 }); };
    // Formaciones: hileras en curva para enlazar, bolos y muros que caen en cadena.
    const F = 'LBLMLBLMLBLB', s0 = this.s0 + 75, gap = (this.s1 - s0 - 60) / F.length; let side = 1;
    [...F].forEach((f, i) => {
      const s = s0 + gap * i, c = side * p.w * (0.04 + r() * 0.1); side = -side;
      if (f === 'L') for (let k = 0; k < 6; k++) put(s + k * 9.5, c + Math.sin(k * 0.52) * 2.8 * -side); else if (f === 'B') for (let k = 0, row = 0; row < 3; row++) for (let j = 0; j <= row; j++, k++) put(s + 26 + row * 1.9, c + (j - row / 2) * 2); else for (let k = 0; k < 5; k++) put(s + 26, c + (k - 2) * 2.05);
    });
    this.men = new Snowmen(this.G.world, L, this.G.fx); this.G.scene.add(this.men.group); this.track.at(this.s0 + 6, q); this.c.arch(q.x, q.z, Math.atan2(q.dx, q.dz), 20, 'SALIDA', 'blue'); this.track.at(this.s1, q); this.c.arch(q.x, q.z, Math.atan2(q.dx, q.dz), 24, 'META', 'black'); this.G.crowd(this.track, this.s1 - 5, 14, 12);
  }
  begin(f) { this.hits = 0; this.chain = 0; this.chT = 0; this.men?.reset(); super.begin(f); }
  place() { this.sport('sled'); this.track.at(this.s0, q); this.r.place(q.x, q.z, Math.atan2(q.dx, q.dz), 0); this.hint = -1; this.s = this.s0; }
  go() { const r = this.r; r.v.x += Math.sin(r.yaw) * 6; r.v.z += Math.cos(r.yaw) * 6; }
  tick(dt) {
    const r = this.r; for (const o of this.men.touch(r)) { this.hits++; this.chain = this.chT > 0 ? this.chain + 1 : 1; this.chT = 2.2; r.v.multiplyScalar(0.985); this.G.onSmash(o, this.chain); } this.chT -= dt;
    this.track.nearest(r.p.x, r.p.z, this.hint, 24, q); this.hint = q.s; this.s = q.s; if (q.s >= this.s1) this.finish({ hits: this.hits, score: this.hits * 100 }); else this.stray(dt, this.track, q.s, q.d);
  }
  view(dt) { this.men.update(dt); }
  hud() { return { kind: 'smash', hits: this.hits, of: this.men.list.length, chain: this.chT > 0 ? this.chain : 0, time: this.time, goals: this.ev.goals.map((g) => g.v), prog: (this.s - this.s0) / (this.s1 - this.s0) }; }
  dispose() { this.men.dispose(); super.dispose(); }
}
export class SpeedRun extends Run {
  build() { const w = this.hf.world, p = w.pistes.find((x) => x.id === this.ev.on); this.track = new Track(p.pts); this.s0 = this.ev.from; this.sT = this.ev.trap; for (const [s, t, c] of [[this.s0 + 6, 'SALIDA', 'red'], [this.sT, 'RADAR', 'yellow']]) { this.track.at(s, q); this.c.arch(q.x, q.z, Math.atan2(q.dx, q.dz), 24, t, c); } this.c.boards(this.track, this.sT - 60, this.sT + 20, 15, 9); this.G.crowd(this.track, this.sT - 4, 16.5, 12); }
  place() { this.sport(this.ev.sport); this.track.at(this.s0, q); this.r.place(q.x, q.z, Math.atan2(q.dx, q.dz), 0); this.hint = -1; this.s = this.s0; this.kmh = 0; }
  tick(dt) { const r = this.r; this.track.nearest(r.p.x, r.p.z, this.hint, 24, q); this.hint = q.s; this.s = q.s; this.kmh = Math.max(this.kmh, r.speed * 3.6); if (q.s >= this.sT) this.finish({ kmh: r.speed * 3.6 }); else this.stray(dt, this.track, q.s, q.d); }
  hud() { return { kind: 'speed', kmh: this.r.speed * 3.6, goals: this.ev.goals.map((g) => g.v), left: Math.max(0, this.sT - this.s), prog: (this.s - this.s0) / (this.sT - this.s0) }; }
  marker() { this.track.at(this.sT, q); return { x: q.x, y: this.hf.at(q.x, q.z) + 7, z: q.z, fin: true }; }
}
export const RUNS = { race: RaceRun, score: ScoreRun, bigair: AirRun, prox: ProxRun, land: LandRun, climb: ClimbRun, alud: AludRun, smash: SmashRun, speed: SpeedRun };
void Vector3; void wrapPi;
