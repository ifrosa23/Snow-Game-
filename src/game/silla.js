// Subir en remonte sin salirse del juego: se toma la silla que pasa, se mira el valle con los pies colgando y se baja uno en la otra punta. Con prisa, un botón lleva hasta allí; con ganas, se salta desde la silla.
import { Vector3, Matrix4 } from '../../vendor/three/three.module.min.js';
import { U } from '../gfx/shared.js';
import { clamp, damp, lerp, smooth } from '../core/util.js';
import { raiz } from '../rider/pose.js';

const V = () => new Vector3(), a = V(), b = V(), M = new Matrix4();
const PIES = -2.97, OJOS = 1.29, PLAZA = -0.2525, VEL = 5; // de la pinza del cable a los reposapiés; de ahí a los ojos; a qué lado se sienta quien juega; metros por segundo

/** Sentado en la silla: espalda en el respaldo, manos en la barra, pies en el reposapiés y la cabeza de paseo. */
export function enSilla(T, t, rot, av) {
  const s = this.semilla || 0, u = Math.sin(t * 1.5 + s), d = Math.sin(t * 0.83 + s * 3), tabla = this.sport === 'board', y = this.S.kind === 'snow' ? 0.15 : 0.11; raiz(); T.rp = T.rr = T.gy = 0; av.hombros();
  const v = this.vecino || 0, m = clamp(0.75 * Math.sin(t * 0.31 + s) * smooth(0.2, 0.8, Math.abs(Math.sin(t * 0.19 + s * 2))) + v * 0.95 * smooth(0.35, 0.6, Math.sin(t * 0.27 + s * 1.3)), -1.2, 1.2); // a ratos mira a quien lleva al lado
  T.pel.set(0, 0.605, 0.035); rot(T.pq, -0.14, 0, 0); rot(T.cq, 0.02 + 0.014 * u, m * 0.22, 0.02 * d); rot(T.hq, 0.10 + 0.10 * Math.sin(t * 0.43 + s), m, 0.03 * d);
  if (tabla) { T.fL.set(0.20, y, 0.60 + 0.012 * d); T.fR.set(-0.19, y, 0.38 + 0.012 * d); rot(T.fqL, -0.05 * u, -0.30, 0); rot(T.fqR, -0.05 * u, -0.62, 0); T.kL.set(0.05, 0.4, 1); T.kR.set(-0.3, 0.4, 1); }
  else { T.fL.set(0.13, y + 0.006 * u, 0.495 + 0.016 * d); T.fR.set(-0.13, y - 0.006 * u, 0.495 - 0.016 * d); rot(T.fqL, -0.05 + 0.03 * d, 0.05, 0); rot(T.fqR, -0.05 - 0.03 * d, -0.05, 0); T.kL.set(0.12, 0.35, 1); T.kR.set(-0.12, 0.35, 1); }
  for (const [B, l] of T.dos) { B.h.set(l * 0.225, 0.92, 0.435); B.g.set(-l, 0.05, 0.10); B.e.set(l * 0.55, -0.8, -0.35); B.ag = B.w = B.dr = 1; B.n = B.pm = B.cl = 0; }
}

export class Silla {
  constructor(G) { this.G = G; this.on = false; this.con = null; this.cola = 0; this.M = new Matrix4(); this.vai = 0; this.az = this.el = this.va = this.ve = 0; this.zoom = 1; this.ver = 0; }

  /** l: remonte de Props.lifts; sube: hacia la estación de arriba. */
  toma(l, sube) {
    const G = this.G, r = G.player.r, s = G.player.slot; this.suelta(); this.l = l; this.sube = sube; this.dep = r.sport; if (r.sport !== 'ski' && r.sport !== 'board') G.forceSport(r, 'foot'); // con ruedas, motor o trineo, el aparato viaja aparte
    r.rag = null; r.mode = 'silla'; r.gesto = enSilla; r.semilla = 1.7; r.grab = r.tuck = r.lean = r.skid = r.comp = r.charge = 0; r.boosting = false; s.av.first = true; this.on = true; l.yo = 0; this.ver = 0; this.vai = 0.10; this.t = 0; this.pol = 0;
    s.sinMochila = true; G.riders._pal(s); G.tricks.reset(); G.clearRewind(); G.still = false; G.player.slot.ge.risa = 1.6;
    if (!l.cab && sube) { const c = (this.con = G.gente._pers(Math.random() < 0.6 ? 'ski' : 'board', 1, enSilla)); if (c) { c.slot.sinMochila = true; G.riders._pal(c.slot); c.r.mode = 'silla'; c.x = c.r.sport === 'board' || r.sport === 'board' ? 0.7575 : 0.2525; c.r.vecino = -1; r.vecino = 1; } } if (!this.con) r.vecino = 0;
    this.planos = this._guion(); this._plano(0); G.flash(); G.audio.whoosh(0.6); G.ui.toast(l.name); this.update(1e-4);
  }
  /** Los planos del viaje: por dónde va la silla, cuánto dura y desde dónde se mira. Entre uno y otro se salta un trozo de cable. */
  _guion() {
    const { l, sube } = this, { hf } = this.G, L = l.L, S = Math.sin(l.a), C = Math.cos(l.a), o = sube ? l.off : -l.off, alto = (t) => { const x = l.x0 + S * t + C * o, z = l.z0 + C * t - S * o; return l.cable(t) - 3 - hf.base(x, z); };
    const busca = (u, v) => { let m = -1, e = u; for (let t = u; t < v; t += 12) { const h = Math.min(alto(t), alto(t + (sube ? 30 : -30))); if (h > m) { m = h; e = t; } } return e; }, d = (t) => (sube ? t : 2 * L - t), ini = 13, fin = 11; // donde más se despega del suelo
    const k = sube ? 1 : -1, A = sube ? ini : L - ini, B = busca(L * 0.22, L * 0.45), D = busca(L * 0.52, L * 0.80), Z = sube ? L - fin - VEL * 5 : fin + VEL * 5, [p, q] = sube ? [B, D] : [D, B];
    return [
      { d: d(A), T: 4.6, fuera: { az: 0.62, el: 0.02, D: 4.3, giro: 0.05, fov: 46 } },
      { d: d(p), T: 9.5, mira: [[0, 0.1, -0.62], [0.22, 0.0, -0.30], [0.5, k * 0.95, -0.12], [0.78, k * 1.15, -0.22], [1, 0.35, -0.10]] },
      { d: d(q), T: 6.5, fuera: { az: 2.35, el: 0.30, D: 9.5, giro: -0.07, fov: 50 } },
      { d: d(Z), T: 5, mira: [[0, -0.5, -0.2], [0.5, 0, 0.02], [1, 0, 0.0]] },
    ];
  }
  _plano(n) { const P = this.planos[n]; if (!P) return false; this.n = n; this.p = P; this.t = 0; this.toca = false; this.az = this.el = 0; if (n) { this.G.eyeCut = true; this.G.settle(); this.G.player.slot.av.first = true; if (this.con) this.con.slot.av.first = true; } return true; }
  get dentro() { return this.ver ? this.ver === 1 : !this.p.fuera; }
  /** Cambia entre ir dentro y verse desde fuera, y ya no se mueve de ahí. */
  cambia() { this.ver = this.dentro ? 2 : 1; this.toca = false; this.az = this.el = 0; this.G.eyeCut = true; this.G.ui.toast(this.ver === 1 ? 'Primera persona' : 'Desde fuera'); }

  _sienta(r, x) {
    const m = this.M, e = m.elements, l = this.l; r.p.set(x, PIES, 0).applyMatrix4(m); r.q.setFromRotationMatrix(m); r.yaw = l.a + (this.sube ? 0 : Math.PI); r.n.set(0, 1, 0); r.mode = 'silla'; r.speed = VEL; void e;
    const t = this.sube ? this.d : 2 * l.L - this.d, vy = (l.cable(Math.min(l.L, t + 1)) - l.cable(Math.max(0, t - 1))) / 2; r.v.set(Math.sin(r.yaw), this.sube ? vy : -vy, Math.cos(r.yaw)).normalize().multiplyScalar(VEL);
  }
  update(dt) {
    if (!this.on && this.cola <= 0) return; const { G, l } = this, r = G.player.r; this.t += dt;
    if (this.on && this.t >= this.p.T && !this._plano(this.n + 1)) { this.deja(); return; }
    if (this.on) this.d = this.p.d + VEL * this.t; else this.d += VEL * dt;
    const tm = U.uTime.value + dt, u = this.sube ? this.d : 2 * l.L - this.d; l.mas = this.d - tm * (l.cab ? 7 : 3.2); this.vai *= Math.exp(-0.45 * dt); l.vaiven = this.vai * Math.sin(this.t * 2.2);
    // Al pasar por un poste, la pinza traquetea sobre las poleas y la silla se queda columpiando.
    const p = l.postes.some((q) => Math.abs(q.s - u) < 1.5); if (p && this.on) { this.pol -= VEL * dt; this.vai = Math.min(0.05, this.vai + dt * 0.10); G.cam.shake = Math.max(G.cam.shake, 0.16); if (this.pol < 0) { this.pol = 0.389; G.audio.polea(1); G.input.buzz(0.10, 18); } }
    G.props.silla(l, 0, tm, this.M); if (this.on) this._sienta(r, PLAZA); if (this.con) this._sienta(this.con.r, this.con.x);
    if (!this.on) { this.cola -= dt; if (this.cola <= 0) this.suelta(); }
  }
  camara(dt) {
    const { G, l, p: P } = this, c = G.cam, s = G.player.slot, r = G.player.r, I = G.input, k = clamp(this.t / P.T), T = Math.abs(I.camX) + Math.abs(I.camY) > 5e-4; if (T) this.toca = true; c.ve = 0.55; c.ready = true; c.dist = 5; const Y = r.yaw; let yw; void l;
    if (this.dentro) {
      s.fp = true; if (T) { this.va = clamp(this.va + I.camX, -2.2, 2.2); this.ve = clamp(this.ve - I.camY, -1.25, 0.75); } else if (!this.toca) { const m = P.mira || [[0, 0, -0.2], [1, 0, -0.2]]; let i = 0; while (i < m.length - 2 && m[i + 1][0] < k) i++; const f = smooth(m[i][0], m[i + 1][0], k), e = this.t < 0.1 ? 1 : 1 - Math.exp(-2.6 * dt); this.va = lerp(this.va, lerp(m[i][1], m[i + 1][1], f), e); this.ve = lerp(this.ve, lerp(m[i][2], m[i + 1][2], f), e); }
      yw = Y + this.va; b.set(Math.sin(yw) * Math.cos(this.ve), Math.sin(this.ve), Math.cos(yw) * Math.cos(this.ve)); a.set(PLAZA, PIES + OJOS, 0.06).applyMatrix4(this.M).addScaledVector(b, 0.09); b.add(a); const e = this.M.elements; c.pos.copy(a); c.pitch = this.ve; c._place(a, b, 80, Math.asin(clamp(e[1], -1, 1)) * 0.6, dt);
    } else {
      s.fp = false; const F = P.fuera || { az: 0.62, el: 0.06, D: 5, giro: 0.04, fov: 48 }; if (T) { this.az += I.camX; this.el = clamp(this.el + I.camY, -0.9, 1.1); } this.zoom = clamp(this.zoom * (1 + I.zoom * 0.09), 0.6, 2.2);
      const z = Y + F.az + this.az + F.giro * this.t, el = clamp(F.el + this.el, -0.9, 1.3), D = F.D * this.zoom; a.set(0, -2.12, 0.12).applyMatrix4(this.M); b.set(Math.sin(z) * Math.cos(el), Math.sin(el), Math.cos(z) * Math.cos(el)).multiplyScalar(D).add(a); b.y = Math.max(b.y, c._floor(b.x, b.z, 0.7)); c.pos.copy(b); yw = z + Math.PI; c._place(b, a, F.fov, 0, dt);
    }
    c.yaw = yw; c.az = 0;
  }
  _vuelve() { const { G } = this, r = G.player.r, s = G.player.slot; this.on = false; r.gesto = null; r.vecino = 0; s.fp = false; s.sinMochila = false; G.riders._pal(s); G.forceSport(r, this.dep); r.mode = 'ground'; s.av.first = true; }
  /** Se acabó el viaje: a la salida de la estación, deslizando. */
  deja() {
    if (!this.on) return; const { G, l } = this, { hf } = G, r = G.player.r, [x, z] = this.sube ? l.to : l.from; this._vuelve(); this.suelta();
    const gx = hf.base(x + 8, z) - hf.base(x - 8, z), gz = hf.base(x, z + 8) - hf.base(x, z - 8), y = Math.atan2(-gx, -gz); r.place(x + Math.sin(y) * 12, z + Math.cos(y) * 12, y, r.S.kind === 'snow' ? 2.5 : 0); G.clearRewind(); G.settle(); G.flash(); G.cam.cut(); G.audio.sting('sitio');
  }
  /** Al vacío: la silla sigue sola. */
  salta() {
    if (!this.on) return; const { G, l } = this, { hf } = G, r = G.player.r, h = r.p.y - hf.base(r.p.x, r.p.z); if (l.cab || h > 13) { G.ui.toast(l.cab ? 'De la cabina no se salta' : 'Demasiado alto para saltar'); return; }
    const { x, y, z } = r.p, gx = hf.base(x + 6, z) - hf.base(x - 6, z), gz = hf.base(x, z + 6) - hf.base(x, z - 6), w = Math.atan2(-gx, -gz); this._vuelve(); if (h > 1.6) r.place(x, z, w, 3.5, y); else r.place(x, z, w, 3); G.clearRewind(); G.settle(); G.cam.cut(); G.audio.leave(1); G.input.buzz(0.4, 60); this.vai = 0.14; this.cola = 16;
  }
  /** Fuera del viaje sin llegar a ningún sitio: quien llama coloca luego al deportista. */
  corta() { if (this.on) this._vuelve(); this.suelta(); }
  /** La silla vuelve a ser una más y quien iba al lado se va. */
  suelta() { this.cola = 0; if (this.con) { this.G.removeBot(this.con); this.con = null; } if (this.l) { this.l.yo = -1; this.l.vaiven = 0; } }
}
void damp;
