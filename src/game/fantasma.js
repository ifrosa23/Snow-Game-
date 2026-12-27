// Fantasma: tu mejor bajada en cada prueba se guarda en el navegador y vuelve a correr a tu lado como una silueta de luz.
import { Rider } from './physics.js';
import { guarda, pon, N } from './repeticion.js';
import { OUTFITS } from '../rider/outfits.js';
import { clamp, lerp, smooth } from '../core/util.js';

export const FAN = 'alud.f.';
const TIPOS = new Set(['race', 'speed', 'alud', 'smash', 'climb', 'prox']), PASO = 0.2, PG = N, TI = N + 1, M = N + 2, TOPE = 1.9e6; // canales: estado, avance y hora; TOPE = letras que pueden ocupar todos juntos

/** Cada canal en 16 bits entre su mínimo y su máximo; los que no cambian ocupan un solo número. */
export function empaca(F) {
  const n = F.length, C = [], on = [], r = (v) => +v.toPrecision(7);
  for (let c = 0; c < M; c++) { let a = Infinity, b = -Infinity; for (const f of F) { a = Math.min(a, f[c]); b = Math.max(b, f[c]); } if (b - a < 1e-4) C.push([r(a)]); else { C.push([r(a), r(b)]); on.push(c); } }
  const D = new Uint16Array(n * on.length), B = new Uint8Array(D.buffer); on.forEach((c, k) => { const [a, b] = C[c]; for (let i = 0; i < n; i++) D[k * n + i] = Math.round(clamp((F[i][c] - a) / (b - a)) * 65535); });
  let s = ''; for (let i = 0; i < B.length; i += 8192) s += String.fromCharCode(...B.subarray(i, i + 8192)); return { n, C, d: btoa(s) };
}
export function desempaca({ n, C, d }) {
  const s = atob(d), B = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) B[i] = s.charCodeAt(i); const D = new Uint16Array(B.buffer), F = Array.from({ length: n }, () => new Float32Array(M));
  let k = 0; C.forEach(([a, b], c) => { const fijo = b === undefined, ent = c > N - 5 && c < N; for (let i = 0; i < n; i++) { const v = fijo ? a : a + (D[k + i] / 65535) * (b - a); F[i][c] = ent ? Math.round(v) : v; } if (!fijo) k += n; }); return F;
}

export class Fantasma {
  constructor(G) { this.G = G; this.id = null; this.o = null; this.slot = null; this.dif = null; this.prog = 0; this.F = []; this.cp = []; }

  /** En la salida: si hay una bajada guardada, su silueta espera al lado. */
  begin(R) {
    const { G } = this, e = R.ev; this.F = []; this.cp = []; this.acc = PASO; this.dif = null; this.i = 0; if (this.id !== e.id) { this.id = e.id; this.o = TIPOS.has(e.type) ? this._lee(e.id) : null; }
    if (!this.o || !G.save.d.cfg.ghost) { this.fuera(); return; } if (this.slot) return;
    const r = new Rider(G.world); r.static = true; this.slot = G.riders.add(r, OUTFITS[this.o.w] || OUTFITS.valle); if (!this.slot) return; this.slot.ghost = 0; this.slot.hide = true;
    const t = G.save.d.tut; if (!t.fantasma) { t.fantasma = 1; G.save.soon(); G.ui.tip('La silueta azul es tu mejor bajada. ¡Ve a por ella!', 7); }
  }
  fuera() { if (this.slot) this.G.riders.remove(this.slot); this.slot = null; this.dif = null; }

  update(R, dt) {
    const r = R.r; if (R.state === 'go' && TIPOS.has(R.ev.type) && (this.acc += dt) >= PASO) { this.acc = Math.min(this.acc - PASO, PASO / 2); this._graba(R); } if (this.dif !== null && (this.difT -= dt) < 0) this.dif = null;
    const s = this.slot; if (!s) return; const F = this.o.F, n = F.length - 1, T = R.hold ? 0 : R.time + R.endT; while (this.i < n - 1 && F[this.i + 1][TI] <= T) this.i++;
    const A = F[this.i], B = F[this.i + 1], D = Math.max(1e-3, B[TI] - A[TI]), salto = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) > (Math.hypot(A[3], A[4], A[5]) + Math.hypot(B[3], B[4], B[5])) * D + 3, k = salto ? 0 : clamp((T - A[TI]) / D); pon(s.r, A, 0, B, 0, k, D); this.prog = lerp(A[PG], B[PG], k);
    // Se apaga al solaparse contigo, en las caídas y al llegar.
    s.ghost = s.r.mode === 'crash' ? 0 : smooth(1.3, 4.5, s.r.p.distanceTo(r.p)) * (1 - smooth(0.5, 1.8, T - F[n][TI])); const h = s.ghost < 0.03; if (s.hide && !h) s.av.first = true; s.hide = h;
  }
  _graba(R) { const A = new Float32Array(M); guarda(R.r, A, 0); A[N - 5] = Math.min(A[N - 5], 9); for (let i = 0; i < N; i++) if (!Number.isFinite(A[i])) A[i] = 0; A[PG] = clamp(R.hud().prog || 0); A[TI] = R.time; this.F.push(A); }
  /** Al pasar una puerta: ventaja (−) o retraso (+) sobre la mejor bajada en ese mismo punto. */
  puerta(R) { const t = (this.cp[R.gi] = R.time + R.pen), b = this.slot && this.o.g[R.gi]; if (b) { this.dif = t - b; this.difT = 3.2; } }

  /** Nueva mejor marca: esta bajada es la que habrá que batir la próxima vez. */
  guarda(R) {
    if (!TIPOS.has(R.ev.type) || this.F.length < 10) return; const o = { v: 1, at: Date.now(), w: this.G.save.d.outfit, g: Array.from(this.cp, (v) => +(v || 0).toFixed(2)), ...empaca(this.F) };
    this.id = R.ev.id; this.o = { ...o, F: this.F }; this.F = []; this._hueco(o.d.length); try { localStorage.setItem(FAN + R.ev.id, JSON.stringify(o)); } catch { /* sin sitio: vale para esta sesión */ }
  }
  _lee(id) { try { const o = JSON.parse(localStorage.getItem(FAN + id)); if (o?.C?.length === M - 9) o.C.splice(N - 22, 0, [1], [0], [0], [0], [0]); if (o?.C?.length === M - 4) o.C.splice(N - 17, 0, [0], [0], [0], [0]); /* bajadas guardadas antes de apuntar la carga, el motor, la hondura, los baches y la pérdida */ if (o?.v !== 1 || !(o.n > 9) || o.C.length !== M) return null; o.F = desempaca(o); return o; } catch { return null; } }
  /** Los fantasmas no pueden quitarle el sitio a la partida guardada: sobran los más antiguos. */
  _hueco(mas) {
    try {
      const L = []; let n = mas; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(FAN) && k !== FAN + this.id) { const s = localStorage.getItem(k); n += s.length; L.push([+(/"at":(\d+)/.exec(s)?.[1] || 0), k, s.length]); } }
      L.sort((a, b) => a[0] - b[0]); while (n > TOPE && L.length) { const [, k, l] = L.shift(); localStorage.removeItem(k); n -= l; }
    } catch { /* sin almacenamiento */ }
  }
}
