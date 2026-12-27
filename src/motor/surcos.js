// Huellas: cintas pegadas a la nieve que solo la aclaran o la oscurecen. Lo que mira al sol brilla y lo que queda de espaldas se vuelve azul, como en un surco de verdad.
import { M as MO, programa, usa, malla, mezcla, pegado, puntos, LUZ, SUELO } from './gl.js';
import { smooth } from '../core/util.js';

/** Qué deja la marca: canto o patín, rueda con tacos, oruga, bota, bastón, cuerpo o golpe, y nieve amontonada. */
export const M = { SURCO: 0, RUEDA: 1, ORUGA: 2, BOTA: 3, BASTON: 4, GOLPE: 5, MONTON: 6 };
const E = 16, B = E * 4;
const VS = LUZ + SUELO + /* glsl */ `
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 aK; layout(location=3) in vec4 aD; uniform vec2 uVida;
out highp vec2 vP; out mediump vec4 vK; out highp vec2 vL; flat out mediump vec4 vE; flat out int vT;
void main(){
  float s = (gl_VertexID & 1) == 0 ? -1.0 : 1.0; bool fin = gl_VertexID > 1; vec4 a = fin ? a1 : a0; float an = fin ? aD.y : aD.x, cr = fin ? aD.w : aD.z, d = distance(a.xyz, uCam.xyz), ed = uVida.x - aK.z, px = uCam.w * d * 0.75, w = a.w * 0.5, W = max(w, px);
  float k = min(1.0, w / px) * (1.0 - smoothstep(uVida.y * 0.6, uVida.y, ed)) * (1.0 - smoothstep(110.0, 190.0, d)); if (k <= 0.002 || ed < -0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 n = vec2(cos(an), -sin(an)); vec3 p = a.xyz + vec3(n.x, cr, n.y) * (s * W); p.y += 0.012 + d * 0.0009; float so = solar(p) * uSol.w; vT = int(aK.w); float l = max(1e-4, length(uSol.xz));
  vK = vec4(s, min(1.0, aK.x * 15.0), min(1.0, abs(aK.y) * 26.0) , so); vL = vec2(fin ? distance(a0.xyz, a1.xyz) : 0.0, fract(aK.w)); vP = p.xz; vE = vec4(dot(n, uSol.xz) / l, dot(vec2(sin(an), cos(an)), uSol.xz) / l, sign(aK.y) * 0.5, distance(a0.xyz, a1.xyz)); vK.yz *= k; gl_Position = uVP * vec4(p, 1.0);
}`;
const FS = /* glsl */ `
uniform sampler2D uRuido; in highp vec2 vP; in mediump vec4 vK; in highp vec2 vL; flat in mediump vec4 vE; flat in int vT;
void main(){
  float u = vK.x, x = abs(u), g = sign(u), h = vK.y, b = vK.z, t = 0.0, L = vE.x; vec2 r = texture(uRuido, vP * 0.55).rg - 0.5, r2 = texture(uRuido, vP * 2.3).rg - 0.5;
  if (vT == 3) { vec2 q = vec2(u, (vL.x / vE.w - 0.5) * 2.0); float a = length((q - vec2(0.0, 0.42)) / vec2(0.85, 0.52)), c = length((q + vec2(0.0, 0.58)) / vec2(0.70, 0.36)), f = min(a, c); float den = smoothstep(1.0, 0.86, f), bor = smoothstep(0.55, 1.0, f) * den; t = -h * den * 0.55 - h * bor * (0.25 + 0.6 * dot(normalize(q + 1e-3), vec2(L, vE.y))) * vK.w; }
  else if (vT == 4) { vec2 q = vec2(u, (vL.x / vE.w - 0.5) * 2.0); float f = length(q); t = -h * (0.35 * smoothstep(1.0, 0.8, f) + 0.6 * smoothstep(0.35, 0.2, f)); }
  else if (vT == 6) { vec2 q = vec2(u, (vL.x / vE.w - 0.5) * 2.0) + r2 * 0.8; float f = 1.0 - smoothstep(0.55, 0.95, length(q)); t = b * f * (0.15 + dot(q, vec2(L, vE.y)) * (vK.w * 0.9 + 0.1)); }
  else {
    // Un canal con sus dos paredes: la del lado del sol echa su sombra dentro, la de enfrente se enciende, y fuera queda el cordón de nieve apartada.
    float ras = vL.y, an = 1.0 / (1.0 + 4.0 * ras), e = vT == 5 ? 0.9 : 0.22 + ras * 0.12; u += (r.x + r2.x * 0.8) * 0.30 * e; x = abs(u); g = sign(u);
    float fon = 1.0 - smoothstep(0.50 + 0.10 * ras, 0.70, x), sg = L < 0.0 ? -1.0 : 1.0, al = abs(L), s = u * sg, tap = h * min(1.15, 0.30 * al * sqrt(max(0.0, 1.0 - uSol.y * uSol.y)) / max(0.10, uSol.y) + 0.10) * an, dentro = smoothstep(0.62 - 1.2 * tap - 0.24 * an, 0.62 - 1.2 * tap + 0.10 * an, s) * fon, enf = smoothstep(-0.18, -0.52, s) * (1.0 - smoothstep(0.62, 0.76, x)) * al, cor = smoothstep(0.62, 0.78, x) * (1.0 - smoothstep(0.80, 1.0, x)), lado = 1.0 + g * vE.z * 1.4;
    t = -h * (dentro * (0.30 + 0.45 * vK.w) * (0.15 + 0.85 * an) + fon * (0.16 + 0.10 * ras) * (1.0 - x * (1.0 - ras))) + h * enf * vK.w * (1.0 - dentro) * 0.9 + cor * b * lado * (g * L * (0.75 - 0.52 * ras) * vK.w + 0.06) - cor * h * 0.05;
    if (ras > 0.02) t += (abs(fract(u * 5.0 + r.y * 2.0) - 0.5) - 0.25) * 0.55 * ras * h * fon;
    if (vT == 1) { float z = abs(fract(vL.x * 11.0 + x * 1.4) - 0.5); t -= h * fon * 0.42 * smoothstep(0.22, 0.30, z); } else if (vT == 2) { float z = abs(fract(vL.x * 9.0) - 0.5); t -= h * fon * 0.50 * smoothstep(0.24, 0.32, z); }
  }
  vec3 az = mix(vec3(0.78, 0.86, 0.97), tono(uSom.rgb * 0.98) / max(tono(uSom.rgb * 0.45 + uLuz.rgb), vec3(0.05)), vK.w); sale = vec4(0.5 * (t < 0.0 ? mix(vec3(1.0), az, min(1.0, -t)) : vec3(1.0 + 0.13 * min(1.0, t))), 1.0);
}`;

class Anillo {
  constructor(n, vida, uso = 'DYNAMIC_DRAW') { const { gl } = MO; this.n = n; this.vida = vida; this.a = new Float32Array(n * E); this.b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, n * B, gl[uso]); this.v = malla([0, 1, 2, 3].map((i) => [i, this.b, 4, 'FLOAT', false, B, i * 16, 1])); this.reset(); }
  reset() { for (let k = 0; k < this.n; k++) this.a[k * E + 10] = -1e6; this.i = this.count = 0; this.lo = 0; this.hi = this.n; }
  toca(k) { if (k < this.lo) this.lo = k; if (k + 1 > this.hi) this.hi = k + 1; }
  undo(t) { const a = this.a; for (let k = 0; k < this.n; k++) if (a[k * E + 10] > t) a[k * E + 10] = -1e6; this.lo = 0; this.hi = this.n; }
  sube() { if (this.hi <= this.lo) return; const { gl } = MO; gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, this.lo * B, this.a, this.lo * E, (this.hi - this.lo) * E); this.lo = this.n; this.hi = 0; }
}
export class Trails {
  constructor(hf) {
    this.hf = hf; this.t = 0; this.hold = false; this.dirty = 0; this.rings = [new Anillo(3600, 240), new Anillo(3600, 60)]; // jugador, resto
    this.old = new Anillo(9000, 1e9); this.cells = new Map(); this.oc = ''; this.no = 0; this.P = programa('surco', VS, LUZ + FS); // huellas de otros días, por celdas de 64 m
  }
  /** Un tramo a la posición o de a. */
  _tramo(a, o, x0, z0, x1, z1, w0, w1, d, b, t, tipo, lado, ras, a0, a1) {
    const H = this.hf, y0 = H.at(x0, z0), y1 = H.at(x1, z1), l = Math.max(0.12, w0 / 2), m = Math.max(0.12, w1 / 2), c = (x, z, y, an, e) => (H.at(x + Math.cos(an) * e, z - Math.sin(an) * e) - H.at(x - Math.cos(an) * e, z + Math.sin(an) * e)) / (2 * e); void y0;
    a[o] = x0; a[o + 1] = y0; a[o + 2] = z0; a[o + 3] = w0; a[o + 4] = x1; a[o + 5] = y1; a[o + 6] = z1; a[o + 7] = w1; a[o + 8] = d; a[o + 9] = (Math.max(b, 1e-4)) * (lado < -0.05 ? -1 : 1); a[o + 10] = t; a[o + 11] = tipo + Math.min(0.99, Math.max(0, ras)) * 0.99; a[o + 12] = a0; a[o + 13] = a1; a[o + 14] = c(x0, z0, y0, a0, l); a[o + 15] = c(x1, z1, y1, a1, m);
  }
  clear() { this.rings.forEach((r) => r.reset()); }
  undo(t) { this.rings[0].undo(t); }
  /** Guarda una marca de otro día en su celda. */
  _vieja(x0, z0, x1, z1, w0, d, b, w1, lado = 0, s = 0, tipo = 0, ras = 0) { const k = Math.floor(x0 / 64) * 4096 + Math.floor(z0 / 64); let a = this.cells.get(k); if (!a) this.cells.set(k, (a = { L: [], F: null })); a.L.push(x0, z0, x1, z1, w0, w1, d, b, tipo, lado, ras); }
  /** Siembra bajadas ya hechas: eses de esquí y tabla por pistas y rutas. list = [{ track, w, n, deep }], deep = hondura en metros. */
  seed(list, rnd) {
    const q = {}, q1 = {}, q2 = {};
    for (const { track, w, n, deep } of list) for (let i = 0; i < n; i++) {
      const L = track.length, s0 = rnd() * L * 0.75, s1 = Math.min(L - 4, s0 + (0.15 + rnd() * 0.6) * L), base = (rnd() - 0.5) * w * 0.62, lam = 30 + rnd() * 52, A = Math.min(1.2 + rnd() * Math.min(9, w * 0.22), lam * 0.115), ph = rnd() * 6.283, two = rnd() < 0.62, dp = deep * (0.55 + rnd() * 0.45), blando = deep > 0.05; let px = 0, pz = 0, pw = 0, on = false;
      for (let s = s0; s < s1; s += 2) {
        const e = s + Math.sin(s * 0.021 + ph) * 9, fi = (e / lam) * 6.283 + ph, o = base + A * Math.sin(fi) + Math.sin(s * 0.013 + ph * 2) * w * 0.1; track.at(s, q); track.at(Math.max(0, s - 7), q1); track.at(Math.min(L, s + 7), q2); const ax = q2.x - q1.x, az = q2.z - q1.z, al = Math.hypot(ax, az) || 1, x = (q.x * 2 + q1.x + q2.x) / 4 - (az / al) * o, z = (q.z * 2 + q1.z + q2.z) / 4 + (ax / al) * o;
        const cv = 0.5 - 0.5 * Math.cos(fi * 2), der = smooth(0.35, 1, cv), wd = two ? (blando ? 0.15 : 0.11) + der * (blando ? 0.10 : 0.07) : (blando ? 0.32 : 0.24) + der * 0.16;
        if (on) { const dx = x - px, dz = z - pz, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, li = Math.sin(fi) * cv * 0.9, dq = dp * Math.min(1, (s - s0) / 16, (s1 - s) / 16), hd = dq * (0.6 + 0.4 * cv), bd = dq * (0.18 + 0.32 * cv); if (two) for (const k of [-0.15, 0.15]) this._vieja(px + nx * k, pz + nz * k, x + nx * k, z + nz * k, pw, hd, bd, wd, li, s, 0, der * 0.4); else this._vieja(px, pz, x, z, pw, hd, bd, wd, li, s, 0, der * 0.4); }
        px = x; pz = z; pw = wd; on = true;
      }
    }
  }
  guarda() {}
  _old(cx, cz) {
    const R = 150, i0 = Math.floor((cx - R) / 64), i1 = Math.floor((cx + R) / 64), j0 = Math.floor((cz - R) / 64), j1 = Math.floor((cz + R) / 64), id = `${i0},${j0},${i1},${j1}`; if (id === this.oc) return; const V = []; let hechas = 0;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = this.cells.get(i * 4096 + j); if (!c) continue; if (!c.F) { if (hechas++ > 0 && this.no) return; const { L } = c, m = L.length / 11, F = (c.F = new Float32Array(m * E)); let pr = -1; for (let k = 0; k < m; k++) { const o = k * 11, a = Math.atan2(L[o + 2] - L[o], L[o + 3] - L[o + 1]); this._tramo(F, k * E, L[o], L[o + 1], L[o + 2], L[o + 3], L[o + 4], L[o + 5], L[o + 6], L[o + 7], 0, L[o + 8], L[o + 9], L[o + 10], a, a); for (let p = k - 1; p >= Math.max(0, k - 2); p--) { const q = p * E; if (Math.abs(F[q + 4] - L[o]) + Math.abs(F[q + 6] - L[o + 1]) < 0.02) { const v = F[q + 12], w = Math.atan2(Math.sin(v) + Math.sin(a), Math.cos(v) + Math.cos(a)); F[q + 13] = w; F[k * E + 12] = w; break; } } } void pr; c.L = null; } V.push(c.F); } // una celda nueva por imagen: la cuenta de alturas no se nota
    this.oc = id; const O = this.old; let n = 0; for (const F of V) { const k = Math.min(F.length, (O.n - n) * E); O.a.set(k < F.length ? F.subarray(0, k) : F, n * E); n += k / E; } this.no = n; O.lo = 0; O.hi = Math.max(1, n); O.sube();
  }
  /** Continúa una cinta hasta (x,z), en metros. rb = objeto con memoria del último punto: ancho, hondura y cordón cambian sin escalones. */
  line(rb, x, z, w, d, b, step = 0.4, ring = 0, tipo = 0, lado = 0, ras = 0) {
    if (this.hold) return; // en la repetición las huellas ya están: aparecen según su hora
    if (!rb.on) { rb.x = x; rb.z = z; rb.w = w; rb.d = d * 0.3; rb.b = b * 0.3; rb.l = lado; rb.r = ras; rb.on = true; rb.k = -1; return; } const L = Math.hypot(x - rb.x, z - rb.z); if (L < step) return;
    const k = Math.min(1, L * 1.6), w0 = rb.w, R = this.rings[ring]; rb.w += (w - w0) * k; rb.d += (d - rb.d) * k; rb.b += (b - rb.b) * k; rb.l += (lado - rb.l) * k; rb.r += (ras - rb.r) * k;
    if (L < 14) { const an = Math.atan2(x - rb.x, z - rb.z); let a0 = an; if (rb.k >= 0 && R.a[rb.k * E + 4] === Math.fround(rb.x)) { a0 = Math.atan2(Math.sin(rb.an) + Math.sin(an), Math.cos(rb.an) + Math.cos(an)); R.a[rb.k * E + 13] = a0; R.toca(rb.k); } const i = R.i; this._tramo(R.a, i * E, rb.x, rb.z, x, z, w0, rb.w, rb.d, rb.b, this.t, tipo, rb.l, rb.r, a0, an); R.toca(i); R.i = (i + 1) % R.n; R.count++; rb.k = i; rb.an = an; } else rb.k = -1;
    rb.x = x; rb.z = z;
  }
  lift(rb) { rb.on = false; }
  /** Marca suelta: centro, rumbo, largo, ancho, hondura y cordón (m). */
  stamp(x, z, dx, dz, len, w, d, b, ring = 0, tipo = 0, lado = 0, ras = 0) { if (this.hold) return; const h = Math.max(len, tipo === M.BASTON ? w : 0.02) / 2, l = Math.hypot(dx, dz) || 1, R = this.rings[ring], i = R.i, an = Math.atan2(dx, dz); dx *= h / l; dz *= h / l; this._tramo(R.a, i * E, x - dx, z - dz, x + dx, z + dz, w, w, d, b, this.t, tipo, lado, ras, an, an); R.toca(i); R.i = (i + 1) % R.n; R.count++; }
  update(dt, x, z) { this.t += dt; this._old(x, z); this.rings.forEach((r) => r.sube()); }
  pinta() {
    const { gl } = MO, u = usa(this.P); mezcla('surco'); pegado(3); gl.disable(gl.CULL_FACE); for (const r of [this.old, ...this.rings]) { const n = r === this.old ? this.no : Math.min(r.n, r.count); if (!n) continue; gl.uniform2f(u.uVida, r === this.old ? 0 : this.t, r.vida); gl.bindVertexArray(r.v); puntos(4, n, 'TRIANGLE_STRIP'); } gl.enable(gl.CULL_FACE); pegado(0); mezcla('');
  }
}
