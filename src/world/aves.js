// Aves de altura: bandos de chovas alrededor de cumbres y estaciones y un quebrantahuesos planeando.
// Todo el vuelo se calcula en la tarjeta gráfica a partir del reloj, sin coste por ave en la CPU, y van todas en una orden.
import { M, programa, usa, malla, bufer, puntos, LUZ, SUELO } from '../motor/gl.js';
import { rng, TAU } from '../core/util.js';

/** Silueta desplegada con el pico en +z, de triángulos sueltos: sitio y lugar a lo largo del ala (−1 a 1); 2 = pico. */
function silueta() {
  const V = [], t = (a, b, c, w = [0, 0, 0]) => [a, b, c].forEach((p, i) => V.push(...p, w[i])), S = [[-0.46, 0.03], [-0.15, 0.10], [0.2, 0.09], [0.42, 0.03]];
  for (let k = 0; k < 3; k++) for (const [ux, uy, vx, vy] of [[-1, 0, 0, 0.8], [0, 0.8, 1, 0], [1, 0, 0, -0.7], [0, -0.7, -1, 0]]) { const [z, r] = S[k], [y, q] = S[k + 1], a = [ux * r, uy * r, z], b = [vx * r, vy * r, z], c = [ux * q, uy * q, y], d = [vx * q, vy * q, y]; t(a, b, c); t(b, d, c); }
  t([-0.022, 0.01, 0.41], [0.022, 0.01, 0.41], [0, -0.01, 0.56], [2, 2, 2]); t([0, 0.01, -0.38], [-0.17, 0, -0.84], [0.17, 0, -0.84]);
  for (const s of [-1, 1]) { const E = [[0.05, 0.22, -0.20], [0.40, 0.29, -0.22], [0.80, 0.16, -0.17], [1.12, -0.10, -0.24]], q = (i, k) => [s * E[i][0], 0.02, E[i][k]]; for (let i = 0; i < 3; i++) { const x0 = s * E[i][0], x1 = s * E[i + 1][0]; t(q(i, 1), q(i + 1, 1), q(i, 2), [x0, x1, x0]); t(q(i + 1, 1), q(i + 1, 2), q(i, 2), [x1, x1, x0]); } }
  return new Float32Array(V);
}
export const BANDOS = [['cima', 9, 34], ['alta', 6, 16], ['media', 6, 15], ['norte', 7, 40], ['circo', 6, 38], ['aguja', 9, 40], ['roya', 6, 36], ['lobo', 6, 34], ['hermanas', 8, 42], ['collado', 5, 30], ['reina', 5, 30], ['umbria', 7, 34], ['pueblo', 6, 28]];
const VS = LUZ + SUELO + /* glsl */ `
layout(location=0) in vec4 aP; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; out mediump vec3 vC;
// Órbita irregular: se abre, se cierra y sube y baja con las rachas.
vec3 orb(float t){ float a = iB.x + t * iB.y / iA.w, R = iA.w * (1.0 + 0.32 * sin(a * 0.61 + iB.x * 3.0)); return iA.xyz + vec3(cos(a) * R, sin(a * 1.7 + iB.x) * iA.w * 0.14 + sin(t * 0.9 + iB.x * 7.0) * 0.8, sin(a) * R * 0.82); }
void main(){
  float T = uT.x; vec3 o = orb(T); float d = distance(o, uCam.xyz); if (d > 900.0 || uLuz.w > 0.6) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 f = normalize(orb(T + 0.12) - o), g = normalize(orb(T + 0.55) - orb(T + 0.43)); f = normalize(f * vec3(1.0, 0.75, 1.0)); float bank = clamp(cross(f, g).y * 5.0, -0.8, 0.8), big = step(iB.w, -0.5);
  vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r), r2 = r * cos(bank) + u * sin(bank), u2 = cross(f, r2);
  // Aletea unos instantes y planea; la punta va con retraso respecto al hombro.
  float pico = step(1.5, aP.w), W = aP.w * (1.0 - pico), cyc = fract(T * (0.11 + 0.05 * iB.w) + iB.x), on = (1.0 - big) * smoothstep(0.0, 0.04, cyc) * smoothstep(0.46, 0.38, cyc), x = abs(W), w = T * (15.0 + 4.0 * iB.w) + iB.x * 9.0, an = mix(0.16 + 0.05 * sin(T * 1.3 + iB.x), 0.10 + 0.78 * sin(w - x * 1.1), on) * smoothstep(0.02, 0.5, x);
  vec3 p = aP.xyz; if (x > 0.0) p = vec3(sign(W) * x * cos(an), p.y + x * sin(an), p.z - on * x * 0.10 * cos(w)); vec3 c = pico > 0.5 ? vec3(1.0, 0.68, 0.18) : mix(vec3(0.17, 0.19, 0.25), mix(vec3(0.24, 0.20, 0.20), vec3(0.86, 0.62, 0.36), 1.0 - smoothstep(0.02, 0.10, x)), big);
  p = o + (r2 * p.x + u2 * p.y + f * p.z) * iB.z * max(1.0, d * uCam.w * 3.0); vC = bruma(c * mix(vec3(0.75, 0.8, 0.95), vec3(1.0), 0.6 + 0.4 * sin(an)), p); gl_Position = uVP * vec4(p, 1.0);
}`;

export class Aves {
  constructor(hf, spots) {
    const r = rng(404), D = []; this.c = [];
    for (const [id, n, h] of BANDOS) { const s = spots[id]; if (!s) continue; const cx = s.x + Math.sin(s.yaw) * 34, cz = s.z + Math.cos(s.yaw) * 34, y = Math.max(hf.at(s.x, s.z), hf.at(cx, cz)); this.c.push([cx, y + h * 0.6, cz]); for (let i = 0; i < n; i++) D.push(cx + (r() - 0.5) * 26, y + h * (0.45 + r() * 0.8), cz + (r() - 0.5) * 26, 20 + r() * 34, r() * TAU + 6.2832 * ((i % 3) / 3), (r() < 0.8 ? 1 : -1) * (8.5 + r() * 3.5), 0.38 + r() * 0.06, r()); }
    for (const id of ['queb', 'garganta']) { const s = spots[id]; if (s) D.push(s.x + Math.sin(s.yaw) * 90, hf.at(s.x, s.z) + 34, s.z + Math.cos(s.yaw) * 90, 120, r() * TAU, 13, 1.35, -1); } // quebrantahuesos: casi tres metros de envergadura, no aletea
    const S = silueta(), b = bufer(new Float32Array(D)); this.k = S.length / 4; this.n = D.length / 8; this.v = malla([[0, bufer(S), 4], [1, b, 4, 'FLOAT', false, 32, 0, 1], [2, b, 4, 'FLOAT', false, 32, 16, 1]]); this.P = programa('ave', VS, 'in mediump vec3 vC; void main(){ sale = vec4(vC, 1.0); }');
  }
  /** Distancia al bando más cercano, para los reclamos. */
  near(p) { let d = 1e9; for (const c of this.c) d = Math.min(d, Math.hypot(c[0] - p.x, c[1] - p.y, c[2] - p.z)); return d; }
  pinta(cam) { if (this.near(cam.position) > 1100) return; const { gl } = M; usa(this.P); gl.bindVertexArray(this.v); gl.disable(gl.CULL_FACE); puntos(this.k, this.n); gl.enable(gl.CULL_FACE); }
}
