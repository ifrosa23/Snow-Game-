// Sonidos de lo que vive en la montaña: el diésel de la pisanieves, las palas del helicóptero, el perro, los rebecos y los pingüinos. Se suma al motor de sound.js.
import { clamp, smooth } from '../core/util.js';

const R = Math.random;

export const VOCES = {
  /** Capas continuas; se crean con las demás al arrancar el audio. */
  _vida(layer) {
    const c = this.c, os = (type, f, a, dst) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.value = a; o.connect(g).connect(dst); o.start(); return [o, g]; };
    layer('diesel', this.brown, 'lowpass', 240, 0.8); layer('palas', this.brown, 'lowpass', 260, 0.9); layer('turbina', this.white, 'bandpass', 2300, 9);
    this.vi = { die: [os('sawtooth', 41, 0, this.L.diesel.f), os('square', 20.5, 0, this.L.diesel.f)], pal: os('sawtooth', 19.6, 0, this.L.palas.g.gain) };
  },
  /** Volumen y lado de cada máquina según dónde está. */
  _vidaMezcla(G, live) {
    const m = live ? G.maq?.cerca() : null, h = live && G.heli?.est ? G.heli : null, C = G.camera, t = this.c.currentTime, e = C.matrixWorld.elements, lado = (p) => { const x = p.x - C.position.x, z = p.z - C.position.z; return ((x * e[0] + z * e[2]) / (Math.hypot(x, z) || 1)) * 0.7; };
    const a = m ? (0.45 / (1 + Math.pow(m.d / 28, 1.5))) * (1 - smooth(150, 230, m.d)) : 0, g = m ? clamp(m.v / 5) : 0; this._set('diesel', a, 150 + 240 * a + g * 90, m ? lado(m) : null, 0.12); for (const [i, [o, k]] of this.vi.die.entries()) { o.frequency.setTargetAtTime((33 + g * 14) / (i + 1), t, 0.25); k.gain.setTargetAtTime(a > 0.002 ? 0.20 - i * 0.07 : 0, t, 0.1); }
    const b = h ? (0.7 / (1 + Math.pow(h.d / 75, 1.35))) * (1 - smooth(1100, 1700, h.d)) : 0; this._set('palas', b, 120 + 900 / (1 + h?.d / 60 || 1), h ? lado(h.p) : null, 0.12); this.vi.pal[1].gain.setTargetAtTime(b * 0.8, t, 0.1); this._set('turbina', h ? 0.10 * (1 - smooth(20, 260, h.d)) : 0, 2300, h ? lado(h.p) : null, 0.12);
  },
  /** Ladrido hondo de perro grande, n veces. */
  ladrido(k, n = 1) { if (k < 0.04 || !this._gate('guau', 0.5)) return; let t = this.t; for (let i = 0; i < n; i++) { const f = 1 + (R() - 0.5) * 0.14, v = k * k; this._o(t, 0.17, 'triangle', 215 * f, 108 * f, 0.62 * v, { a: 0.012, rev: 0.22 }); this._o(t, 0.12, 'sawtooth', 400 * f, 205 * f, 0.10 * v, { a: 0.010 }); this._n(t, 0.14, 'bandpass', 1050 * f, 420, 0.42 * v, { q: 1.3, a: 0.010, rev: 0.25 }); t += 0.27 + R() * 0.08; } },
  /** Silbido de alarma del rebeco. */
  silbido(k) { if (k < 0.04 || !this._gate('silba', 1.5)) return; const t = this.t; for (const d of [0, 0.42]) { this._o(t + d, 0.24, 'sine', 2350, 3150, 0.10 * k, { a: 0.03, rev: 0.7 }); this._n(t + d, 0.24, 'bandpass', 2500, 3200, 0.10 * k, { q: 7, a: 0.03, rev: 0.6 }); } },
  graznido(k) { if (k < 0.04 || !this._gate('grazna', 0.6)) return; const t = this.t; for (let i = 0; i < 9; i++) this._o(t + i * 0.055, 0.05, 'sawtooth', 560 - i * 14, 470 - i * 12, 0.055 * k * (1 - i * 0.06), { rev: 0.25 }); },
  claxon(k) { if (k < 0.04 || !this._gate('claxon', 2)) return; const t = this.t; for (const [d, l] of [[0, 0.16], [0.24, 0.42]]) for (const f of [311, 392]) this._o(t + d, l, 'square', f, f, 0.075 * k, { a: 0.012, rev: 0.4 }); },
  uy() { if (!this._gate('uy', 0.4)) return; const t = this.t; this._o(t, 0.26, 'triangle', 330, 520, 0.16, { a: 0.03, rev: 0.3 }); this._o(t + 0.2, 0.3, 'triangle', 500, 250, 0.14, { a: 0.03, rev: 0.3 }); this._n(t, 0.35, 'bandpass', 900, 2400, 0.14, { q: 1.1, a: 0.08 }); },
};
