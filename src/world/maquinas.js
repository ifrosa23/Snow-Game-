// Pisanieves: de día aparcadas junto a las estaciones o repasando el borde de una pista; al anochecer salen con los faros puestos.
import { Matrix4, Vector3 } from '../motor/mates.js';
import { Forma, brilla } from '../motor/forma.js';
import { P } from '../motor/polvo.js';
import { pisapistas, palaNieve } from './pueblo.js';
import { C } from './casas.js';
import { Track, clamp, smooth, damp, wrapPi, TAU } from '../core/util.js';

/** Máquinas; metros del borde a su eje; separación al ir en pareja; dónde aparcan. */
const NAR = 0xff7a2a, N = 3, LADO = 4.4, DENTRO_M = 4.7, PLAZAS = [[285.3, 366.6, 0.39], [46.1, 1979.2, 0.1], [142.1, -1033.8, 1.96]], q = {}, v = new Vector3(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), m4 = new Matrix4(), t4 = new Matrix4();

/** Las piezas de la máquina: el cuerpo, la pala que sube y baja y las luces. */
export function formas(K) {
  const c = new Forma(), p = new Forma(), l = new Forma(), f = new Forma(); pisapistas(c, NAR, false); palaNieve(p, NAR); K.mete('maquina', c).mete('palaM', p); f.bola(0.16, 0, 0, 0, brilla(0xfff0c8), 6, 4); l.torno([[0.13, 0], [0.13, 0.16], [0.02, 0.22]], 6, brilla(0xff9a20)); K.mete('faroM', f, null, { sombra: false }).mete('giroM', l, null, { sombra: false });
}
export class Maquinas {
  constructor(G) {
    this.G = G; this.tramos = this._tramos(); this.list = Array.from({ length: N }, (_, i) => { const box = { x: 0, z: 0, s: 0, c: 1, w: 2.55, d: 4.3, y0: 0, y1: 0, r: -1e9 }; G.props.boxes.push(box); return { i, box, on: false, tr: null, x: 0, y: 0, z: 0, yaw: 0, v: 0, w: 0, s: 0, dir: 1, a: 0, d: 1e9, fy: 0, sy: 0, il: 0, ir: 0, pala: 0.5, fresa: 0.5, luz: 0, gi: i * 2, gion: 0, cabo: {}, cabo2: {}, m: new Matrix4(), pol: 0, pita: 0 }; });
    this.px = this.pz = 1e9; this.t = 0; this.noche = null; this.veto = null;
  }
  /** Tramos de borde de pista por los que cabe una máquina sin saltos, árboles ni ladeos fuertes. */
  _tramos() {
    const { hf, world: W } = this.G, out = [], q2 = {}, libre = (x, z, dx, dz) => { for (const [u, o] of [[0, 0], [0, 2.5], [0, -2.5], [3.4, 0], [-3.4, 0]]) { const a = x + dx * u - dz * o, c = z + dz * u + dx * o; if (hf.featureAt(a, c) || W.hit(a, hf.at(a, c) + 0.7, c, 0.8, q2)) return false; } return Math.abs(hf.at(x - dz * 2, z + dx * 2) - hf.at(x + dz * 2, z - dx * 2)) < 1.7 && Math.abs(hf.at(x + dx * 3, z + dz * 3) - hf.at(x - dx * 3, z - dz * 3)) < 3.6; };
    for (const p of hf.world.pistes) { const t = new Track(p.pts); for (const lado of [1, -1]) { const o = lado * (p.w / 2 - LADO), den = lado * (p.w / 2 - LADO - DENTRO_M); let a = -1; const cierra = (s) => { if (a >= 0 && s - a > 230) out.push({ t, id: p.id, o, den, lado, s0: a + 8, s1: s - 8, ok: new Set(Array.from({ length: Math.floor((s - a) / 6) }, (_, k) => k).filter((k) => { t.at(a + k * 6, q); return libre(q.x - q.dz * den, q.z + q.dx * den, q.dx, q.dz); }).map((k) => Math.round((a + k * 6) / 6))) }); a = -1; }; for (let s = 24; s < t.length - 24; s += 6) { t.at(s, q); if (libre(q.x - q.dz * o, q.z + q.dx * o, q.dx, q.dz)) { if (a < 0) a = s; } else cierra(s); } cierra(t.length - 24); } }
    return out;
  }
  /** Pistas que no se pueden pisar mientras dura una prueba: las del recorrido y las que cruza. */
  _veto() {
    const R = this.G.run, e = R?.ev; if (!e) return null; const V = new Set([e.on, ...(e.legs || []).map((l) => l.on)]), L = [R.track, R.tr, ...(R.legs || []).map((l) => l.track)].filter(Boolean);
    for (const T of this.tramos) { if (V.has(T.id)) continue; if (!L.length) { T.t.nearest(e.x, e.z, -1, 0, q); if (Math.abs(q.d) < 500) V.add(T.id); } for (let s = T.s0; s < T.s1 && !V.has(T.id); s += 40) { T.t.at(s, q); const { x, z } = q; for (const t of L) { t.nearest(x, z, -1, 0, q); if (Math.abs(q.d) < 60) { V.add(T.id); break; } } } }
    return V;
  }
  /** Tramo libre más cercano a quien juega. */
  _elige(p, menos) { let b = null, bd = 1e9; for (const T of this.tramos) { if (this.veto?.has(T.id) || menos.includes(T.id)) continue; T.t.nearest(p.x, p.z, -1, 0, q); const s = clamp(q.s, T.s0, T.s1); T.t.at(s, q); const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; b = T; } } return b && { T: b, d: bd }; }
  _pon(m, T, s, dir, o = T.o) { T.t.at(s, q); m.on = true; m.tr = T; m.s = s; m.dir = dir; m.x = q.x - q.dz * o; m.z = q.z + q.dx * o; m.yaw = Math.atan2(q.dx * dir, q.dz * dir); m.v = 3; m.w = 0; m.nuevo = true; m.cabo.on = m.cabo2.on = false; }
  /** Reparte las máquinas: pareja en la pista más cercana y otra en la siguiente; de día una sola trabaja y el resto espera aparcado. */
  _reparte(p, solo = null) {
    const L = this.list, usa = (m, menos, lejos) => { const e = this._elige(p, menos); if (!e) { m.on = false; m.tr = null; return null; } const { T } = e; T.t.nearest(p.x, p.z, -1, 0, q); let s = clamp(q.s, T.s0, T.s1), k = 0; const s0 = s; do { const r = (90 + Math.random() * lejos) * (Math.random() < 0.6 ? 1 : -1); s = clamp(s0 + r, T.s0, T.s1); T.t.at(s, q); } while (Math.hypot(q.x - p.x, q.z - p.z) < 60 && ++k < 12); if (k >= 12) s = s0 > (T.s0 + T.s1) / 2 ? T.s0 : T.s1; this._pon(m, T, s, s0 >= s ? 1 : -1); return T; };
    if (this.noche) { let A = L[0].tr; if (!solo || solo === L[0]) { A = usa(L[0], [], 260); if (A) this._pon(L[1], A, clamp(L[0].s - 20 * L[0].dir, A.s0 - 6, A.s1 + 6), L[0].dir); else L[1].on = false; } if (!solo || solo === L[2]) usa(L[2], A ? [A.id] : [], 420); } else { if (!solo || solo === L[0]) usa(L[0], [], 300); if (!solo) for (const i of [1, 2]) { const m = L[i], d = PLAZAS.map((c) => [Math.hypot(c[0] - p.x, c[1] - p.z), c]).sort((a, c) => a[0] - c[0])[i - 1][1]; m.on = true; m.tr = null; [m.x, m.z, m.yaw] = d; m.v = m.w = 0; m.nuevo = true; } }
  }
  /** ¿Está encima de una máquina o pegado a ella? */
  toca(p) { return this.list.some((m) => m.on && Math.hypot(m.x - p.x, m.z - p.z) < 6.5 && Math.abs(m.y - p.y) < 4); }
  /** Distancia de la más cercana en marcha, para el motor. */
  cerca() { let d = 1e9, r = null; for (const m of this.list) if (m.on && m.tr && m.d < d) { d = m.d; r = m; } return r; }
  occ(put) { for (const m of this.list) if (m.on && m.d < 260) for (const o of [-2.6, 0, 2.6]) put(m.x + Math.sin(m.yaw) * o, m.z + Math.cos(m.yaw) * o, 3.4, 1); }

  update(dt) {
    const { G } = this, p = G.player.r.p, luces = this.G.light.luces, no = luces > 0.4, run = G.run; this.t -= dt;
    if (run !== this.run) { this.run = run; this.veto = this._veto(); if (run) for (const m of this.list) if (m.on && (m.tr ? this.veto.has(m.tr.id) : Math.hypot(m.x - run.ev.x, m.z - run.ev.z) < 60)) { m.on = false; m.tr = null; } this.t = 0; }
    if (this.noche === null || Math.hypot(p.x - this.px, p.z - this.pz) > 90) { this.noche = no; this._reparte(p); }
    this.px = p.x; this.pz = p.z;
    if (this.t < 0) { // de vez en cuando: cambio de turno al anochecer y mudanza a donde se las vea, siempre fuera de cuadro
      this.t = 1.1; const c = G.camera, oculta = (m) => { if (!m.on || m.d > 2400) return true; c.getWorldDirection(v); return v.x * (m.x - c.position.x) + v.y * (m.y - c.position.y) + v.z * (m.z - c.position.z) < m.d * 0.35 && m.d > 45; };
      if (no !== this.noche) { if (this.list.every(oculta)) { this.noche = no; this._reparte(p); } } else for (const m of no ? [this.list[0], this.list[2]] : [this.list[0]]) if (!m.on || (m.d > 900 && oculta(m))) { const e = this._elige(p, m.i === 2 && this.list[0].tr ? [this.list[0].tr.id] : []); if (e && e.d < (m.on ? m.d * 0.5 : 1e9)) { this._reparte(p, m); break; } }
    }
    for (const m of this.list) { if (m.on) { if (m.tr && dt > 0) this._mueve(m, dt, p); this._asienta(m, dt); const e = m.box; e.x = m.x - Math.sin(m.yaw) * 0.4; e.z = m.z - Math.cos(m.yaw) * 0.4; e.s = Math.sin(m.yaw); e.c = Math.cos(m.yaw); e.y0 = m.y - 3; e.y1 = m.y + 2.7; e.r = 5; } else m.box.r = -1e9; m.d = m.on ? Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z) : 1e9; m.luz = damp(m.luz, m.on ? (m.tr ? Math.max(0.12, luces) : luces * 0.8 * (this.noche ? 1 : 0.6)) : 0, 3, dt); m.gion = m.tr || luces > 0.4 ? 1 : 0; m.gi = (m.gi + dt * 7.2) % TAU; }
  }
  _mueve(m, dt, p) {
    const T = m.tr, L = this.list, lider = this.noche && m.i === 1 ? L[0] : null; let o = T.o; T.t.nearest(m.x, m.z, m.s, 8, q); m.s = q.s; const lat = q.d;
    if (lider) { m.dir = lider.dir; const k = Math.round(m.s / 6); if ([1, 2, 3, 4].every((e) => T.ok.has(k + e * m.dir)) && T.ok.has(k)) o = T.den; } else if ((m.dir > 0 && m.s > T.s1) || (m.dir < 0 && m.s < T.s0)) m.dir = -m.dir;
    // Mira a un punto de su línea unos metros más allá; en los extremos da la vuelta hacia el centro de la pista.
    T.t.at(clamp(m.s + 9 * m.dir, 1, T.t.length - 1), q); const tx = q.x - q.dz * o, tz = q.z + q.dx * o; let e = wrapPi(Math.atan2(tx - m.x, tz - m.z) - m.yaw); if (Math.abs(e) > 2.2) { const ix = q.dz * Math.sign(lat), iz = -q.dx * Math.sign(lat); e = Math.abs(e) * (ix * Math.cos(m.yaw) - iz * Math.sin(m.yaw) >= 0 ? 1 : -1); }
    const sy = Math.sin(m.yaw), cy = Math.cos(m.yaw), px = p.x - m.x, pz = p.z - m.z, de = px * sy + pz * cy, la = Math.abs(px * cy - pz * sy); let lim = this.noche ? 5 : 3.6; if (lider) lim *= clamp(1 + ((lider.s - m.s) * m.dir - 17) * 0.07, 0, 1.45);
    if (de > 0 && de < 17 && la < 4.4 && Math.abs(p.y - m.y) < 6) { lim = 0; if (m.pita <= 0 && de < 15) { m.pita = 9; this.G.audio.claxon?.(clamp(1 - m.d / 60)); } } m.pita -= dt; // frena y avisa si alguien se le pone delante
    const g = Math.abs(e), vt = lim * clamp(1.25 - g * 1.3, 0.10, 1), pend = lim > 0 ? clamp(e * 1.1, -0.42, 0.42) : 0; m.v = damp(m.v, vt, 1.6, dt); m.w = damp(m.w, pend, 3, dt); m.yaw = wrapPi(m.yaw + m.w * dt); m.x += Math.sin(m.yaw) * m.v * dt; m.z += Math.cos(m.yaw) * m.v * dt; m.il += (m.v - m.w * 1.41) * dt; m.ir += (m.v + m.w * 1.41) * dt;
    const tr = g < 0.5 && lim > 0; m.pala = damp(m.pala, tr ? 0 : 0.5, 2.2, dt); m.fresa = damp(m.fresa, tr ? 0 : 0.55, 2.2, dt); m.tra = tr && m.v > 1;
    if (m.d < 190) this._rastro(m, dt);
  }
  /** Nieve que suelta la fresa y cordones a los lados de la pasada. */
  _rastro(m, dt) {
    const { G } = this, s = Math.sin(m.yaw), c = Math.cos(m.yaw), at = (x, z) => [m.x + c * x + s * z, m.z - s * x + c * z]; if (!m.tra) { m.cabo.on = m.cabo2.on = false; return; }
    for (const [k, cb] of [[2.55, m.cabo], [-2.55, m.cabo2]]) { const [x, z] = at(k, -4.2); G.trails.line(cb, x, z, 0.16, 0.004, 0.035, 0.9, 1); }
    m.pol += dt * 60 * G.parts.k * (1 - smooth(110, 190, m.d)); while (m.pol > 1) { m.pol--; const f = Math.random() < 0.72, k = (Math.random() * 2 - 1) * (f ? 2.4 : 2.7), [x, z] = at(k, f ? -4.1 : 3.7), y = G.hf.at(x, z), R = Math.random; if (f) G.parts.emit(P.POLVO, x, y + 0.12, z, -s * (0.4 + R() * 1.2) + (R() - 0.5) * 0.9, 0.5 + R() * 1.3, -c * (0.4 + R() * 1.2) + (R() - 0.5) * 0.9, 0.20 + R() * 0.22, 1.0 + R() * 1.3, 0.8); else G.parts.emit(R() < 0.6 ? P.GRANO : P.POLVO, x, y + 0.3, z, s * (1 + m.v) + (R() - 0.5), 0.6 + R() * 1.2, c * (1 + m.v) + (R() - 0.5), 0.05 + R() * 0.05, 0.6 + R() * 0.5, 0.8); }
    if (m.d < 90 && Math.random() < dt * 7) { const [x, z] = at(-0.66, -1.24); G.parts.emit(P.VAHO, x, m.y + 3.0, z, 0, 0.8, 0, 0.10, 1.6, 0.8); }
  }
  /** Se apoya en los cuatro extremos de las orugas. */
  _asienta(m, dt) {
    const hf = this.G.hf, s = Math.sin(m.yaw), c = Math.cos(m.yaw), h = (x, z) => (m.d < 400 ? hf.at(m.x + c * x + s * z, m.z - s * x + c * z) : hf.base(m.x + c * x + s * z, m.z - s * x + c * z)), a = h(1.41, 1.7), b = h(-1.41, 1.7), d = h(1.41, -1.7), e = h(-1.41, -1.7), y = (a + b + d + e) / 4 - 0.05, fy = (a + b - d - e) / 6.8, sy = (a + d - b - e) / 5.64, k = m.nuevo ? 1 : 1 - Math.exp(-9 * dt); m.nuevo = false;
    m.y += (y - m.y) * k; m.fy += (fy - m.fy) * k; m.sy += (sy - m.sy) * k; Y.set(-(s * m.fy + c * m.sy), 1, -(c * m.fy - s * m.sy)).normalize(); Z.set(s, 0, c).addScaledVector(Y, -(s * Y.x + c * Y.z)).normalize(); X.crossVectors(Y, Z); m.m.makeBasis(X, Y, Z).setPosition(m.x, m.y, m.z);
  }
  copias(c, suelo) {
    const K = this.G.props.cosas; for (const m of this.list) {
      if (!m.on) continue; const d = Math.hypot(m.x - c.x, m.y - c.y, m.z - c.z), pon = (id, x, y, z, k = 1) => K.copia(id, m4.copy(m.m).multiply(t4.makeTranslation(x, y, z)).scale(v.setScalar(k))); if (d > 2400 || !suelo.ve(m.x - 6, m.y - 1, m.z - 6, m.x + 6, m.y + 4, m.z + 6)) continue;
      K.copia('maquina', m.m, -1, -1, 0, 1, d < 200); pon('palaM', 0, m.pala * 0.9, m.pala * 0.25); if (m.luz > 0.25) { const k = Math.max(1, d * 0.006); for (const x of [-0.7, 0.7]) pon('faroM', x, 2.75, 2.1, k); } if (m.gion && Math.sin(m.gi) > -0.2) pon('giroM', 0.6, 2.95, 0.4, Math.max(1, d * 0.004));
    }
  }
}
