// Coladas: en una pala muy empinada, la nieve suelta que arranca el canto echa a correr ladera abajo, arrastra más, se ensancha y se para donde afloja la pendiente.
// Deja un canalillo ancho con el fondo raspado y un montón de terrones al final. Las paredes también se purgan solas de vez en cuando.
import { P } from '../motor/polvo.js';
import { M } from '../motor/surcos.js';
import { clamp, lerp, smooth } from '../core/util.js';

const N = 9, G0 = 9.81, ROCE = 0.47, R = Math.random, S = () => R() - 0.5, n = { x: 0, y: 1, z: 0 };

export class Coladas {
  constructor(G) { this.G = G; this.C = Array.from({ length: N }, () => ({ on: false, rb: {} })); this.sola = 6; this.rep = false; this.voz = this.pan = this.vel = 0; }
  limpia() { for (const c of this.C) { c.on = false; this.G.trails.lift(c.rb); } }

  /** Pone en marcha una colada. m: cuánta nieve lleva (0..1). Si otra acaba de salir de ahí mismo, se le suma. */
  suelta(x, z, vx, vz, m) {
    let c = null; for (const q of this.C) { if (!q.on) { c = c || q; continue; } if (q.t < 0.7 && (q.x - x) ** 2 + (q.z - z) ** 2 < 5) { q.m = Math.min(1, q.m + m * 0.5); return; } } if (!c) return;
    this.G.trails.lift(c.rb); Object.assign(c, { on: true, x, z, vx, vz, m: clamp(m), t: 0, r: 0, e: 0, w: 0.12, lenta: 0 }); this._suena(c, 0.25 + 0.6 * m);
  }
  _suena(c, k) { const cam = this.G.camera, e = cam.matrixWorld.elements, dx = c.x - cam.position.x, dz = c.z - cam.position.z, d = Math.hypot(dx, dz); if (d < 90) this.G.audio.descarga?.(k / (1 + (d / 16) ** 2), ((dx * e[0] + dz * e[2]) / (d + 0.5)) * 0.7); }

  update(dt) {
    const { G } = this, cam = G.camera.position; if (G.rep.on !== this.rep) { this.rep = G.rep.on; this.limpia(); }
    this.voz = 0; if (!(dt > 1e-4) || G.state === 'map' || G.rewOn) return;
    this._purga(dt, cam); let pan = 0, vel = 0; const u = Math.min(dt, 0.04), e = G.camera.matrixWorld.elements;
    for (const c of this.C) {
      if (!c.on) continue; const dx = c.x - cam.x, dz = c.z - cam.z, d = Math.hypot(dx, dz); if (d > 340 || !this._baja(c, u, d)) { c.on = false; G.trails.lift(c.rb); continue; }
      const k = (0.25 + c.m) * smooth(0.6, 8, c.s) / (1 + (d / 14) ** 2); this.voz += k; pan += (k * (dx * e[0] + dz * e[2])) / (d + 0.5); vel += k * c.s;
    }
    if (this.voz > 1e-4) { this.pan = (pan / this.voz) * 0.7; this.vel = vel / this.voz; }
  }

  /** Las palas y paredes que se ven sueltan alguna ellas solas: más con sol fuerte, con viento o recién nevado. */
  _purga(dt, cam) {
    if ((this.sola -= dt) > 0) return; const { G } = this, hf = G.hf, e = G.camera.matrixWorld.elements, a0 = Math.atan2(-e[8], -e[10]);
    for (let k = 0; k < 10; k++) {
      const a = a0 + S() * 1.3, d = 35 + 190 * R() * R(), x = cam.x + Math.sin(a) * d, z = cam.z + Math.cos(a) * d; hf.normal(x, z, 6, n); const h = Math.hypot(n.x, n.z), tg = h / n.y;
      if (tg < 0.85 || tg > 2.6 || hf.mask(x, z, 1) > 0.2 || hf.mask(x, z, 2) > 0.45 || hf.hayGente?.(x, z, 30)) continue;
      this.suelta(x, z, (n.x / h) * 2, (n.z / h) * 2, 0.3 + 0.5 * R()); this.sola = (9 + 20 * R()) / (1 + 0.8 * G.light.w.snow + 0.05 * G.viento.v); return;
    }
    this.sola = 1.2;
  }

  /** Un paso de la colada: cae por la línea de máxima pendiente, coge o suelta nieve, pinta el canal y levanta terrones y polvo. false: se ha parado. */
  _baja(c, dt, d) {
    const { hf, trails: T } = this.G; hf.normal(c.x, c.z, 2.2, n); const l = Math.hypot(n.x, n.z), tg = l / n.y, roca = hf.mask(c.x, c.z, 0), pista = hf.mask(c.x, c.z, 1), lago = hf.onLake?.(c.x, c.z) ? 1 : 0; c.t += dt;
    c.vx += n.x * G0 * n.y * dt; c.vz += n.z * G0 * n.y * dt; let s = Math.hypot(c.vx, c.vz); const f = Math.max(0, 1 - ((ROCE + 0.5 * lago) * G0 * n.y * n.y * dt + 0.034 * s * s * dt) / Math.max(s, 1e-4)); c.vx *= f; c.vz *= f; c.s = s *= f;
    c.m += dt * (tg > 0.66 ? Math.min(0.5, tg - 0.66) * 0.55 * (1 - roca) * (1 - pista) : (tg - 0.66) * 1.6) - dt * 0.35 * smooth(6, 14, c.t); // arrastra más mientras hay pendiente; después la va dejando
    c.lenta = s < 0.7 ? c.lenta + dt : 0; if (c.m < 0.03 || (c.t > 0.4 && c.lenta > 0.25)) { this._posa(c, d); return false; }
    c.x += c.vx * dt; c.z += c.vz * dt; c.r += s * dt; c.w += (lerp(0.45, 3.0, clamp(c.m)) - c.w) * Math.min(1, s * dt * 0.30); // nace en punta y se va abriendo
    if (roca > 0.5 || lago) T.lift(c.rb); else { const k = Math.min(1, 0.15 + c.r / 5); T.line(c.rb, c.x, c.z, c.w, (0.022 + 0.050 * c.m) * (1 - 0.7 * pista) * k, (0.020 + 0.05 * c.m) * k, 0.45, 1, M.SURCO, 0, 0.8); }
    if (d < 230) this._levanta(c, dt, d, s, -(n.x * c.vx + n.z * c.vz) / n.y, roca); return true;
  }

  /** Frente que hierve: terrones a saltitos pegados al suelo por todo el ancho, y encima un polvo bajo que se queda atrás. */
  _levanta(c, dt, d, s, vy, roca) {
    const { hf, parts: pt } = this.G, ux = c.vx / (s + 1e-3), uz = c.vz / (s + 1e-3), q = smooth(0.5, 6, s), lejos = smooth(25, 110, d), L = 0.6 + s * 0.42; c.e += dt * (40 + 150 * c.m) * (0.35 + 0.65 * q) * pt.k * lerp(1, 0.30, lejos);
    while (c.e > 1) {
      c.e--; const a = S() * 2, atr = R() * R() * L + a * a * c.w * 0.35, lat = a * c.w * 0.5, x = c.x + uz * lat - ux * atr, z = c.z - ux * lat - uz * atr, y = hf.at(x, z), k = 0.75 + 0.4 * R(), g = R(), lx = uz * (a * 0.6 + S()), lz = -ux * (a * 0.6 + S());
      if (g < 0.46) pt.emit(P.CORTINA, x, y + 0.05, z, c.vx * k + lx, vy * k + 0.5 + R() * (0.8 + 0.12 * s), c.vz * k + lz, (0.045 + 0.075 * R()) * (1 + 1.6 * lejos), 0.24 + R() * 0.26, 0.95);
      else if (g < 0.68) pt.emit(P.TERRON, x, y + 0.04, z, c.vx * k + lx * 1.4, vy * k + 0.7 + R() * (0.9 + 0.1 * s), c.vz * k + lz * 1.4, (0.012 + 0.05 * R() * R()) * (1 + 0.6 * c.m + lejos), 0.24 + R() * 0.24);
      else if (g < 0.95 || c.m < 0.35) pt.emit(P.POLVO, x, y + 0.10, z, c.vx * 0.55 + S() * 1.2, vy * 0.45 + 0.35 + R() * 0.6 * q, c.vz * 0.55 + S() * 1.2, (0.12 + 0.18 * R() + 0.12 * c.m) * (1 + 1.4 * lejos), 0.7 + R() * (0.8 + c.m), (0.25 + 0.35 * q) * (roca > 0.5 ? 1.2 : 1));
      else pt.emit(P.VELO, x - ux * 0.8, y + 0.5, z - uz * 0.8, c.vx * 0.3 + S(), 0.3 + R() * 0.5, c.vz * 0.3 + S(), 0.35 + 0.5 * R() * (1 + lejos), 2 + R() * 2, 0.55);
    }
    if (d < 70 && R() < dt * (0.5 + 1.6 * c.m) * q) { const a = S(), x = c.x + uz * a * c.w + ux * 0.4, z = c.z - ux * a * c.w + uz * 0.4; this.G.bolas.suelta(x, hf.at(x, z) + 0.1, z, c.vx * 1.05, vy + 0.6, c.vz * 1.05, 0.03 + 0.06 * R() * R()); } // alguna bola se adelanta
  }
  /** Lo que queda al pararse: un abanico de nieve revuelta. */
  _posa(c, d) {
    const { hf, trails: T } = this.G; if (hf.mask(c.x, c.z, 0) > 0.5 || c.t < 0.5) return; const s = Math.hypot(c.vx, c.vz), ux = s > 0.05 ? c.vx / s : 0, uz = s > 0.05 ? c.vz / s : 1;
    for (let i = 0; i < 9; i++) { const a = S() * c.w * 1.3, b = R() * 2.2 - 0.9, q = 0.35 + R() * 0.55; T.stamp(c.x + uz * a + ux * b, c.z - ux * a + uz * b, ux + S(), uz + S(), q, q * (0.9 + 0.6 * R()), 0, 0.05 + 0.08 * R() * (0.5 + c.w * 0.3), 1, M.MONTON); }
    if (d < 60) for (let i = 0; i < 3; i++) { const x = c.x + S() * c.w + ux * R(), z = c.z + S() * c.w + uz * R(); this.G.bolas.suelta(x, hf.at(x, z) + 0.05, z, ux * R() * 1.5, 0.2, uz * R() * 1.5, 0.03 + 0.07 * R()); }
  }
}
