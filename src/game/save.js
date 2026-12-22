// Progreso guardado en el navegador: estrellas, experiencia, récords, sitios descubiertos y ajustes.
const KEY = 'alud.v1';
const FRESH = () => ({ v: 1, xp: 0, stars: {}, best: {}, places: ['media'], bells: [], outfit: 'valle', tut: {}, spot: 'media', done: 0, plays: 0, time: 0, km: 0, falls: 0, top: 0, cfg: { q: 'auto', music: 0.6, sfx: 0.9, invert: false, shake: 1, vib: true, assist: true, hud: 1, units: 0 } });

export class Save {
  constructor() {
    this.d = FRESH(); this.ok = true;
    try { const s = localStorage.getItem(KEY); if (s) { const o = JSON.parse(s); if (o && o.v === 1) this.d = { ...FRESH(), ...o, cfg: { ...FRESH().cfg, ...o.cfg } }; } } catch { this.ok = false; }
    this.t = 0;
  }
  flush() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { this.ok = false; } }
  soon() { clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 600); }
  wipe() { const c = this.d.cfg; this.d = FRESH(); this.d.cfg = c; this.flush(); }

  get stars() { let n = 0; for (const k in this.d.stars) n += this.d.stars[k].filter(Boolean).length; return n; }
  get level() { return Save.levelOf(this.d.xp).n; }
  /** Nivel, avance dentro del nivel y experiencia que falta. Cada nivel pide un poco más. */
  static levelOf(xp) { let n = 1, need = 400, x = xp; while (x >= need) { x -= need; n++; need = Math.round(400 + (n - 1) * 170); } return { n, k: x / need, left: need - x, need }; }
  addXp(v) { const a = this.level; this.d.xp += Math.round(v); this.soon(); return this.level > a ? this.level : 0; }
  setStars(id, arr) { const o = this.d.stars[id] || [false, false, false]; let n = 0; const r = arr.map((v, i) => { if (v && !o[i]) n++; return !!(v || o[i]); }); this.d.stars[id] = r; this.soon(); return n; }
  record(id, val, lowBetter) { const b = this.d.best[id]; if (b === undefined || (lowBetter ? val < b : val > b)) { this.d.best[id] = val; this.soon(); return true; } return false; }
}
