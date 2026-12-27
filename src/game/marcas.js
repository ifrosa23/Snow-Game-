// Marcas que pone quien juega: se clavan tocando la montaña en el mapa y luego se ven en la nieve como un haz de color, en la brújula y en pantalla.
import { Vector3 } from '../motor/mates.js';
import { M, programa, usa, malla, bufer, mezcla, puntos } from '../motor/gl.js';

export const MAX = 5, COLOR = ['#ffcc00', '#ff5a36', '#25a8ff', '#c05cff', '#2fc46b'], ES = /^marca:([0-4])$/;
const RGB = COLOR.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)), a = new Vector3(), d = new Vector3();
const VS = /* glsl */ `
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; out mediump vec3 vC; out highp vec2 vQ; out mediump float vK;
void main(){
  vec2 q = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0, gl_VertexID > 1 ? 1.0 : 0.0); float d = distance(a0.xz, uCam.xz), r = max(0.55, uCam.w * d * (2.6 + a0.w * 1.6)), h = max(70.0, d * 0.20); vec2 s = normalize(vec2(uCam.z - a0.z, a0.x - uCam.x) + 1e-4);
  vQ = q; vC = a1.rgb; vK = (0.62 + 0.38 * a0.w) * smoothstep(6.0, 34.0, d); gl_Position = uVP * vec4(a0.x + s.x * q.x * r, a0.y - 2.0 + q.y * h, a0.z + s.y * q.x * r, 1.0);
}`, FS = 'in mediump vec3 vC; in highp vec2 vQ; in mediump float vK; void main(){ float x = abs(vQ.x), y = 1.0 - vQ.y, n = smoothstep(1.0, 0.25, x), c = smoothstep(0.42, 0.10, x), k = vK * y * sqrt(y); sale = vec4(mix(vC, vec3(1.0), c * 0.55) * n * k, n * k); }';

export class Marcas {
  constructor(G) { this.G = G; this.D = new Float32Array(MAX * 8); this.lejos = {}; this.t = 0; }
  get L() { return this.G.save.d.marcas; }
  una(id) { const k = ES.exec(id || ''); return k ? this.L.find((m) => m.k === +k[1]) || null : null; }
  id(m) { return 'marca:' + m.k; }
  nombre(m) { return `Marca ${m.k + 1}`; }
  /** Clava una y la deja como rumbo. Con todas puestas, la más vieja cambia de sitio. */
  pon(x, z) { const L = this.L; let k = 0; while (L.some((m) => m.k === k)) k++; if (k >= MAX) k = L.shift().k; const p = this.G.player.r.p, m = { k, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }; L.push(m); this.lejos[k] = Math.hypot(p.x - x, p.z - z) > 45; this.G.ui.target = this.id(m); this.G.save.soon(); return m; }
  quita(m) { const L = this.L, i = L.indexOf(m); if (i >= 0) L.splice(i, 1); if (this.G.ui.target === this.id(m)) this.G.ui.target = null; this.G.save.soon(); }
  sitio(m) { return { x: m.x, y: this.G.hf.base(m.x, m.z) + 5, z: m.z, label: this.nombre(m), col: COLOR[m.k] }; }
  /** Punto de la montaña que hay en (x, y) de la pantalla, de −1 a 1; null si es cielo o está fuera del valle. */
  toca(c, x, y, lejos = 12000) {
    const { hf } = this.G; d.set(x, y, 0.5).unproject(c).sub(c.position).normalize(); const o = c.position; let t0 = 0;
    for (let t = 2; t < lejos; ) { a.copy(o).addScaledVector(d, t); const h = a.y - hf.base(a.x, a.z); if (h <= 0) { let lo = t0, hi = t; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; a.copy(o).addScaledVector(d, m); if (a.y > hf.base(a.x, a.z)) lo = m; else hi = m; } return Math.max(Math.abs(a.x), Math.abs(a.z)) < 3850 ? { x: a.x, y: a.y, z: a.z, d: hi } : null; } if (d.y > 0 && a.y > 3400) return null; t0 = t; t += Math.max(2, h * 0.35); }
    return null;
  }
  /** Al llegar, la marca ha cumplido y se quita sola. */
  update(dt) {
    if ((this.t -= dt) > 0) return; this.t = 0.2; const G = this.G, r = G.player.r, p = r.p; if (G.run) return;
    for (const m of [...this.L]) { const s = Math.hypot(m.x - p.x, m.z - p.z); if (s > 45) this.lejos[m.k] = true; else if (s < 24 && this.lejos[m.k] && p.y - G.hf.base(m.x, m.z) < 60 && r.mode !== 'silla') { this.quita(m); G.ui.llega(this.nombre(m), COLOR[m.k]); G.audio.sting('sitio'); } }
  }
  velo() {
    const G = this.G, L = this.L; if (!L.length || G.run || G.state === 'title' || G.state === 'photo' || G.state === 'replay' || G.state === 'wardrobe') return; const { gl } = M, D = this.D, S = G.ui.target;
    if (!this.v) { this.b = bufer(D, 'DYNAMIC_DRAW'); this.v = malla([[0, this.b, 4, 'FLOAT', false, 32, 0, 1], [1, this.b, 4, 'FLOAT', false, 32, 16, 1]]); this.P = programa('marca', VS, FS); }
    L.forEach((m, i) => D.set([m.x, G.hf.base(m.x, m.z), m.z, S === this.id(m) ? 1 : 0, ...RGB[m.k], 0], i * 8)); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D);
    usa(this.P); gl.bindVertexArray(this.v); mezcla('velo'); gl.disable(gl.CULL_FACE); puntos(4, L.length, 'TRIANGLE_STRIP'); gl.enable(gl.CULL_FACE); mezcla('');
  }
}
