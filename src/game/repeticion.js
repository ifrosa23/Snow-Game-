// Repetición: graba el estado de todos los que se ven y lo vuelve a pasar con cámaras de cine. Los cuerpos, el polvo y las huellas se rehacen al vuelo.
import { THREE } from '../gfx/shared.js';
import { clamp, lerp, smooth, damp, wrapPi } from '../core/util.js';
import { SPORTS } from './sports.js';
import { HIDE } from '../world/course.js';
import { VP } from '../core/pantalla.js';

const PASO = 0.05, LIBRE = 90, PRUEBA = 260, LEJOS = 230 * 230;
const MODOS = ['ground', 'air', 'grind', 'fly', 'foot', 'crash'], DEP = Object.keys(SPORTS);
const NUM = ['w', 'yawOff', 'pitch', 'roll', 'cl', 'airT', 'charge', 'fuel', 'spin', 'flip', 'spinV', 'flipV', 'grabT', 'lean', 'skid', 'comp', 'tuck', 'beta', 'accel', 'dist', 'prox', 'phase', 'hop', 'canopy', 'agl', 'vT', 'load', 'pat', 'hondo', 'bache', 'perdida', 'freno', 'remo', 'popped'];
const INS = ['steer', 'fwd', 'mx', 'mz'], NIEVE = ['groom', 'rock', 'ice', 'pow'];
const N0 = 18, N1 = N0 + NUM.length, N2 = N1 + INS.length, N3 = N2 + NIEVE.length;
export const N = N3 + 5; // números por deportista: los cinco últimos son el tiempo hasta caer y cuatro enteros
/** Planos que se pueden elegir a mano; «cine» los va mezclando solo. */
export const PLANOS = [['cine', 'Cine'], ['fija', 'A pie de pista'], ['dron', 'Dron'], ['frente', 'De frente'], ['lado', 'Al lado'], ['casco', 'Casco'], ['libre', 'Libre']];

const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), d = V(), e = V(), q0 = new THREE.Quaternion(), R = Math.random, S = () => R() - 0.5, hit = {};
const QUIETO = { camX: 0, camY: 0, zoom: 0, down: () => false };

/** Guarda en A, desde o, lo que hace falta para volver a dibujar a alguien igual. */
export function guarda(r, A, o) {
  const { p, v, q, B, n } = r; A[o] = p.x; A[o + 1] = p.y; A[o + 2] = p.z; A[o + 3] = v.x; A[o + 4] = v.y; A[o + 5] = v.z; A[o + 6] = q.x; A[o + 7] = q.y; A[o + 8] = q.z; A[o + 9] = q.w; A[o + 10] = B.x; A[o + 11] = B.y; A[o + 12] = B.z; A[o + 13] = B.w; A[o + 14] = n.x; A[o + 15] = n.y; A[o + 16] = n.z; A[o + 17] = r.yaw;
  for (let i = 0; i < NUM.length; i++) A[o + N0 + i] = r[NUM[i]] || 0; for (let i = 0; i < 4; i++) { A[o + N1 + i] = r.in[INS[i]] || 0; A[o + N2 + i] = r.sf[NIEVE[i]] || 0; }
  A[o + N3] = r.pred.T || 0; A[o + N3 + 1] = MODOS.indexOf(r.mode); A[o + N3 + 2] = DEP.indexOf(r.sport); A[o + N3 + 3] = r.grab || 0; A[o + N3 + 4] = (r.sw ? 1 : 0) | (r.boosting ? 2 : 0) | (r.sf.deck ? 4 : 0) | (r.in.jump ? 8 : 0) | (r.in.boost ? 16 : 0);
}
/** Pone a alguien entre dos instantes: k = 0..1, T = segundos que los separan. */
export function pon(r, A, o, B, u, k, T) {
  const mix = (i) => A[o + i] + (B[u + i] - A[o + i]) * k, same = A[o + N3 + 1] === B[u + N3 + 1] && A[o + N3 + 2] === B[u + N3 + 2], K = same ? k : 0; curva(A, o, B, u, k, T, r.p); r.v.set(mix(3), mix(4), mix(5)); r.speed = r.v.length();
  r.q.fromArray(A, o + 6).slerp(q0.fromArray(B, u + 6), k); r.B.fromArray(A, o + 10).slerp(q0.fromArray(B, u + 10), k); r.n.set(mix(14), mix(15), mix(16)).normalize(); r.yaw = A[o + 17] + wrapPi(B[u + 17] - A[o + 17]) * k;
  for (let i = 0; i < NUM.length; i++) r[NUM[i]] = A[o + N0 + i] + (B[u + N0 + i] - A[o + N0 + i]) * K; for (let i = 0; i < 4; i++) { r.in[INS[i]] = mix(N1 + i); r.sf[NIEVE[i]] = mix(N2 + i); }
  r.pred.T = A[o + N3] + (B[u + N3] - A[o + N3]) * K; r.mode = MODOS[A[o + N3 + 1]]; r.sport = DEP[A[o + N3 + 2]]; r.S = SPORTS[r.sport]; r.grab = A[o + N3 + 3]; const f = A[o + N3 + 4]; r.sw = !!(f & 1); r.boosting = !!(f & 2); r.sf.deck = f & 4 ? 1 : 0; r.in.jump = !!(f & 8); r.in.boost = !!(f & 16);
}
/** Posición con curva de Hermite, que usa la velocidad: a cámara lenta no se notan los tramos rectos. */
function curva(A, o, B, u, k, T, out) {
  const k2 = k * k, k3 = k2 * k, m = 2 * k3 - 3 * k2 + 1, g = (k3 - 2 * k2 + k) * T, h = (k3 - k2) * T; let bad = false;
  for (let i = 0; i < 3; i++) if (Math.abs((B[u + i] - A[o + i]) / T - (A[o + 3 + i] + B[u + 3 + i]) / 2) > 5) bad = true;
  const f = (i) => (bad ? A[o + i] + (B[u + i] - A[o + i]) * k : m * A[o + i] + g * A[o + 3 + i] + (1 - m) * B[u + i] + h * B[u + 3 + i]); return out.set(f(0), f(1), f(2));
}
/** Copia de todo lo que cambia en un objeto (números, vectores y lo que cuelga de él); `pega` lo devuelve tal cual estaba. */
const copia = (o, n = 2) => Object.keys(o).map((k) => { const v = o[k]; return [k, v, !v || typeof v !== 'object' ? null : v.isVector3 || v.isQuaternion ? v.clone() : n && (Array.isArray(v) || v.constructor === Object) ? copia(v, n - 1) : null]; });
const pega = (o, L) => { for (const [k, v, c] of L) { o[k] = v; if (c) Array.isArray(c) ? pega(v, c) : v.copy(c); } };
const trapo = (r) => { const x = r.rag.x, A = new Float32Array(45); for (let i = 0; i < 15; i++) x[i].toArray(A, i * 3); return A; };

export class Repeticion {
  constructor(G) { this.G = G; this.t = 0; this.acc = 0; this.F = []; this.M = []; this.on = false; this.quieto = 0; this.plano = 'cine'; this.vel = 1; this.dof = 0; this.shot = null; this.look = V(); this.pos = V(); }

  // ---------------------------------------------------------------- Grabación
  clear() { this.F.length = this.M.length = 0; this.acc = PASO; this.corte = false; }
  /** Lo que venga ahora no se une con lo anterior (reaparición, viaje). */
  cut() { this.corte = this.F.length > 0; this.acc = PASO; }
  /** Rebobinar borra también de la grabación lo que ya no ha pasado. */
  back(t) { while (this.F.length && this.F[this.F.length - 1].t > t) this.F.pop(); const M = this.M, q = []; while (M.length && M[M.length - 1].t > t) { const x = M.pop(); if (x.k === 'muñeco' || x.k === 'puerta') q.unshift({ ...x, t, mudo: true }); } M.push(...q); this.t = t; this.cut(); } // los muñecos caídos y las puertas pasadas siguen como están
  note(k, o) { if (!this.on) this.M.push({ t: this.t, k, o }); }
  rec(dt) {
    const G = this.G, P = G.player.r; this.quieto = P.speed < 0.5 && P.mode !== 'crash' ? this.quieto + dt : 0; if (this.quieto > 2.5 || G.run?.endT > 6) { this.cut(); return; } // los ratos parados y lo que sigue a la meta no se graban
    this.t += dt; this.acc += dt; if (this.acc < PASO) return; this.acc = Math.min(this.acc - PASO, PASO * 0.5);
    const who = [null]; for (const x of G.bots) if (!x.static && x.r.p.distanceToSquared(P.p) < LEJOS) who.push(x);
    const A = new Float32Array(who.length * N); let rag = null; who.forEach((x, i) => { const r = x ? x.r : P; guarda(r, A, i * N); if (r.mode === 'crash' && r.rag) (rag ||= []).push([i, trapo(r)]); });
    const L = G.run?.av, F = this.F, U0 = F[F.length - 1]?.A; if (U0 && Math.hypot(A[0] - U0[0], A[1] - U0[1], A[2] - U0[2]) > (Math.hypot(A[3], A[4], A[5]) + Math.hypot(U0[3], U0[4], U0[5])) * PASO + 3) this.corte = true; F.push({ t: this.t, A, who, rag, gr: P.mode === 'grind' ? P.gr : null, av: L ? [L.s, L.v, L.t, L.roll, L.F, L.rise, L.gap, L.on ? 1 : 0, G.run.s, G.run.d, L.cen] : null, h: G.light.hour, tr: G.trails.t, cut: this.corte }); this.corte = false;
    const lim = this.t - (G.run ? PRUEBA : LIBRE); let n = 0; while (n < F.length - 2 && F[n].t < lim) n++; if (n) { F.splice(0, n); if (!G.run) { const M = this.M; for (n = 0; n < M.length && M[n].t < F[0].t; ) n++; if (n) M.splice(0, n); } }
  }
  get ready() { return this.F.length > 40; }

  // ---------------------------------------------------------------- Abrir y cerrar
  open() {
    const G = this.G, F = this.F; if (!this.ready) return false;
    const L = G.run?.av, M = G.run?.men;
    this.vivo = { who: [G.player, ...G.bots].map((x) => [x, copia(x.r), copia(x.slot.av), x.slot.hide, x.slot.loose, x.slot.dy]), cam: copia(G.cam), st: G.fx.st, tr: G.trails.t, hora: G.light.hour, rate: G.light.rate, frost: G.frost, men: M && copia(M, 4), av: L && [copia(L), copia(L.nube, 0)], pt: [G.parts, G.est, L?.pt].map((p) => p && [p, p.a.slice(), p.i, p.t]) };
    G.fx.st = new WeakMap();
    this.T0 = F[0].t; this.T1 = F[F.length - 1].t; this.on = true; this.play = true; this.vel = 1; this.slow = 1; this.fin = false; this.arr = null; if (this.plano === 'libre') this.plano = 'cine'; G.cam.orbit = null; if (G.camera.view?.enabled) G.camera.clearViewOffset(); G.trails.hold = true; G.light.rate = 0; G.frost = 0; if (G.fan.slot) G.fan.slot.hide = true;
    // Saltos y vuelos largos: el realizador los conoce de antemano y coloca la cámara antes de que pasen.
    this.aires = []; let s = null; const m = (f) => MODOS[f.A[N3 + 1]]; for (const f of F) { const up = m(f) === 'air' || m(f) === 'grind'; if (up && !s) s = f.t; if (!up && s) { if (f.t - s > 0.55 && m(f) !== 'fly') this.aires.push({ a: s, b: f.t, T: f.t - s }); s = null; } }
    this.seek(this.T0 + 0.01); return true;
  }
  close() {
    const G = this.G, L = this.vivo; if (!this.on) return; this.on = false; this.arr = null;
    for (const [x, r, av, hide, loose, dy] of L.who) { if (x !== G.player && !G.bots.includes(x)) continue; pega(x.r, r); pega(x.slot.av, av); Object.assign(x.slot, { hide, loose, dy, drawn: false }); }
    G.fx.st = L.st; G.trails.hold = false; G.trails.t = L.tr; G.trails.dirty = 2; G.light.hour = L.hora; G.light.rate = L.rate; G.frost = L.frost; for (const p of L.pt) if (p) { const q = p[0]; q.a.set(p[1]); q.i = p[2]; q.t = p[3]; q.lo = 0; q.hi = q.max; }
    if (L.men) { const M = G.run.men; pega(M, L.men); for (const o of M.list) M._set(o); M.m.instanceMatrix.needsUpdate = true; for (const P of M.pools) { P.it.forEach((b, i) => b || P.m.setMatrixAt(i, HIDE)); P.m.instanceMatrix.needsUpdate = true; } M.update(0); }
    if (L.av) { const v = G.run.av; pega(v, L.av[0]); pega(v.nube, L.av[1]); v.bl.forEach((b, i) => b || v.balls.setMatrixAt(i, HIDE)); v._balls(0); v.balls.instanceMatrix.needsUpdate = true; v.nube.update(); G.audio.rumble(0); }
    if (G.run?.gl) G.run._paint(true); pega(G.cam, L.cam); if (G.camera.view?.enabled) G.camera.clearViewOffset(); G.player.slot.fp = false; G.eyeCut = true; this.vivo = null; this.shot = null; this.dof = 0;
  }

  // ---------------------------------------------------------------- Reproducción
  get k() { return clamp((this.now - this.T0) / Math.max(0.01, this.T1 - this.T0)); }
  _idx(t) { const F = this.F; let i = 0, j = F.length - 1; while (j - i > 1) { const m = (i + j) >> 1; if (F[m].t <= t) i = m; else j = m; } return i; }
  /** Dónde y a qué velocidad va el jugador en un instante cualquiera. */
  _en(t, p, v = null) { const F = this.F, i = this._idx(clamp(t, this.T0, this.T1)), A = F[i], B = F[Math.min(F.length - 1, i + 1)], T = Math.max(1e-3, B.t - A.t), k = B.cut ? 0 : clamp((t - A.t) / T); curva(A.A, 0, B.A, 0, k, T, p); if (v) v.set(lerp(A.A[3], B.A[3], k), lerp(A.A[4], B.A[4], k), lerp(A.A[5], B.A[5], k)); return MODOS[A.A[N3 + 1]]; }
  /** Hay un corte entre dos instantes. */
  _roto(t0, t1) { const F = this.F; for (let i = this._idx(t0) + 1; i < F.length && F[i].t <= t1; i++) if (F[i].cut) return true; return t1 > this.T1 + 0.01; }
  toggle() { if (this.fin) { this.seek(this.T0 + 0.01); this.play = true; } else this.play = !this.play; }
  /** Arrastrar la línea de tiempo: mientras dura se mira siempre desde el mismo dron (elegir plano en cada salto sería un parpadeo) y al soltar sigue como iba. */
  tira(t) { this.arr ||= { play: this.play || this.fin }; this.play = false; this.seek(t); }
  suelta() { if (!this.arr) return; this.play = this.arr.play; this.arr = null; if (this.plano !== 'cine') this.shot = null; }
  setPlano(id) { if (id === 'libre' && this.plano !== id && this.lib) this.lib.az = undefined; this.plano = id; this.shot = null; this.listo = false; if (id !== 'casco') this.G.player.slot.fp = false; this.G.cam.cut(); }
  seek(t) {
    const G = this.G; this.now = clamp(t, this.T0 + 0.001, this.T1); this.fin = false; this.i = this._idx(this.now); this.mi = this.M.findIndex((x) => x.t > this.now); if (this.mi < 0) this.mi = this.M.length; this._corta(); G.parts.clear(); G.est.clear(); if (G.run?.av) { G.run.av.pt.clear(); G.run.av.nube.reset(); } if (this.vivo.men) this._menea(this.now); this._puertas(this.now); this._aplica(0);
  }
  /** Muñecos en pie o caídos según el momento. */
  _menea(t) { const M = this.G.run.men; M.reset(); for (const x of this.M) if (x.k === 'muñeco' && x.t <= t) { x.o.on = false; M._set(x.o); } M.m.instanceMatrix.needsUpdate = true; }
  _puertas(t) { const R = this.G.run; if (!R?.gl) return; let n = 0; for (const x of this.M) if (x.k === 'puerta' && x.t <= t) n = x.o.n; R._paint(true, n); }
  _corta() { const G = this.G; for (const s of G.riders.slots) { s.av.first = true; s.dy = s.hy = 0; s.loose = s.sue = null; G.fx.st.delete(s); } if (this.arr && this.shot?.k === 'dron') this.shot.y = undefined; else this.shot = null; this.listo = false; G.trails.dirty = 2; G.eyeCut = true; G.cam.cut(); }

  update(dt) {
    const G = this.G; this.dt = 0; if (this.play && !this.fin) {
      let k = 1; if (this.plano === 'cine' && this.vel === 1) for (const x of this.aires) if (x.T > 0.85) { const c = (x.a + x.b) / 2, w = Math.min(x.T * 0.4, 0.5); k = Math.min(k, lerp(1, 0.34, smooth(c - w - 0.25, c - w, this.now) * (1 - smooth(c + w, c + w + 0.25, this.now)))); } // lo alto de los saltos buenos, a cámara lenta
      this.slow = damp(this.slow, k, 9, dt); this.dt = dt * this.vel * this.slow; this.now += this.dt; if (this.now >= this.T1) { this.now = this.T1; this.fin = true; this.play = false; }
      const F = this.F; while (this.i < F.length - 2 && F[this.i + 1].t <= this.now) { this.i++; if (F[this.i].cut) this._corta(); }
    }
    this._aplica(this.dt); while (this.mi < this.M.length && this.M[this.mi].t <= this.now) this._suena(this.M[this.mi++]);
  }
  _suena(x) {
    const G = this.G, r = G.player.r, s = G.player.slot; if (x.k === 'cae') { G.fx.land(s, x.o, true); G.audio.land(x.o.q, clamp(x.o.imp / 16), r.sf); } else if (x.k === 'golpe') { G.fx.burst(r.p.x, r.p.y + 0.4, r.p.z, r.v.x, r.v.z, clamp(x.o.v / 14, 0.5, 2), r.sf.pow, 0.9); G.audio.crash(clamp(x.o.v / 25)); } else if (x.k === 'muñeco') { if (x.mudo) this._menea(this.now); else if (x.o.on) G.run.men.smash(x.o, r.v); } else if (x.k === 'sale') G.audio.leave(x.o);
    else if (x.k === 'puerta') { G.run._paint(true, x.o.n); if (!x.mudo && x.o.ok !== undefined) { if (x.o.ok) G.audio.gate(x.o.ring); else G.audio.miss(); } } else if (x.k === 'meta') G.fx.confetti(r.p.x, r.p.y + 1, r.p.z); else if (x.k === 'truco') G.ui.rep?.truco(x.o);
  }
  _aplica(dt) {
    const G = this.G, F = this.F, A = F[this.i], B = F[Math.min(F.length - 1, this.i + 1)], T = Math.max(1e-3, B.t - A.t), k = B.cut ? 0 : clamp((this.now - A.t) / T), seen = new Set();
    A.who.forEach((x, i) => {
      if (x && !G.bots.includes(x)) return; const r = x ? x.r : G.player.r, s = x ? x.slot : G.player.slot; let u = B.who[i] === x ? i : B.who.indexOf(x), Q = B; if (u < 0) { u = i; Q = A; } pon(r, A.A, i * N, Q.A, u * N, Q === A ? 0 : k, T); s.hide = false; seen.add(s); if (!x) r.gr = A.gr;
      if (r.mode === 'crash') { const g = A.rag?.find((z) => z[0] === i)?.[1], h = Q.rag?.find((z) => z[0] === u)?.[1] || g; if (g) { const X = (s.trapo ||= { x: Array.from({ length: 15 }, V) }); for (let n = 0; n < 15; n++) { X.x[n].fromArray(g, n * 3).lerp(a.fromArray(h, n * 3), k); } r.rag = X; } else r.rag = null; } else r.rag = null;
    });
    for (const x of G.bots) if (!x.static && !seen.has(x.slot)) x.slot.hide = true;
    G.trails.t = lerp(A.tr, B.cut ? A.tr : B.tr, k); { const h = B.h - A.h; G.light.hour = (A.h + (h - Math.round(h / 24) * 24) * k + 24) % 24; } if (dt > 0) for (const s of G.riders.slots) if (!s.hide && !s.r.static) G.fx.rider(s, dt, s === G.player.slot);
    if (G.run?.men) G.run.men.update(dt); G.run?.c?.update(dt, -1, G.riders.slots);
    const L = G.run?.av; if (L && A.av) { const f = (n) => A.av[n] + ((B.av || A.av)[n] - A.av[n]) * k; L.s = f(0); L.v = f(1); L.t = f(2); L.roll = f(3); L.F = f(4); L.rise = f(5); L.gap = f(6); L.cen = f(10); L.on = A.av[7] > 0; if (L.on && dt > 0) L._emit(dt, f(8), false); L.nube.update(); L._balls(dt); L.pt.update(dt); const g = L.on ? clamp(1 - Math.max(0, f(8) - L.s - L.flank(f(9))) / 110) : 0; G.audio.rumble(this.play ? g : 0); }
  }

  // ---------------------------------------------------------------- Realización
  /** ¿Se ve al deportista desde ahí? Cuenta lomas, troncos, rocas y casas. */
  _ve(p, t) { const W = this.G.world, n = clamp(Math.ceil(p.distanceTo(t) / 2.4), 3, 26); for (let i = 1; i < n; i++) { e.copy(p).lerp(t, i / n); if (e.y < W.hf.at(e.x, e.z) + 0.2 || W.hit(e.x, e.y, e.z, 0.5, hit)) return false; } return true; }
  /** Altura de lo que se ve: el terreno con los saltos y módulos del parque. */
  _alto(x, z) { return this.G.hf.at(x, z); }
  _libre(x, y, z, rad) { return !this.G.world.hit(x, y, z, rad, hit); }
  /** ¿Estará ese punto dentro de la nube del alud en ese momento? */
  _nube(p, t) { const L = this.G.run?.av, f = this.F[this._idx(t)]?.av; if (!L || !f || !f[7]) return false; L.track.nearest(p.x, p.z, f[8], 60, hit); const z = Object.create(L); z.t = f[2]; z.F = f[4]; z.cen = f[10]; return f[0] + z.flank(hit.d) > hit.s - 4 && hit.s > f[0] - 90; }
  _rumbo(t, out) { this._en(t, c, out); const h = Math.hypot(out.x, out.z); if (h < 0.8) { const y = this.G.player.r.yaw; out.set(Math.sin(y), 0, Math.cos(y)); } else out.set(out.x / h, out.y / h, out.z / h); return out; }
  _sig() {
    const t = this.now, r = this.G.player.r, m = r.mode, A = this.aires.find((x) => x.T > 0.8 && x.b > t + 0.3 && x.a < t + 2.4), can = r.S.canopy; let L;
    if (this.arr && this.plano !== 'casco') L = ['dron']; else if (this.plano !== 'cine') L = [this.plano, 'dron']; else if (A) L = A.a < t + 0.3 ? ['orbita', 'lado', 'dron'] : ['fija', 'fija', 'cola', 'dron']; else if (m === 'crash') L = ['orbita', 'dron']; else if (m === 'foot' || r.speed < 3) L = ['orbita', 'dron', 'frente']; else if (m === 'fly') L = can ? ['dron', 'orbita', 'frente', 'fija', 'casco'] : ['dron', 'frente', 'lado', 'fija', 'casco', 'cola']; else L = ['fija', 'fija', 'frente', 'lado', 'dron', 'cola', 'casco'];
    if (this.plano === 'cine') { L = L.map((k) => [k === this.last ? 2 : R(), k]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); L.push('dron'); }
    for (const k of L) { const s = this['_' + k](t, A); if (s && this.plano === 'cine' && k === 'dron') { this._rumbo(t, b); this._en(t, a); for (let n = 0; n < 6; n++) { const y = Math.atan2(b.x, b.z) + Math.PI + s.z0; d.set(a.x + Math.sin(y) * s.D, 0, a.z + Math.cos(y) * s.D); if (!this._nube(d, t)) break; s.z0 += 0.9; s.z1 += 0.9; } } if (s) { this._toma(k, s); break; } }
  }
  _toma(k, s) { s.k = this.last = k; s.t = 0; this.shot = s; this.G.eyeCut = true; this.G.player.slot.fp = false; this.listo = false; }

  /** Trípode a un lado de la trazada, con teleobjetivo: espera, deja pasar y despide. */
  _fija(t, A) {
    const G = this.G, hf = G.hf, r = G.player.r, fly = r.mode === 'fly'; let best = null, bs = 3.5;
    for (let n = 0; n < 16; n++) {
      const te = A && A.a > t ? lerp(A.a, A.b, 0.35 + R() * 0.6) : t + 1.3 + R() * 1.7; if (te > this.T1 - 0.1 || this._roto(t, te)) continue; this._en(te, a); this._rumbo(te, b); const side = R() < 0.5 ? -1 : 1, off = (3.2 + R() * 6.5) * (fly ? 1.8 : 1), p = V().set(a.x - b.z * off * side, 0, a.z + b.x * off * side), g = hf.at(p.x, p.z), air = a.y - hf.base(a.x, a.z);
      p.y = fly && a.y - g > 30 ? a.y + S() * 7 : g + 0.7 + R() * (A ? 1.4 : 2.3); if (!this._libre(p.x, p.y, p.z, 1.1) || this._nube(p, te + 0.35)) continue; let k = 0; for (const [u, w] of [[0.05, 1.2], [(te - t) * 0.4, 1], [(te - t) * 0.75, 1], [te - t, 1], [te - t + 0.5, 0.6]]) { this._en(t + u, d); d.y += 1; if (this._ve(p, d)) k += w; }
      this._en(t, d); const L = p.distanceTo(d); k -= smooth(75, 130, L) * 2 + smooth(12, 4, L) + smooth(0.2, 1.5, Math.abs(p.y - a.y) / 6) * 0.3; if (air > 1.5 && !fly) k += 0.3; if (k > bs) { bs = k; best = { p, fin: te - t + 0.75 + R() * 0.7, H: A ? 4.4 + R() * 1.4 : fly ? 6 : 3.3 + R() * 1.7, dof: 0.9, ruido: 0.0028 }; }
    }
    return best;
  }
  /** Dron que persigue desde arriba y se va abriendo hacia un lado. */
  _dron() { const r = this.G.player.r, can = r.S.canopy, fly = r.mode === 'fly', s = R() < 0.5 ? -1 : 1, z = s * (0.15 + R() * 0.5); return { z0: z, z1: z + s * (0.5 + R() * 0.9), D: (can ? 15 : fly ? 8 : 7) + R() * 3, H: (can ? 3 : fly ? 1.8 : 2.6) + R() * 1.6, fin: 3.6 + R() * 2, fov: 56, dof: 0.22 }; }
  /** Otro esquiador con la cámara, unos metros por delante y mirando hacia atrás. */
  _frente(t) { const r = this.G.player.r, can = r.S.canopy, fly = r.mode === 'fly', D = can ? 15 : fly ? 7.5 : 4.6 + R() * 1.6, s = R() < 0.5 ? -1 : 1; if (this.plano === 'cine' && (this._roto(t, t + 2.5) || r.speed < 4)) return null; return { D, l: s * (0.9 + R() * 1.3) * (fly ? 1.7 : 1), H: 0.75 + R() * 0.8, fin: 3.2 + R() * 1.8, fov: 48, dof: 0.55, ruido: 0.004 }; }
  /** En paralelo, a la misma velocidad: el fondo pasa volando. */
  _lado(t, A, s0 = R() < 0.5 ? 1 : -1) {
    const r = this.G.player.r, can = r.S.canopy, fly = r.mode === 'fly', D = (can ? 15 : fly ? 7 : 4) + R() * 1.6, fin = 3 + R() * 1.6; if (this.plano === 'cine' && (this._roto(t, t + 1.5) || r.speed < 4)) return null;
    for (const s of [s0, -s0]) { let ok = true; for (let u = 0; u < fin && ok && !this._roto(t, t + u); u += 0.12) { this._en(t + u, a); this._rumbo(t + u, b); const x = a.x - b.z * D * s, z = a.z + b.x * D * s, g = this.G.hf.base(x, z); if (!this._libre(x, Math.max(g, a.y) + 1, z, 0.9) || (!fly && Math.abs(g - a.y) > 3.6)) ok = false; } if (ok) return { s, D, H: 0.8 + R() * 0.7, f: R() * 1.6 - 0.2, fin, fov: 50, dof: 0.6, ruido: 0.003 }; }
    return null;
  }
  /** Pegada al suelo justo detrás: velocidad pura. */
  _cola(t) { const r = this.G.player.r; if (this._roto(t - 0.4, t) || r.speed < 6) return null; return { D: (r.mode === 'fly' ? 4.6 : 3) + R() * 0.8, l: (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.4), H: 0.5 + R() * 0.35, fin: 2.6 + R() * 1.4, fov: 76, dof: 0.15, ruido: 0.004 }; }
  _casco() { return this.G.player.r.mode === 'crash' ? null : { fin: 2.8 + R() * 1.6, dof: 0.02 }; }
  _orbita(t, A) { const r = this.G.player.r, can = r.S.canopy; this._rumbo(t, b); const y = Math.atan2(b.x, b.z), s = R() < 0.5 ? -1 : 1; return { az: y + s * (0.5 + R() * 1.6), w: s * (A ? 1.5 / A.T : 0.35), D: can ? 14 : 4.3 + R() * 1.4, el: A ? -0.12 - R() * 0.15 : 0.12 + R() * 0.2, fin: A && A.a < t + 0.4 ? A.b - t + 0.5 : 3.5 + R() * 1.5, fov: 48, dof: 0.6 }; }

  /** dt = tiempo real; ds = tiempo de la repetición. */
  camera(dt, I) {
    const G = this.G, C = G.cam, r = G.player.r, s = G.player.slot, hf = G.hf, ds = Math.max(this.dt, 1e-4), first = () => { const k = !this.listo; this.listo = true; return k; }, tall = VP.h > VP.w * 1.15, alza = tall ? 0.07 : VP.h < 480 ? 0.1 : 0, K = G.camera; // en el móvil la imagen sube un poco para que la barra no tape las tablas; en vertical, además, se abre el plano
    if (alza) K.setViewOffset(VP.w, VP.h, 0, VP.h * alza, VP.w, VP.h); else if (K.view?.enabled) K.clearViewOffset();
    if (Math.abs(I.camX) + Math.abs(I.camY) > 0.0015 && this.plano !== 'libre') { this.setPlano('libre'); G.ui.rep?.pinta(); }
    if (this.plano === 'libre') {
      s.fp = false; if (!this.lib) this.lib = { el: 0.16, dist: 6.5, up: 1, fov: 52, k: 9 }; const O = this.lib; if (O.az === undefined) { O.az = Math.atan2(this.pos.x - r.p.x, this.pos.z - r.p.z); O.dist = clamp(this.pos.distanceTo(r.p), 4, 14); } if (!this.listo) { O.t = undefined; this.listo = true; } O.az += I.camX * 1.2; O.el = clamp(O.el + I.camY, -0.35, 1.2); O.sideY = C.sy = alza; O.fov = tall ? 68 : 52; O.dist = clamp(O.dist * (1 + I.zoom * 0.1), 1.8, 80);
      C.orbit = O; if (s.av.p[0].distanceToSquared(r.p) < 9) O.at = null; C.update(Math.max(dt, 1e-3), r, s, I); C.orbit = null; this.pos.copy(C.pos); this.dof = 0.4 * clamp(7 / O.dist); return;
    }
    // Se cambia de plano al agotarse, al caerse con la cámara del casco (y se vuelve a ella después) o cuando el alud se traga la cámara.
    const cae = r.mode === 'crash', casco = this.shot?.k === 'casco', cine = this.plano === 'cine';
    if (this.shot && !cine && !cae && !this.arr) { // un plano elegido a mano que no cabía (muy despacio, sin sitio) se vuelve a intentar enseguida; el lateral mira de vez en cuando si se le echa encima un árbol
      const Q = this.shot, k = this.plano; if (Q.k !== k) { if ((Q.re = (Q.re || 0) + this.dt) > 0.6) { Q.re = 0; const s = this['_' + k](this.now); if (s) { this.pos.copy(C.pos); this._toma(k, s); } } } else if (k === 'lado' && Q.t > Q.fin) { const s = this._lado(this.now, null, Q.s); if (s?.s === Q.s) Q.fin = Q.t + s.fin; else this._toma(s ? k : 'dron', s || this._dron()); }
    }
    if (!this.shot || ((cine || this.plano === 'fija') && this.shot.t > this.shot.fin) || (casco && cae) || (cine && this.shot.t > 0.6 && this._nube(this.pos, this.now))) { this.pos.copy(C.pos); this._sig(); } const Q = this.shot; if (!Q) return; Q.t += this.dt; const u = clamp(Q.t / Q.fin), T = this.now; let fov = Q.fov || 50, roll = 0;
    if (Q.k === 'casco') { C.mode = 2; C.update(ds, r, s, QUIETO, { portrait: tall }); this.pos.copy(C.pos); this.dof = Q.dof; return; }
    // Blanco: el pecho de quien baja, con algo de adelanto; en vuelo, el cuerpo entero.
    const P = s.av.p[2], near = P.distanceToSquared(r.p) < 9; b.copy(near ? P : r.p); if (!near) b.y += 1.1; else if (s.at) b.add(r.p).sub(s.at); if (r.S.canopy && r.mode === 'fly') b.y += 1.8;
    if (Q.k === 'fija') {
      a.copy(Q.p); const D = a.distanceTo(b); fov = clamp((Math.atan(Q.H / 2 / D) * 360) / Math.PI, 8, 62);
    } else if (Q.k === 'dron') {
      this._rumbo(T, d); const y = Math.atan2(d.x, d.z); Q.y = Q.y === undefined ? y : wrapPi(Q.y + wrapPi(y - Q.y) * (1 - Math.exp(-2.2 * ds))); const z = Q.y + Math.PI + lerp(Q.z0, Q.z1, smooth(0, 1, this.plano === 'cine' ? u : 0.5 - 0.5 * Math.cos(Q.t * 0.5))); a.set(r.p.x + Math.sin(z) * Q.D, r.p.y + Q.H, r.p.z + Math.cos(z) * Q.D);
      { const up = C._clear(a, b, 1.1); a.y += (Q.up = this.listo ? damp(Q.up || 0, up, 6, ds) : up); }
    } else if (Q.k === 'frente' || Q.k === 'cola') {
      // Recorre la propia trazada, unos metros antes o después; se promedia para que no herede los baches.
      const sg = Q.k === 'frente' ? 1 : -1, D = Q.D; let t = T, L = 0; c.copy(r.p); for (let n = 0; n < 40 && L < D; n++) { t += sg * 0.05; if (t > this.T1 || t < this.T0 || this._roto(Math.min(t, T), Math.max(t, T))) { t -= sg * 0.05; break; } this._en(t, d); const w = d.distanceTo(c); L += w; c.copy(d); if (L > D) { t -= sg * 0.05 * ((L - D) / w); L = D; } }
      const ex = Math.max(0, D - L); a.set(0, 0, 0); for (const o of [-0.16, 0, 0.16]) { const u = clamp(t + o, this.T0, this.T1); this._en(this._roto(Math.min(t, u), Math.max(t, u)) ? t : u, d); a.addScaledVector(d, 1 / 3); } this._rumbo(t, e); const { x, z } = e; a.x += -z * Q.l + x * sg * ex; a.z += x * Q.l + z * sg * ex; const g = hf.at(a.x, a.z); a.y = Math.max(a.y, g) + Q.H; if (Q.k === 'cola') { b.addScaledVector(r.v, 0.12); b.y -= 0.15; roll = -r.lean * 0.12; }
    } else if (Q.k === 'lado') {
      this._rumbo(T, d); Q.d = Q.d ? Q.d.lerp(d, 1 - Math.exp(-3 * ds)) : d.clone(); const h = Math.hypot(Q.d.x, Q.d.z) || 1, x = Q.d.x / h, z = Q.d.z / h; a.set(r.p.x - z * Q.D * Q.s + x * Q.f, r.p.y + Q.H, r.p.z + x * Q.D * Q.s + z * Q.f);
    } else { Q.az += Q.w * ds; a.set(Math.sin(Q.az) * Math.cos(Q.el), Math.sin(Q.el), Math.cos(Q.az) * Math.cos(Q.el)).multiplyScalar(Q.D).add(b); }
    a.y = Math.max(a.y, C._floor(a.x, a.z, 0.4), this._alto(a.x, a.z) + 0.45);
    // Mano humana: la cámara persigue con algo de retraso y respira.
    const nw = first(), kp = nw ? 1 : 1 - Math.exp(-(Q.k === 'fija' ? 30 : 10) * ds), kl = nw ? 1 : 1 - Math.exp(-14 * ds); if (!nw && Q.k !== 'fija') this.pos.addScaledVector(r.v, ds * (1 - kp) * 0.96); if (!nw) this.look.addScaledVector(r.v, ds * (1 - kl) * 0.97); this.pos.lerp(a, kp); this.look.lerp(b, kl); if (Q.k !== 'fija') this.pos.y = Math.max(this.pos.y, C._floor(this.pos.x, this.pos.z, 0.35), this._alto(this.pos.x, this.pos.z) + 0.4); Q.v = nw ? fov : damp(Q.v, fov, 4, ds);
    const D = this.pos.distanceTo(this.look), w = (Q.ruido || 0) * D * (Q.k === 'fija' ? Math.max(0.35, Q.v / 40) : 1), n = T * 2.1; c.copy(this.look); c.x += (Math.sin(n * 1.7) + Math.sin(n * 0.63 + 1)) * w; c.y += (Math.sin(n * 1.31 + 2) + Math.sin(n * 0.47)) * w; c.z += (Math.sin(n * 1.13 + 4) + Math.sin(n * 0.71 + 3)) * w;
    C.shake = 0; C._place(this.pos, c, tall ? (Math.atan(Math.tan((Q.v * Math.PI) / 360) * 1.42) * 360) / Math.PI : Q.v, roll, dt); C.pos.copy(this.pos); this.dof = Math.max(0.02, Q.dof * clamp(6 / D + smooth(36, 12, Q.v)));
  }
}
