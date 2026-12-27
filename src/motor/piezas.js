// Objetos: los que se repiten y se mueven (esquís, sillas, balizas…) van por copias; los quietos del mundo, en un solo búfer cortado en cuadros.
import { M, programa, usa, malla, tira, bufer, pinta, mezcla, pegado, LUZ, NIEVE, SUELO } from './gl.js';
import { empaqueta } from './forma.js';

const VS = (copia) => LUZ + SUELO + /* glsl */ `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC;
${copia ? 'layout(location=3) in vec4 aM0; layout(location=4) in vec4 aM1; layout(location=5) in vec4 aM2; layout(location=6) in vec4 aT1; layout(location=7) in vec4 aT2;' : 'const vec4 aT1 = vec4(1.0), aT2 = vec4(1.0);'}
#ifdef SOMBRA
out mediump vec4 vC; out highp vec2 vQ;
#else
out mediump vec4 vC, vN; out highp vec3 vP, vW; flat out mediump int vK;
#endif
void main(){
  ${copia ? 'vec4 q = vec4(aP, 1.0); vec3 p = vec3(dot(aM0, q), dot(aM1, q), dot(aM2, q)), n = normalize(vec3(dot(aM0.xyz, aN.xyz), dot(aM1.xyz, aN.xyz), dot(aM2.xyz, aN.xyz)));' : 'vec3 p = aP, n = aN.xyz;'}
  #ifdef SOMBRA
  vec2 D = uSol.xz / uSol.y; float h = p.y - 1.0; vec3 s = p; for (int i = 0; i < 3; i++) { s.xz = p.xz - D * max(0.0, p.y - h); h = alto(s.xz); } s.xz = p.xz - D * clamp(p.y - h, 0.0, 40.0); float d = distance(s, uCam.xyz); s.y = (d < 80.0 ? liso(s.xz) : alto(s.xz)); float k = solar(s) * step(0.0, p.y - s.y + 1.2) * (1.0 - smoothstep(30.0, 45.0, p.y - s.y)); s.y += 0.045 + d * 0.0012;
  vC = vec4(bruma(uSom.rgb, s), 1.0 - smoothstep(0.3, 0.7, k) * uSol.w); vQ = s.xz; gl_Position = uVP * vec4(s, 1.0);
  #else
  int k = int(aC.a * 255.0 + 0.5); vK = k; vC = vec4(k == 1 ? aT1.rgb * aC.rgb : k == 2 ? aT2.rgb * aC.rgb : aC.rgb, aN.w); vN = vec4(n, solar(p) * uSol.w); vP = aP${copia ? ' * length(aM0.xyz)' : ''}; vW = p; gl_Position = uVP * vec4(p, 1.0);
  #endif
}`;
// De cada materia, su dibujo: juntas de las tablas, piedras del muro, tejas en filas… y encima, el pincel.
const FS = NIEVE + LUZ + /* glsl */ `
#ifdef SOMBRA
in mediump vec4 vC; in highp vec2 vQ; void main(){ sale = vec4(mix(vC.rgb * nieve(brocha(vQ)), vec3(1.0), vC.a), 1.0); }
#else
uniform sampler2D uRoca; in mediump vec4 vC, vN; in highp vec3 vP, vW; flat in mediump int vK;
float az(float x){ return fract(sin(x * 12.9898) * 43758.5453); }
// A la sombra la nieve azulea, pero lo pintado conserva su color.
vec3 tinte(vec3 a, float k, float ny){ float M = max(a.r, max(a.g, a.b)), m = min(a.r, min(a.g, a.b)), s = (M - m) / (M + 0.01); vec3 o = uSom.rgb; o = mix(o, mix(vec3(dot(o, vec3(0.25, 0.45, 0.30)) * 1.14), o, 0.25), smoothstep(0.03, 0.35, s) * 0.75); return a * (mix(o * (0.86 + 0.14 * ny), uLuz.rgb, k) + uMed.rgb * (k * (1.0 - k) * 3.0)); }
void main(){
  vec3 a = vC.rgb, n = normalize(vN.xyz); float d = distance(vW, uCam.xyz), cer = 1.0 - smoothstep(35.0, 130.0, d), b = 0.5, fw = uCam.w * d;
  if (vK == 11) { sale = vec4(bruma(a, vW), 1.0); return; }
  bool pl = abs(n.y) > 0.9; vec2 T = normalize(vec2(n.z, -n.x) + 1e-4); float h = pl ? vP.x : dot(vP.xz, T), v = pl ? vP.z : vP.y;
  if (vK == 23) { vec2 q = vP.xz + vP.y * vec2(0.55, 0.35); b = texture(uPincel, q / 6.5).r; vec2 br = vec2(texture(uPincel, q / 23.0).r, b); a = nieve(br) * a * 1.03; float k = diap(n, (br.x - 0.5) * 0.4 + (b - 0.5) * 0.7) * vN.w; sale = vec4(bruma(tinta(a * mix(vec3(0.62, 0.62, 0.86), vec3(1.0), vC.a), k, n.y), vW), 1.0); return; }
  if (vK == 10) { float r = smoothstep(0.30, 0.75, texture(uPincel, vec2(h + v * 0.7, v - h * 0.7) / 7.0).r + 0.25 * vC.a - 0.1); vec3 q = mix(mix(uCen.rgb * 0.42, uHor.rgb * 0.92, r), a, 0.20 + 0.10 * vC.a); sale = vec4(bruma(mix(q * mix(0.72, 1.0, vN.w), a * mix(vec3(0.95, 0.62, 0.45), vec3(1.06, 1.0, 0.92), r * 0.6 + 0.4), uLuz.w), vW), 1.0); return; }
  if (vK == 20 || vK == 21) { vec2 q = vK == 20 ? vec2(h, v) : vec2(v, h); float x = q.x / 0.25, i = floor(x), f = fract(x), g = texture(uPincel, vec2(q.x * 0.55 + az(i) , q.y * 0.16 + az(i + 7.0))).g, w = fw / 0.25; a *= mix(1.0, 0.72 + 0.46 * az(i * 1.7 + 0.3), cer); a *= 1.0 - 0.52 * cer * (1.0 - smoothstep(0.05, 0.10 + w, min(f, 1.0 - f))); a *= 0.80 + 0.40 * g; b = mix(0.5, g, 0.5); }
  else if (vK == 26 || vK == 27) { vec2 q = vK == 26 ? vec2(h, v) : vec2(v, h); b = texture(uPincel, vec2(q.x * 0.9, q.y * 0.20)).g; a *= 0.70 + 0.60 * b; }
  else if (vK == 22) { b = texture(uPincel, vec2(h, v) / 2.6).r; vec2 q = vec2(h, v + 0.05 * sin(h * 2.3)); float fi = floor(q.y / 0.40), x = q.x / (0.50 + 0.28 * az(fi)) + az(fi * 3.1) * 9.0, ci = floor(x), id = az(ci * 3.1 + fi * 17.7); vec2 f = vec2(fract(x), fract(q.y / 0.40)), e = min(f, 1.0 - f) * vec2(0.6, 0.40); float j = smoothstep(0.02, 0.055 + fw, min(e.x, e.y) + (b - 0.5) * 0.045);
    vec3 c = a * (0.70 + 0.55 * id) * mix(vec3(1.0), vec3(1.06, 0.96, 0.90), az(id * 9.0)); c *= 0.88 + 0.26 * smoothstep(0.35, 0.95, f.y); a = mix(a * 0.94, mix(a * vec3(0.46, 0.42, 0.52), c, j), cer) * (0.86 + 0.28 * b); }
  else if (vK == 24) { float r = v / 0.24, i = floor(r), x = h / 0.30 + 0.5 * mod(i, 2.0) + 0.3 * az(i), id = az(floor(x) * 2.3 + i * 11.0), f = fract(r); b = texture(uPincel, vec2(h * 0.8, v * 0.3)).g; a *= mix(0.9, (0.66 + 0.46 * id) * (1.10 - 0.55 * smoothstep(0.55, 1.0, f)) * (0.78 + 0.22 * smoothstep(0.02, 0.10 + fw * 3.0, min(fract(x), 1.0 - fract(x)))), cer) * (0.80 + 0.40 * b); }
  else if (vK == 25) { b = texture(uPincel, vec2(h, v) / 4.2).r; float g = texture(uPincel, vec2(h, v) / 2.9 + 0.3).b; a *= 0.88 + 0.24 * b; a = mix(a, a * vec3(0.62, 0.56, 0.66), smoothstep(0.84, 0.90, g + (1.0 - vC.a) * 0.24) * 0.6); }
  else if (vK == 28) { b = texture(uPincel, vec2(h, v) / vec2(3.4, 6.5)).g; float g = texture(uPincel, vec2(h, v) / vec2(11.0, 19.0)).g, t = texture(uPincel, vP.xz / 7.0).b, r = b * 0.45 + g * 0.55; a = mix(vec3(dot(a, vec3(0.35, 0.45, 0.20))), a, 0.35) * mix(vec3(0.42, 0.40, 0.42), vec3(1.02, 0.94, 0.86), smoothstep(0.15, 0.85, texture(uRoca, vec2(h, v) / 5.0).b * 0.7 + r * 0.3)); float s = smoothstep(0.52, 0.58, n.y + (t - 0.5) * 0.36); if (s > 0.0) { vec2 br = brocha(vW.xz); a = mix(a, nieve(br), s); b = mix(b, br.y, s); }
    float k = diap(n, (b - 0.5) * 0.7) * vN.w; sale = vec4(bruma(tinta(a * mix(vec3(0.55, 0.55, 0.62), vec3(1.0), vC.a), k, n.y), vW), 1.0); return; }
  else { b = texture(uPincel, vec2(h, v) / 2.4).r; a *= 0.90 + 0.20 * b; }
  sale = vec4(bruma(tinte(a * mix(vec3(0.42, 0.40, 0.46), vec3(1.0), vC.a), diap(n, (b - 0.5) * 0.5) * vN.w * smoothstep(0.35, 0.75, vC.a), n.y), vW), 1.0);
}
#endif
`, AT = (b) => [[0, b, 3, 'FLOAT', false, 20, 0], [1, b, 4, 'BYTE', true, 20, 12], [2, b, 4, 'UNSIGNED_BYTE', true, 20, 16]];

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
    for (const e of this.E) { if (!e.on || (sm && !e.sombra)) continue; const x = Math.max(e.a[0] - p.x, 0, p.x - e.b[0]), z = Math.max(e.a[2] - p.z, 0, p.z - e.b[2]), r = sm ? Math.min(e.lejos, 260) : e.lejos, k = sm ? 20 : 0; if (x * x + z * z > r * r || (e.desde && x * x + z * z < e.desde * e.desde) || !suelo.ve(e.a[0] - k, e.a[1] - k, e.a[2] - k, e.b[0] + k, e.b[1], e.b[2] + k)) continue; if (m && e.d === d + m) { m += e.n; continue; } va(); d = e.d; m = e.n; } va();
  }
  pinta(cam, suelo) { this._dibuja(cam, suelo, 0); }
  fuera() { if (this.v) tira(this.v); this.v = null; this.E.length = 0; }
  sombras(cam, suelo) { mezcla('sombra'); pegado(2); M.gl.disable(M.gl.CULL_FACE); this._dibuja(cam, suelo, 1); M.gl.enable(M.gl.CULL_FACE); pegado(0); mezcla(''); }
}
