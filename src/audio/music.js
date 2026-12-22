// Música generativa: acordes, bajo, batería, arpegio y melodía que entran y salen según lo que esté pasando.
import { rng, clamp } from '../core/util.js';

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
// Acordes como notas MIDI; la primera es el bajo.
const SETS = {
  portada: { bpm: 84, swing: 0.1, prog: [[38, 57, 60, 64, 65], [34, 58, 60, 62, 65], [41, 57, 60, 64, 67], [36, 55, 59, 62, 64]], scale: [62, 64, 65, 67, 69, 72, 74, 76] },
  libre: { bpm: 98, swing: 0.16, prog: [[38, 57, 60, 64, 65], [34, 58, 60, 62, 65], [41, 57, 60, 64, 67], [36, 55, 58, 62, 64], [31, 58, 62, 65, 69], [34, 57, 62, 65, 69], [33, 55, 60, 64, 67], [36, 55, 60, 62, 67]], scale: [62, 64, 65, 67, 69, 72, 74, 76, 77] },
  carrera: { bpm: 172, swing: 0, prog: [[38, 57, 62, 65, 69], [38, 57, 60, 65, 69], [34, 58, 62, 65, 70], [36, 55, 60, 64, 67], [31, 58, 62, 67, 70], [31, 57, 62, 67, 70], [33, 57, 61, 64, 69], [33, 55, 61, 64, 67]], scale: [62, 64, 65, 69, 70, 74, 76, 77, 81] },
};
// Patrones de 16 pasos: bombo, caja y platos
const BEATS = {
  libre: { k: [1, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0.9, 0, 0, 0, 0, 0], s: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.25], h: [0.6, 0, 0.35, 0.2, 0.6, 0, 0.35, 0, 0.6, 0.15, 0.35, 0, 0.6, 0, 0.45, 0.2] },
  carrera: { k: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0], s: [0, 0, 0, 0, 1, 0, 0, 0.35, 0, 0.35, 0, 0, 1, 0, 0, 0.3], h: [0.7, 0, 0.5, 0, 0.7, 0, 0.5, 0.3, 0.7, 0, 0.5, 0, 0.7, 0.3, 0.5, 0.3] },
};

export class Music {
  constructor(A) { this.A = A; const c = (this.c = A.c); this.out = c.createGain(); this.out.gain.value = 0; this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.lp.Q.value = 0.8; this.hp = c.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 20; this.out.connect(this.lp).connect(this.hp).connect(A.mus);
    // Eco sincronizado para arpegio y melodía
    this.del = c.createDelay(1.5); this.fb = c.createGain(); this.fb.gain.value = 0.36; this.dl = c.createBiquadFilter(); this.dl.type = 'lowpass'; this.dl.frequency.value = 2600; this.del.connect(this.dl).connect(this.fb).connect(this.del); this.dl.connect(this.out); this.send = c.createGain(); this.send.gain.value = 0.34; this.send.connect(this.del);
    this.bus = {}; for (const [k, v] of [['pad', 0.5], ['bass', 0.62], ['drum', 0.85], ['arp', 0.26], ['lead', 0.3]]) { const g = c.createGain(); g.gain.value = v; g.connect(this.out); this.bus[k] = g; } this.bus.arp.connect(this.send); this.bus.lead.connect(this.send); this.rv = c.createGain(); this.rv.gain.value = 0.3; this.rv.connect(A.rev); this.bus.pad.connect(this.rv); this.bus.lead.connect(this.rv);
    this.id = 'portada'; this.next = 0; this.step = 0; this.bar = 0; this.int = 0; this.want = 0; this.r = rng(Date.now() & 0xffff); this.mot = null; this.air = 0; this.lay = { bass: 0, drum: 0, hat: 0, arp: 0, lead: 0 };
  }
  set(id) { if (!SETS[id] || id === this.id) return; this.id = id; this.pend = true; }
  /** Programa por adelantado lo que suena en los próximos instantes. */
  tick() {
    const c = this.c, S = SETS[this.id], t = c.currentTime; if (this.next < t) { this.next = t + 0.06; } if (this.pend) { this.pend = false; this.step = 0; this.bar = 0; this.mot = null; this.next = Math.max(this.next, t + 0.05); }
    this.del.delayTime.value = (60 / S.bpm) * 0.75; let g = 0; while (this.next < t + 0.28 && g++ < 24) { this._step(this.next); const d = 60 / S.bpm / 4, sw = this.step & 1 ? 1 - S.swing : 1 + S.swing; this.next += d * sw; if (++this.step === 16) { this.step = 0; this.bar++; } }
  }
  _step(t) {
    const S = SETS[this.id], fast = this.id === 'carrera', i = this.step, per = fast ? 2 : 1, ch = S.prog[Math.floor(this.bar / per) % S.prog.length], dur = (60 / S.bpm) * 4 * per, L = this.lay, I = this.int, r = this.r;
    if (i === 0) { const f = (x, a, b) => clamp((x - a) / (b - a)); L.bass = f(I, 0.12, 0.3); L.drum = f(I, 0.26, 0.42); L.hat = f(I, 0.36, 0.55); L.arp = f(I, 0.46, 0.66); L.lead = f(I, 0.3, 0.6); if (this.bar % 8 === 0) this.mot = this._motif(S); }
    if (i === 0 && this.bar % per === 0) this._pad(t, ch, dur, fast);
    if (this.id !== 'portada') {
      const B = BEATS[this.id], fill = this.bar % 8 === 7 && i > 11; if (L.drum > 0.02) { if (B.k[i]) this._kick(t, B.k[i] * L.drum); if (B.s[i] || (fill && r() < 0.7)) this._snare(t, (B.s[i] || 0.5) * L.drum, fast); } if (L.hat > 0.02 && B.h[i]) this._hat(t, B.h[i] * L.hat * (0.75 + r() * 0.5), i % 8 === 6 && r() < 0.3); if (i === 0 && this.bar % 8 === 0 && L.drum > 0.3) this._crash(t, 0.4 * L.drum);
      if (L.bass > 0.02) { const pat = fast ? [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0] : [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0]; if (pat[i]) this._bass(t, ch[0] + (i === 6 || i === 13 ? 12 : 0), (60 / S.bpm) * (fast ? 0.62 : 0.8), 0.9 * L.bass, fast); }
    }
    if (L.arp > 0.02 && this.id !== 'portada' && (fast ? i % 2 === 0 : (i * 3) % 8 < 3)) { const n = ch[1 + ((i * (fast ? 1 : 5) + this.bar) % 4)] + (i % 8 > 4 ? 24 : 12); this._pluck(t, n, 0.5 * L.arp * (0.6 + 0.4 * r()), fast); }
    const M = this.mot; if (M && (L.lead > 0.05 || this.id === 'portada') && this.bar % 4 < 3) { const n = M[(this.bar % 2) * 16 + i]; if (n) this._lead(t, n, (60 / S.bpm) * (fast ? 1.4 : 1), 0.5 * Math.max(L.lead, this.id === 'portada' ? 0.55 : 0)); }
  }
  /** Motivo de dos compases: pocos saltos, notas largas y silencios. */
  _motif(S) { const r = this.r, m = new Array(32).fill(0); let k = (r() * S.scale.length) | 0; for (let i = 0; i < 32; i += r() < 0.5 ? 4 : r() < 0.5 ? 3 : 6) { if (r() < 0.26) continue; k = clamp(k + ((r() * 5) | 0) - 2, 0, S.scale.length - 1); m[i] = S.scale[k] + 12; } return m; }

  _env(g, t, a, p, d, e = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, p), t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, e), t + a + d); }
  _pad(t, ch, d, fast) {
    const c = this.c, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.Q.value = 0.6; f.frequency.setValueAtTime(fast ? 620 : 420, t); f.frequency.linearRampToValueAtTime((fast ? 1500 : 950) + this.int * 1300, t + d * 0.55); f.frequency.linearRampToValueAtTime(fast ? 700 : 480, t + d); f.connect(g).connect(this.bus.pad); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.15, t + d * 0.22); g.gain.setValueAtTime(0.15, t + d * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + d * 1.12);
    for (const n of ch.slice(1)) for (const dt of [-7, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = dt; o.connect(f); o.start(t); o.stop(t + d * 1.14); } const s = c.createOscillator(); s.type = 'sine'; s.frequency.value = hz(ch[0] + 12); const sg = c.createGain(); sg.gain.value = 0.5; s.connect(sg).connect(g); s.start(t); s.stop(t + d * 1.14);
  }
  _bass(t, n, d, v, fast) { const c = this.c, o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = fast ? 'sawtooth' : 'triangle'; o2.type = 'sine'; o.frequency.value = hz(n); o2.frequency.value = hz(n); if (fast) o.detune.value = 8; f.type = 'lowpass'; f.Q.value = fast ? 4 : 1; f.frequency.setValueAtTime(fast ? 1300 : 700, t); f.frequency.exponentialRampToValueAtTime(fast ? 190 : 160, t + d); this._env(g, t, 0.006, 0.42 * v, d); o.connect(f); o2.connect(f); f.connect(g).connect(this.bus.bass); o.start(t); o2.start(t); o.stop(t + d + 0.05); o2.stop(t + d + 0.05); }
  _kick(t, v) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(165, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.09); g.gain.setValueAtTime(0.95 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g).connect(this.bus.drum); o.start(t); o.stop(t + 0.32); }
  _noise(t, d, type, fr, q, v, bus = 'drum', a = 0.001) { const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.A.white; f.type = type; f.frequency.value = fr; f.Q.value = q; this._env(g, t, a, v, d); s.connect(f).connect(g).connect(this.bus[bus]); s.start(t, Math.random()); s.stop(t + d + a + 0.03); }
  _snare(t, v, fast) { this._noise(t, fast ? 0.13 : 0.2, 'bandpass', fast ? 2600 : 1800, 0.7, 0.62 * v); const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(165, t + 0.08); g.gain.setValueAtTime(0.36 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.connect(g).connect(this.bus.drum); o.start(t); o.stop(t + 0.14); }
  _hat(t, v, open) { this._noise(t, open ? 0.24 : 0.045, 'highpass', 7800, 0.6, 0.2 * v); }
  _crash(t, v) { this._noise(t, 1.5, 'highpass', 5200, 0.4, 0.3 * v, 'drum', 0.004); }
  _pluck(t, n, v, fast) { const c = this.c, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = fast ? 'square' : 'triangle'; o.frequency.value = hz(n); f.type = 'lowpass'; f.frequency.setValueAtTime(fast ? 3600 : 2600, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.2); this._env(g, t, 0.003, 0.5 * v, 0.24); o.connect(f).connect(g).connect(this.bus.arp); o.start(t); o.stop(t + 0.3); }
  _lead(t, n, d, v) { const c = this.c, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = hz(n); o2.frequency.value = hz(n); o2.detune.value = 5; l.frequency.value = 5; lg.gain.value = 4; l.connect(lg); lg.connect(o.detune); lg.connect(o2.detune); this._env(g, t, 0.03, 0.4 * v, d * 1.5); o.connect(g); o2.connect(g); g.connect(this.bus.lead); for (const x of [o, o2, l]) { x.start(t); x.stop(t + d * 1.6 + 0.05); } }

  /** Intensidad y filtro: en los saltos grandes la música se hunde y al caer vuelve de golpe. */
  mix(dt, want, air, vol) { this.int += (want - this.int) * (1 - Math.exp(-(want > this.int ? 0.9 : 0.35) * dt)); this.air += (air - this.air) * (1 - Math.exp(-(air > this.air ? 5 : 16) * dt)); const t = this.c.currentTime; this.lp.frequency.setTargetAtTime(18000 * Math.pow(0.022, this.air), t, 0.03); this.hp.frequency.setTargetAtTime(20 + this.air * 110, t, 0.05); this.out.gain.setTargetAtTime(vol, t, 0.25); }
}
