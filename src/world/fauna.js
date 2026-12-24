// Animales: manadas de rebecos en las laderas altas, la liebre y el zorro que cruzan, el San Bernardo del pueblo y los pingüinos del ibón (nadie sabe quién los trajo).
import { THREE, U } from '../gfx/shared.js';
import { P } from '../gfx/particles.js';
import { cuerpo, apoyo } from '../gfx/contacto.js';
import { Bicho } from './bichos.js';
import { rng, clamp, lerp, smooth, damp, wrapPi, TAU } from '../core/util.js';

// Laderas y roquedos con salida hacia arriba, a la vista de pistas y rutas.
const MANADAS = [[754, -9], [562, -887], [-52, -144], [222, -449], [-165, -1308], [-1076, -221], [-788, -496], [-1590, -572], [-1820, -1215], [-1434, -34], [1066, -662], [-2273, 963], [2367, -777], [-1478, -1726], [460, 484], [-104, 624], [-1375, -1366], [2499, -1393]];
const PERRO = { x: -104.2, z: 2110.6 }, HIELO = { x: 742, z: 2318, r: 9 }, NP = 7;
const o = {}, m4 = new THREE.Matrix4(), R = Math.random, lejos2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;

export class Fauna {
  constructor(G) {
    this.pisa = (i, b) => this._pisa(i, b);
    this.G = G; this.group = new THREE.Group(); this.B = {}; for (const k of ['rebeco', 'zorro', 'liebre', 'perro', 'pinguino']) { this.B[k] = new Bicho(k); this.group.add(this.B[k].group); } G.scene.add(this.group);
    const r = rng(77), hf = G.hf; this.man = MANADAS.map(([x, z]) => ({ x, z, est: 0, t: 0, act: false, L: Array.from({ length: 4 + ((r() * 4) | 0) }, (_, i) => { let a = 0, b = 0, k = 0; do { const g = r() * TAU, d = 1.5 + r() * 9; a = x + Math.cos(g) * d; b = z + Math.sin(g) * d; } while (k++ < 20 && (this._estorba(a, b) || this._cuesta(a, b) > 1)); return { ...this._nuevo('rebeco', a, b, r() * TAU), cx: a, cz: b, k: i && r() < 0.3 ? 0.70 + r() * 0.1 : 0.92 + r() * 0.14, ret: r() * 0.7 }; }) }));
    this.cruza = null; this.tc = 14; this.perro = { ...this._nuevo('perro', PERRO.x, PERRO.z, 1.1), est: 'casa', sit: 1, t: 0, k: 1, ladra: 0, fiel: 0 };
    const y = hf.at(HIELO.x, HIELO.z); this.ping = Array.from({ length: NP }, (_, i) => ({ ...this._nuevo('pinguino', HIELO.x + Math.cos(-i * 0.13) * HIELO.r, HIELO.z + Math.sin(-i * 0.13) * HIELO.r, 0), y, i, k: i === NP - 1 ? 0.66 : 0.94 + r() * 0.12, panza: 0, vx: 0, vz: 0, t: 0 })); this.pa = 0; this.pt = 0;
  }
  _nuevo(e, x, z, yaw) { return { e, x, z, y: this.G.hf.at(x, z), yaw, v: 0, w: 0, da: false, m: 0, fase: R(), pi: 0, lar: 0, anc: 0, cue: 0, gir: 0, cueT: 0, girT: 0, t: R() * 4, sit: 0, cola: 0, hz: 0, on: true, k: 1, d: 1e9 }; }
  _estorba(x, z, r = 0.6) { const h = this.G.hf; return this.G.world.hit(x, h.base(x, z) + 0.6, z, r, o); }
  _cuesta(x, z) { const h = this.G.hf; return Math.hypot(h.base(x + 3, z) - h.base(x - 3, z), h.base(x, z + 3) - h.base(x, z - 3)) / 6; }

  /** Gira hacia un rumbo y coge velocidad poco a poco, y avanza la zancada según lo recorrido, para que las patas no patinen. Parado solo se da la vuelta si le queda muy de lado, y pisando: `vp` es lo que se mueven las patas. */
  _anda(b, dt, yaw, v, giro = 3.2) {
    const F = this.B[b.e].f, va = F.vel[0] * 1.7, e = wrapPi(yaw - b.yaw), ae = Math.abs(e); if (v > 0.05 || b.v > 0.4 || ae > 0.75) b.da = true; else if (ae < 0.1) b.da = false;
    b.w += clamp((b.da ? clamp(e * 6, -giro, giro) : 0) - b.w, -20 * dt, 20 * dt); b.yaw = wrapPi(b.yaw + b.w * dt); b.v += clamp(damp(b.v, v, v > b.v ? 2.2 : 3.5, dt) - b.v, -13 * dt, 9 * dt); if (b.v < 0.03) b.v = 0;
    const vp = Math.max(b.v, Math.abs(b.w) * F.alt * b.k * 0.4), m = vp < va ? smooth(0, va * 0.4, vp) : 1 + smooth(va, va * 2.2, vp); b.m = b.v < vp ? Math.min(0.6, m) : m; const L = lerp(F.zan[0], F.zan[1], clamp(b.m - 1)) * b.k, s = Math.sin(b.yaw), c = Math.cos(b.yaw), f0 = b.fase; b.x += s * b.v * dt; b.z += c * b.v * dt; b.fase = (b.fase + (vp * dt) / L) % 1;
    if (b.d < 75 && b.v > 0.1 && b.e !== 'pinguino') this._huella(b, f0, s, c);
  }
  /** Pisadas: el zorro clava las patas en línea; la liebre deja su Y; los demás, por pares. */
  _huella(b, f0, s, c) {
    const T = this.G.trails, F = this.B[b.e].f, sn = clamp(1 - this.G.hf.mask(b.x, b.z, 1) * 0.6), pisa = (x, z, l, w, d) => T.stamp(b.x + c * x + s * z, b.z - s * x + c * z, s, c, l * b.k, w * b.k, d * sn * 0.09, d * sn * 0.022, 1), pasa = (f) => (f0 <= f) !== (b.fase <= f) || b.fase < f0 && f0 <= f; const g = b.m > 1.4;
    if (b.e === 'liebre') { if (pasa(0.3)) { pisa(0.05, 0.22, 0.17, 0.075, 0.6); pisa(-0.05, 0.22, 0.17, 0.075, 0.6); pisa(0.012, -0.06, 0.08, 0.06, 0.6); pisa(-0.012, -0.26, 0.08, 0.06, 0.6); } } else if (b.e === 'zorro' && !g) { if (pasa(0.25)) pisa(0.022, 0.1, 0.09, 0.085, 0.7); if (pasa(0.75)) pisa(-0.022, 0.1, 0.09, 0.085, 0.7); }
    else { const w = F.x, l = F.alt * 0.15, h = F.alt * 0.13; if (pasa(0.2)) { pisa(w, -F.alt * 0.4, l, h, 0.75); if (g) pisa(-w, -F.alt * 0.28, l, h, 0.75); } if (pasa(0.7)) { pisa(-w, F.alt * 0.35, l, h, 0.75); if (g) pisa(w, F.alt * 0.5, l, h, 0.75); } if (g && b.d < 50 && pasa(0.22)) for (let i = 0; i < 3; i++) this.G.parts.emit(i ? P.POLVO : P.GRANO, b.x - s * 0.3, b.y + 0.05, b.z - c * 0.3, -s * (0.5 + R()) + R() - 0.5, 0.9 + R(), -c * (0.5 + R()) + R() - 0.5, i ? 0.12 : 0.03, 0.7, 0.6 * sn); }
  }
  /** Apoya al animal en la nieve y lo inclina con la ladera. */
  _posa(b, dt) {
    const h = this.G.hf, F = this.B[b.e].f, s = Math.sin(b.yaw), c = Math.cos(b.yaw), l = F.alt * 0.42 * b.k, w = F.x * 2, at = b.d < 160 ? h.at.bind(h) : h.base.bind(h), a = at(b.x + s * l, b.z + c * l), e = at(b.x - s * l, b.z - c * l), g = Math.atan((a - e) / (2 * l)); b.pi = dt ? damp(b.pi, clamp(g * 0.8, -0.8, 0.8), 9, dt) : clamp(g * 0.8, -0.8, 0.8); b.lar = Math.tan(g - b.pi); if (b.d < 60) b.anc = (at(b.x + c * w, b.z - s * w) - at(b.x - c * w, b.z + s * w)) / (2 * w);
    const y = (a + e) / 2 - F.alt * 0.02; b.y = dt ? damp(b.y, y, 16, dt) : y;
  }
  /** Mira hacia un punto sin partirse el cuello. */
  _mira(b, p, alt = 0) { b.girT = clamp(wrapPi(Math.atan2(p.x - b.x, p.z - b.z) - b.yaw), -1.5, 1.5); b.cueT = alt; }
  _cuello(b, dt, k = 5) { b.cue = damp(b.cue, b.cueT, k, dt); b.gir = damp(b.gir, b.girT, k, dt); }
  /** Mejor rumbo entre varios: cuesta arriba, lejos de quien asusta (o hacia una meta) y sin obstáculos. */
  _rumbo(b, sube, gx, gz, kg, con = null) {
    const h = this.G.hf, y0 = h.base(b.x, b.z); let best = -1e9, y = b.yaw; for (let k = -5; k <= 5; k++) { const a = b.yaw + k * 0.38, sx = Math.sin(a), cz = Math.cos(a), x = b.x + sx * 5, z = b.z + cz * 5, dy = (h.base(x, z) - y0) / 5; let s = (dy > 1.15 ? -4 : dy < -1.2 ? -2 : dy * sube) + (sx * gx + cz * gz) * kg - Math.abs(k) * 0.07; if (con) for (const q of con) if (q !== b && (q.x - x) ** 2 + (q.z - z) ** 2 < 5) s -= 0.5; if (s > best && !this._estorba(x, z) && !this._estorba(b.x + sx * 2.2, b.z + cz * 2.2)) { best = s; y = a; } } return y;
  }

  _manada(H, dt, p, v) {
    let d = 1e9; for (const b of H.L) { b.d = Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z); d = Math.min(d, b.d); } H.d = d; H.t += dt; const asusta = 44 + Math.min(26, v);
    if (H.est === 0 && d < asusta + 45) { H.est = 1; H.t = 0; } else if (H.est === 1 && d > asusta + 75) { H.est = 0; H.t = 0; } else if (H.est < 2 && d < asusta) { H.est = 2; H.t = 0; if (!this.G.run) this.G.audio.silbido?.(clamp(1.1 - d / 90)); } else if (H.est === 2 && ((H.t > 5 && d > 105) || H.t > 17)) { H.est = 3; H.t = 0; } else if (H.est === 3) { if (d < asusta - 6 && H.t > 1.5) { H.est = 2; H.t = 0; } else if (H.t > 14) { H.est = 0; for (const b of H.L) { b.cx = b.x; b.cz = b.z; } } }
    for (const b of H.L) {
      b.t -= dt;
      if (H.est === 2 && H.t > b.ret) { if (b.t < 0) { b.t = 0.24 + R() * 0.1; const x = b.x - p.x, z = b.z - p.z, l = Math.hypot(x, z) || 1; b.yT = this._rumbo(b, 1.25, x / l, z / l, d < 60 ? 1.15 : 0.7, H.L); } this._anda(b, dt, b.yT ?? b.yaw, 7.8 - b.lar * 1.5 + b.ret, 3.6); b.cueT = 0.12; b.girT = 0; }
      else if (H.est) { this._anda(b, dt, b.yaw, 0); this._mira(b, p, 0.10); if (Math.abs(b.girT) > 1.3 && H.est === 3 && b.v < 0.1) { b.yaw = wrapPi(b.yaw + Math.sign(b.girT) * dt * 1.1); b.m = 0.55; b.fase = (b.fase + dt * 0.8) % 1; } b.t = Math.min(b.t, 0.2); }
      else { // pasta: escarba, da unos pasos y de vez en cuando levanta la cabeza
        if (b.t < 0) { const k = R(); if (k < 0.55) { b.que = 0; b.t = 3 + R() * 6; b.cueT = -1.85 - R() * 0.2; b.girT = (R() - 0.5) * 0.5; } else if (k < 0.78) { b.que = 0; b.t = 1.5 + R() * 3; b.cueT = 0.05; b.girT = (R() - 0.5) * 2.4; } else { b.que = 1; b.t = 1.4 + R() * 2.2; b.cueT = -0.5; b.girT = 0; const x = b.cx + (R() - 0.5) * 12 - b.x, z = b.cz + (R() - 0.5) * 12 - b.z, l = Math.hypot(x, z) || 1; b.yT = this._rumbo(b, -0.1, x / l, z / l, 1); } } this._anda(b, dt, b.que ? b.yT : b.yaw, b.que ? 0.75 : 0, 1.5);
      }
      this._cuello(b, dt, H.est ? 7 : 3); this._posa(b, dt);
    }
  }
  /** Zorro o liebre que cruza por delante, se para a mirar y se pierde al otro lado. */
  _cruce(dt, p, v) {
    const { G } = this; let b = this.cruza;
    if (!b) { this.tc -= dt; if (this.tc > 0 || G.run || G.state !== 'free' || G.player.r.air > 0.5) return; this.tc = 3; const r = G.player.r, a = v > 3 ? Math.atan2(r.v.x, r.v.z) : r.yaw, l = R() < 0.5 ? 1 : -1, de = 38 + v * 1.6 + R() * 22, la = 30 + R() * 10, sx = Math.sin(a), cz = Math.cos(a), x = p.x + sx * de + cz * l * la, z = p.z + cz * de - sx * l * la, yaw = a - (l * Math.PI) / 2 + (R() - 0.5) * 0.5; for (let i = 0; i < 9; i++) { const X = x + Math.sin(yaw) * i * 7, Z = z + Math.cos(yaw) * i * 7; if (this._cuesta(X, Z) > 0.95 || G.hf.onLake(X, Z) || G.hf.featureAt(X, Z) || (i < 2 && this._estorba(X, Z, 1.2))) return; } if (Math.hypot(x + 112, z - 2104) < 260) return; b = this.cruza = this._nuevo(R() < 0.5 + 0.25 * G.light.night ? 'zorro' : 'liebre', x, z, yaw); b.dir = yaw; b.rec = 0; b.para = 24 + R() * 14; b.est = 0; b.d = Math.hypot(x - p.x, z - p.z); this._posa(b, 0); return; }
    b.d = Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z); b.t -= dt; const F = this.B[b.e].f, miedo = b.d < 15 + v * 0.9; if (miedo && b.est !== 2) { b.est = 2; b.t = 0; }
    if (b.est === 0 && b.rec > b.para) { b.est = 1; b.t = 2.6; } if (b.est === 1 && b.t < 0) { b.est = 3; b.t = 0; }
    if (b.est === 1) { this._anda(b, dt, b.yaw, 0); this._mira(b, p, 0.1); if (b.e === 'liebre') b.sit = damp(b.sit, 1, 5, dt); }
    else { b.sit = damp(b.sit, 0, 9, dt); if (b.t < 0) { b.t = b.est === 2 ? 0.2 : 0.4; const x = b.x - p.x, z = b.z - p.z, l = Math.hypot(x, z) || 1; b.yT = b.est === 2 ? this._rumbo(b, 0.1, x / l + Math.sin(b.dir), z / l + Math.cos(b.dir), 1) + (b.e === 'liebre' ? (R() - 0.5) * 1.1 : 0) : this._rumbo(b, 0, Math.sin(b.dir), Math.cos(b.dir), 1.4); } this._anda(b, dt, b.yT ?? b.yaw, b.est === 2 ? F.vel[1] : b.e === 'liebre' ? 3.4 : F.vel[0], 5); b.cueT = b.girT = 0; }
    b.rec += b.v * dt; this._cuello(b, dt, 7); this._posa(b, dt); if (b.d > 150 || (b.rec > 75 && b.d > 45)) { this.cruza = null; this.tc = 32 + R() * 45; }
  }
  /** El San Bernardo: espera sentado en la plaza, acompaña un rato a quien pasa, acude a los batacazos y se vuelve a casa. */
  _perro(dt, p, v) {
    const { G } = this, b = this.perro, r = G.player.r, dc = Math.hypot(p.x - PERRO.x, p.z - PERRO.z); b.d = Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z); b.t += dt; b.ladra -= dt; if (b.d > 260 && dc > 260) { if (b.est !== 'casa' || b.x !== PERRO.x) { Object.assign(b, { x: PERRO.x, z: PERRO.z, yaw: 1.1, est: 'casa', v: 0, m: 0, sit: 1, t: 0 }); this._posa(b, 0); } return; }
    const guau = (n = 1) => { if (b.ladra < 0) { b.ladra = 1.2 + R() * 3; G.audio.ladrido?.(clamp(1.1 - b.d / 50), n); b.gua = 0.3; } }, ve = (x, z, vm, para) => { const dx = x - b.x, dz = z - b.z, l = Math.hypot(dx, dz) || 1; if (l < para) { this._anda(b, dt, Math.atan2(p.x - b.x, p.z - b.z), 0, 2.5); return true; } b.tr = (b.tr ?? 0) - dt; if (b.tr < 0) { b.tr = 0.16; b.yT = this._rumbo(b, 0, dx / l, dz / l, 1.6); } this._anda(b, dt, b.yT ?? b.yaw, Math.min(vm, (b.est === 'sigue' ? v * 0.92 : 1.2) + (l - para) * 1.1), 5); b.cueT = -0.12; b.girT = 0; return false; };
    let sit = 0; b.cola = damp(b.cola, b.est === 'vuelve' ? 0.05 : b.d < 18 ? 0.55 : 0.12, 4, dt);
    if (b.est === 'casa') { sit = 1; this._anda(b, dt, b.d < 25 ? Math.atan2(p.x - b.x, p.z - b.z) : b.yaw, 0, b.sit > 0.8 ? 0 : 2); if (b.d < 40) this._mira(b, p, 0.05); else { b.girT = Math.sin(b.t * 0.4) * 0.8; b.cueT = 0; } if (b.d < 11 && b.t > 2.5 && v > 0.8 && !G.run && G.state === 'free') { b.est = 'sigue'; b.t = 0; b.fiel = 0; guau(2); } }
    else if (b.est === 'sigue') {
      const s = Math.sin(r.yaw), c = Math.cos(r.yaw), l = b.lado ?? (b.lado = (b.x - p.x) * c - (b.z - p.z) * s > 0 ? 1 : -1), caido = r.mode === 'crash' || r.mode === 'ragdoll'; if (ve(p.x - s * 1.6 + c * l * 1.7, p.z - c * 1.6 - s * l * 1.7, 11.5, v < 1 ? 1.0 : 0.4) && v < 0.6) { sit = b.t > 3 ? 1 : 0; this._mira(b, p, 0.12); if (R() < dt * 0.12) guau(); } if (caido) guau(3); else if (b.v > 6 && R() < dt * 0.25) guau();
      b.fiel += v > 3 && b.d < 14 && G.state === 'free' ? dt : 0; if (b.fiel > 14) { b.fiel = -1e9; G.tricks.push('¡Amigo fiel!', 250, 'perro'); } if (b.d > 60 || dc > 420 || G.run || (b.t > 80 && b.d > 9)) { b.est = 'para'; b.t = 0; guau(2); }
    } else if (b.est === 'para') { this._anda(b, dt, b.yaw, 0); this._mira(b, p, 0.1); sit = 1; if (b.t > 5) { b.est = 'vuelve'; b.t = 0; } } else if (ve(PERRO.x, PERRO.z, 3.2, 0.9)) { b.est = 'casa'; b.t = 0; }
    b.gua = Math.max(0, (b.gua ?? 0) - dt); b.sit = damp(b.sit, sit && b.v < 0.2 ? 1 : 0, 5, dt); this._cuello(b, dt, 6); this._posa(b, dt);
  }
  /** Pingüinos en fila sobre el hielo; si alguien llega lanzado, todos de panza. */
  _pinguinos(dt, p, v) {
    const L = this.ping; if (lejos2(HIELO, p) > 220 ** 2) { this.pv = false; return; } this.pv = true; this.pt -= dt; this.pa += (dt * 0.42) / HIELO.r;
    for (const b of L) {
      b.d = Math.hypot(b.x - p.x, b.z - p.z); b.t -= dt; const dx = b.x - p.x, dz = b.z - p.z; if (!b.des && b.d < 7 + v * 0.7 && v > 1.5) { b.des = true; b.t = 3.4 + R() * 2; const g = Math.atan2(dx, dz) + (R() - 0.5) * 1.1, w = 4 + v * 0.35 + R() * 2; b.vx = Math.sin(g) * w; b.vz = Math.cos(g) * w; b.gi = (R() - 0.5) * 3; b.yaw = g; if (this.pt < 0) { this.pt = 2; this.G.audio.graznido?.(clamp(1 - b.d / 40)); } }
      if (b.des) { b.panza = damp(b.panza, b.t > 0.7 ? 1 : 0, 6, dt); const k = Math.exp(-0.55 * dt); b.vx *= k; b.vz *= k; b.x += b.vx * dt; b.z += b.vz * dt; b.yaw = wrapPi(b.yaw + b.gi * dt * b.panza); b.gi *= Math.exp(-0.4 * dt); b.m = damp(b.m, 0, 6, dt); if (!this.G.hf.onLake(b.x + b.vx * 0.3, b.z + b.vz * 0.3)) { b.vx *= -0.5; b.vz *= -0.5; } if (b.panza > 0.6 && R() < dt * 14 && b.d < 50) this.G.parts.emit(P.POLVO, b.x, b.y + 0.05, b.z, R() - 0.5, 0.4, R() - 0.5, 0.08, 0.6, 0.5); if (b.t < 0) b.des = false; }
      else { // cada uno a su sitio de la fila; el pequeño va siempre el último y con prisa
        const g = this.pa - b.i * 0.105, rr = HIELO.r * (1 + 0.16 * Math.sin(g * 3)), x = HIELO.x + Math.cos(g) * rr, z = HIELO.z + Math.sin(g) * rr, l = Math.hypot(x - b.x, z - b.z), cu = b.d < 12 && v < 1.5; this._anda(b, dt, Math.atan2(x - b.x, z - b.z), cu ? 0 : clamp(l * 1.2, 0, 1.5), 3); b.panza = damp(b.panza, 0, 6, dt); if (cu) this._mira(b, p); else b.girT = Math.sin(uT() * 0.7 + b.i * 2) * 0.5; }
      this._cuello(b, dt);
    }
  }

  update(dt) {
    const r = this.G.player.r, p = r.p, v = Math.hypot(r.v.x, r.v.y, r.v.z);
    for (const H of this.man) { const d = lejos2(H.L[0], p), cerca = d < 430 ** 2; if (!cerca) { if (H.act) { H.act = false; H.est = 0; for (const b of H.L) { b.x = b.cx; b.z = b.cz; b.v = b.m = 0; } } continue; } if (!H.act) { H.act = true; for (const b of H.L) { b.d = 300; this._posa(b, 0); } } this._manada(H, dt, p, v); }
    this._cruce(dt, p, v); this._perro(dt, p, v); this._pinguinos(dt, p, v);
  }
  /** Cómo se apoya un animal en la nieve: manos, patas y la panza por encima. */
  _pisa(i, b) {
    const F = this.B[b.e].f, q = b.k, s = Math.sin(b.yaw), c = Math.cos(b.yaw), ma = F.J[3][1] * q, pa = F.K[3][1] * q, me = (F.J[0][1] + F.K[0][1]) * q / 2, la = (F.J[0][1] - F.K[0][1]) * q / 2 + F.x * q, w = F.x * q, h = Math.max(0, b.y - this.G.hf.at(b.x, b.z));
    for (const [k, z] of [[0, ma], [1, pa]]) apoyo(i, k, b.x + s * z, b.z + c * z, c * w, -s * w, w * 0.35, h + 0.02, 0.6, w * 0.55);
    apoyo(i, 2, b.x + s * me, b.z + c * me, s * la, c * la, w * 1.3, h + F.J[0][0] * q * lerp(0.72, 0.25, Math.max(b.sit || 0, b.panza || 0)));
  }
  render(cam) {
    const c = cam.position, hq = this.G.quality.q.hq, pon = (b, max, cerca, pan = 0) => {
      const d = Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z); if (d > max) return; const pi = b.pi - pan * 1.42, s = Math.sin(b.yaw), k = Math.cos(b.yaw), sp = Math.sin(pi), cp = Math.cos(pi), ro = b.e === 'pinguino' ? b.m * 0.15 * Math.sin(b.fase * TAU) : -clamp(b.v * b.w * 0.07, -0.3, 0.3), cr = Math.cos(ro), sr = Math.sin(ro), e = m4.elements, q = b.k; // ejes: izquierda, arriba y morro, con el balanceo de quien anda torcido; corriendo se tumban en la curva
      const X = [k, 0, -s], Y = [-s * sp, cp, -k * sp]; for (let i = 0; i < 3; i++) { e[i] = (X[i] * cr + Y[i] * sr) * q; e[4 + i] = (Y[i] * cr - X[i] * sr) * q; } e[8] = s * cp * q; e[9] = sp * q; e[10] = k * cp * q; e[12] = b.x; e[13] = b.y + pan * 0.13; e[14] = b.z; if (d < 40) cuerpo(d, b.x, b.y, b.z, this.pisa, b); this.B[b.e].pon(m4, d > cerca, b.fase, pan > 0.4 ? 0 : b.m, b.cue + pan * 1.2 + (b.gua > 0 ? 0.25 * Math.sin(b.gua * 21) : 0), b.gir, b.lar, b.anc, b.sit, b.cola);
    };
    for (const k in this.B) this.B[k].begin(); for (const H of this.man) if (H.act) for (const b of H.L) pon(b, 420, hq ? 42 : 20); if (this.cruza) pon(this.cruza, 160, hq ? 60 : 25); pon(this.perro, 200, hq ? 45 : 22); if (this.pv) for (const b of this.ping) pon(b, 260, hq ? 30 : 14, b.panza); for (const k in this.B) this.B[k].end();
  }
}
const uT = () => U.uTime.value;
