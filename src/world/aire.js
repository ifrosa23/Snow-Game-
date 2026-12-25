// Lo que cruza el cielo: parapentes que giran en las térmicas. De noche y con mal tiempo no salen.
import { Forma, T1, T2, tono } from '../motor/forma.js';
import { Matrix4, Vector3 } from '../motor/mates.js';
import { rng, TAU, clamp } from '../core/util.js';
import { THERMALS } from '../game/world.js';
import { tinte } from './props.js';

const COL = [0xe8392e, 0xffb52e, 0x2d7de0, 0x2fae62, 0xf4f4f0, 0xb040a8], f = new Vector3(), h = new Vector3(), r = new Vector3(), u = new Vector3(), r2 = new Vector3(), u2 = new Vector3(), Y = new Vector3(0, 1, 0), m = new Matrix4();
/** Vela en arco con su piloto; morro hacia +z, origen en el arnés. */
export function formas(K) {
  const F = new Forma(), n = 12, H = 6.6, Rr = 6.2, p = (i, k) => { const t = (i / n) * 2 - 1, a = t * 0.98, cu = 2.5 * Math.sqrt(1 - t * t * 0.86), g = k === 1 ? 0.32 : 0; return [Math.sin(a) * (Rr + g), H + (Math.cos(a) - 1) * Rr + Math.cos(a) * g, cu * [0.44, 0.12, -0.56][k]]; };
  for (let i = 0; i < n; i++) { const c = i % 4 === 1 || i % 4 === 2 ? T2 : T1; F.cara([p(i, 0), p(i + 1, 0), p(i + 1, 1), p(i, 1)], c).cara([p(i, 1), p(i + 1, 1), p(i + 1, 2), p(i, 2)], c).cara([p(i, 2), p(i + 1, 2), p(i + 1, 0), p(i, 0)], tono(c, 0.72)); }
  for (const t of [-0.9, -0.45, 0.45, 0.9]) for (const z of [0.7, -0.6]) { const a = t * 0.98, A = [Math.sin(a) * Rr, H + (Math.cos(a) - 1) * Rr, z]; F.lamina([[A[0] - 0.012, A[1], A[2]], [A[0] + 0.012, A[1], A[2]], [Math.sign(t) * 0.22, 0.55, 0]], 0x39424e); }
  F.caja(0.36, 0.62, 0.28, 0, 0.30, -0.02, T2, { rx: -0.5, ax: 0.85 }).bola(0.15, 0, 0.74, 0.05, T1, 6, 4).caja(0.32, 0.18, 0.82, 0, 0.02, 0.34, 0x2c333d, { rx: -0.12 }).caja(0.42, 0.6, 0.22, 0, 0.12, -0.24, 0x39424e, { rx: -0.5 }); K.mete('vela', F, null, { sombra: false });
}
export class Parapentes {
  constructor(hf, props) {
    const q = rng(909); this.K = props.cosas; this.L = []; for (const t of THERMALS) for (let i = 0; i < 2 + (q() < 0.4 ? 1 : 0); i++) { let y = -1e9; for (let k = 0; k < 16; k++) for (const d of [0, 70, 150]) y = Math.max(y, hf.base(t.x + Math.cos(k * 0.393) * d, t.z + Math.sin(k * 0.393) * d)); const a = (q() * 6) | 0; this.L.push({ x: t.x + (q() - 0.5) * 60, y: y + 55 + i * 60 + q() * 40, z: t.z + (q() - 0.5) * 60, R: 58 + q() * 45, a: q() * TAU, v: (q() < 0.5 ? 1 : -1) * (9 + q() * 2), c1: tinte(COL[a]), c2: tinte(COL[(a + 1 + ((q() * 5) | 0)) % 6]) }); } this.on = true;
  }
  update(L) { this.on = L.night < 0.25 && (L.w.wind || 0) < 0.6 && (L.w.snow || 0) < 0.25; }
  _orb(o, t, w) { const a = o.a + (t * o.v) / o.R; return w.set(o.x + Math.cos(a) * o.R * (1 + 0.25 * Math.sin(a * 0.43 + o.a)), o.y + 22 * Math.sin(t * 0.021 + o.a * 5), o.z + Math.sin(a) * o.R); }
  copias(c, suelo, t) {
    if (!this.on) return; for (const o of this.L) {
      if (Math.hypot(o.x - c.x, o.z - c.z) > 4200 || !suelo.ve(o.x - o.R * 1.3, o.y - 30, o.z - o.R * 1.3, o.x + o.R * 1.3, o.y + 40, o.z + o.R * 1.3)) continue; const p = this._orb(o, t, r2).clone(); this._orb(o, t + 0.2, f).sub(p).normalize(); this._orb(o, t + 1.2, h).sub(this._orb(o, t + 1, u)).normalize(); const bk = clamp((f.z * h.x - f.x * h.z) * 3.2, -0.55, 0.55) + 0.04 * Math.sin(t * 0.8 + o.a * 9);
      r.crossVectors(Y, f).normalize(); u.crossVectors(f, r); r2.copy(r).multiplyScalar(Math.cos(bk)).addScaledVector(u, Math.sin(bk)); u2.crossVectors(f, r2); this.K.copia('vela', m.makeBasis(r2, u2, f).setPosition(p), o.c1, o.c2, 0, 1, 0);
    }
  }
}
