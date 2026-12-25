// Tejados del pueblo: con el sol, el viento o recién nevado, un trozo de nieve resbala y se descuelga por el alero.
// Avisa con unas migas, cae en cortina con sus terrones, levanta polvo al llegar al suelo y deja el montón debajo. Si alguien se estampa contra la pared, le cae encima.
import { P } from '../motor/polvo.js';
import { M } from '../motor/surcos.js';
import { clamp, lerp, smooth } from '../core/util.js';

const R = Math.random, S = () => R() - 0.5, PEND = 0.92, AVISO = 0.7; // pendiente de los tejados de casas.js y segundos que avisa

/** Segundos que tarda en llegar al suelo la nieve en bloque (P.CORTINA) soltada a v0 m/s hacia abajo desde `al` metros. */
const tarda = (v0, al) => { let T = Math.sqrt(al * 0.24) + 0.05; for (let i = 0; i < 3; i++) { const q = Math.exp(-1.3 * T), e = (1 - q) / 1.3; T += (al - v0 * e - 6.15 * (T - e)) / (v0 * q + 6.15 * (1 - q) + 0.01); } return Math.max(0.12, T); };

export class Tejados {
  constructor(G) {
    this.G = G; this.C = []; this.suelo = []; this.sola = 7; this.rep = false;
    // x, z: centro; s, c: giro; pa: media anchura de muros; hw: del eje al alero; L: media longitud; y: alto del alero
    this.A = G.hf.world.houses.map((h) => ({ x: h.x, z: h.z, s: Math.sin(h.a), c: Math.cos(h.a), pa: h.w / 2, hw: h.w / 2 + 1.05, L: h.d / 2 + 0.6, y: G.hf.at(h.x, h.z) + h.f * 2.7 + 0.75 - 0.95 * PEND + 0.10, ult: -99 }));
    this.t = 0;
  }
  limpia() { this.C.length = this.suelo.length = 0; }

  /** Descuelga un trozo del alero. a: tejado; q: lado (±1); z0: a qué altura del alero; l: media anchura; m: cuánta nieve (0..1). */
  suelta(a, q, z0, l, m) {
    if (this.C.length > 3 || this.C.some((c) => c.a === a && c.q === q)) return false; a.ult = this.t;
    this.C.push({ a, q, z0: clamp(z0, -a.L + l, a.L - l), l, m, t: 0, T: 0.7 + l * 0.32 + 0.5 * m, e: 0, son: false }); return true;
  }

  update(dt) {
    const { G } = this, cam = G.camera.position; if (G.rep.on !== this.rep) { this.rep = G.rep.on; this.limpia(); }
    if (!(dt > 1e-4) || G.state === 'map' || G.rewOn) return; this.t += dt; const u = Math.min(dt, 0.05);
    if (Math.abs(cam.x + 150) < 420 && Math.abs(cam.z - 2120) < 320) { this._golpes(); this._elige(u, cam); }
    for (let i = this.C.length - 1; i >= 0; i--) { const c = this.C[i]; if (!this._cae(c, u, cam)) this.C.splice(i, 1); }
    for (let i = this.suelo.length - 1; i >= 0; i--) { const q = this.suelo[i]; if ((q[0] -= u) < 0) { this._llega(q[1], q[2], q[3], cam); this.suelo.splice(i, 1); } }
  }

  /** De vez en cuando, un alero de los que se ven. */
  _elige(dt, cam) {
    if ((this.sola -= dt) > 0) return; const { G } = this, L = G.light, sol = L.w.sun * smooth(6, 26, L.elev); this.sola = 1.5;
    for (let k = 0; k < 6; k++) {
      const a = this.A[(R() * this.A.length) | 0], dx = cam.x - a.x, dz = cam.z - a.z, d = Math.hypot(dx, dz); if (d < 9 || d > 75 || this.t - a.ult < 60 || !G.suelo.ve(a.x - a.hw, a.y - 3, a.z - a.hw, a.x + a.hw, a.y + 3, a.z + a.hw)) continue;
      const lx = dx * a.c - dz * a.s; if (Math.abs(lx) < a.hw + 1.5) continue; // solo el alero que da a quien mira
      if (this.suelta(a, Math.sign(lx), S() * 2 * a.L, 0.7 + 1.5 * R() * R(), 0.25 + 0.75 * R())) { this.sola = (11 + 20 * R()) / (0.75 + 0.7 * sol + 0.7 * L.w.snow + 0.05 * G.viento.v); return; }
    }
  }
  /** Quien se estampa contra una pared se lleva la nieve del alero. */
  _golpes() {
    for (const q of this.G.riders.slots) {
      const r = q.r; if (q.hide || r.static || q.dist > 80) continue; const v = r.speed, fr = (q.vt || 0) - v; q.vt = Math.max(v, (q.vt || 0) - 1.2); if (fr < 5) continue;
      for (const a of this.A) { const dx = r.p.x - a.x, dz = r.p.z - a.z, lx = dx * a.c - dz * a.s, lz = dx * a.s + dz * a.c; if (Math.abs(lx) < a.pa + 1.6 && Math.abs(lx) > a.pa - 0.6 && Math.abs(lz) < a.L && r.p.y < a.y && this.t - a.ult > 8) { if (this.suelta(a, Math.sign(lx), lz, 0.8 + 0.05 * fr, clamp(fr / 14))) this.C[this.C.length - 1].t = AVISO * 0.6; q.vt = v; break; } }
    }
  }
  _oye(x, z, n, k) { const cam = this.G.camera, e = cam.matrixWorld.elements, dx = x - cam.position.x, dz = z - cam.position.z, d = Math.hypot(dx, dz); if (d < 90) this.G.audio[n]?.(k / (1 + (d / 18) ** 2), ((dx * e[0] + dz * e[2]) / (d + 0.5)) * 0.7); }

  /** Lo que va cayendo de un alero en este paso. false: ya no queda. */
  _cae(c, dt, cam) {
    const { hf, parts: pt } = this.G, a = c.a, d = Math.hypot(a.x - cam.x, a.z - cam.z), ox = c.q * a.c, oz = -c.q * a.s; c.t += dt; const v = (c.t - AVISO) / c.T; if (v >= 1 || d > 140) return false;
    if (v > 0 && !c.son) { c.son = true; this._oye(a.x + ox * a.hw, a.z + oz * a.hw, 'descarga', 0.5 + 0.7 * c.m); }
    const an = c.l * (v < 0 ? 0.3 : 0.35 + 0.65 * smooth(0, 0.35, v)), lod = lerp(1, 0.45, smooth(25, 75, d)); // el corte empieza por el medio y se corre hacia los lados
    c.e += dt * pt.k * lod * (v < 0 ? 16 * smooth(-1, 0, v) : c.l * (120 + 130 * c.m) * smooth(0, 0.08, v) * (1 - smooth(0.45, 1, v)));
    while (c.e > 1) {
      c.e--; const lz = c.z0 + (R() + R() - 1) * an, h = R() * R() * 0.35, x = a.x + ox * (a.hw - h) + lz * a.s, z = a.z + oz * (a.hw - h) + lz * a.c, y = a.y + h * PEND + R() * 0.16, al = Math.max(0.3, y - hf.at(x, z)), s = v < 0 ? 0.5 : 1.0 + 1.3 * R(), vx = ox * s * 0.72 + S() * 0.35, vz = oz * s * 0.72 + S() * 0.35, vy = -s * 0.66, g = v < 0 ? 0.8 : R(), T = tarda(-vy, al), re = R() * dt;
      if (g < 0.55) { pt.emit(P.CORTINA, x, y, z, vx, vy, vz, (0.045 + 0.075 * R()) * (0.8 + 0.5 * c.m), T, 0.9, re); if (R() < 0.5) this.suelo.push([T + re, x + vx * T * 0.6, z + vz * T * 0.6, 0.10 + 0.22 * R() * (0.5 + c.m)]); } // bloque blando
      else if (g < 0.93) { const Tt = Math.sqrt(al * 0.225) + 0.03; pt.emit(P.TERRON, x, y, z, vx * 0.9, vy, vz * 0.9, v < 0 ? 0.012 + 0.02 * R() : 0.018 + 0.15 * Math.pow(R(), 3) * (0.6 + c.m), Tt, 1, re); } // trozo con caras
      else pt.emit(P.VELO, x, y - 0.3, z, vx * 0.8, vy - 0.6, vz * 0.8, 0.35 + 0.4 * R(), 1.8 + 2 * R(), 0.8, re); // lo que se lleva el aire
      if (v > 0.05 && R() < 0.035 && d < 45) this.G.bolas.suelta(x, y, z, vx, vy, vz, 0.05 + 0.08 * R()); // alguno llega entero y rueda
    }
    return true;
  }
  /** Al llegar al suelo: salpica, levanta polvo y va haciendo montón. */
  _llega(x, z, r, cam) {
    const { hf, parts: pt, trails } = this.G, y = hf.at(x, z), a = R() * 6.283; trails.stamp(x, z, Math.cos(a), Math.sin(a), r * (1.5 + R()), r * (1.8 + 1.4 * R()), 0, Math.min(0.17, 0.02 + r * 0.42), 0, M.MONTON);
    const q = Math.hypot(x - cam.x, z - cam.z) > 45 ? 0.5 : 1; if (R() > q) return; const vx = S() * 2.4, vz = S() * 2.4;
    pt.emit(P.POLVO, x, y + 0.08, z, vx, 0.5 + R() * 0.8, vz, 0.12 + 0.55 * r + 0.10 * R(), 0.8 + R() * 1.1, 0.8);
    if (R() < 0.6) pt.emit(P.TERRON, x, y + 0.05, z, vx * 1.3, 1.0 + R() * 1.4, vz * 1.3, 0.012 + 0.10 * r * R(), 0.3 + R() * 0.25);
  }
}
