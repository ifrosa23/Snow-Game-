// Carteles: todos los rótulos del juego en una sola textura, y las placas que los llevan en una sola orden de dibujo.
import { M, textura, programa, usa, malla, tira, bufer, pinta, LUZ, SUELO } from './gl.js';

const W = 1024, H = 2048, FUENTE = 'italic 800 {h}px "Barlow Condensed", sans-serif';
export class Letras {
  constructor() { textura('uLetras', W, H, 'RGBA8', 'RGBA', 'UNSIGNED_BYTE', null, { mips: true, borde: 'CLAMP_TO_EDGE', ani: 8 }); this.x = this.y = this.h = 0; this.c = document.createElement('canvas'); this.sucio = false; this.hay = new Map(); }
  /** Reserva un hueco de w × h y lo pinta con fn(contexto, w, h). Devuelve [u0, v0, u1, v1], de arriba izquierda a abajo derecha. */
  dibuja(w, h, fn) {
    if (this.x + w > W) { this.x = 0; this.y += this.h + 2; this.h = 0; } if (this.y + h > H) { this.y = 0; this.x = 0; } const { c } = this; c.width = w; c.height = h; const g = c.getContext('2d'); fn(g, w, h); const { gl } = M; gl.activeTexture(gl.TEXTURE0 + 8); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, this.x, this.y, gl.RGBA, gl.UNSIGNED_BYTE, c);
    const e = 1.5, r = [(this.x + e) / W, (this.y + e) / H, (this.x + w - e) / W, (this.y + h - e) / H]; this.x += w + 2; this.h = Math.max(this.h, h); this.sucio = true; return r;
  }
  /** Un rótulo de una línea. */
  pon(t, { w = 512, h = 64, bg = '#d8232a', fg = '#fff', k = 0.78, raya = null } = {}) {
    const id = [t, w, h, bg, fg, k, raya].join('|'); if (this.hay.has(id)) return this.hay.get(id);
    const r = this.dibuja(w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); if (raya) { g.fillStyle = raya; g.fillRect(0, 0, w, h * 0.07); g.fillRect(0, h * 0.93, w, h * 0.07); } g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let p = h * k; do g.font = FUENTE.replace('{h}', p); while (g.measureText(t).width > w * 0.92 && --p > 8); g.fillText(t, w / 2, h * 0.54); }); this.hay.set(id, r); return r;
  }
  marca() { return [this.x, this.y, this.h]; }
  vuelve(m) { [this.x, this.y, this.h] = m; for (const [k, r] of this.hay) if (r[1] * H > m[1] + (m[2] || 0) || (r[1] * H >= m[1] && r[0] * W >= m[0])) this.hay.delete(k); }
  sube() { if (!this.sucio) return; this.sucio = false; const { gl } = M; gl.activeTexture(gl.TEXTURE0 + 8); gl.generateMipmap(gl.TEXTURE_2D); }
}
const VS = LUZ + SUELO + 'layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; out highp vec2 vU; out highp vec3 vP; flat out mediump vec4 vL; void main(){ vP = aP; vU = aU; vL = vec4(tinta(vec3(1.0), dia(aN) * solar(aP) * uSol.w, aN.y), 1.0); vL.rgb = mix(vL.rgb, vec3(0.95), uLuz.w * 0.35); gl_Position = uVP * vec4(aP, 1.0); }';
const FS = LUZ + 'uniform sampler2D uLetras; in highp vec2 vU; in highp vec3 vP; flat in mediump vec4 vL; void main(){ sale = vec4(bruma(texture(uLetras, vU).rgb * vL.rgb, vP), 1.0); }';
/** Placas con rótulo. */
export class Rotulos {
  constructor() { this.D = []; this.I = []; this.v = null; }
  /** Polígono plano: puntos [x, y, z] y, de cada uno, su sitio (0..1) dentro de la región r. */
  poli(P, uv, r, n) { const o = this.D.length / 8; P.forEach((p, i) => this.D.push(p[0], p[1], p[2], n[0], n[1], n[2], r[0] + (r[2] - r[0]) * uv[i][0], r[1] + (r[3] - r[1]) * uv[i][1])); for (let i = 1; i + 1 < P.length; i++) this.I.push(o, o + i, o + i + 1); return this; }
  /** Placa de w × h centrada en (x, y, z) que mira hacia ry. Con forma: polígono [[x, y]…] en metros. */
  placa(x, y, z, ry, w, h, r, { forma = null, sep = 0 } = {}) { const S = Math.sin(ry), C = Math.cos(ry), Q = forma || [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]; return this.poli(Q.map(([a, b]) => [x + a * C + S * sep, y + b, z - a * S + C * sep]), Q.map(([a, b]) => [a / w + 0.5, 0.5 - b / h]), r, [S, 0, C]); }
  cierra() { if (this.v) tira(this.v); this.v = null; this.n = this.I.length; if (this.n) { const b = bufer(new Float32Array(this.D)); this.v = malla([[0, b, 3, 'FLOAT', false, 32, 0], [1, b, 3, 'FLOAT', false, 32, 12], [2, b, 2, 'FLOAT', false, 32, 24]], new Uint16Array(this.I)); } this.P = programa('rotulo', VS, FS); return this; }
  pinta() { if (!this.v) return; usa(this.P); M.gl.bindVertexArray(this.v); pinta(this.n); }
  fuera() { if (this.v) tira(this.v); this.v = null; this.D = []; this.I = []; }
}
