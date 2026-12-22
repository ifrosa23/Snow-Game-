// Aves de altura: bandos de chovas alrededor de cumbres y estaciones y un quebrantahuesos planeando.
// Todo el vuelo se calcula en la tarjeta gráfica a partir del reloj, sin coste por ave en la CPU.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { rng, TAU } from '../core/util.js';

/** Silueta desplegada con el pico en +z. w = posición a lo largo del ala, de −1 a 1. */
function silueta() {
  const P = [], N = [], C = [], W = [], black = [0.018, 0.019, 0.024], wing = [0.030, 0.031, 0.038], tip = [0.014, 0.014, 0.018], bill = [0.75, 0.42, 0.03];
  const tri = (a, b, c, col, w = [0, 0, 0]) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; [a, b, c].forEach((p, i) => { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(...col); W.push(w[i]); }); };
  // Cuerpo: huso de seis caras; pico y cola en abanico
  const R = [[-0.46, 0.03, 0.02], [-0.22, 0.085, 0.07], [0.06, 0.10, 0.095], [0.28, 0.062, 0.065], [0.36, 0.055, 0.055], [0.45, 0.02, 0.018]], ring = ([z, rx, ry], i) => { const a = (i / 6) * TAU; return [Math.cos(a) * rx, Math.sin(a) * ry, z]; };
  for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < 6; i++) { const a = ring(R[k], i), b = ring(R[k], i + 1), c = ring(R[k + 1], i), d = ring(R[k + 1], i + 1); tri(a, b, c, black); tri(b, d, c, black); }
  for (let i = 0; i < 6; i++) tri(ring(R[5], i), ring(R[5], i + 1), [0, -0.012, 0.55], bill);
  for (let i = 0; i < 4; i++) { const f = (k) => [(k / 4 - 0.5) * 0.36, 0, -0.86 + Math.abs(k / 4 - 0.5) * 0.12]; tri([0, 0.01, -0.40], f(i), f(i + 1), wing); }
  // Alas: borde de ataque quebrado en la muñeca y primarias separadas en la punta
  for (const s of [-1, 1]) {
    const E = [[0.06, 0.20, -0.20], [0.34, 0.27, -0.24], [0.62, 0.24, -0.20], [0.86, 0.12, -0.18]], q = (i, k) => [s * E[i][0], 0.02, E[i][k]];
    for (let i = 0; i < 3; i++) { const a = q(i, 1), b = q(i + 1, 1), c = q(i, 2), d = q(i + 1, 2), w = [s * E[i][0], s * E[i + 1][0], s * E[i][0]], v = [s * E[i + 1][0], s * E[i + 1][0], s * E[i][0]]; if (s > 0) { tri(a, b, c, wing, w); tri(b, d, c, wing, v); } else { tri(a, c, b, wing, [w[0], w[2], w[1]]); tri(b, c, d, wing, [v[0], v[2], v[1]]); } }
    for (let i = 0; i < 5; i++) { const t = i / 4, z = 0.10 - t * 0.27, a = [s * 0.84, 0.02, z + 0.035], b = [s * 0.84, 0.02, z - 0.035], c = [s * (1.12 - t * t * 0.16), 0.02, z - 0.02 - t * 0.12]; s > 0 ? tri(a, c, b, tip, [s * 0.84, s * 1.1, s * 0.84]) : tri(a, b, c, tip, [s * 0.84, s * 0.84, s * 1.1]); }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1)); return g;
}

export const BANDOS = [['cima', 9, 34], ['alta', 6, 16], ['media', 6, 15], ['norte', 7, 40], ['circo', 6, 38], ['aguja', 9, 40], ['roya', 6, 36], ['lobo', 6, 34], ['hermanas', 8, 42], ['collado', 5, 30], ['reina', 5, 30], ['umbria', 7, 34], ['pueblo', 6, 28]];

export class Aves {
  constructor(hf, spots) {
    const r = rng(404), A = [], B = [], g = silueta(); this.c = [];
    for (const [id, n, h] of BANDOS) { const s = spots[id]; if (!s) continue; const cx = s.x + Math.sin(s.yaw) * 34, cz = s.z + Math.cos(s.yaw) * 34, y = Math.max(hf.at(s.x, s.z), hf.at(cx, cz)); this.c.push([cx, y + h * 0.6, cz]); for (let i = 0; i < n; i++) { A.push(cx + (r() - 0.5) * 26, y + h * (0.45 + r() * 0.8), cz + (r() - 0.5) * 26, 20 + r() * 34); B.push(r() * TAU + 6.2832 * ((i % 3) / 3), (r() < 0.8 ? 1 : -1) * (8.5 + r() * 3.5), 0.38 + r() * 0.06, r()); } }
    // Quebrantahuesos: casi tres metros de envergadura, no aletea
    for (const id of ['queb', 'garganta']) { const s = spots[id]; if (!s) continue; A.push(s.x + Math.sin(s.yaw) * 90, hf.at(s.x, s.z) + 34, s.z + Math.cos(s.yaw) * 90, 120); B.push(r() * TAU, 13, 1.35, -1); }
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = A.length / 4;
    this.mesh = new THREE.Mesh(g, mat({
      side: THREE.DoubleSide,
      vs: /* glsl */ `
      in vec3 aCol; in float aW; in vec4 iA, iB; out vec3 vC, vN, vW;
      // Órbita irregular: se abre, se cierra y sube y baja con las rachas.
      vec3 orb(float t){ float a = iB.x + t * iB.y / iA.w, R = iA.w * (1.0 + 0.32 * sin(a * 0.61 + iB.x * 3.0)); return iA.xyz + vec3(cos(a) * R, sin(a * 1.7 + iB.x) * iA.w * 0.14 + sin(t * 0.9 + iB.x * 7.0) * 0.8, sin(a) * R * 0.82); }
      void main(){
        vec3 o = orb(uTime); if (distance(o, uCam) > 900.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 f = normalize(orb(uTime + 0.12) - o), g = normalize(orb(uTime + 0.55) - orb(uTime + 0.43)); f = normalize(f * vec3(1.0, 0.75, 1.0));
        float bank = clamp(cross(f, g).y * 5.0, -0.8, 0.8), big = step(iB.w, -0.5);
        vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), u = cross(f, r); vec3 r2 = r * cos(bank) + u * sin(bank), u2 = cross(f, r2);
        // Aletea unos instantes y planea; la punta va con retraso respecto al hombro.
        float cyc = fract(uTime * (0.11 + 0.05 * iB.w) + iB.x), on = (1.0 - big) * smoothstep(0.0, 0.04, cyc) * smoothstep(0.46, 0.38, cyc), x = abs(aW), w = uTime * (15.0 + 4.0 * iB.w) + iB.x * 9.0;
        float an = mix(0.16 + 0.05 * sin(uTime * 1.3 + iB.x), 0.10 + 0.78 * sin(w - x * 1.1), on) * smoothstep(0.02, 0.5, x);
        vec3 p = position, n = normal; float s = sign(aW); if (x > 0.0) { p = vec3(s * x * cos(an) + (position.x - aW), p.y + x * sin(an), p.z - on * x * 0.10 * cos(w)); n = vec3(-s * sin(an) * n.y, cos(an) * n.y, 0.0); }
        vec3 col = aCol; if (big > 0.5) { p.z *= 1.05; col = mix(vec3(0.05, 0.045, 0.042), vec3(0.29, 0.18, 0.095), (1.0 - smoothstep(0.02, 0.10, x)) * step(-0.3, position.z) * step(position.y, 0.03)); }
        vW = o + (r2 * p.x + u2 * p.y + f * p.z) * iB.z; vN = r2 * n.x + u2 * n.y + f * n.z; vC = col; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: LIT + 'in vec3 vC, vN, vW; void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 V = normalize(uCam - vW); vec3 c = lit(vC, n, vW, 60.0, 1.0, 0.5, 0.35, 0.25) + uZen * 0.10 * pow(1.0 - abs(dot(n, V)), 3.0); outColor = finish(applyFog(c, vW), 1.0); }',
    }));
    this.mesh.frustumCulled = false; this.t = 4;
  }
  /** Distancia al bando más cercano, para los reclamos. */
  near(p) { let d = 1e9; for (const c of this.c) d = Math.min(d, Math.hypot(c[0] - p.x, c[1] - p.y, c[2] - p.z)); return d; }
}
