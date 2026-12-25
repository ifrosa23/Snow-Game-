// Objetos: los que se repiten y se mueven (esquís, sillas, balizas…) van por copias; los quietos del mundo, en un solo búfer cortado en cuadros.
import { M, programa, usa, malla, tira, bufer, pinta, mezcla, pegado, LUZ, SUELO } from './gl.js';
import { empaqueta } from './forma.js';

const COL = /* glsl */ `
vec3 pinte(vec4 c, vec3 t1, vec3 t2){ int k = int(c.a * 255.0 + 0.5); return k == 1 ? t1 * c.rgb : k == 2 ? t2 * c.rgb : c.rgb; }
// A la sombra la nieve azulea, pero lo pintado conserva su color.
vec3 tinte(vec3 a, float k, float ny){ float M = max(a.r, max(a.g, a.b)), m = min(a.r, min(a.g, a.b)), s = (M - m) / (M + 0.01); vec3 o = uSom.rgb; o = mix(o, vec3(dot(o, vec3(0.25, 0.45, 0.30)) * 1.16), smoothstep(0.03, 0.35, s) * 0.72); return a * mix(o * (0.88 + 0.12 * ny), uLuz.rgb, k); }
vec3 luce(vec4 c, vec3 a, vec3 n, vec3 p){ int k = int(c.a * 255.0 + 0.5); vec3 q = tinte(a, dia(n) * solar(p) * uSol.w, n.y); if (k == 11) q = a; else if (k == 10) q = mix(tinta(mix(vec3(0.20, 0.29, 0.40), a, 0.12), dia(n) * solar(p) * uSol.w, n.y) + uHor.rgb * 0.10, a, uLuz.w); return bruma(q, p); }
`;
const VS = (copia) => LUZ + SUELO + COL + /* glsl */ `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC;
${copia ? 'layout(location=3) in vec4 aM0; layout(location=4) in vec4 aM1; layout(location=5) in vec4 aM2; layout(location=6) in vec4 aT1; layout(location=7) in vec4 aT2;' : 'const vec4 aT1 = vec4(1.0), aT2 = vec4(1.0);'}
out mediump vec3 vC;
void main(){
  ${copia ? 'vec4 q = vec4(aP, 1.0); vec3 p = vec3(dot(aM0, q), dot(aM1, q), dot(aM2, q)), n = normalize(vec3(dot(aM0.xyz, aN), dot(aM1.xyz, aN), dot(aM2.xyz, aN)));' : 'vec3 p = aP, n = aN;'}
  #ifdef SOMBRA
  vec2 D = uSol.xz / uSol.y; float h = p.y - 1.0; vec3 s = p; for (int i = 0; i < 3; i++) { s.xz = p.xz - D * max(0.0, p.y - h); h = alto(s.xz); } s.xz = p.xz - D * clamp(p.y - h, 0.0, 40.0); float d = distance(s, uCam.xyz); s.y = (d < 80.0 ? liso(s.xz) : alto(s.xz)); float k = solar(s) * step(0.0, p.y - s.y + 1.2) * (1.0 - smoothstep(30.0, 45.0, p.y - s.y)); s.y += 0.045 + d * 0.0012;
  vC = mix(vec3(1.0), bruma(vec3(0.965, 0.975, 0.995) * uSom.rgb, s), smoothstep(0.3, 0.7, k) * uSol.w); gl_Position = uVP * vec4(s, 1.0);
  #else
  vC = luce(aC, pinte(aC, aT1.rgb, aT2.rgb), n, p); gl_Position = uVP * vec4(p, 1.0);
  #endif
}`;
const FS = 'in mediump vec3 vC; void main(){ sale = vec4(vC, 1.0); }', AT = (b) => [[0, b, 3, 'FLOAT', false, 20, 0], [1, b, 3, 'BYTE', true, 20, 12], [2, b, 4, 'UNSIGNED_BYTE', true, 20, 16]];

const PASO = 56;
/** Piezas por copias. `mete(id, forma…)` al preparar, `cierra()`, y en cada imagen `empieza()`, `copia(id, matriz, c1, c2)`… y `manda()`. */
export class Piezas {
  constructor(max = 2048) { this.max = max; this.L = []; this.id = new Map(); this.D = new ArrayBuffer(max * PASO); this.F = new Float32Array(this.D); this.U = new Uint32Array(this.D); this.n = 0; this.ok = false; }
  /** formas: de cerca y, si se da, de lejos. */
  mete(id, cerca, lejos = null, { sombra = true } = {}) { const e = { id, a: this.L.length, b: this.L.length, l: [[], []], sombra }; this.L.push(cerca); if (lejos) { e.b = this.L.length; this.L.push(lejos); } this.id.set(id, e); return this; }
  cierra() {
    const { gl } = M, e = empaqueta(this.L); this.T = e.T; this.tipo = e.i instanceof Uint32Array ? 'UNSIGNED_INT' : 'UNSIGNED_SHORT'; this.oc = e.i.BYTES_PER_ELEMENT; this.b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, this.max * PASO, gl.DYNAMIC_DRAW); const at = (d) => [3, 4, 5].map((l, i) => [l, this.b, 4, 'FLOAT', false, PASO, d + i * 16, 1]).concat([6, 7].map((l, i) => [l, this.b, 4, 'UNSIGNED_BYTE', true, PASO, d + 48 + i * 4, 1]));
    this.v = malla([...AT(bufer(e.v)), ...at(0)], e.i); this.P = programa('pieza', VS(1), FS); this.S = programa('sombra-pieza', VS(1), FS, { SOMBRA: 1 }); this.L = null; return this;
  }
  empieza() { for (const e of this.id.values()) e.l[0].length = e.l[1].length = 0; this.n = 0; }
  /** m: Matrix4 (por columnas); c1, c2: 0xAABBGGRR; lejos: forma sencilla; s: da sombra. */
  copia(id, m, c1 = -1, c2 = -1, lejos = 0, ve = 1, s = 1) {
    if (this.n >= this.max) return; const e = this.id.get(id), i = this.n++, o = i * 14, F = this.F, q = m.elements; F[o] = q[0]; F[o + 1] = q[4]; F[o + 2] = q[8]; F[o + 3] = q[12]; F[o + 4] = q[1]; F[o + 5] = q[5]; F[o + 6] = q[9]; F[o + 7] = q[13]; F[o + 8] = q[2]; F[o + 9] = q[6]; F[o + 10] = q[10]; F[o + 11] = q[14]; this.U[o + 12] = c1; this.U[o + 13] = c2; e.l[lejos ? 1 : 0].push(i, ve, s && e.sombra ? 1 : 0);
  }
  /** Ordena las copias por pieza y las manda de una vez. */
  manda() {
    this.W ||= new Float32Array(this.max * 14); const W = this.W, F = this.F; let k = 0; this.O = [];
    for (const e of this.id.values()) for (const j of [0, 1]) { const L = e.l[j]; if (!L.length) continue; const t = this.T[j ? e.b : e.a]; for (const [sel, sm] of [[1, 0], [2, 1]]) { const d = k; for (let i = 0; i < L.length; i += 3) if (L[i + sel]) { const o = L[i] * 14; for (let q = 0; q < 14; q++) W[k * 14 + q] = F[o + q]; k++; if (k >= this.max) break; } if (k > d) this.O.push([sm, t[0], t[1], d, k - d]); if (k >= this.max) break; } }
    if (k) { const { gl } = M; gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, this.max * PASO, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(W.buffer, 0, k * PASO)); }
  }
  _dibuja(sm) {
    const { gl } = M; let n = 0; for (const [s, d, m, i, c] of this.O) { if (s !== sm) continue; if (!n++) { usa(sm ? this.S : this.P); gl.bindVertexArray(this.v); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); } const o = i * PASO; for (let e = 0; e < 3; e++) gl.vertexAttribPointer(3 + e, 4, gl.FLOAT, false, PASO, o + e * 16); for (let e = 0; e < 2; e++) gl.vertexAttribPointer(6 + e, 4, gl.UNSIGNED_BYTE, true, PASO, o + 48 + e * 4); pinta(m, c, this.tipo, d * this.oc); }
  }
  pinta() { M.gl.disable(M.gl.CULL_FACE); this._dibuja(0); M.gl.enable(M.gl.CULL_FACE); }
  sombras() { mezcla('sombra'); pegado(2); M.gl.disable(M.gl.CULL_FACE); this._dibuja(1); M.gl.enable(M.gl.CULL_FACE); pegado(0); mezcla(''); }
}

/** Lo quieto. `mete(forma, { x, z, r, lejos, sombra })` y `cierra()`: cada trozo se dibuja si asoma y está a menos de `lejos` metros. */
export class Obra {
  constructor() { this.L = []; this.E = []; }
  mete(f, o = {}) { if (!f.n) return this; let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < f.P.length; i++) { const e = i % 3; if (f.P[i] < a[e]) a[e] = f.P[i]; if (f.P[i] > b[e]) b[e] = f.P[i]; } this.L.push(f); this.E.push({ a, b, lejos: o.lejos ?? 900, sombra: o.sombra ?? 0, on: true, ...o }); return this.E[this.E.length - 1]; }
  cierra() { if (!this.L.length) { this.vacia = true; return this; } const e = empaqueta(this.L); this.E.forEach((o, i) => { o.d = e.T[i][0]; o.n = e.T[i][1]; }); this.tipo = e.i instanceof Uint32Array ? 'UNSIGNED_INT' : 'UNSIGNED_SHORT'; this.oc = e.i.BYTES_PER_ELEMENT; this.v = malla(AT(bufer(e.v)), e.i); this.P = programa('obra', VS(0), FS); this.S = programa('sombra-obra', VS(0), FS, { SOMBRA: 1 }); this.L = null; return this; }
  _dibuja(cam, suelo, sm) { if (!this.v) return;
    const { gl } = M, p = cam.position; let n = 0, d = -1, m = 0; const va = () => { if (m) { if (!n++) { usa(sm ? this.S : this.P); gl.bindVertexArray(this.v); } pinta(m, 0, this.tipo, d * this.oc); } m = 0; };
    for (const e of this.E) { if (!e.on || (sm && !e.sombra)) continue; const x = Math.max(e.a[0] - p.x, 0, p.x - e.b[0]), z = Math.max(e.a[2] - p.z, 0, p.z - e.b[2]), r = sm ? Math.min(e.lejos, 260) : e.lejos, k = sm ? 20 : 0; if (x * x + z * z > r * r || !suelo.ve(e.a[0] - k, e.a[1] - k, e.a[2] - k, e.b[0] + k, e.b[1], e.b[2] + k)) continue; if (m && e.d === d + m) { m += e.n; continue; } va(); d = e.d; m = e.n; } va();
  }
  pinta(cam, suelo) { this._dibuja(cam, suelo, 0); }
  fuera() { if (this.v) tira(this.v); this.v = null; this.E.length = 0; }
  sombras(cam, suelo) { mezcla('sombra'); pegado(2); M.gl.disable(M.gl.CULL_FACE); this._dibuja(cam, suelo, 1); M.gl.enable(M.gl.CULL_FACE); pegado(0); mezcla(''); }
}
