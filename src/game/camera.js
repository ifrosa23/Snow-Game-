// Cámara de seguimiento: persecución, primera persona, vuelo, caída, a pie, órbita y tomas de presentación.
import { Vector3, Quaternion } from '../motor/mates.js';
import { clamp, lerp, smooth, damp, wrapPi } from '../core/util.js';
import { VP } from '../core/pantalla.js';

const V = () => new Vector3(), d = V(), t = V(), u = V(), a = V(), b = V(), Y = new Vector3(0, 1, 0), q = new Quaternion(), qr = new Quaternion(), Z = new Vector3(0, 0, 1), nn = V();

// En primera persona se mira algo hacia abajo para que se vean manos, manillar y puntas de las tablas.
const FP = { ski: [0.28, 0.08, 0.11], board: [0.34, 0.04, 0.10], bike: [0.46, 0.16, 0.02, 10], moto: [0.46, 0.16, 0.06, 8], sled: [0.26, 0.04, 0.07] }, FV = { wing: [0.10, 0.12, 0.09], rocket: [0.10, 0.12, 0.09], para: [0.20, 0, 0.06], speed: [0.24, 0, 0.06] }, F0 = [0.06, 0, 0], hb = {}; // [inclinación, atrás, arriba, grados de más]

/** Campo de visión para esta pantalla. Está pensado para 16:9; en una más ancha se cierra algo, que si no los lados se estiran como en un ojo de pez. */
export const encuadra = (fov) => { const A = VP.w / VP.h; return A > 1.78 ? (Math.atan(Math.tan((fov * Math.PI) / 360) * Math.pow(1.78 / A, 0.75)) * 360) / Math.PI : fov; };

export class Camera {
  constructor(cam, world) {
    this.c = cam; this.W = world; this.pos = V(); this.look = V(); this.yaw = 0; this.pitch = 0; this.dist = 5; this.fov = 62; this.roll = 0;
    this.mode = 0; // 0 cerca, 1 lejos, 2 primera persona
    this.az = 0; this.el = 0; this.idle = 9; this.zoomK = 1; this.shake = 0; this.kick = 0; this.t = 0; this.back = false; this.ready = false; this.lag = V(); this.shakeK = 1; this.orbit = null; this.up = 1.5; this.slowT = 0; this.lift = 0; this.pull = 1; this.vs = this.va = 0; this.mira = 0;
  }
  cut() { this.ready = this.mirando = false; this.az = this.el = 0; }
  bump(k) { this.golpe?.(k); this.shake = Math.min(1.4, this.shake + k); this.kick = Math.min(1, this.kick + k * 0.6); if (this.mu) this.mu.v -= Math.min(1.5, k * 1.7); }
  /** Lo que nota quien lleva la cámara, que baja con el deportista: un muelle amortiguado recoge los baches, los aterrizajes y el traqueteo de la nieve dura; en llano, el pulso de tenerla en la mano. */
  _nota(dt, r, k) {
    const m = (this.mu ||= { y: 0, v: 0, x: 0, u: 0, z: 0 }), g = r.mode === 'ground' || r.mode === 'grind', sp = r.speed, f = r.sf || {}; if (dt < 1e-4) return m;
    const b = g ? clamp(r.bache || 0, -26, 26) * k : 0; // m/s²: unas décimas en pista, 3 o 4 en los baches y más de 15 al caer
    const N = Math.max(1, Math.ceil(dt / 0.012)), h = dt / N; for (let i = 0; i < N; i++) { m.v += (-300 * m.y - 17 * m.v - 1.9 * b) * h; m.y += m.v * h; m.u += (-260 * m.x - 15 * m.u + (Math.random() - 0.5) * Math.abs(b) * 9) * h; m.x += m.u * h; }
    m.y = clamp(m.y, -0.24, 0.16); m.x = clamp(m.x, -0.10, 0.10); m.z = g && r.S.kind !== 'foot' ? smooth(9, 40, sp) * (0.10 + 0.42 * (f.ice || 0) + 0.5 * (f.rock || 0) + 0.10 * (1 - (f.pow || 0))) : 0; return m;
  }

  /** recta: qué parte de la inclinación se hace bajando el cuadro en vez de girando la cámara. Es el objetivo descentrado de los fotógrafos de arquitectura: abetos, postes y casas de los lados siguen de pie aunque se mire cuesta abajo. Sin ella, el desplazamiento del cuadro lo lleva quien llama. */
  _place(pos, look, fov, roll, dt, recta) {
    const c = this.c; this.t += dt;
    // Temblor: ruido suave que no marea.
    this.shake = damp(this.shake, 0, 5.5, dt); this.kick = damp(this.kick, 0, 7, dt);
    const s = this.shake * this.shakeK, T = this.t * 31; c.position.copy(pos);
    { const h = (0.35 + 0.65 * (1 - Math.min(1, this.ve || 0))) * this.shakeK, A = this.t; if (h > 0.01 && !this.orbit) { c.position.x += Math.sin(A * 1.9) * 0.010 * h; c.position.y += (Math.sin(A * 1.3 + 1) + 0.5 * Math.sin(A * 3.1)) * 0.009 * h; look = nn.copy(look); look.x += Math.sin(A * 1.1 + 3) * 0.022 * h; look.y += Math.sin(A * 1.47) * 0.020 * h; } } // pulso
    if (s > 0.002) c.position.add(a.set(Math.sin(T * 1.13) + Math.sin(T * 0.61), Math.sin(T * 0.97 + 2) + Math.sin(T * 0.53), Math.sin(T * 1.31 + 4)).multiplyScalar(s * 0.045));
    c.up.copy(Y); c.lookAt(look); let g = 0; if (recta) { a.copy(look).sub(c.position); g = Math.tan(0.42 * Math.tanh((Math.atan2(a.y, Math.hypot(a.x, a.z)) * recta) / 0.42)); c.rotateX(-Math.atan(g)); }
    if (roll) { qr.setFromAxisAngle(Z, roll); c.quaternion.multiply(qr); }
    if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; }
    if (g) { const k = 1 / (2 * Math.tan((c.fov * Math.PI) / 360)); c.setViewOffset(VP.w, VP.h, (g * Math.sin(roll) * k * VP.w) / c.aspect, -g * Math.cos(roll) * k * VP.h, VP.w, VP.h); } else { if (recta !== undefined && c.view?.enabled) c.clearViewOffset(); c.updateProjectionMatrix(); }
    c.updateMatrixWorld(true);
  }
  /** Hacia dónde merece la pena mirar desde aquí: lejos, con montaña al fondo y, si está bajo, cerca del sol. */
  _vista(r, sol) {
    const { hf, props: P } = this.W, y0 = r.p.y + 1.8, casa = (g) => { const x = Math.sin(g), z = Math.cos(g); let c = 0; if (P) for (let s = -7; s < 22; s += 1.5) if (P.hitBox(r.p.x + x * s, y0, r.p.z + z * s, 0.8, hb)) c += s < 0 ? 0.25 : 0.12; return c; }; let best = -9, w = this.yaw; for (let i = 0; i < 24; i++) { const g = (i / 24) * Math.PI * 2, x = Math.sin(g), z = Math.cos(g); let cer = -1, lej = -1; for (let s = 12; s < 3600; s *= 1.28) { const e = (hf.base(r.p.x + x * s, r.p.z + z * s) - y0) / s; if (s < 220) cer = Math.max(cer, e); else lej = Math.max(lej, e); } const k = -casa(g) - 0.6 * casa(g + 0.5) - 0.6 * casa(g - 0.5) - 0.4 * (casa(g + 0.9) + casa(g - 0.9)) - Math.max(0, cer + 0.04) * 5 - Math.abs(lej - 0.05) * 1.6 + (sol && sol.y > -0.03 ? 0.34 * smooth(0.5, 0.15, sol.y) * smooth(0.1, 1, x * sol.x + z * sol.z) : 0) + 0.10 * Math.cos(g - this.yaw); if (k > best) { best = k; w = g; } } return w;
  }
  /** Altura mínima en un punto: la separación se mide en perpendicular, para que una pala muy inclinada no corte el encuadre. */
  _floor(x, z, gap) { const hf = this.W.hf; return hf.base(x, z) + gap / Math.max(0.4, hf.normal(x, z, 1.5, nn).y); }
  /** Parte del camino del jugador a la cámara que queda libre de casas. */
  _casa(p, d) { const { props: P, trees: T } = this.W; if (P) for (let i = 1; i <= 10; i++) { const x = p.x + (d.x * i) / 10, y = p.y + (d.y * i) / 10, z = p.z + (d.z * i) / 10; if (P.hitBox(x, y, z, 0.3, hb) || (i > 2 && T.roca(x, y, z, 0.35))) return Math.max(0.15, (i - 1) / 10); } return 1; }
  /** Impide que la cámara se meta en la nieve y que una loma tape al jugador. */
  _clear(pos, tgt, min = 0.8) {
    const W = this.W; let up = 0;
    for (const k of [0, 0.25, 0.5, 0.75]) { const x = lerp(pos.x, tgt.x, k), z = lerp(pos.z, tgt.z, k), y = lerp(pos.y, tgt.y, k), h = W.hf.base(x, z) + min * (1 - k * 0.8); if (y < h) up = Math.max(up, (h - y) / (1 - k)); }
    return up;
  }

  update(dt, r, slot, I, o = {}) {
    if (this.orbit) return this._orbit(dt, r);
    const v = r.v, hs = Math.hypot(v.x, v.z), sp = (this.ve = r.speed / 8, r.speed), M = r.mode, fly = M === 'fly', foot = M === 'foot', air = M === 'air', P = slot ? slot.av : null;
    // Giro manual: vuelve detrás tras un rato sin tocar.
    if (Math.abs(I.camX) + Math.abs(I.camY) > 0.0005) { this.az = wrapPi(this.az + I.camX); this.el = clamp(this.el + I.camY, -0.55, 1.05); this.idle = 0; } else this.idle += dt;
    this.zoomK = clamp(this.zoomK * (1 + I.zoom * 0.09), 0.6, 2.4);
    // Mirador: parado un rato, la cámara se abre, busca la vista y pasea despacio por ella.
    { const m = !!o.mirador && !(this.mode === 2) && (this.mirando || this.idle > 6); if (m && !this.mirando) { this.vis = this._vista(r, o.sol); this.tm = 0; this.vaz = 0; } this.mirando = m; this.mira = this.ready ? damp(this.mira, m ? 1 : 0, m ? 0.55 : 3.2, dt) : 0; if (m && this.idle > 5) { this.tm += dt; const e = wrapPi(this.vis + Math.sin(this.tm * 0.075) * 0.55 - this.yaw - this.az), q = clamp(e * 0.5, -0.16, 0.16); this.vaz = damp(this.vaz, q, 0.8, dt); this.az = wrapPi(this.az + this.vaz * dt); this.el = damp(this.el, 0, 0.4, dt); } else this.vaz = 0; }
    if (this.idle > 1.6 && sp > 2.5 && !foot) { this.az = damp(this.az, 0, 2.4, dt); this.el = damp(this.el, 0, 2.4, dt); }

    // Rumbo suavizado
    const want = foot ? (this.idle > 1.4 && sp > 1 ? r.yaw : this.yaw) : hs > 1.6 ? Math.atan2(v.x, v.z) : r.yaw;
    if (!this.ready) this.yaw = foot ? r.yaw : want;
    const rate = foot ? 1.3 : fly ? 4.2 : air ? 2.4 : lerp(2.6, 5.4, smooth(2, 14, sp));
    this.yaw = wrapPi(this.yaw + wrapPi(want - this.yaw) * (1 - Math.exp(-rate * dt)));
    if (foot && this.idle < 1.4) { this.yaw = wrapPi(this.yaw + this.az); this.az = 0; }

    const first = this.mode === 2 && P && M !== 'crash' && !o.noFirst;
    if (slot) slot.fp = !!first;
    const fvT = clamp(sp / 34), fov0 = o.portrait ? 78 : fly || this.mode === 1 ? 60 : 63, mu = this._nota(dt, r, M === 'crash' ? 0.5 : 1);
    let fov = fov0 + (fly || this.mode === 1 ? 17 : 21) * fvT * fvT * (3 - 2 * fvT) + (r.boosting ? 9 : 0) + this.kick * 5;

    if (first) {
      // Primera persona: ojos en la cabeza, mirada hacia donde se va.
      const h = P.p[3], gd = M === 'ground' || M === 'air', F = I.down('back') ? F0 : (gd ? FP : fly ? FV : hb)[r.sport] || F0; this.pitch = damp(this.pitch, hs > 1 ? Math.atan2(v.y, hs) : 0, 7, dt);
      let e = 0; if (gd && r.sport !== 'board') { d.set(0, 0, 1).applyQuaternion(P.q[2]); const k = wrapPi(this.yaw - Math.atan2(d.x, d.z)); if (Math.abs(k) < 1.9) e = clamp(k, -0.4, 0.4) - k; } // la vista no se despega del pecho: en los derrapes mira hacia donde apunta el cuerpo
      this.fy = this.ready ? damp(this.fy || 0, e, 8, dt) : e; this.ab = this.ready ? damp(this.ab || 0, gd ? clamp(r.lean || 0, -1, 1) * smooth(4, 16, sp) : 0, 3.2, dt) : 0; const yw = this.yaw + this.fy + this.az - this.ab * 0.17 + (I.down('back') ? Math.PI : 0), pt = this.pitch * 0.72 - F[0] - (r.sport === 'board' ? 0.58 : 0.4) * (this.baja = damp(this.baja || 0, air && r.grab ? 1 : 0, air ? 5 : 9, dt)) - Math.min(this.el, 0.42) * 0.8 + mu.y * 0.16 * this.shakeK; // la mirada se adelanta a la salida de la curva, cabecea con los baches y baja a ver el agarre
      d.set(Math.sin(yw) * Math.cos(pt), Math.sin(pt), Math.cos(yw) * Math.cos(pt));
      if (h.distanceToSquared(r.p) > 16) { this.pos.copy(r.p).addScaledVector(d, 0.1); this.pos.y += 1.5; } // recién llegado a otro sitio: el cuerpo aún no se ha movido
      else { t.set(0, 1, 0).applyQuaternion(P.q[3]); this.pos.copy(h).addScaledVector(t, 0.12 + F[2]).addScaledVector(d, fly ? 0.1 - F[1] : 0.1); if (!fly) { this.pos.x -= Math.sin(r.yaw) * F[1]; this.pos.z -= Math.cos(r.yaw) * F[1]; } if (slot.at) this.pos.add(r.p).sub(slot.at); } // más lo avanzado desde que se movió el cuerpo
      if (air && Math.abs(r.flip) > 0.5) { q.copy(r.q); d.applyQuaternion(q.multiply(qr.copy(r.B).invert())); }
      this.roll = damp(this.roll, -r.lean * (fly ? 0.55 : 0.24), 8, dt); // en el suelo la cabeza se queda casi a nivel aunque el cuerpo vaya tumbado
      this.pos.y += mu.y * 0.45 * this.shakeK; const g = this.W.hf.base(this.pos.x, this.pos.z) + 0.25; if (this.pos.y < g) this.pos.y = g; this.shake = Math.max(this.shake, mu.z * 0.5);
      { const O = P.ojo, y = yw - this.az, p = pt + Math.min(this.el, 0.42) * 0.8, c = Math.cos(this.roll * 0.5), s = Math.sin(this.roll * 0.5); O.e.copy(this.pos); O.f.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)); a.set(Math.cos(y), 0, -Math.sin(y)); b.crossVectors(O.f, a); O.l.copy(a).multiplyScalar(c).addScaledVector(b, -s); O.u.copy(b).multiplyScalar(c).addScaledVector(a, s); O.on = !I.down('back') && !(air && Math.abs(r.flip) > 0.5); } // la vista de frente, sin lo que se mire alrededor: ahí van las manos
      this.ready = true; this.dist = 3; this._place(this.pos, t.copy(this.pos).add(d), clamp(encuadra(fov + 10 + (F[3] || 0)), 50, 98), this.roll, dt, 0.6); return;
    }

    // Distancia y altura según lo que se esté haciendo
    const far = this.mode === 1 ? 1.55 : 1; let D, H, aim, ahead;
    if (fly) { const can = r.S.canopy; D = can ? 11.5 : r.sport === 'rocket' ? 6.6 : 5.4; H = can ? 2.6 : 1.5; aim = can ? 1.6 : 0.2; ahead = 0.12; } else if (foot) { D = 4.6; H = 1.9; aim = 1.25; ahead = 0; } else if (M === 'crash') { D = 6; H = 2.6; aim = 0.4; ahead = 0; } else {
      const big = r.S.engine ? 1 : r.S.wheels ? 0.4 : 0; const lj = this.mode === 1; this.em = this.ready ? damp(this.em || 0, smooth(0.14, 0.55, -v.y / Math.max(sp, 5)), 2.5, dt) : 0; /* en lo empinado se sube un poco: si no, taparía la bajada */ D = lj ? 4.5 + big + sp * 0.034 : 3.3 + big * 0.95 + sp * 0.010; H = lj ? 1.75 + big * 0.3 + sp * 0.012 : 0.95 + big * 0.28 + sp * 0.006 + 0.35 * this.em; aim = lj ? 1.05 : 1.3; ahead = 0.085;
      if (air) { const k = smooth(0.3, 1.6, r.airT + r.pred.T); D += k * (lj ? 1.5 : 1.25); H += k * (lj ? 0.9 : 0.55); }
    }
    const ancha = clamp((VP.w / VP.h - 1.78) / 0.4); // en una pantalla muy ancha, un paso más atrás para que quepan las tablas
    D *= far * this.zoomK * (o.portrait ? 1.25 : 1 + 0.06 * ancha); H *= 0.55 + 0.45 * far * this.zoomK;
    D += this.mira * 2.1; H += this.mira * 0.55;
    this.dist = this.ready ? damp(this.dist, D, 3.2, dt) : D; this.up = this.ready ? damp(this.up, H, 3.2, dt) : H;
    // En vuelo la cámara sigue también el picado.
    const pit = fly ? clamp(Math.atan2(v.y, hs || 1), -1.1, 0.8) * (r.S.canopy ? 0.3 : 0.62) : air ? clamp(Math.atan2(v.y, hs || 1), -0.7, 0.5) * 0.35 : 0;
    this.pitch = damp(this.pitch, pit, fly ? 4 : 2.6, dt);
    const back = I.down('back') ? Math.PI : 0, yw = this.yaw + this.az + back, el = this.el - this.pitch * (back ? -1 : 1), ce = Math.cos(clamp(el, -1.2, 1.4)), se = Math.sin(clamp(el, -1.2, 1.4));
    d.set(-Math.sin(yw) * ce * this.dist, this.up + se * this.dist, -Math.cos(yw) * ce * this.dist);

    // Punto de mira con algo de inercia: el jugador se mueve dentro del cuadro.
    // La cámara pesa: en los valles sigue bajando un instante y en los labios se queda atrás, así se nota la carga.
    this.vs = this.ready ? damp(this.vs, v.y, 6, dt) : v.y; this.va = this.ready ? damp(this.va, fly || foot || M === 'crash' ? 0 : clamp((this.vs - v.y) * 0.055, -0.42, 0.42), 11, dt) : 0;
    t.copy(r.p); t.y += aim + this.va; if (P && (air || M === 'crash') && P.p[0].distanceToSquared(r.p) < 16) { t.lerp(P.p[0], 0.7); t.y += air ? 0.2 : 0; }
    const lead = Math.min(ahead * sp, 3.2) * (back ? -0.4 : Math.cos(this.az)); const sq = Math.max(sp, hs, 1); u.set(hs > 1 ? v.x / sq * lead : 0, sp > 1 ? (v.y / sq) * lead * 0.75 : 0, hs > 1 ? v.z / sq * lead : 0);
    if (!this.ready || back !== this.wasBack) { this.lag.copy(u); if (!this.ready) this.accel = 0; this.wasBack = back; } else this.lag.lerp(u, 1 - Math.exp(-4 * dt));
    b.copy(t).add(this.lag); if (this.mode !== 1 && !fly && !foot && M !== 'crash') b.y += (0.28 - 0.15 * ancha) * (1 - (this.em || 0)); // el horizonte, arriba del todo del cuadro
    // En los virajes la cámara se abre hacia fuera y mira a la salida de la curva.
    this.ab = this.ready ? damp(this.ab || 0, fly || foot || M === 'crash' || back ? 0 : clamp(r.lean || 0, -1, 1) * smooth(4, 16, sp), 3.2, dt) : 0; const Rx = -Math.cos(yw), Rz = Math.sin(yw); b.x += Rx * this.ab * 0.75; b.z += Rz * this.ab * 0.75;
    if (air && !back && r.pred.T > 0.5) { a.copy(r.pred.p).sub(b).multiplyScalar(0.1 * smooth(0.5, 1.6, r.pred.T)); a.y = Math.max(a.y, -2.5); b.add(a); } // hacia la recepción; con tope, que sobre un precipicio dejaría al jugador fuera de cuadro
    if (this.mira > 0.002) { const k = this.mira; b.x += Rx * 1.55 * k; b.z += Rz * 1.55 * k; b.y += 1.25 * k; } // quien juega queda a un lado y abajo; el paisaje, en medio
    this.accel = damp(this.accel || 0, clamp(r.accel * 0.05, -0.7, 0.9), 3, dt);
    const pos = u.copy(t).add(d).addScaledVector(a.copy(v).multiplyScalar(1 / Math.max(sp, 6)), -this.accel); pos.x -= Rx * this.ab * 0.55; pos.z -= Rz * this.ab * 0.55;
    if (back && !fly) pos.y = Math.min(pos.y, Math.max(pos.y - 5, this.W.hf.base(pos.x, pos.z) + 1.5)); // mirada atrás desde abajo: se ve lo que viene por la ladera
    // Al pie de un cortado la cámara cae dentro de la pared: se acerca al jugador en vez de subirse a lo alto.
    const mn = fly ? 1.2 : this.mode === 1 ? 0.75 : 0.62; let f = 1, up = this._clear(pos, t, mn); if (up > 1 + this.dist * 1.7) { a.copy(pos).sub(t); for (const k of [0.75, 0.55, 0.4, 0.28]) { f = k; up = this._clear(u.copy(t).addScaledVector(a, k), t, mn); if (up < 1 + this.dist * 1.7 * k) break; } } else a.copy(pos).sub(t);
    f = Math.min(f, this._casa(t, a)); this.pull = this.ready && f > this.pull ? damp(this.pull, f, 2.5, dt) : f; if (this.pull < 0.995) { pos.copy(t).addScaledVector(a, this.pull); up = this._clear(pos, t, mn); }
    this.lift = this.ready ? damp(this.lift, up, up > this.lift ? 16 : 3, dt) : up; pos.y += this.lift;
    pos.y += mu.y * this.shakeK; pos.x += Rx * mu.x * this.shakeK; pos.z += Rz * mu.x * this.shakeK; b.y -= mu.y * 0.5 * this.shakeK;
    const g = this._floor(pos.x, pos.z, 0.5); if (pos.y < g) pos.y = g;
    this.pos.copy(pos); this.look.copy(b);
    const rl = fly ? r.roll * (r.S.canopy ? -0.22 : -0.42) : -r.lean * (this.mode === 1 ? 0.11 : 0.18) * (0.4 + 0.6 * this.shakeK) * smooth(4, 18, sp) + mu.x * 0.35 * this.shakeK;
    this.roll = this.ready ? damp(this.roll, rl * Math.cos(this.az + back), 5, dt) : 0; this.ready = true;
    // Traqueteo: más cuanto más deprisa y más dura la nieve
    if (fly && sp > 24) this.shake = Math.max(this.shake, (sp - 24) * 0.0036); else this.shake = Math.max(this.shake, mu.z);
    if (r.boosting) this.shake = Math.max(this.shake, 0.16);
    this._place(this.pos, this.look, clamp(encuadra(fov), 40, 98), this.roll, dt, 0.55);
  }

  /** Órbita de presentación: { at, dist, el, az, spin, fov, up, side }. */
  _orbit(dt, r) {
    const O = this.orbit, c = this.c; O.az += (O.spin || 0) * dt; const k = O.t === undefined ? 1 : 1 - Math.exp(-(O.k || 3.2) * dt);
    if (O.who) { const P = O.who.av.p; t.copy(P[0]).lerp(P[3], 0.35); t.y += (O.up ?? 1) - 1; } else { if (O.at) t.copy(O.at); else t.copy(r.p); t.y += O.up ?? 1; }
    a.set(Math.sin(O.az) * Math.cos(O.el), Math.sin(O.el), Math.cos(O.az) * Math.cos(O.el)).multiplyScalar(O.dist).add(t);
    a.y = Math.max(a.y, this._floor(a.x, a.z, 0.7));
    this.pos.lerp(a, k); this.look.lerp(t, k); O.t = (O.t || 0) + dt; this.roll = damp(this.roll, 0, 4, dt);
    // Desplaza el encuadre para dejar sitio a la interfaz.
    this._place(this.pos, this.look, O.fov || 45, 0, dt);
    const f = k === 1 ? 1 : 1 - Math.exp(-4 * dt), sx = (this.sx = lerp(this.sx || 0, O.side || 0, f)), sy = (this.sy = lerp(this.sy || 0, O.sideY || 0, f));
    if (Math.abs(sx) + Math.abs(sy) > 0.001) c.setViewOffset(VP.w, VP.h, sx * VP.w, sy * VP.h, VP.w, VP.h); else if (c.view && c.view.enabled) c.clearViewOffset();
  }
  setOrbit(o, cut = false) { this.orbit = o; if (!o) this.sx = this.sy = 0; if (!o && this.c.view && this.c.view.enabled) this.c.clearViewOffset(); if (cut && o) o.t = undefined; if (!o) this.ready = false; }
}
