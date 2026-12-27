// Todo lo que vuela: polvo de nieve, granos, chispas, confeti, humo, copos y estelas. Aquí solo se apunta dónde nace cada cosa; el movimiento entero lo calcula la tarjeta.
import { M, programa, usa, malla, tira, mezcla, puntos, LUZ, SUELO } from './gl.js';

export const P = { POLVO: 0, GRANO: 1, HUMO: 2, CHISPA: 3, CONFETI: 4, ALUD: 5, FUEGO: 6, VAHO: 7, CORTINA: 8, TERRON: 9, VELO: 10 };
const PVS = LUZ + SUELO + /* glsl */ `
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2; uniform float uAhora, uYo; // uYo: a qué distancia va el jugador
// rozamiento, gravedad, crece hasta ×, opacidad
const vec4 C[11] = vec4[11](vec4(2.4, 0.9, 3.4, 0.74), vec4(0.45, 9.0, 1.0, 1.0), vec4(1.6, -0.7, 5.0, 0.30), vec4(0.7, 9.0, 1.0, 1.0), vec4(2.4, 2.4, 1.0, 1.0), vec4(0.8, -0.15, 2.3, 0.92), vec4(3.2, -1.2, 2.6, 0.95), vec4(3.0, -0.35, 5.0, 0.12), vec4(1.3, 8.0, 3.0, 0.92), vec4(0.3, 9.0, 1.0, 1.0), vec4(1.4, 0.35, 2.6, 0.42));
out mediump vec2 vQ; out mediump vec4 vA, vB; flat out mediump vec4 vF; // vA: color al sol y opacidad; vB: a la sombra; vF: clase, azar, luz en la imagen
void main(){
  float e = uAhora - a0.w, L = a1.w; if (e < 0.0 || e >= L) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  int k = int(a2.y); vec4 c = C[k]; float t = e / L, x = 1.0 - exp(-c.x * e), az = a2.z; vec3 v0 = a1.xyz, ai = vec3(uT.y, 0.0, uT.z) * (k == 1 || k == 9 || k == 3 ? 0.05 : 0.30) , p = a0.xyz + v0 * x / c.x + ai * (e - x / c.x); p.y -= c.y / c.x * (e - x / c.x); vec3 v = v0 * (1.0 - x) + ai * x - vec3(0.0, c.y / c.x * x, 0.0);
  float r = a2.x * mix(1.0, c.z, 1.0 - (1.0 - t) * (1.0 - t)), d = distance(p, uCam.xyz), su = d < 90.0 ? alto(p.xz) : -1e4; if (k == 1 || k == 9) p.y = max(p.y, su + r); else if (k != 3) p.y = max(p.y, su + r * 0.35);
  vec2 q = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0, gl_VertexID > 1 ? 1.0 : -1.0); vQ = q; vec3 X = uDer.xyz, Y = uArr.xyz, D = X * q.x + Y * q.y; float al = a2.w * c.w; r = max(r, uCam.w * d * (k == 1 || k == 3 ? 0.9 : 0.5));
  if (k == 1 || k == 3 || k == 8) { vec2 w = vec2(dot(v, X), dot(v, Y)); float m = length(w); w = m > 0.01 ? w / m : vec2(0.0, 1.0); float es = min(k == 8 ? 2.2 : 6.0, m * (k == 3 ? 0.035 : 0.012) / r); D = (X * w.x + Y * w.y) * q.y * (1.0 + es) + (X * w.y - Y * w.x) * q.x; }
  else if (k == 4) { float g = e * (5.0 + 6.0 * az) + az * 9.0; D = (X * cos(g) + Y * sin(g)) * q.x + (Y * cos(g) - X * sin(g)) * q.y * (0.25 + 0.75 * abs(sin(e * 7.0 + az * 20.0))); }
  else { float g = az * 6.28 + e * (az - 0.5) * 1.2, co = cos(g), si = sin(g); D = X * (q.x * co - q.y * si) + Y * (q.x * si + q.y * co); }
  p += D * r; al *= smoothstep(0.0, k == 1 || k == 3 || k == 9 ? 0.01 : 0.10, t) * (1.0 - smoothstep(k == 1 || k == 9 || k == 4 ? 0.8 : 0.30, 1.0, t)) * smoothstep(0.35, k == 5 ? 6.0 : 1.8, d); if (k == 0 || k == 8 || k == 10) al *= smoothstep(0.6, 3.4, d) * mix(0.30, 1.0, smoothstep(uYo * 0.75, uYo * 1.05, d)) * (1.0 - 0.88 * smoothstep(0.16, 0.62, r / d)); // lo que pasa junto al ojo no tapa
  float so = solar(p) * uSol.w; vec3 A = vec3(1.0), sl = tinta(A, so, 1.0), ss = mix(uSom.rgb * 1.15, sl, 0.42 + 0.40 * uCen.w); sl *= 1.0 + 0.30 * uCen.w; float cor = max(0.0, dot(normalize(p - uCam.xyz), uSol.xyz)); cor *= cor * cor * so; sl += uBrs.rgb * 0.45 * cor; ss = mix(ss, sl, 0.55 * cor); // a contraluz el polvo se enciende
  if (k == 3) { sl = ss = mix(vec3(1.0, 0.85, 0.45), vec3(1.0, 0.45, 0.12), t); } else if (k == 6) { sl = vec3(1.0, 0.78, 0.30); ss = vec3(1.0, 0.40, 0.10); } else if (k == 2) { sl *= 0.90; ss = mix(ss, sl, 0.35) * 0.92; }
  else if (k == 4) { float h = az * 6.0; sl = ss = clamp(abs(fract(h / 6.0 + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0) * 0.75 + 0.25; }
  vec3 f = bruma(sl, p); vA = vec4(f, al); vB = vec4(k == 3 || k == 4 || k == 6 ? ss : bruma(ss, p), al); vF = vec4(float(k), az, 0.0, 0.0); vec2 lz = vec2(dot(uSol.xyz, X), dot(uSol.xyz, Y)); { float g = az * 6.28 + e * (az - 0.5) * 1.2; lz = vec2(lz.x * cos(g) + lz.y * sin(g), lz.y * cos(g) - lz.x * sin(g)); } vF.zw = lz / max(0.2, length(lz)); gl_Position = uVP * vec4(p, 1.0);
}`;
const PFS = /* glsl */ `
uniform sampler2D uRuido; in mediump vec2 vQ; in mediump vec4 vA, vB; flat in mediump vec4 vF;
void main(){
  int k = int(vF.x + 0.5); float r = dot(vQ, vQ), a, l = 1.0;
  if (k == 1 || k == 3 || k == 9) { a = smoothstep(1.0, 0.55, r); l = smoothstep(-0.3, 0.5, dot(vQ, vF.zw)); if (k == 3) { sale = vec4(vA.rgb * vA.a * a, 0.0); return; } }
  else if (k == 4) a = 1.0;
  else { float n = texture(uRuido, vQ * 0.17 + vF.y * 7.0).r + texture(uRuido, vQ * 0.45 - vF.y * 3.0).g * 0.5 - 0.75; r = sqrt(r); a = smoothstep(1.0, k == 8 ? 0.45 : k == 10 ? -0.2 : 0.50, r - n * 1.15) * smoothstep(1.0, 0.80, r); l = smoothstep(-0.55, 0.45, dot(vQ, vF.zw) + n * 1.8); if (k == 6) l = smoothstep(0.84, 0.45, r); }
  a *= vA.a; sale = vec4(mix(vB.rgb, vA.rgb, l) * a, a);
}`;
const N = 12;
export class Particles {
  constructor(max = 1600) { const { gl } = M; this.max = max; this.k = 1; this.t = 0; this.a = new Float32Array(max * N); this.b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, max * N * 4, gl.DYNAMIC_DRAW); this.v = malla([0, 1, 2].map((i) => [i, this.b, 4, 'FLOAT', false, N * 4, i * 16, 1])); this.P = programa('polvo', PVS, PFS); this.fin = new Float32Array(Math.ceil(max / 64)); this.i = 0; this.clear(); }
  fuera() { tira(this.v); }
  /** ret: segundos que tarda en salir. */
  emit(kind, x, y, z, vx, vy, vz, size, life, alpha = 1, ret = 0) {
    const k = this.i, o = k * N, a = this.a, b = k >> 6; this.fin[b] = Math.max(this.fin[b], this.t + ret + life); if (((this.i = k + 1) & 63) === 0 || this.i >= this.max) { const n = this.fin.length; let j = 0; while (j < n && this.fin[j] >= this.t) j++; this.i = (j < n ? j : (b + 1) % n) << 6; this.fin[this.i >> 6] = -1; }
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = this.t + ret; a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = life; a[o + 8] = size; a[o + 9] = kind + 0.5; a[o + 10] = Math.random(); a[o + 11] = alpha; if (k < this.lo) this.lo = k; if (k + 1 > this.hi) this.hi = k + 1;
  }
  clear() { for (let i = 0; i < this.max; i++) this.a[i * N + 3] = -1e3; this.lo = 0; this.hi = this.max; this.fin.fill(-1); }
  update(dt) { this.t += dt; if (this.hi > this.lo) { const { gl } = M; gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, this.lo * N * 4, this.a, this.lo * N, (this.hi - this.lo) * N); this.lo = this.max; this.hi = 0; } }
  pinta(yo = 0) { let n = this.fin.length; while (n && this.fin[n - 1] < this.t) n--; if (!n) return; const { gl } = M, u = usa(this.P); gl.uniform1f(u.uAhora, this.t); gl.uniform1f(u.uYo, yo); gl.bindVertexArray(this.v); mezcla('velo'); gl.disable(gl.CULL_FACE); puntos(4, Math.min(this.max, n * 64), 'TRIANGLE_STRIP'); gl.enable(gl.CULL_FACE); mezcla(''); }
}

/** Copos alrededor de la cámara, estirados por lo deprisa que se pasa entre ellos. Con buen tiempo quedan cristales de hielo que destellan al sol. */
const CVS = LUZ + SUELO + /* glsl */ `
uniform vec4 uRel, uCae; out mediump vec3 vA; out mediump vec2 vQ; // uRel: velocidad con la que se cruzan y largo de la caja; uCae: lo que llevan recorrido y si son cristales
vec3 h3(float n){ return fract(sin(vec3(n, n + 1.3, n + 2.7) * vec3(12.9898, 78.233, 37.719)) * 43758.5453); }
void main(){
  int i = gl_VertexID / 6, c = gl_VertexID - i * 6; vec2 q = vec2(c == 1 || c == 2 || c == 4 ? 1.0 : -1.0, c == 2 || c == 4 || c == 5 ? 1.0 : -1.0); vec3 h = h3(float(i)); float L = uRel.w * (h.x > 0.72 ? 3.0 : 1.0); vec3 b = h3(float(i) + 0.37), o = uCae.xyz * (0.75 + 0.5 * h.y) + vec3(sin(uT.x * (0.7 + h.z) + h.x * 9.0), 0.0, cos(uT.x * (0.6 + h.y) + h.z * 9.0)) * 0.35;
  vec3 ce = uCam.xyz + cross(uArr.xyz, uDer.xyz) * L * 0.44, u0 = fract(b + (o - ce) / L) - 0.5, bo = abs(u0), p = ce + u0 * L; float d = distance(p, uCam.xyz), orilla = 1.0 - smoothstep(0.38, 0.5, max(bo.x, max(bo.y, bo.z))), r = (0.016 + 0.036 * h.z * h.z) * (L > uRel.w ? 2.2 : 1.0); vec3 X = uDer.xyz, Y = uArr.xyz; vec2 w = vec2(dot(uRel.xyz, X), dot(uRel.xyz, Y)) * 0.014; float m = length(w), so = solar(p) * uSol.w, al; r = max(r, uCam.w * d * 0.95); vec2 u = m > 1e-4 ? w / m : vec2(0.0, 1.0);
  if (uCae.w > 0.5) { r = uCam.w * d * 1.1; m = 0.0; vec3 e = normalize(p - uCam.xyz); float s = max(0.0, dot(e, uSol.xyz)); al = pow(max(0.0, sin(uT.x * (2.0 + 5.0 * h.x) + h.y * 40.0)), 14.0) * so * (0.12 + s * s * s) * orilla; } else al = 0.95 * orilla * smoothstep(0.3, 1.2, d) * max(0.45, r / (r + m * 0.25));
  p += (X * u.x + Y * u.y) * q.y * (r + m) + (X * u.y - Y * u.x) * q.x * r; vQ = q; vA = mix(mix(uSom.rgb, vec3(1.0), 0.72 - 0.35 * uCen.w), uLuz.rgb, so * 0.5) * al; if (uCae.w > 0.5) vA = vec3(al); gl_Position = al < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : uVP * vec4(p, 1.0); vQ.x = q.x; vQ.y = q.y; vA = vA; vB = al;
}`.replace('out mediump vec2 vQ;', 'out mediump vec2 vQ; out mediump float vB;');
const CFS = 'in mediump vec3 vA; in mediump vec2 vQ; in mediump float vB; void main(){ float a = smoothstep(1.0, 0.35, dot(vQ, vQ)); sale = vec4(vA * a, vB * a); }';
export class Snowfall {
  constructor() { this.P = programa('copos', CVS, CFS); this.v = M.gl.createVertexArray(); this.o = [0, 0, 0]; this.r = [0, 0, 0]; this.pc = null; this.n = 0; this.max = 1500; }
  update(dt, L, cam) {
    const c = cam.position, o = this.o; if (dt < 1e-5) return; const vx = L.windX * 0.9, vz = L.windZ * 0.9, vy = -1.3 - L.w.snow * 1.1; o[0] = (o[0] + vx * dt) % 3000; o[1] = (o[1] + vy * dt) % 3000; o[2] = (o[2] + vz * dt) % 3000; const p = this.pc, s = p && Math.hypot(c.x - p[0], c.y - p[1], c.z - p[2]) < 6 ? 1 / dt : 0, k = 1 - Math.exp(-dt * 8); [vx - (s ? (c.x - p[0]) * s : 0), vy - (s ? (c.y - p[1]) * s : 0), vz - (s ? (c.z - p[2]) * s : 0)].forEach((v, i) => (this.r[i] += (v - this.r[i]) * k)); this.pc = [c.x, c.y, c.z]; this.n = L.w.snow > 0.03 ? Math.round(this.max * Math.min(1, 0.3 + L.w.snow)) : 0; this.cr = !this.n && L.w.cloud < 0.7 ? 260 : 0;
  }
  pinta() { const n = this.n || this.cr; if (!n) return; const { gl } = M, u = usa(this.P), r = this.r, o = this.o; gl.uniform4f(u.uRel, r[0], r[1], r[2], this.n ? 13 : 11); gl.uniform4f(u.uCae, o[0], o[1] * (this.n ? 1 : 0.15), o[2], this.n ? 0 : 1); gl.bindVertexArray(this.v); mezcla('velo'); gl.disable(gl.CULL_FACE); puntos(n * 6); gl.enable(gl.CULL_FACE); mezcla(''); }
}

/** Estelas en el aire: humo de colores y vapor. */
export const E = { HUMO: 0, VAPOR: 1 };
const EVS = LUZ + SUELO + /* glsl */ `
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2; uniform float uAhora; out mediump vec4 vA; out mediump vec2 vQ;
void main(){ float e = uAhora - a0.w, V = a2.w > 0.5 ? 1.6 : 7.0, t = e / V; if (e < 0.0 || t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vec2 q = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0, gl_VertexID > 1 ? 1.0 : -1.0); vec3 p = a0.xyz + a1.xyz * 0.54 * q.y, u = normalize(p - uCam.xyz), l = normalize(cross(a1.xyz, u) + 1e-5); float d = distance(p, uCam.xyz), r = max(a2.x * (a2.w > 0.5 ? 1.0 + 2.0 * t : 1.6 + 9.0 * sqrt(t)), uCam.w * d * 0.8); p += l * q.x * r + vec3(uT.y, 0.0, uT.z) * 0.3 * e + vec3(0.0, 0.10 * e, 0.0); int c = int(a2.y); vec3 C = vec3(c & 255, (c >> 8) & 255, c >> 16) / 255.0; float a = min(1.0, a1.w) * (a2.w > 0.5 ? 0.4 : 0.75) * (1.0 - t) * (1.0 - t) * smoothstep(0.8, 3.0, d); vA = vec4(bruma(tinta(C, solar(p) * uSol.w, 1.0), p) * a, a); vQ = q; gl_Position = uVP * vec4(p, 1.0); }`;
const EFS = 'in mediump vec4 vA; in mediump vec2 vQ; void main(){ sale = vA * smoothstep(1.0, 0.3, abs(vQ.x)); }';
export class Estelas {
  constructor(max = 1600) { const { gl } = M; this.max = max; this.t = 0; this.last = -99; this.a = new Float32Array(max * N); this.i = 0; this.b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, max * N * 4, gl.DYNAMIC_DRAW); this.v = malla([0, 1, 2].map((i) => [i, this.b, 4, 'FLOAT', false, N * 4, i * 16, 1])); this.P = programa('estela', EVS, EFS); this.clear(); }
  /** Alarga la estela `o` hasta (x,y,z). El último tramo se reescribe hasta que mide `paso`, así nunca queda separado de quien lo suelta. */
  line(o, x, y, z, w, col, al, paso, kind = 0) {
    if (!o.on) { o.on = true; o.x = x; o.y = y; o.z = z; o.k = -1; o.n = 0; return; } const dx = x - o.x, dy = y - o.y, dz = z - o.z, L = Math.hypot(dx, dy, dz); if (L > 45) { o.on = false; return; } if (L < 0.02) return; if (o.k < 0) { o.k = this.i; this.i = (this.i + 1) % this.max; }
    const k = o.k, a = this.a, i = k * N; o.n = Math.min(12, o.n + (L >= paso ? L : 0)); a[i] = o.x + dx / 2; a[i + 1] = o.y + dy / 2; a[i + 2] = o.z + dz / 2; a[i + 3] = this.t; a[i + 4] = dx; a[i + 5] = dy; a[i + 6] = dz; a[i + 7] = al * Math.min(1, o.n / 12 + 0.02); a[i + 8] = w; a[i + 9] = col; a[i + 11] = kind; if (k < this.lo) this.lo = k; if (k + 1 > this.hi) this.hi = k + 1; this.last = this.t; if (L >= paso) { o.x = x; o.y = y; o.z = z; o.k = -1; }
  }
  clear() { for (let i = 0; i < this.max; i++) this.a[i * N + 3] = -1e3; this.lo = 0; this.hi = this.max; }
  update(dt) { this.t += dt; if (this.hi > this.lo) { const { gl } = M; gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, this.lo * N * 4, this.a, this.lo * N, (this.hi - this.lo) * N); this.lo = this.max; this.hi = 0; } }
  pinta() { if (this.t - this.last > 7) return; const { gl } = M, u = usa(this.P); gl.uniform1f(u.uAhora, this.t); gl.bindVertexArray(this.v); mezcla('velo'); gl.disable(gl.CULL_FACE); puntos(4, this.max, 'TRIANGLE_STRIP'); gl.enable(gl.CULL_FACE); mezcla(''); }
}
/** Color de humo: el blanco, teñido. c: rojo, verde y azul de 0 a 1. */
export const humo = (c, k = 0.7) => { const q = (v) => Math.round(Math.min(1, 0.97 * (1 - k) + v * k) * 255); return q(c[0]) + q(c[1]) * 256 + q(c[2]) * 65536; };
