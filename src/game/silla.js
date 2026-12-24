// Subir en remonte sin salirse del juego: se toma la silla que pasa, se mira el valle con los pies colgando y se baja uno en la otra punta. Con prisa, un botón lleva hasta allí; con ganas, se salta desde la silla.
import { Vector3, Matrix4, Quaternion } from '../../vendor/three/three.module.min.js';
import { U } from '../gfx/shared.js';
import { clamp, lerp, smooth } from '../core/util.js';
import { encuadra } from './camera.js';
import { icon } from '../ui/icons.js';
import { raiz, cuelga } from '../rider/pose.js';
import { Cabina, SUELO, BARRA, ANILLA } from '../world/cabina.js';

const V = () => new Vector3(), a = V(), b = V(), Y = new Vector3(0, 1, 0), Q = new Quaternion();
const PIES = -2.97, OJOS = 1.29, PLAZA = -0.2525, VEL = 5, VEL_CAB = 8; // de la pinza del cable a los reposapiés; de ahí a los ojos; a qué lado se sienta quien juega; metros por segundo
const HUECO = [-0.30, 0.30], GENTE = [[0.72, -0.55, Math.PI / 2], [-0.72, -0.80, -Math.PI / 2], [0.43, 0.60, 0.25]]; // en la cabina: dónde va quien juega y dónde el pasaje, con hacia dónde mira

/** Sentado en la silla: espalda en el respaldo, manos en la barra, pies en el reposapiés y la cabeza de paseo. */
export function enSilla(T, t, rot, av) {
  const s = this.semilla || 0, u = Math.sin(t * 1.5 + s), d = Math.sin(t * 0.83 + s * 3), tabla = this.sport === 'board', y = this.S.kind === 'snow' ? 0.15 : 0.11; raiz(); T.rp = T.rr = T.gy = 0; av.hombros();
  const v = this.vecino || 0, m = clamp(0.75 * Math.sin(t * 0.31 + s) * smooth(0.2, 0.8, Math.abs(Math.sin(t * 0.19 + s * 2))) + v * 0.95 * smooth(0.35, 0.6, Math.sin(t * 0.27 + s * 1.3)), -1.2, 1.2); // a ratos mira a quien lleva al lado
  T.pel.set(0, 0.605, 0.035); rot(T.pq, -0.14, 0, 0); rot(T.cq, 0.02 + 0.014 * u, m * 0.22, 0.02 * d); rot(T.hq, 0.10 + 0.10 * Math.sin(t * 0.43 + s), m, 0.03 * d);
  if (tabla) { T.fL.set(0.20, y, 0.60 + 0.012 * d); T.fR.set(-0.19, y, 0.38 + 0.012 * d); rot(T.fqL, -0.05 * u, -0.30, 0); rot(T.fqR, -0.05 * u, -0.62, 0); T.kL.set(0.05, 0.4, 1); T.kR.set(-0.3, 0.4, 1); }
  else { T.fL.set(0.13, y + 0.006 * u, 0.495 + 0.016 * d); T.fR.set(-0.13, y - 0.006 * u, 0.495 - 0.016 * d); rot(T.fqL, -0.05 + 0.03 * d, 0.05, 0); rot(T.fqR, -0.05 - 0.03 * d, -0.05, 0); T.kL.set(0.12, 0.35, 1); T.kR.set(-0.12, 0.35, 1); }
  for (const [B, l] of T.dos) { const j = l === this.codo; B.h.set(l * (j ? 0.125 : 0.225), 0.92, 0.435); B.g.set(-l, 0.05, 0.10); B.e.set(l * (j ? 0.10 : 0.55), -0.8, j ? -0.15 : -0.35); B.ag = B.w = B.dr = 1; B.n = B.pm = B.cl = 0; } // del lado de quien va pegado, la mano más adentro y el codo bajo
}

/** De pie en la cabina: una mano en el pasamanos, o en el asidero si queda a mano (r.asa: dónde, visto desde sus pies), el peso en una pierna y la vista en las ventanas. */
export function enCabina(T, t, rot, av) {
  const s = this.semilla || 0, u = Math.sin(t * 1.5 + s), d = Math.sin(t * 0.55 + s * 2), l = s % 2 < 1 ? 1 : -1, m = clamp(0.8 * Math.sin(t * 0.23 + s) * smooth(0.2, 0.8, Math.abs(Math.sin(t * 0.17 + s * 2))), -1, 1); raiz(); T.rp = T.rr = T.gy = T.hom = 0;
  T.fL.set(0.15, 0.09, 0.05); T.fR.set(-0.15, 0.09, -0.05); rot(T.fqL, 0, 0.22, 0); rot(T.fqR, 0, -0.24, 0); T.kL.set(0.2, 0, 1); T.kR.set(-0.2, 0, 1);
  T.pel.set(0.03 * l + 0.012 * d, 0.925, -0.01); rot(T.pq, 0.03, -0.05 * l, 0.06 * l); rot(T.cq, 0.07 + 0.012 * u, 0.10 * d + 0.15 * m, -0.04 * l); rot(T.hq, 0.10 + 0.06 * Math.sin(t * 0.31 + s), m, 0.02 * d); av.hombros();
  for (const [B, q] of T.dos) { B.pm = B.dr = B.cl = 0; if (this.asa ? q > 0 : q === l && !this.libre) { if (this.asa) { B.h.set(this.asa.x, this.asa.y, this.asa.z); B.g.set(-1, 0, 0.1); B.e.set(0.7, -0.6, -0.2); } else { B.h.set(q * 0.24, BARRA, 0.33); B.g.set(-q, 0, 0.15); B.e.set(q * 0.5, -0.8, -0.4); } B.ag = B.w = 1; B.n = 0; } else cuelga(B, q, 1, 0.05 + 0.02 * u, 0.30, 0.17); }
}

export class Silla {
  constructor(G) { this.G = G; this.on = false; this.con = []; this.cola = 0; this.M = new Matrix4(); this.vai = 0; this.az = this.el = this.va = this.ve = 0; this.zoom = 1; this.ver = 0; }

  /** l: remonte de Props.lifts; sube: hacia la estación de arriba; estreno: el final del viaje con el que empieza la primera partida. */
  toma(l, sube, estreno = false) {
    const G = this.G, r = G.player.r, s = G.player.slot; this.suelta(); this.estreno = estreno; this.l = l; this.sube = sube; this.dep = r.sport; this.v = l.cab ? VEL_CAB : VEL; if (l.cab || (r.sport !== 'ski' && r.sport !== 'board')) G.forceSport(r, 'foot'); // con ruedas, motor o trineo, el aparato viaja aparte; en la cabina, las tablas van en el portaesquís
    r.rag = null; r.mode = 'silla'; r.gesto = l.cab ? enCabina : enSilla; r.libre = l.cab; r.semilla = 1.7; r.grab = r.tuck = r.lean = r.skid = r.comp = r.charge = 0; r.boosting = false; s.av.first = true; this.on = true; l.yo = 0; this.ver = 0; this.vai = 0.10; this.t = 0; this.pol = 0;
    s.sinMochila = true; G.riders._pal(s); G.tricks.reset(); G.clearRewind(); G.still = false; G.player.slot.ge.risa = 1.6;
    // Compañía: alguien en la plaza de al lado o tres personas repartidas por las ventanas.
    r.vecino = r.codo = 0; const pasa = (dep, gesto, x, y, z, giro) => { const c = G.gente._pers(dep, 1, gesto); if (!c) return null; c.slot.sinMochila = c.slot.solid = true; G.riders._pal(c.slot); c.r.mode = 'silla'; c.sitio = [x, y, z, giro]; this.con.push(c); return c; };
    if (l.cab) { this.cab ||= new Cabina(G); GENTE.forEach(([x, z, a], i) => { const c = pasa('foot', enCabina, x, SUELO, z, a); if (c) { c.r.semilla = i * 2.3 + 0.4; c.r.asa = null; if (i === 2) { const X = ANILLA[0] - x, Z = ANILLA[2] - z; c.r.asa = { x: X * Math.cos(a) - Z * Math.sin(a), y: ANILLA[1], z: X * Math.sin(a) + Z * Math.cos(a) }; } } }); } else if (sube) { const d = Math.random() < 0.6 ? 'ski' : 'board', c = pasa(d, enSilla, d === 'board' || r.sport === 'board' ? 0.7575 : 0.2525, PIES, 0, 0); if (c) { c.r.vecino = -1; r.vecino = 1; if (c.sitio[0] < 0.5) { c.r.codo = -1; r.codo = 1; } } }
    this.planos = estreno ? this._llegada() : this._guion(); this._plano(0); G.flash(); if (estreno) G.ui.banner(`${icon('lift')}<p><b>Valdenieve</b><small>La primera silla de la mañana</small></p>`, 4400); else { G.audio.whoosh(0.6); G.ui.toast(l.name); } this.update(1e-4);
    const u = G.save.d.tut; if (!((u.silla || 0) >= 2)) { u.silla = (u.silla || 0) + 1; G.save.soon(); G.ui.tips.unshift({ h: l.cab ? 'Mira a tu alrededor mientras sube. ¿Con prisa? «Llegar ya».' : 'Mira a tu alrededor mientras sube. ¿Con prisa? «Llegar ya», o salta de la silla en marcha.', t: 7, done: () => !this.on, silla: true }); }
  }
  /** Los planos del viaje: por dónde va la silla, cuánto dura y desde dónde se mira. Entre uno y otro se salta un trozo de cable. */
  _guion() {
    const { l, sube } = this, { hf } = this.G, L = l.L, S = Math.sin(l.a), C = Math.cos(l.a), o = sube ? l.off : -l.off, alto = (t) => { const x = l.x0 + S * t + C * o, z = l.z0 + C * t - S * o; return l.cable(t) - 3 - hf.base(x, z); };
    const busca = (u, v) => { let m = -1, e = u; for (let t = u; t < v; t += 12) { const h = Math.min(alto(t), alto(t + (sube ? 30 : -30))); if (h > m) { m = h; e = t; } } return e; }, d = (t) => (sube ? t : 2 * L - t), ini = 13, fin = 11; // donde más se despega del suelo
    const k = sube ? 1 : -1, W = this.v, A = sube ? ini : L - ini, B = busca(L * 0.22, L * 0.45), D = busca(L * 0.52, L * 0.80), Z = sube ? L - fin - W * 5 : fin + W * 5, [p, q] = sube ? [B, D] : [D, B];
    if (l.cab) return [
      { d: d(A), T: 4.6, fuera: { az: 0.55, el: 0.05, D: 9.5, giro: 0.05, fov: 46 } },
      { d: d(p), T: 11, mira: [[0, -0.55, -0.30], [0.30, -1.35, -0.22], [0.62, -2.35, -0.18], [0.85, -2.75, -0.12], [1, -2.6, -0.06]] },
      { d: d(q), T: 6, fuera: { az: -0.85, el: 0.10, D: 15, giro: 0.06, fov: 50 } },
      { d: d(Z), T: 5, mira: [[0, 0.45, -0.1], [0.5, 0.1, 0.02], [1, 0, 0.04]] },
    ];
    return [
      { d: d(A), T: 4.6, fuera: { az: 0.62, el: 0.02, D: 4.3, giro: 0.05, fov: 46 } },
      { d: d(p), T: 9.5, mira: [[0, 0.1, -0.62], [0.22, 0.0, -0.30], [0.5, k * 0.95, -0.12], [0.78, k * 1.15, -0.22], [1, 0.35, -0.10]] },
      { d: d(q), T: 6.5, fuera: { az: -0.72, el: 0.15, D: 7.2, giro: 0.06, fov: 52 } },
      { d: d(Z), T: 5, mira: [[0, -0.5, -0.2], [0.5, 0, 0.02], [1, 0, 0.0]] },
    ];
  }
  /** Los últimos metros de un tirón y desde dentro: las tablas colgando sobre la nieve, el valle bajo las nubes a la espalda y la estación de arriba, que se acerca. */
  _llegada() { const T = 16; return [{ d: this.l.L - 11 - this.v * T, T, mira: [[0, 0.04, -0.74], [0.17, 0, -0.62], [0.33, 0.1, -0.06], [0.55, 1.72, -0.07], [0.70, 1.85, -0.05], [0.88, 0.1, 0.0], [1, 0, 0.04]] }]; }
  _plano(n) { const P = this.planos[n]; if (!P) return false; this.n = n; this.p = P; this.t = 0; this.toca = false; this.az = this.el = 0; if (n) { this.G.eyeCut = true; this.G.settle(); this.G.player.slot.av.first = true; for (const c of this.con) c.slot.av.first = true; } return true; }
  _dentro() { return this.ver ? this.ver === 1 : !this.p.fuera; }
  /** Cambia entre ir dentro y verse desde fuera, y ya no se mueve de ahí. */
  cambia() { this.ver = this._dentro() ? 2 : 1; this.toca = false; this.az = this.el = 0; this.G.eyeCut = true; this.G.ui.toast(this.ver === 1 ? 'Primera persona' : 'Desde fuera'); }

  /** Coloca a alguien en su plaza; giro: hacia dónde está vuelto dentro de la cabina. */
  _sienta(r, x, y, z, giro) {
    const m = this.M, l = this.l, W = this.v; r.p.set(x, y, z).applyMatrix4(m); r.q.setFromRotationMatrix(m); if (giro) r.q.multiply(Q.setFromAxisAngle(Y, giro)); r.yaw = l.a + (this.sube ? 0 : Math.PI) + giro; r.n.set(0, 1, 0); r.mode = 'silla'; r.speed = W;
    const t = this.sube ? this.d : 2 * l.L - this.d, vy = (l.cable(Math.min(l.L, t + 1)) - l.cable(Math.max(0, t - 1))) / 2; r.v.set(Math.sin(r.yaw - giro), this.sube ? vy : -vy, Math.cos(r.yaw - giro)).normalize().multiplyScalar(W); if (l.cab) r.v.multiplyScalar(0.02); // dentro no da el aire
  }
  update(dt) {
    if (!this.on && this.cola <= 0) return; const { G, l } = this, r = G.player.r; this.t += dt;
    if (this.on && this.t >= this.p.T && !this._plano(this.n + 1)) { this.deja(); return; }
    if (this.on) this.d = this.p.d + this.v * this.t; else this.d += this.v * dt;
    const tm = U.uTime.value + dt, u = this.sube ? this.d : 2 * l.L - this.d; l.mas = this.d - tm * (l.cab ? 7 : 3.2); this.vai *= Math.exp(-0.45 * dt); l.vaiven = this.vai * Math.sin(this.t * 2.2);
    // Al pasar por un poste, la pinza traquetea sobre las poleas y la silla se queda columpiando.
    const p = l.postes.some((q) => Math.abs(q.s - u) < 1.5); if (p && this.on) { this.pol -= this.v * dt; this.vai = Math.min(0.05, this.vai + dt * 0.10); G.cam.shake = Math.max(G.cam.shake, l.cab ? 0.09 : 0.16); if (this.pol < 0) { this.pol = 0.389; G.audio.polea(l.cab ? 0.6 : 1); G.input.buzz(0.10, 18); } }
    G.props.silla(l, 0, tm, this.M); if (this.on) l.cab ? this._sienta(r, HUECO[0], SUELO, HUECO[1], this.va) : this._sienta(r, PLAZA, PIES, 0, 0); for (const c of this.con) this._sienta(c.r, ...c.sitio); l.dentro = this.on && !!l.cab && this._dentro(); this.cab?.pon(this.M, l.dentro, dt, tm);
    if (!this.on) { this.cola -= dt; if (this.cola <= 0) this.suelta(); }
  }
  camara(dt) {
    const { G, l, p: P } = this, c = G.cam, s = G.player.slot, r = G.player.r, I = G.input, k = clamp(this.t / P.T), gx = I.camX - I.steer * 1.7 * dt, gy = I.camY - I.fwd * 1.1 * dt, T = Math.abs(gx) + Math.abs(gy) > 5e-4; if (T) this.toca = true; // también se mira con la palanca: no hay nada que dirigir
    c.ve = 0.55; c.ready = true; c.dist = 5; const R = l.a + (this.sube ? 0 : Math.PI); let yw;
    if (this._dentro()) {
      s.fp = true; if (T) { this.va = clamp(this.va + gx, l.cab ? -3.6 : -2.2, l.cab ? 3.6 : 2.2); this.ve = clamp(this.ve - gy, -1.25, 0.75); } else if (!this.toca) { const m = P.mira || [[0, 0, -0.2], [1, 0, -0.2]]; let i = 0; while (i < m.length - 2 && m[i + 1][0] < k) i++; const f = smooth(m[i][0], m[i + 1][0], k), e = this.t < 0.1 ? 1 : 1 - Math.exp(-2.6 * dt); this.va = lerp(this.va, lerp(m[i][1], m[i + 1][1], f), e); this.ve = lerp(this.ve, lerp(m[i][2], m[i + 1][2], f), e); }
      yw = R + this.va; b.set(Math.sin(yw) * Math.cos(this.ve), Math.sin(this.ve), Math.cos(yw) * Math.cos(this.ve)); (l.cab ? a.set(HUECO[0], SUELO + 1.65, HUECO[1]) : a.set(PLAZA, PIES + OJOS, 0.06)).applyMatrix4(this.M).addScaledVector(b, 0.09); b.add(a); const e = this.M.elements; c.pos.copy(a); c.pitch = this.ve; c._place(a, b, encuadra(82), Math.asin(clamp(e[1], -1, 1)) * 0.6, dt, 0.5);
    } else {
      s.fp = false; const F = P.fuera || { az: 0.62, el: 0.06, D: 5, giro: 0.04, fov: 48 }; if (T) { this.az += gx; this.el = clamp(this.el + gy, -0.9, 1.1); } this.zoom = clamp(this.zoom * (1 + I.zoom * 0.09), 0.6, 2.2);
      const z = R + F.az + this.az + F.giro * this.t, el = clamp(F.el + this.el, -0.9, 1.3), D = F.D * this.zoom; a.set(0, l.cab ? -3.1 : -2.12, 0.12).applyMatrix4(this.M); b.set(Math.sin(z) * Math.cos(el), Math.sin(el), Math.cos(z) * Math.cos(el)).multiplyScalar(D).add(a); b.y = Math.max(b.y, c._floor(b.x, b.z, 0.7)); c.pos.copy(b); yw = z + Math.PI; c._place(b, a, F.fov, 0, dt, 0);
    }
    c.yaw = yw; c.az = 0;
  }
  _vuelve() { const { G } = this, r = G.player.r, s = G.player.slot; this.on = false; r.gesto = null; r.vecino = r.codo = 0; r.libre = false; s.fp = false; this.cab?.pon(this.M, false); s.sinMochila = false; G.riders._pal(s); G.forceSport(r, this.dep); r.mode = 'ground'; s.av.first = true; }
  /** Se acabó el viaje: a la salida de la estación, deslizando. */
  deja() {
    if (!this.on) return; const { G, l } = this, { hf } = G, r = G.player.r, [x, z] = this.sube ? l.to : l.from; if (this.estreno) { this.estreno = false; G.spawn('loma', true); G.cam.dist = 26; G.flash(); G.audio.sting('sitio'); return; } this._vuelve(); this.suelta();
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
  suelta() { this.cola = 0; for (const c of this.con) this.G.removeBot(c); this.con.length = 0; if (this.l) { this.l.yo = -1; this.l.vaiven = 0; this.l.dentro = false; } }
}
