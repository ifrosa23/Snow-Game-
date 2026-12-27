// Efectos que deja cada deportista: huellas, estelas de polvo, astillas de nieve, chispas y humo.
import { clamp, smooth, lerp } from '../core/util.js';
import { P, E, humo } from '../motor/polvo.js';
import { M } from '../motor/surcos.js';
import { JETS } from '../rider/gear.js';
import { Vector3 } from '../motor/mates.js';

const R = Math.random, S = () => R() - 0.5, q3 = new Vector3(), BLANCO = humo([1, 1, 1], 0.4);
const CABOS = [2, 5, 8, 11, 14]; // cabeza, manos y pies del muñeco de trapo
const REST = { ski: [1.6, 0.098, 0.08], speed: [1.6, 0.098, 0.08], board: [1.25, 0.265, 0], sled: [1.0, 0.045, 0] }; // largo, ancho y adelanto de la marca en reposo

export class Fx {
  constructor(trails, parts, air) { this.tr = trails; this.pt = parts; this.es = air; this.st = new WeakMap(); }
  _st(s) { let o = this.st.get(s); if (!o) { o = { a: {}, b: {}, c: {}, d: {}, acc: 0, ac2: 0, foot: 0, side: 1, bre: R() * 3 }; this.st.set(s, o); } return o; }

  /** s = personaje de Riders; me = es el jugador; budget = 0..1 según distancia. */
  rider(s, dt, me) {
    const { r } = s, o = this._st(s), T = this.tr, pt = this.pt, ring = me ? 0 : 1, far = s.dist;
    if (!me && far > 170) { T.lift(o.a); T.lift(o.b); T.lift(o.c); return; }
    const d = me ? 1 : clamp(1.25 - far / 110), sp = r.speed, sf = r.sf, soft = 1 - sf.ice, snow = soft * (1 - sf.rock), pow = sf.pow * snow, m = r.mode, sport = r.sport, [A, B] = s.trail, step = me ? clamp(sp * 0.016, 0.16, 0.55) : clamp(far * 0.02, 0.6, 1.8);
    const ground = m === 'ground' || m === 'foot', near = me || far < 40 ? 1 : 0;
    if (m === 'ground') {
      // Metros de verdad: en pista los cantos cortan un par de centímetros; en polvo el esquí se hunde a media bota.
      const pw = sf.pow, lean = r.lean, al = Math.abs(lean), sk = Math.min(1, Math.abs(r.skid)), edge = smooth(0.15, 0.7, al), dep = snow * (lerp(0.013, 0.080, pw) + edge * lerp(0.016, 0.040, pw) + r.hondo * 0.055) * clamp(0.55 + 0.45 * r.load, 0.6, 1.5), berm = snow * (lerp(0.005, 0.020, pw) + edge * lerp(0.008, 0.016, pw) + sk * lerp(0.030, 0.050, pw)), lado = -Math.sign(lean) * Math.max(edge, sk * 0.85), ras = sk * (1 - pw * 0.5), sc = Math.min(1, sk * 1.3);
      // El surco se abre ya bajo la espátula, no solo por detrás de la bota.
      const f = near * 0.6 * (1 - Math.min(1, sk * 1.2)), fx = Math.sin(r.yaw) * f, fz = Math.cos(r.yaw) * f, dos = me || far < 45; if (near && sp < 0.9 && snow > 0.05) this._rest(s, o, dep, ring); else o.rest = null;
      if (sport === 'ski' || sport === 'speed') {
        const w = lerp(lerp(0.096, 0.058, edge), 0.125, pw) + sk * 1.15, d2 = dep * (1 - 0.45 * sc * (1 - pw));
        T.line(o.a, A.x + fx, A.z + fz, w, d2, berm, step, ring, M.SURCO, lado, ras); if (dos) T.line(o.b, B.x + fx, B.z + fz, w, d2, berm, step, ring, M.SURCO, lado, ras);
      } else if (sport === 'board') T.line(o.a, A.x + fx, A.z + fz, lerp(lerp(0.262, 0.085, edge), 0.31 - 0.08 * edge, pw) + sk * 1.25, dep * (1 - 0.35 * sc * (1 - pw)) * (1 + pw * 0.25), berm * 1.15, step, ring, M.SURCO, lado, ras);
      else if (sport === 'sled') { T.line(o.a, A.x, A.z, 0.040 + sk * 0.3, dep * 1.2, berm * 0.7, step, ring, M.SURCO, lado, ras); if (dos) T.line(o.b, B.x, B.z, 0.040 + sk * 0.3, dep * 1.2, berm * 0.7, step, ring, M.SURCO, lado, ras); }
      else if (sport === 'bike') { const h = snow * lerp(0.013, 0.060, pw); T.line(o.a, B.x, B.z, 0.108 + sk * 0.45, h, berm * 0.7, step, ring, sk > 0.35 ? M.SURCO : M.RUEDA, lado, ras); if (me && Math.abs(r.w) > 0.15) T.line(o.b, A.x, A.z, 0.105, h * 0.9, berm * 0.6, step, ring, M.RUEDA, lado); else T.lift(o.b); }
      else if (sport === 'moto') { const q = -0.35, h = snow * lerp(0.026, 0.110, pw); T.line(o.c, r.p.x + Math.sin(r.yaw) * q, r.p.z + Math.cos(r.yaw) * q, 0.40 + sk * 0.6, h, berm * 1.3, step, ring, sk > 0.45 ? M.SURCO : M.ORUGA, lado, ras); if (dos) { T.line(o.a, A.x, A.z, 0.135, h * 0.6, berm, step, ring, M.SURCO, lado); T.line(o.b, B.x, B.z, 0.135, h * 0.6, berm, step, ring, M.SURCO, lado); } }
      if (near && (sport === 'ski') && snow > 0.2) this._picos(s, o, snow, pw, ring);
      this._spray(s, o, dt, d, snow, pow, me);
    } else if (m === 'foot') {
      T.lift(o.a); T.lift(o.b); T.lift(o.c);
      // Una pisada donde cae cada bota, con la puntera un poco hacia fuera.
      const v = Math.hypot(r.v.x, r.v.z), fa = s.av.fase - 0.12, k = Math.floor(fa * 2);
      if (k !== o.paso) { const cae = o.paso !== undefined; o.paso = k; if (cae && v > 0.3 && snow > 0.2 && (me || far < 60)) {
        const iz = !(k & 1), p = iz ? A : B, a = r.yaw + (iz ? 0.10 : -0.10), x = Math.sin(a), z = Math.cos(a), e = s.av.esc, h = snow * lerp(0.022, 0.13, sf.pow) * (v > 3.4 ? 1.15 : 1);
        T.stamp(p.x + x * 0.02, p.z + z * 0.02, x, z, 0.315 * e, 0.118 * e, h * Math.min(1, e * 1.1), snow * lerp(0.008, 0.022, sf.pow) * (v > 3.4 ? 1.6 : 1), ring, M.BOTA, iz ? 1 : -1);
        if (v > 5) pt.emit(P.POLVO, p.x, r.p.y + 0.05, p.z, S() * 0.6 + r.v.x * 0.2, 0.7 + R() * 0.6, S() * 0.6 + r.v.z * 0.2, 0.09, 0.5, 0.5 * snow); }
      }
    } else {
      T.lift(o.a); T.lift(o.b); T.lift(o.c);
      if (m === 'crash' && r.rag) {
        const p = r.p, g = r.rag; if (g.golpe > 2.6 && g.t - (o.tg || 0) > 0.12 && near && snow > 0.1) { o.tg = g.t; this.burst(p.x, p.y, p.z, r.v.x, r.v.z, clamp(g.golpe * 0.11, 0.3, 1.5) * d, sf.pow); if (g.golpe > 4 && snow > 0.4) for (let i = 0; i < 3 + g.golpe * 0.6 * d; i++) pt.emit(P.TERRON, p.x + S() * 0.8, p.y + 0.15, p.z + S() * 0.8, r.v.x * (0.3 + 0.5 * R()) + S() * 4, 1.4 + R() * g.golpe * 0.35, r.v.z * (0.3 + 0.5 * R()) + S() * 4, 0.015 + 0.055 * R() * R(), 0.6 + R() * 0.5); } g.golpe = 0; if (g.t < 0.1) o.tg = 0;
        { let a = 0.28; const nx = -r.v.z / (sp + 0.01), nz = r.v.x / (sp + 0.01), b = Math.abs(Math.sin((g.t || r.dist * 0.1 || 0) * 9.7 + 1)); for (const i of CABOS) { const q = g.x[i]; a = Math.max(a, Math.abs((q.x - p.x) * nx + (q.z - p.z) * nz)); } T.line(o.d, p.x, p.z, Math.min(0.9, a + 0.08), snow * lerp(0.035, 0.12, sf.pow) * (0.65 + 0.6 * b), snow * (0.03 + 0.03 * b), 0.3, ring, M.GOLPE, 0, 0.8); } // atravesado abre surco ancho; de punta, estrecho y más hondo
        if (r.p.y - r.W.h(p.x, p.z) > 0.7) T.lift(o.d);
        else if (sp > 2) { o.acc += dt * (14 + sp * 3) * d * pt.k; while (o.acc > 1) { o.acc--; const k = sp * 0.35; pt.emit(P.POLVO, p.x + S() * 0.9, p.y + 0.15 + R() * 0.3, p.z + S() * 0.9, r.v.x * 0.35 + S() * k, 1 + R() * 0.22 * sp, r.v.z * 0.35 + S() * k, 0.24 + R() * 0.25, 0.8 + R() * 0.9, 0.9); if (R() < 0.7) pt.emit(P.GRANO, p.x + S() * 0.6, p.y + 0.2, p.z + S() * 0.6, r.v.x * 0.5 + S() * sp * 0.6, 1.5 + R() * 0.3 * sp, r.v.z * 0.5 + S() * sp * 0.6, 0.016 + R() * 0.024, 0.8); } }
        this._sueltos(s, o, snow, sf.pow, ring);
      } else T.lift(o.d);
      if (m === 'grind') this._sparks(s, o, dt, d);
      if (m === 'fly') this._fly(s, o, dt, d, me);
    }
    if (s.av.alz > 0.25 && near && snow > 0.1 && dt > 1e-4) for (o.ac2 += dt * 34 * pt.k; o.ac2 > 1; o.ac2--) { const q = s.av.p[(R() * 10) | 0]; pt.emit(R() < 0.3 ? P.POLVO : P.GRANO, q.x + S() * 0.2, q.y, q.z + S() * 0.2, r.v.x * 0.7 + S(), 0.2, r.v.z * 0.7 + S(), R() < 0.3 ? 0.06 : 0.008 + R() * 0.012, 0.5 + R() * 0.4, 0.6); } // al levantarse se le cae la nieve de encima
    // Vaho
    if (me && ground && sp < 5 && !this.sinVaho) { o.bre -= dt; if (o.bre < 0) { o.bre = 2.6 + R(); const h = s.av.p[3], f = [Math.sin(r.yaw), Math.cos(r.yaw)]; for (let i = 0; i < 4; i++) pt.emit(P.VAHO, h.x + f[0] * 0.16, h.y + 0.1, h.z + f[1] * 0.16, f[0] * (0.5 + R() * 0.4) + r.v.x, 0.05 + R() * 0.1, f[1] * (0.5 + R() * 0.4) + r.v.z, 0.05, 1.3 + R() * 0.5); } }
  }

  /** Lo que salió despedido también raya la nieve. */
  _sueltos(s, o, snow, pow, ring) { if (s.sue) for (const k in s.sue) { const e = s.sue[k], q = e.S; if (!q) continue; const h = (e.hu ||= {}); if (q.toca && q.v.lengthSq() > 1.5) this.tr.line(h, q.p.x, q.p.z, k === 'v' ? 0.3 : 0.09, snow * lerp(0.02, 0.07, pow), snow * 0.02, 0.25, ring, M.SURCO); else this.tr.lift(h); } }
  /** Agujero y plato de la roseta donde pica cada bastón. */
  _picos(s, o, snow, pw, ring) { const c = s.pica; if (!c) return; for (let i = 0; i < 2; i++) { const p = c[i], y = p.w, a = o['p' + i]; if (y < 0.02 && a > 0.05) { this.tr.stamp(p.x, p.z, 0, 1, 0, 0.09, snow * lerp(0.035, 0.11, pw), 0, ring, M.BASTON); o['p' + i] = 0; } else if (y > 0.05) o['p' + i] = y; } }
  /** Parado: el equipo asienta la nieve que tiene debajo. */
  _rest(s, o, dep, ring) {
    const { r } = s, [A, B] = s.trail, E = REST[r.sport], q = o.rest; if (!E || Math.hypot(A.x - r.p.x, A.z - r.p.z) > 1.2 || (q && Math.hypot(q[0] - A.x, q[1] - A.z) < 0.1 && Math.abs(q[2] - r.yaw) < 0.04)) return;
    o.rest = [A.x, A.z, r.yaw]; const x = Math.sin(r.yaw), z = Math.cos(r.yaw); for (const p of A.distanceToSquared(B) > 0.01 ? [A, B] : [A]) this.tr.stamp(p.x + x * E[2], p.z + z * E[2], x, z, E[0], E[1], dep * 0.8, dep * 0.25, ring);
  }

  _spray(s, o, dt, d, snow, pow, me) {
    const { r } = s, sp = r.speed, pt = this.pt; if (sp < 2.5 || snow < 0.05) return;
    const lean = r.lean, al = Math.abs(lean), sk = Math.abs(r.skid), sx = Math.sin(r.yaw), cx = Math.cos(r.yaw), out = al > 0.05 ? Math.sign(lean) : sk > 0.2 ? -Math.sign(r.skid) : 0; // el chorro sale hacia fuera del giro (izquierda si se inclina a la derecha)
    const carve = smooth(0.12, 0.7, al) * smooth(5, 16, sp), eng = r.S.engine ? 0.8 * Math.max(0, r.in.fwd) * (1 + 1.6 * r.pat) : 0;
    const k = snow * (carve * 0.8 + sk * 1.3 + pow * smooth(6, 22, sp) * 0.75 + eng + smooth(18, 38, sp) * 0.18);
    const C = s.trail, n = r.n, pala = r.sport === 'board' ? 0.62 : r.sport === 'ski' ? 0.75 : 0.3, cv = 1 - 0.8 * sk; let la = 0, lx = 0, lz = 0; const canto = () => { la = 2 * S() * sk; lx = cx * la * pala + sx * 0.4 * sk; lz = -sx * la * pala + cx * 0.4 * sk; }; // atravesadas, las tablas levantan la nieve a todo lo largo y la tiran hacia delante
    // Polvo en suspensión
    o.acc += dt * k * (26 + sp * 2.6) * d * pt.k;
    while (o.acc > 1) {
      o.acc--; canto();
      const p = C[R() < 0.5 ? 0 : 1], b = r.S.engine ? -0.7 : (-0.2 - R() * 0.4) * cv, side = (out * (carve * 0.32 * cv + sk * 0.10 * R()) + la * 0.10) * sp, fw = sp * lerp(0.3 + R() * 0.2, 1.15 + 0.45 * R(), sk), q = sp * 0.05; // en una frenada el abanico sale por delante, ladera abajo
      pt.emit(P.POLVO, p.x + lx + sx * b + S() * 0.2, p.y + 0.08, p.z + lz + cx * b + S() * 0.2, sx * fw + cx * side + S() * q * 2, 0.5 + R() * (0.9 + sp * (0.08 + sk * 0.02 + carve * 0.09 + eng * 0.12)), cx * fw - sx * side + S() * q * 2, 0.16 + R() * 0.20 + pow * 0.14 + sk * 0.12, 0.6 + R() * (0.7 + pow * 0.9), 0.45 + 0.5 * Math.min(1, k));
    }
    // Cola: unas pocas bocanadas grandes que se quedan flotando detrás y dan cuerpo a la nube
    o.ac5 = (o.ac5 || 0) + dt * snow * (carve * 0.7 + sk * 1.1 + pow * smooth(8, 22, sp) * 0.9 + eng * 0.5) * 9 * d * pt.k * smooth(5, 14, sp);
    while (o.ac5 > 1) {
      o.ac5--; canto();
      const p = C[R() < 0.5 ? 0 : 1], b = -0.7 - R() * 0.6, side = (out * carve * 0.22 * cv + la * 0.16) * sp, fw = sp * lerp(0.25 + R() * 0.25, 1.1 + 0.4 * R(), sk);
      pt.emit(P.POLVO, p.x + lx + sx * b + S() * 0.3, p.y + 0.15 + R() * 0.2, p.z + lz + cx * b + S() * 0.3, sx * fw + cx * side + S() * 1.2, 0.9 + R() * (0.8 + sp * 0.05), cx * fw - sx * side + S() * 1.2, 0.30 + R() * 0.16 + pow * 0.10, 1.3 + R() * (0.7 + pow * 0.6), 0.55 + 0.3 * pow);
    }
    // Granos y terrones
    o.ac2 += dt * snow * (carve * 1.2 + sk * 2.4 + eng * 1.6 + pow * smooth(10, 25, sp) * 0.5) * (34 + sp * 6) * d * pt.k * (me ? 1 : 0.4);
    while (o.ac2 > 1) {
      o.ac2--; canto();
      const p = C[R() < 0.5 ? 0 : 1], side = (out * (0.18 + R() * 0.4) * (0.5 + carve) * cv + la * 0.18) * sp, fw = sp * (0.45 + 0.75 * sk + R() * 0.4) * (r.S.engine ? -0.1 : 1);
      pt.emit(P.GRANO, p.x + lx + S() * 0.25, p.y + 0.05, p.z + lz + S() * 0.25, sx * fw + cx * side + S() * 1.5, 0.8 + R() * (1.2 + sp * (0.11 + sk * 0.12)), cx * fw - sx * side + S() * 1.5, 0.0035 + R() * R() * R() * 0.011, 0.35 + R() * 0.6, 0.55 + R() * 0.45);
    }
    // Cortina: nieve apelmazada que sale pegada al canto, a lo largo de todo el esquí, y cae en arco
    o.ac3 = (o.ac3 || 0) + dt * snow * (carve * (1 + pow * 0.4) + sk * 1.5) * (60 + sp * 11) * d * pt.k * (me ? 1 : 0.35);
    const vx = r.v.x / sp, vz = r.v.z / sp;
    while (o.ac3 > 1) {
      o.ac3--; canto();
      const p = C[R() < 0.62 ? (out > 0 ? 0 : 1) : R() < 0.5 ? 0 : 1], b = (0.5 - R() * 1.3) * cv, u = R(), side = (out * (0.10 + 0.26 * u) * (0.35 + carve) * cv + la * 0.12) * sp, fw = sp * lerp(0.88 - 0.4 * u, 1.12 + 0.4 * u, Math.min(1, sk));
      pt.emit(P.CORTINA, p.x + lx + sx * b + S() * 0.05, p.y + 0.03, p.z + lz + cx * b + S() * 0.05, vx * fw + cx * side + S() * 0.9, 0.5 + u * sp * (0.12 + sk * 0.06) * (0.6 + R() * 0.8), vz * fw - sx * side + S() * 0.9, 0.065 + R() * 0.085 + pow * 0.03, 0.34 + R() * 0.48, 0.95);
    }
    // Terrones que el canto arranca de una ladera empinada y se van rodando
    if (this.bolas && n.y < 0.93) {
      o.bo = (o.bo || 0) + dt * d * snow * smooth(0.40, 0.78, Math.sqrt(1 - n.y * n.y) / n.y) * (carve * 0.8 + sk * 1.5 + pow * 0.12) * (0.25 + pow) * 5;
      while (o.bo > 1) { o.bo--; const p = C[R() < 0.5 ? 0 : 1], side = out * (0.10 + 0.22 * R()) * sp, fw = sp * (0.15 + 0.3 * R()); this.bolas.suelta(p.x + S() * 0.6, p.y + 0.08, p.z + S() * 0.6, sx * fw + cx * side + S(), 0.5 + R() * 1.4, cx * fw - sx * side + S(), 0.025 + 0.065 * R() * R()); }
      // En lo muy empinado y con nieve suelta, cada giro echa a correr una colada
      if (this.coladas && n.y < 0.84) {
        o.co = (o.co || 0) + dt * Math.min(1, d) * snow * pow * smooth(0.62, 0.92, Math.sqrt(1 - n.y * n.y) / n.y) * (carve * 1.1 + sk * 1.5) * smooth(3, 9, sp) * (me ? 1.5 : 0.5);
        if (o.co > 1) { o.co = -0.6 * R(); const p = C[out > 0 ? 0 : 1], q = Math.hypot(n.x, n.z) || 1, side = out * 0.3 * sp; this.coladas.suelta(p.x + (n.x / q) * 0.6, p.z + (n.z / q) * 0.6, r.v.x * 0.22 + cx * side + (n.x / q) * 2, r.v.z * 0.22 - sx * side + (n.z / q) * 2, 0.10 + 0.22 * R()); }
      }
    }
  }
  _sparks(s, o, dt, d) {
    const { r } = s, wood = r.gr && r.gr.R.k === 'tronco', pt = this.pt;
    o.ac2 += dt * (wood ? 40 : 90) * d * pt.k;
    while (o.ac2 > 1) { o.ac2--; const p = s.trail[R() < 0.5 ? 0 : 1], q = 1.5 + R() * 2; pt.emit(wood ? P.GRANO : P.CHISPA, p.x + S() * 0.2, r.p.y + 0.02, p.z + S() * 0.2, r.v.x * 0.55 + S() * q, 0.6 + R() * 2.2, r.v.z * 0.55 + S() * q, wood ? 0.012 : 0.008, 0.25 + R() * 0.4); }
  }
  _fly(s, o, dt, d, me) {
    const { r } = s, pt = this.pt;
    if (r.sport === 'rocket' && r.boosting) { // chispas de la tobera
      o.acc += dt * 46 * d * pt.k;
      while (o.acc > 1) { o.acc--; const c = s.av.p[2], q = R() < 0.5 ? 0.25 : -0.25, f = r.v.length() || 1, bx = -r.v.x / f, by = -r.v.y / f, bz = -r.v.z / f; pt.emit(P.CHISPA, c.x + bx * 0.5 + Math.cos(r.yaw) * q, c.y + by * 0.5, c.z + bz * 0.5 - Math.sin(r.yaw) * q, r.v.x * 0.72 + bx * 6 + S() * 4, r.v.y * 0.72 + by * 6 + S() * 4, r.v.z * 0.72 + bz * 6 + S() * 4, 0.012, 0.18 + R() * 0.3); }
    }
    // Vuelo rasante: la estela levanta polvo.
    const g = r.agl ?? 50;
    if (g < 5 && r.speed > 18) { o.ac2 += dt * (5 - g) * 14 * d * pt.k; while (o.ac2 > 1) { o.ac2--; const x = r.p.x + S() * 2 - r.v.x * 0.06, z = r.p.z + S() * 2 - r.v.z * 0.06; pt.emit(P.POLVO, x, r.W.h(x, z) + 0.15, z, r.v.x * 0.18 + S() * 3, 1.2 + R() * 2.5, r.v.z * 0.18 + S() * 3, 0.4 + R() * 0.4, 1.1 + R() * 0.9, 0.6); } }
    void me;
  }

  /** Estelas en el aire. Se llama después de animar a los personajes para que salgan justo de la tobera, la mano o la bota. */
  air(slots, race) {
    const L = this.es;
    for (const s of slots) {
      const { r, av } = s, fly = r.mode === 'fly' && s.seen && !s.hide && s.dist < 800, rk = fly && r.sport === 'rocket', wg = fly && r.sport === 'wing', o = rk || wg ? this._st(s) : this.st.get(s); if (!o) continue;
      const e = (o.e ||= [{}, {}, {}]); if (!rk && !wg) { for (const q of e) q.on = false; continue; }
      if (o.ho !== s.o) { const a = s.o.g1, b = s.o.g2, sat = (c) => Math.max(...c) - Math.min(...c); o.ho = s.o; const c = sat(a) > sat(b) ? a : b; o.hu = humo(c, 0.3); o.hb = humo(c, 0.82); }
      const paso = clamp(s.dist * 0.035, 1.5, 9);
      if (rk) for (let i = 0; i < 2; i++) { const j = JETS[i]; q3.set(j[0], j[1] - 0.12, j[2]).applyQuaternion(av.q[2]).add(av.p[2]); L.line(e[i], q3.x, q3.y, q3.z, r.boosting ? 0.13 : 0.09, o.hu, r.boosting ? 1 : 0.6, paso); }
      else {
        const k = smooth(26, 50, r.speed) * 0.75, h = av.p[6], g = av.p[9], f = av.p[15];
        L.line(e[0], h.x, h.y, h.z, 0.024, BLANCO, k, paso, E.VAPOR); L.line(e[1], g.x, g.y, g.z, 0.024, BLANCO, k, paso, E.VAPOR);
        if (race) L.line(e[2], f.x, f.y, f.z, 0.085, o.hb, 1.5, paso); else e[2].on = false; // bengala en la bota
      }
    }
  }
  /** Estallidos puntuales: aterrizaje, choque, salida. */
  burst(x, y, z, vx, vz, k, pow = 0.6, wide = 0.7) {
    const pt = this.pt, n = Math.round(clamp(k, 0.1, 2.5) * 26 * pt.k), up = 1 + k * 2.2, sp = Math.hypot(vx, vz);
    for (let i = 0; i < n; i++) { const a = R() * 6.283, q = (0.4 + R()) * (1.2 + k * 2), r = wide * R(); pt.emit(P.POLVO, x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r, Math.cos(a) * q + vx * (0.35 + R() * 0.3), 0.4 + R() * up, Math.sin(a) * q + vz * (0.35 + R() * 0.3), 0.2 + R() * 0.25 * (0.6 + pow), 0.7 + R() * (0.7 + pow), 0.85); }
    for (let i = 0; i < n * 0.9; i++) { const a = R() * 6.283, q = R() * (2 + k * 3); pt.emit(P.GRANO, x + Math.cos(a) * wide * 0.5, y + 0.05, z + Math.sin(a) * wide * 0.5, Math.cos(a) * q + vx * 0.6, 1 + R() * (up * 1.3), Math.sin(a) * q + vz * 0.6, 0.004 + R() * R() * 0.014, 0.6 + R() * 0.5, 0.6 + R() * 0.4); }
    void sp;
  }
  land(s, d, me) {
    const { r } = s, sn = (1 - r.sf.ice) * (1 - r.sf.rock); if (sn < 0.1 || (!me && s.dist > 90)) return;
    const k = clamp(d.imp / 11, 0.12, 2) * (d.big ? 1 : 0.5);
    this.burst(r.p.x, r.p.y, r.p.z, r.v.x, r.v.z, k, r.sf.pow);
    if (this.bolas && r.n.y < 0.90 && r.sf.pow > 0.3) for (let i = 2 + k * 3 * (s.dist < 50 || me ? 1 : 0.4); i > 0; i--) this.bolas.suelta(r.p.x + S() * 1.6, r.p.y + 0.1, r.p.z + S() * 1.6, r.v.x * 0.3 + S() * 3, 0.8 + R() * 2, r.v.z * 0.3 + S() * 3, 0.03 + 0.08 * R() * R());
    if (this.coladas && k > 0.5 && r.n.y < 0.80 && r.sf.pow > 0.3) this.coladas.suelta(r.p.x, r.p.z, r.v.x * 0.35, r.v.z * 0.35, 0.15 + 0.2 * k);
    // La hondonada del aterrizaje, con salpicaduras alrededor, y dentro la forma de lo que se lleva en los pies (la oruga de la moto se marca sola al arrancar).
    const v = Math.hypot(r.v.x, r.v.z) || 1, vx = r.v.x / v, vz = r.v.z / v, T = this.tr, ring = me ? 0 : 1, h = sn * clamp(0.015 + k * 0.05, 0, 0.15) * lerp(0.45, 1.2, r.sf.pow), b = sn * clamp(0.012 + k * 0.025, 0, 0.07) * lerp(0.75, 1, r.sf.pow), sy = Math.sin(r.yaw), cy = Math.cos(r.yaw), e = s.av.esc;
    T.stamp(r.p.x, r.p.z, vx, vz, 0.7 + k * 0.5, 0.36 + k * 0.40, h, b, ring, M.GOLPE);
    for (let i = me ? 3 : 1; i > 0; i--) { const l = S() * (0.5 + 0.6 * k), f = (0.2 + R() * 0.9) * (0.6 + 0.5 * k), a = S() * 1.6; T.stamp(r.p.x + vz * l + vx * f, r.p.z - vx * l + vz * f, vx + vz * a, vz - vx * a, 0.2 + R() * 0.4 * k, 0.16 + R() * 0.34 * k, h * (0.35 + 0.45 * R()), b * (0.5 + 0.5 * R()), ring, M.GOLPE); }
    const t = { ski: [1.62, 0.115, 0.13], speed: [1.62, 0.115, 0.13], board: [1.50, 0.27, 0], sled: [1.05, 0.05, 0.19], bike: [0.55, 0.11, 0] }[r.sport]; if (t) for (const q of t[2] ? [-t[2], t[2]] : [0]) T.stamp(r.p.x + cy * q * e, r.p.z - sy * q * e, sy, cy, t[0] * e, t[1] * e, h * 1.15 + sn * 0.006, b * 0.4, ring, M.SURCO);
  }
  confetti(x, y, z, n = 160) { for (let i = 0; i < n * this.pt.k; i++) { const a = R() * 6.283, q = R() * 5; this.pt.emit(P.CONFETI, x + S() * 2, y + R(), z + S() * 2, Math.cos(a) * q, 5 + R() * 9, Math.sin(a) * q, 0.05 + R() * 0.05, 3 + R() * 3); } }
}
