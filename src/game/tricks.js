// Puntuación de trucos: nombra lo que haces, encadena combos y premia aterrizar limpio y variado.
import { clamp, TAU, PI } from '../core/util.js';

const NUM = ['', '', 'Doble ', 'Triple ', 'Cuádruple '];
export const PROX = 26; // metros a los que empieza a contar el vuelo rasante
export const QUAL = ['¡Tortazo!', 'Justito', 'Bien', '¡Clavado!'];

/** Nombre y valor de un salto a partir de lo girado. */
export function nameTrick(d, S) {
  const half = Math.round(Math.abs(d.spin) / PI), flips = Math.round(Math.abs(d.flip) / TAU), deg = half * 180, spinR = d.spin < 0, back = d.flip < 0;
  const g = {}; for (const [id, t] of d.grabs) if (t > 0.16) g[id] = (g[id] || 0) + t;
  const grabs = Object.entries(g).sort((a, b) => b[1] - a[1]).map(([id, t]) => [S.grabs[id - 1], t]);
  let name = '', pts = 0; const sw = d.sw0 && S.two ? 'Switch ' : '';
  if (flips && half) {
    const base = back ? (half >= 3 ? 'Rodeo ' : 'Cork ') : half >= 3 ? 'Misty ' : 'Bio ';
    name = `${NUM[Math.min(4, flips)]}${base}${deg}`; pts = 420 * Math.pow(flips, 1.55) + 75 * half + 42 * Math.pow(half, 1.75) + 150;
  } else if (flips) { name = `${NUM[Math.min(4, flips)]}${back ? 'Backflip' : 'Frontflip'}`; pts = 420 * Math.pow(flips, 1.55); } else if (half) { name = `${deg}`; pts = 75 * half + 42 * Math.pow(half, 1.75); }
  for (const [n, t] of grabs.slice(0, 2)) { name += `${name ? ' ' : ''}${n}`; pts += 110 + 170 * clamp(t, 0, 2.2); }
  if (grabs.length > 1) pts += 120;
  if (sw && (half || flips)) { name = sw + name; pts *= 1.12; }
  void spinR;
  return { name, pts, half, flips, grabs: grabs.map((x) => x[0]) };
}

export class Tricks {
  constructor() { this.on = true; this.show = null; this.reset(); }
  reset() { this.combo = []; this.mult = 1; this.pot = 0; this.t = 0; this.total = 0; this.best = 0; this.bestName = ''; this.seen = new Map(); this.prox = 0; this.proxT = 0; this.gr = null; this.count = 0; this.near = 0; this.run = 0; this.stats = { spins: 0, flips: 0, grabs: 0, rail: 0, prox: 0, big: 0, clean: 0 }; }

  /** Añade un truco a la cadena. */
  push(name, pts, kind = name, note = '') {
    const n = this.seen.get(kind) || 0; this.seen.set(kind, n + 1);
    const fresh = Math.max(0.35, 1 - n * 0.22); // repetir siempre lo mismo vale menos
    const v = Math.round((pts * fresh) / 5) * 5; if (v < 5) return 0;
    this.combo.push(name); this.pot += v; this.t = 2.6; this.count++;
    if (this.combo.length > 1) this.mult = Math.min(5, this.mult + (n === 0 ? 0.3 : 0.12));
    this.show?.('trick', { name, pts: v, mult: this.mult, pot: Math.round(this.pot * this.mult), note, n: this.combo.length, fresh });
    return v;
  }
  bank() {
    if (!this.pot) return 0;
    const v = Math.round((this.pot * this.mult) / 5) * 5; this.total += v; this.run += v;
    if (v > this.best) { this.best = v; this.bestName = this.combo.slice(0, 3).join(' + '); }
    this.show?.('bank', { pts: v, n: this.combo.length, total: this.total });
    this.combo = []; this.pot = 0; this.mult = 1; this.t = 0; return v;
  }
  lose() { if (this.pot) this.show?.('lost', { pts: Math.round(this.pot * this.mult) }); this.combo = []; this.pot = 0; this.mult = 1; this.t = 0; this.prox = 0; this.gr = null; }

  event(type, d, r) {
    if (!this.on) return;
    if (type === 'crash') { this.lose(); return; }
    if (type === 'grind') {
      if (d.on) this.gr = { k: d.k }; else if (this.gr) {
        this.gr = null; const n = d.k === 'tronco' ? 'Tronco' : d.k === 'cajon' ? 'Cajón' : 'Barandilla';
        if (d.len > 1.5) { this.stats.rail += d.len; this.push(`${d.board ? 'Boardslide' : '50-50'} ${n}`, 60 + d.len * 26 + (d.turns || 0) * 140, `rail${d.k}${d.board}${d.turns}`, `${d.len.toFixed(0)} m`); }
      }
    } else if (type === 'land') {
      if (d.fly) { if (d.q >= 2) this.push(d.q === 3 ? 'Aterrizaje de pluma' : 'Aterrizaje', d.q === 3 ? 400 : 200, 'aterriza'); return; }
      const t = nameTrick(d, r.S), q = d.q, qm = [0, 0.55, 1, 1.35][q];
      this.stats.spins += t.half; this.stats.flips += t.flips; this.stats.grabs += t.grabs.length; if (q === 3 && d.big) this.stats.clean++;
      const at = d.air > 0.9 ? Math.pow(d.air - 0.6, 1.25) * 95 : 0; if (d.air > this.stats.big) this.stats.big = d.air;
      if (d.rail) { if (t.name) this.push(`${t.name} al raíl`, t.pts + 80, 'r' + t.name); return; }
      if (t.name) this.push(t.name, (t.pts + at) * qm, t.name, q === 3 ? '¡Clavado!' : q === 1 ? 'Justito' : ''); else if (d.air > 1.25) this.push(d.air > 2.6 ? 'Saltazo' : 'Buen aire', at * qm, 'aire', `${d.air.toFixed(1)} s`);
      if (q === 1 && this.combo.length) this.mult = Math.max(1, this.mult - 0.3);
    }
  }

  update(dt, r, I) {
    if (!this.on) return;
    const hold = r.mode === 'air' || r.mode === 'grind' || this.prox > 0;
    if (this.combo.length && !hold) { this.t -= dt; if (this.t <= 0) this.bank(); }
    // Vuelo rasante: cuanto más cerca y más rápido, más puntos por segundo.
    if (r.mode === 'fly' && r.sport !== 'para' && r.flyT > 1) {
      const k = clamp(1 - r.prox / PROX), sp = clamp((r.speed - 16) / 30, 0, 1.4);
      if (k > 0.02 && sp > 0) { this.prox += Math.pow(k, 1.4) * sp * 760 * dt; this.proxT = 0.9; this.stats.prox += dt; } else { this.proxT -= dt; if (this.proxT <= 0 && this.prox > 0) this._endProx(); }
    } else if (this.prox > 0) this._endProx();
    // Rozar un árbol a toda velocidad
    this.near -= dt;
    if (r.mode === 'ground' && r.speed > 15 && this.near < 0) {
      const p = r.p, h = r.W.hit(p.x, p.y + 0.5, p.z, 1.45, this._h ||= {}); if (h && (h.kind === 'árbol' || h.kind === 'poste')) { this.near = 1.4; this.push('Por los pelos', 60 + r.speed * 3.5, 'pelos'); }
    }
    void I;
  }
  _endProx() { const v = this.prox; this.prox = 0; if (v > 40) this.push(v > 1400 ? 'Vuelo rasante brutal' : 'Vuelo rasante', v, `rasante${this.count}`); }
}
