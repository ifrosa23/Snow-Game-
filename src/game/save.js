// Progreso guardado en el navegador: estrellas, experiencia, récords, sitios descubiertos y ajustes.
const KEY = 'alud.v1', APP = globalThis.AludApp; // en la app de Android, el móvil guarda además su propia copia
const FRESH = () => ({ v: 1, xp: 0, stars: {}, best: {}, places: ['loma'], bells: [], outfit: 'valle', cara: 0, toca: 0, tut: {}, spot: 'loma', marcas: [], rumbo: '', done: 0, plays: 0, time: 0, km: 0, falls: 0, top: 0, cfg: { q: 'auto', music: 0.6, sfx: 0.9, invert: false, shake: 1, lente: true, calma: true, vib: true, assist: true, hud: true, ghost: true, full: true, units: 0, cam: 0 } });

/** Aprovecha lo que se entienda de una partida guardada; lo que falte, sobre o esté roto vuelve a su valor de fábrica. */
export function sane(o) {
  const F = FRESH(), is = (v) => v && typeof v === 'object' && !Array.isArray(v), num = (v, d, hi = 1e9) => (typeof v === 'number' && v >= 0 && v <= hi ? v : d), ids = (v, d) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))] : d);
  if (!is(o)) return F; const d = { ...F }, c = is(o.cfg) ? o.cfg : {};
  for (const k in F) if (typeof F[k] === 'number') d[k] = num(o[k], F[k], k === 'xp' ? 5e6 : 1e9); else if (typeof F[k] === 'string' && typeof o[k] === 'string') d[k] = o[k];
  d.v = 1; d.places = ids(o.places, F.places); d.bells = ids(o.bells, F.bells); d.tut = is(o.tut) ? o.tut : {};
  d.marcas = (Array.isArray(o.marcas) ? o.marcas : []).filter((m, i, L) => is(m) && [0, 1, 2, 3, 4].includes(m.k) && Math.abs(m.x) < 4000 && Math.abs(m.z) < 4000 && L.findIndex((n) => n?.k === m.k) === i).map(({ k, x, z }) => ({ k, x, z }));
  for (const k in is(o.stars) ? o.stars : {}) if (Array.isArray(o.stars[k])) d.stars[k] = [0, 1, 2].map((i) => !!o.stars[k][i]);
  for (const k in is(o.best) ? o.best : {}) if (Number.isFinite(o.best[k])) d.best[k] = o.best[k];
  d.cfg = Object.fromEntries(Object.entries(F.cfg).map(([k, v]) => [k, k === 'cam' ? ([0, 1, 2].includes(c[k]) ? c[k] : v) : typeof v === 'boolean' ? (k in c ? !!c[k] : v) : typeof v === 'number' ? num(+(c[k] ?? NaN), v, 1.5) : ['auto', 'baja', 'media', 'alta', 'ultra'].includes(c[k]) ? c[k] : v]));
  return d;
}

export class Save {
  constructor() {
    this.d = FRESH(); this.ok = true; this.t = 0;
    try { const s = APP?.lee() || localStorage.getItem(KEY); if (s) this.d = sane(JSON.parse(s)); } catch { this.ok = false; }
  }
  flush() { const s = JSON.stringify(this.d); try { APP?.guarda(s); localStorage.setItem(KEY, s); this.ok = true; } catch { this.ok = !!APP; } }
  soon() { clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 600); }
  wipe() { try { for (const k of Object.keys(localStorage)) if (k.startsWith('alud.f.')) localStorage.removeItem(k); } catch { /* sin almacenamiento */ } const c = this.d.cfg; this.d = FRESH(); this.d.cfg = c; this.flush(); }

  /** La partida en una línea de texto, para seguirla en otro aparato. Los ajustes no viajan: cada uno tiene los suyos. */
  codigo() { const { cfg, ...d } = this.d; void cfg; return 'ALUD-' + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(d)))); }
  /** Lee uno de esos códigos; null si no lo es. */
  static descifra(t) { try { return sane(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(/ALUD-([\w+/]+=*)/.exec(String(t).replace(/\s+/g, ''))[1]), (c) => c.charCodeAt(0))))); } catch { return null; } }
  pon(d) { d.cfg = this.d.cfg; this.d = d; this.flush(); }

  get stars() { let n = 0; for (const k in this.d.stars) n += this.d.stars[k].filter(Boolean).length; return n; }
  get level() { return Save.levelOf(this.d.xp).n; }
  /** Nivel, avance dentro del nivel y experiencia que falta. Cada nivel pide un poco más. */
  static levelOf(xp) { let n = 1, need = 400, x = xp; while (x >= need) { x -= need; n++; need = Math.round(400 + (n - 1) * 170); } return { n, k: x / need, left: need - x, need }; }
  addXp(v) { const a = this.level; this.d.xp += Math.round(v); this.soon(); return this.level > a ? this.level : 0; }
  setStars(id, arr) { const o = this.d.stars[id] || [false, false, false]; let n = 0; const r = arr.map((v, i) => { if (v && !o[i]) n++; return !!(v || o[i]); }); this.d.stars[id] = r; this.soon(); return n; }
  record(id, val, lowBetter) { const b = this.d.best[id]; if (b === undefined || (lowBetter ? val < b : val > b)) { this.d.best[id] = val; this.soon(); return true; } return false; }
}
