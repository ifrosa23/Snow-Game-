// Sonido procedural: todo se sintetiza al vuelo, sin archivos.
import { clamp, lerp, smooth, damp } from '../core/util.js';
import { Music } from './music.js';
import { VOCES } from './vida.js';

const R = Math.random;

export class Sound {
  constructor() {
    this.c = null; this.vm = 0.6; this.vs = 0.9; this.on = true; this.sceneId = 'title'; this.track = 'portada'; this.L = {}; this.rum = 0; this.gr = null; this.vario = 0; this.clap = 0; this.lastHour = -1; this.k = {};
    const first = () => { this.unlock(); removeEventListener('pointerdown', first); removeEventListener('keydown', first); }; addEventListener('pointerdown', first); addEventListener('keydown', first);
  }
  unlock() {
    if (this.c) { if (this.c.state === 'suspended' && !this.hid) this.c.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; try { this._build(new AC({ latencyHint: 'interactive' })); } catch { this.c = null; }
  }
  suspend(h) { this.hid = h; if (!this.c) return; (h ? this.c.suspend() : this.c.resume()).catch(() => {}); }
  _build(c) {
    this.c = c; const sr = c.sampleRate, N = (sec, f) => { const b = c.createBuffer(1, Math.floor(sr * sec), sr), d = b.getChannelData(0); f(d); return b; };
    this.white = N(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; });
    this.pink = N(5, (d) => { let a = 0, b = 0, e = 0; for (let i = 0; i < d.length; i++) { const w = R() * 2 - 1; a = 0.99765 * a + w * 0.099; b = 0.963 * b + w * 0.2965; e = 0.57 * e + w * 1.0526; d[i] = (a + b + e + w * 0.1848) * 0.16; } this._loop(d); });
    this.brown = N(5, (d) => { let a = 0; for (let i = 0; i < d.length; i++) { a = (a + (R() * 2 - 1) * 0.028) / 1.012; d[i] = a * 3.2; } this._loop(d); });
    this.out = c.createGain(); this.out.gain.value = 0.9; const cp = c.createDynamicsCompressor(); cp.threshold.value = -12; cp.ratio.value = 5; cp.attack.value = 0.004; cp.release.value = 0.18; this.out.connect(cp).connect(c.destination);
    this.sfx = c.createGain(); this.mus = c.createGain(); this.sfx.gain.value = this.vs; this.mus.gain.value = this.vm; this.sfx.connect(this.out); this.mus.connect(this.out);
    // Eco de valle: cola larga y oscura con dos rebotes.
    const ir = c.createBuffer(2, Math.floor(sr * 2.6), sr); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, e = Math.exp(-t * 2.6) + (t > 0.34 ? 0.5 * Math.exp(-(t - 0.34) * 7) : 0) + (t > 0.71 ? 0.32 * Math.exp(-(t - 0.71) * 7) : 0); l += ((R() * 2 - 1) - l) * lerp(0.55, 0.12, clamp(t / 1.6)); d[i] = l * e * 0.5; } } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.6; this.rev.connect(rg).connect(this.out);
    // Capas continuas: fuente → filtro → paneo → ganancia
    const layer = (n, buf, type, f, q = 0.7) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; const p = c.createStereoPanner ? c.createStereoPanner() : null; s.connect(fl); if (p) fl.connect(p).connect(g); else fl.connect(g); g.connect(this.sfx); s.start(0, R() * 2); this.L[n] = { s, f: fl, g, p, v: 0 }; };
    layer('wind', this.pink, 'bandpass', 500, 0.5); layer('wind2', this.pink, 'highpass', 2600, 0.4); layer('air', this.brown, 'lowpass', 260, 0.4); layer('glide', this.white, 'bandpass', 2400, 0.6); layer('carve', this.white, 'bandpass', 900, 1.3); layer('ice', this.white, 'bandpass', 3400, 3.2); layer('pow', this.pink, 'lowpass', 700, 0.4); layer('rail', this.white, 'bandpass', 2300, 9); layer('rail2', this.white, 'bandpass', 3900, 14); layer('rum', this.brown, 'lowpass', 120, 0.7); layer('roar', this.pink, 'bandpass', 420, 0.5); layer('jet', this.white, 'lowpass', 900, 0.6); layer('jet2', this.brown, 'lowpass', 220, 0.8); layer('flap', this.pink, 'bandpass', 340, 0.8); layer('crowd', this.pink, 'bandpass', 950, 0.8); layer('crowd2', this.pink, 'bandpass', 2100, 1.6); layer('wheel', this.brown, 'bandpass', 150, 0.9); this._vida(layer);
    // Motor de la moto: dos dientes de sierra que laten a la frecuencia de explosión
    const e = (this.eng = { a: c.createOscillator(), b: c.createOscillator(), f: c.createBiquadFilter(), g: c.createGain(), sh: c.createWaveShaper() }); e.a.type = 'sawtooth'; e.b.type = 'square'; e.b.detune.value = 9; const cur = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cur[i] = Math.tanh(x * 3); } e.sh.curve = cur; e.f.type = 'lowpass'; e.f.Q.value = 1.4; e.g.gain.value = 0; e.a.connect(e.sh); e.b.connect(e.sh); e.sh.connect(e.f).connect(e.g).connect(this.sfx); e.a.start(); e.b.start(); this.rpm = 0;
    const m = (this.fl = c.createOscillator()); m.type = 'triangle'; m.frequency.value = 13; const mg = (this.flg = c.createGain()); mg.gain.value = 0; m.connect(mg).connect(this.L.flap.g.gain); m.start();
    this.M = new Music(this); this.M.set(this.track); this.tm = setInterval(() => { if (this.c.state === 'running') this.M.tick(); }, 70); this.volume(this.vm, this.vs);
  }
  /** Funde el final con el principio para que el bucle no haga clic. */
  _loop(d) { const n = 4000, L = d.length; for (let i = 0; i < n; i++) { const k = i / n; d[L - n + i] = d[L - n + i] * (1 - k) + d[i] * k; } d.copyWithin(0, n >> 8, n >> 8); }
  volume(m, s) { this.vm = m; this.vs = s; if (!this.c) return; const t = this.c.currentTime; this.mus.gain.setTargetAtTime(this.on ? m * m * 1.25 : 0, t, 0.08); this.sfx.gain.setTargetAtTime(s * s * 1.2, t, 0.05); }
  toggleMusic() { this.on = !this.on; this.volume(this.vm, this.vs); return this.on; }
  music(id) { this.track = id; this.M?.set(id); }
  scene(s) { this.sceneId = s; if (s === 'title') this.music('portada'); else if (s === 'free' && this.track === 'portada') this.music('libre'); }

  // ----- Golpes sueltos
  _n(t, dur, type, f0, f1, v, { q = 0.8, a = 0.003, buf = null, rev = 0, pan = 0 } = {}) { const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf || this.white; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur); let o = s.connect(f); if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; o = o.connect(p); } o.connect(g).connect(this.sfx); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rev); } s.start(t, R()); s.stop(t + a + dur + 0.03); }
  _o(t, dur, type, f0, f1, v, { a = 0.004, rev = 0, bus = this.sfx } = {}) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur); o.connect(g).connect(bus); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rev); } o.start(t); o.stop(t + a + dur + 0.03); }
  get t() { return this.c.currentTime + 0.004; }
  /** Evita que el mismo golpe se repita en ráfaga. */
  _gate(k, d) { const n = this.c ? this.c.currentTime : 0; if (!this.c || this.c.state !== 'running' || n - (this.k[k] ?? -9) < d) return false; this.k[k] = n; return true; }

  tick(k = 0.6) { if (!this._gate('tick', 0.03)) return; this._o(this.t, 0.035, 'triangle', 1900, 1500, 0.12 * k); }
  beep(hi) { if (!this._gate('beep', 0.1)) return; const t = this.t; this._o(t, hi ? 0.5 : 0.16, 'square', hi ? 1046 : 523, hi ? 1046 : 523, 0.12, { rev: 0.2 }); this._o(t, hi ? 0.5 : 0.16, 'sine', hi ? 1046 : 523, hi ? 1046 : 523, 0.2, { rev: 0.2 }); }
  whoosh(k = 1) { if (!this._gate('whoosh', 0.1)) return; this._n(this.t, 0.5, 'bandpass', 350, 2600, 0.34 * k, { q: 1.1, a: 0.12, buf: this.pink }); }
  land(q, k, sf) { if (!this._gate('land', 0.06)) return; const t = this.t, p = sf?.pow ?? 0, v = 0.25 + k * 0.75; this._o(t, 0.16 + k * 0.12, 'sine', 120, 42, 0.75 * v * (1 - p * 0.4)); this._n(t, 0.12 + p * 0.3 + k * 0.1, 'lowpass', 2600, 380, 0.55 * v, { buf: this.pink }); if (sf?.ice > 0.4) this._n(t, 0.09, 'highpass', 3000, 5200, 0.22 * v); if (q === 3 && k > 0.12) this._chord([76, 83], 0.11, 0.05); }
  leave(p) { if (!this._gate('leave', 0.08)) return; this._n(this.t, 0.16, 'highpass', 900, 3800, 0.12 + 0.14 * clamp(p), { a: 0.02 }); }
  grab() { if (!this._gate('grab', 0.1)) return; this._n(this.t, 0.07, 'bandpass', 1300, 700, 0.3, { q: 1.6 }); }
  thud(k) { k = clamp(k); if (k < 0.03 || !this._gate('thud', 0.05)) return; const t = this.t; this._o(t, 0.14, 'sine', 150, 50, 0.7 * k); this._n(t, 0.1, 'lowpass', 1400, 300, 0.5 * k); }
  /** Palo de puerta que se dobla: chasquido de plástico y el paño que restalla. */
  palo(k = 1, pan = 0) { if (k < 0.03 || !this._gate('palo', 0.05)) return; const t = this.t; this._n(t, 0.03, 'bandpass', 2900, 1600, 0.6 * k, { q: 1.3, a: 0.001, pan }); this._o(t, 0.06, 'triangle', 460, 250, 0.2 * k, { a: 0.001 }); this._n(t + 0.028, 0.11, 'bandpass', 1300, 520, 0.22 * k, { q: 0.7, pan }); }
  crash(k) { if (!this._gate('crash', 0.2)) return; const t = this.t; this._o(t, 0.3, 'sine', 135, 34, 0.9); this._n(t, 0.55, 'lowpass', 3200, 240, 0.75, { buf: this.pink, rev: 0.2 }); for (let i = 0; i < 4; i++) { const d = 0.09 + i * 0.12 + R() * 0.07; this._n(t + d, 0.13, 'lowpass', 1600, 300, (0.4 - i * 0.07) * (0.5 + k), { buf: this.pink }); this._o(t + d, 0.09, 'triangle', 330 + R() * 240, 130, 0.13); } }
  /** Inspiración o espiración: con las gafas puestas se oye dentro del casco. */
  respira(fuera, k, casco, sp) { const v = (casco ? 0.055 + 0.17 * k : Math.max(0, k - 0.35) * 0.11 + 0.014 * (1 - smooth(1, 6, sp))) * (1 - 0.45 * smooth(14, 38, sp)); if (v < 0.004 || !this._gate('respira', 0.25)) return; if (fuera) this._n(this.t, 0.66 - 0.22 * k, 'bandpass', 1250 + 500 * k, 480, v, { q: 0.9, a: 0.17 }); else this._n(this.t, 0.32, 'bandpass', 900, 2300 + 500 * k, v * 0.6, { q: 1.3, a: 0.30 }); }
  /** Algo que queda atrás rozando. */
  pasa(k, pan) { if (k < 0.04 || !this._gate('pasa', 0.06)) return; this._n(this.t, 0.15, 'bandpass', 620 + 1000 * k, 230, 0.08 + 0.36 * k, { q: 0.7, a: 0.05, pan }); }
  /** Tablas que castañetean sobre nieve dura. */
  traca(k) { if (k < 0.03 || !this._gate('traca', 0.035 + R() * 0.03)) return; this._n(this.t, 0.028, 'bandpass', 1500 + R() * 1300, 1100, 0.20 * k, { q: 1.6, pan: R() - 0.5 }); this._o(this.t, 0.03, 'sine', 170 + R() * 60, 90, 0.16 * k); }
  /** La pinza del remonte, al pasar por las poleas de un poste. */
  polea(k) { if (!this._gate('polea', 0.04)) return; const t = this.t; this._o(t, 0.08, 'sine', 118, 58, 0.34 * k); this._n(t, 0.045, 'bandpass', 900 + R() * 500, 420, 0.20 * k, { q: 1.4 }); this._o(t, 0.06, 'triangle', 400 + R() * 60, 372, 0.045 * k, { rev: 0.25 }); }
  scrape(k) { if (!this._gate('scrape', 0.07)) return; this._n(this.t, 0.14, 'bandpass', 1500, 700, 0.35 * clamp(k + 0.3), { q: 1.8 }); }
  grind(on, k) { this.gr = on ? k : null; if (on && this._gate('grind', 0.08)) { const t = this.t; if (k === 'tronco') this._o(t, 0.12, 'triangle', 210, 120, 0.4); else for (const f of [1240, 1873, 2790]) this._o(t, 0.28, 'sine', f, f * 0.99, 0.08, { rev: 0.2 }); } }
  gate(ring) { if (!this._gate('gate', 0.05)) return; const t = this.t; if (ring) { for (const [i, f] of [[0, 660], [1, 990], [2, 1320]]) this._o(t + i * 0.045, 0.24, 'sine', f, f, 0.13, { rev: 0.35 }); } else { this._o(t, 0.09, 'triangle', 880, 880, 0.2); this._o(t + 0.06, 0.14, 'triangle', 1318, 1318, 0.2, { rev: 0.2 }); } }
  miss() { if (!this._gate('miss', 0.2)) return; const t = this.t; this._o(t, 0.16, 'square', 233, 220, 0.12); this._o(t + 0.13, 0.26, 'square', 175, 160, 0.12); }
  pop(n) { if (!this._gate('pop', 0.03)) return; const t = this.t, f = 330 * Math.pow(1.0595, Math.min(18, n)); this._n(t, 0.2, 'lowpass', 2400, 300, 0.6, { buf: this.pink }); this._o(t, 0.1, 'sine', f * 1.5, f * 0.6, 0.3); this._o(t + 0.03, 0.18, 'triangle', f * 2, f * 2, 0.13, { rev: 0.2 }); }
  _chord(notes, d, v, gap = 0.05, type = 'triangle') { const t = this.t; notes.forEach((n, i) => { const f = 440 * Math.pow(2, (n - 69) / 12); this._o(t + i * gap, d, type, f, f, v, { rev: 0.45 }); }); }
  trick(n) { if (!this._gate('trick', 0.04)) return; const s = [62, 65, 69, 72, 74, 77, 81, 84, 86], i = Math.min(n - 1, 6); this._chord([s[i] + 12, s[i + 1] + 12], 0.2, 0.15, 0.055); }
  bank(p) { if (!this._gate('bank', 0.1)) return; const k = clamp(p / 6000, 0.25, 1); this._chord([74, 77, 81, 86], 0.32, 0.11 + 0.08 * k, 0.045); this._n(this.t, 0.5, 'highpass', 5000, 9000, 0.05 * k, { a: 0.05 }); }
  sting(id) {
    if (!this._gate('st' + id, 0.25)) return; const S = { sitio: [[69, 74, 76, 81], 0.5, 0.12, 0.07], nivel: [[62, 69, 74, 77, 81, 86], 0.7, 0.14, 0.08], meta: [[62, 65, 69, 74, 77, 81, 86], 0.8, 0.15, 0.09], fallo: [[69, 65, 62, 57], 0.5, 0.13, 0.15], estrella: [[86, 90, 93], 0.55, 0.13, 0.28] }[id]; if (S) this._chord(...S); if (id === 'meta' || id === 'nivel') this._n(this.t + 0.5, 1.6, 'highpass', 5600, 7600, 0.1, { a: 0.02, rev: 0.4 });
  }
  /** Cencerro: parciales inarmónicos con golpe de badajo. */
  bell(k = 1, far = 0, f = 540 + R() * 60) { if (!this.c || this.c.state !== 'running') return; const t = this.t; for (const [m, v, d] of [[1, 0.2, 0.7], [1.48, 0.16, 0.5], [2.09, 0.12, 0.4], [2.77, 0.09, 0.25], [4.1, 0.05, 0.14]]) this._o(t, d, 'square', f * m, f * m * 0.995, v * k * (1 - far * 0.7) * 0.4, { a: 0.001, rev: 0.25 + far }); }
  /** Reclamo de las chovas: silbido con un trémolo corto que cae. */
  chova(k) { if (!this._gate('chova', 0.4)) return; const n = 1 + ((R() * 3) | 0), f = 2900 + R() * 700; let t = this.t; for (let i = 0; i < n; i++) { const v = 0.05 * k * k * (0.6 + R() * 0.4); for (let j = 0; j < 3; j++) this._o(t + j * 0.032, 0.022, 'triangle', f * 1.08, f * 1.16, v * 0.8, { rev: 0.6 }); this._o(t + 0.096, 0.13, 'sine', f * 1.12, f * 0.74, v * 1.5, { a: 0.012, rev: 0.8 }); t += 0.26 + R() * 0.16; } }
  church() { const t = this.t; for (const [m, v, d] of [[0.5, 0.2, 4], [1, 0.22, 3.4], [1.19, 0.12, 2.5], [1.5, 0.08, 2], [2, 0.1, 1.7], [2.66, 0.05, 1]]) this._o(t, d, 'sine', 392 * m, 392 * m, v * 0.4, { a: 0.002, rev: 0.8 }); }
  boom(k) { if (!this.c) return; const t = this.t; this._o(t, 1.7, 'sine', 74, 24, 0.95 * k); this._n(t, 2.8, 'lowpass', 900, 70, 0.9 * k, { buf: this.brown, a: 0.02, rev: 0.8 }); for (let i = 0; i < 5; i++) this._n(t + R() * 0.5, 0.12, 'bandpass', 700 + R() * 900, 300, 0.5 * k, { q: 2, rev: 0.6 }); }
  shout() { if (!this._gate('shout', 0.5)) return; const c = this.c, t = this.t, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(), f2 = c.createBiquadFilter(), b = 215 + R() * 90; o.type = 'sawtooth'; o.frequency.setValueAtTime(b, t); o.frequency.linearRampToValueAtTime(b * 1.75, t + 0.16); o.frequency.linearRampToValueAtTime(b * 1.35, t + 0.75); f.type = f2.type = 'bandpass'; f.Q.value = 6; f2.Q.value = 8; f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(760, t + 0.18); f2.frequency.setValueAtTime(900, t); f2.frequency.linearRampToValueAtTime(1250, t + 0.18); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.7, t + 0.05); g.gain.linearRampToValueAtTime(0.45, t + 0.6); g.gain.linearRampToValueAtTime(0.0001, t + 0.85); o.connect(f).connect(g); o.connect(f2).connect(g); g.connect(this.sfx); const r = c.createGain(); r.gain.value = 0.9; g.connect(r).connect(this.rev); o.start(t); o.stop(t + 0.9); }
  cheer(k = 1) { this.ch = k; }
  rumble(k) { this.rum = k; }
  sport(id) { if (!this._gate('sport', 0.1)) return; this.whoosh(0.7); const t = this.t; this._o(t, 0.07, 'square', 260, 190, 0.1); this._o(t + 0.09, 0.09, 'square', 390, 300, 0.1); if (id === 'para' || id === 'speed') { this._n(t + 0.25, 0.35, 'lowpass', 1800, 220, 0.9, { buf: this.pink, a: 0.02 }); this._o(t + 0.27, 0.2, 'sine', 105, 48, 0.5); } if (id === 'moto') this.rpm = 1; }
  boost(on) { if (on && this._gate('boost', 0.2)) { this._n(this.t, 0.7, 'bandpass', 500, 3200, 0.45, { q: 0.9, a: 0.05, buf: this.pink }); this._o(this.t, 0.4, 'sawtooth', 90, 240, 0.12); } }
  rew(on) { if (on) { if (this._gate('rew', 0.1)) this._o(this.t, 0.5, 'sawtooth', 900, 160, 0.1); } else if (this.c) this._o(this.t, 0.2, 'triangle', 300, 900, 0.16); }

  // ----- Mezcla continua
  _set(n, v, f = 0, pan = null, k = 0.05) { const L = this.L[n], t = this.c.currentTime; if (Math.abs(L.v - v) > 0.001 || v > 0) { L.g.gain.setTargetAtTime(v, t, k); L.v = v; } if (f) L.f.frequency.setTargetAtTime(clamp(f, 30, 16000), t, k); if (pan !== null && L.p) L.p.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.08); }
  update(dt, G) {
    if (!this.c || this.c.state !== 'running') return; const S = G.state, live = S === 'free' || S === 'event' || (S === 'replay' && G.rep.play), r = G.player.r, sp = live ? r.speed : 0, m = r.mode, sf = r.sf || {}, g = live && m === 'ground', fly = live && m === 'fly', L = G.light.w, slow = G.time < 0.7 || (G.rep.on && G.rep.vel * G.rep.slow < 0.7) ? 0.45 : 1, quiet = S === 'pause' || S === 'wardrobe' || S === 'photo' ? 0.35 : 1, ice = sf.ice || 0, pow = sf.pow || 0, rock = sf.rock || 0, lean = Math.abs(r.lean || 0), sk = Math.abs(r.skid || 0), snowS = r.S.kind === 'snow' || r.sport === 'speed';
    // Viento: el del cuerpo y el de la montaña
    const base = (0.035 + (L.wind || 0) * 0.02 + L.snow * 0.1) * quiet, w = smooth(4, 48, sp), pan = clamp((r.lean || r.roll || 0) * 0.35, -0.5, 0.5); const casco = live && G.player.slot?.fp ? 1 : 0, bajo = live && G.silla?.on && G.silla.l.dentro ? 0.3 : 1, /* en la cabina, el viento se queda fuera */ raf = 1 + 0.16 * Math.sin(G.t * 1.7 + Math.sin(G.t * 0.63) * 2) * w; /* dentro del casco el viento retumba en vez de silbar */ this._set('wind', (base + w * (0.62 + 0.12 * casco) * (fly ? 1.15 : m === 'air' ? 1.05 : 0.8)) * raf * slow * bajo, (330 + sp * 26 + 90 * Math.sin(G.t * 0.7)) * slow * (1 - 0.42 * casco), pan); this._set('wind2', w * w * 0.17 * slow * (1 - 0.6 * casco), 2400 + sp * 60, pan); this._set('air', (0.12 + w * 0.7) * bajo * quiet * (S === 'map' ? 1.6 : 1), 160 + sp * 6);
    // Nieve
    const gs = g && snowS ? smooth(0.6, 22, sp) * clamp(0.5 + 0.5 * (r.load ?? 1), 0.5, 1.6) : 0; /* en los valles, donde más se pesa, la nieve suena más */ this._set('glide', gs * (0.14 + 0.13 * (1 - pow)) * (1 - ice * 0.5) * (r.S.engine ? 0.4 : 1) * slow, (1500 + sp * 75) * slow, pan * 0.5); this._set('carve', gs * (smooth(0.2, 0.75, lean) * 0.42 + sk * 0.72) * (1 - ice * 0.45) * slow, 520 + sp * 26 + sk * 260 + lean * 350, clamp(-(r.lean || 0) * 0.8, -0.7, 0.7)); this._set('ice', gs * (ice * 0.3 + rock * 0.4) * (0.3 + lean + sk) * slow, 2700 + sp * 60); this._set('pow', gs * pow * 0.95 * slow, 380 + sp * 22); this._set('wheel', g && r.S.wheels ? smooth(0.5, 16, sp) * 0.7 : 0, 110 + sp * 7);
    // Barandillas
    const gr = live && m === 'grind' ? this.gr || 'tubo' : null, wood = gr === 'tronco'; this._set('rail', gr ? (wood ? 0.5 : 0.75) : 0, wood ? 620 + sp * 10 : 1900 + sp * 45); this._set('rail2', gr && !wood ? 0.7 : 0, 3400 + sp * 60);
    // Motores
    const mo = live && r.sport === 'moto' && m !== 'crash', th = mo ? Math.max(0, r.in.fwd) : 0; this.rpm = damp(this.rpm, mo ? 0.18 + clamp(sp / 34) * 0.55 + th * (m === 'air' ? 0.5 : 0.24) + (r.pat || 0) * 0.2 : 0, mo ? 5 : 3, dt); const ef = 38 + this.rpm * 122, tn = this.c.currentTime; this.eng.a.frequency.setTargetAtTime(ef * slow, tn, 0.03); this.eng.b.frequency.setTargetAtTime(ef * 0.5 * slow, tn, 0.03); this.eng.f.frequency.setTargetAtTime(380 + this.rpm * 1700 + th * 700, tn, 0.04); this.eng.g.gain.setTargetAtTime(mo ? 0.09 + th * 0.07 : 0, tn, 0.06);
    const jt = fly && r.sport === 'rocket' ? (r.boosting ? 1 : 0.24) : 0; this._set('jet', jt * 0.5 * slow, 700 + jt * 2300); this._set('jet2', jt * 1.3 * slow, 130 + jt * 190);
    const fp = fly ? (r.S.canopy ? 0.14 : 0.3) * smooth(8, 45, sp) : live && m !== 'crash' ? 0.075 * smooth(10, 34, sp) : 0; /* y la chaqueta, que aletea al correr */ this._set('flap', fp * slow, 260 + sp * 7); this.flg.gain.setTargetAtTime(fp * 0.7, tn, 0.05); this.fl.frequency.setTargetAtTime(7 + sp * 0.34, tn, 0.05);
    // Alud
    const ru = live || S === 'results' ? this.rum : 0; this._set('rum', ru * 1.9 + (r.speed > 26 && g ? (r.speed - 26) * 0.012 : 0), 70 + ru * 120); this._set('roar', ru * ru * 0.85, 260 + ru * 420);
    // Público
    let cr = 0, cx = 0; if (G.amb.crowd.length && live) { let d = 1e9; for (const b of G.amb.crowd) { const q = Math.hypot(b.r.p.x - r.p.x, b.r.p.z - r.p.z); if (q < d) { d = q; cx = b.r.p.x; } } cr = clamp(1 - d / 170); } void cx; this.ch = Math.max(0, (this.ch || 0) - dt * 0.28); const cw = Math.max(cr * cr * 0.55, this.ch * 0.8); this._set('crowd', cw * (0.5 + 0.12 * Math.sin(G.t * 7)), 820 + 190 * Math.sin(G.t * 1.9), null, 0.12); this._set('crowd2', cw * 0.4, 1900 + 260 * Math.sin(G.t * 2.7), null, 0.12);
    this.clap -= dt; if (cw > 0.06 && this.clap < 0) { this.clap = 0.03 + R() * 0.11 / cw; if (R() < 0.16) this.bell(cw * 0.7, 0.2, 480 + R() * 240); else this._n(this.t, 0.035, 'bandpass', 1100 + R() * 900, 900, 0.18 * cw, { q: 1.4, pan: R() * 1.6 - 0.8 }); }
    // Variómetro: pita al subir, gruñe si te caes
    if (fly && r.S.canopy === 1) { this.vario -= dt; if (this.vario < 0) { const vz = r.v.y; if (vz > 0.25) { this._o(this.t, 0.07 + 0.05 / (1 + vz), 'sine', 620 + vz * 95, 620 + vz * 95, 0.07); this.vario = clamp(0.5 - vz * 0.05, 0.12, 0.5); } else if (vz < -4.5) { this._o(this.t, 0.25, 'sine', 260, 230, 0.05); this.vario = 0.45; } else this.vario = 0.2; } }
    this._vidaMezcla(G, live);
    // Chovas que revolotean cerca
    this.av = (this.av ?? 3) - dt; if (this.av < 0) { this.av = 1.8 + R() * 6; const d = live && G.aves && (L.wind || 0) < 0.6 && !G.light.night ? G.aves.near(r.p) : 1e9; if (d < 190) this.chova(1 - d / 190); }
    // Campana del pueblo a las horas en punto
    const h = Math.floor(G.light.hour); if (h !== this.lastHour) { const p = G.spots?.pueblo; if (this.lastHour >= 0 && p && live && Math.hypot(p.x - r.p.x, p.z - r.p.z) < 1100) this.church(); this.lastHour = h; }
    // Música: intensidad según lo que pasa
    let I = 0.2; if (S === 'title') I = 0.3; else if (S === 'map') I = 0.24; else if (S === 'pause' || S === 'wardrobe' || S === 'photo') I = 0.16; else if (S === 'results') I = 0.34; else if (G.run) I = G.run.hold ? 0.38 : 0.62 + 0.2 * smooth(10, 30, sp) + 0.14 * clamp(G.tricks.mult / 3 - 0.33) + ru * 0.2; else I = 0.14 + 0.5 * smooth(3, 24, sp) + 0.14 * clamp(G.tricks.mult - 1) + (r.boosting ? 0.1 : 0);
    const big = live && m === 'air' ? smooth(0.45, 1.1, r.airT) * smooth(0.7, 1.5, r.airT + (r.pred?.T || 0)) : 0; this.M.mix(dt, clamp(I), Math.max(big, G.rewOn ? 0.8 : 0, slow < 1 ? 0.5 : 0), S === 'pause' ? 0.45 : 0.9);
  }
}
Object.assign(Sound.prototype, VOCES);
