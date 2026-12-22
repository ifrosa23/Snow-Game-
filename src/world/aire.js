// Lo que cruza el cielo: parapentes que giran en las térmicas y el helicóptero de rescate.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { rng, TAU } from '../core/util.js';
import { THERMALS } from '../game/world.js';

/** Vela en arco con su piloto; morro hacia +z, origen en el arnés. aCol.r < 0: color de la vela. */
function velero() {
  const P = [], N = [], C = [], I = [], v = (p, n, c) => { P.push(...p); N.push(...n); C.push(...c); return P.length / 3 - 1; }, n = 14, H = 6.6, Rr = 6.2;
  for (const lado of [1, -1]) for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1, a = t * 0.98, cu = 2.5 * Math.sqrt(1 - t * t * 0.86), x = Math.sin(a) * Rr, y = H + (Math.cos(a) - 1) * Rr; for (let j = 0; j < 4; j++) { const u = j / 3, g = lado > 0 ? 0.30 * Math.sin(Math.PI * Math.pow(u, 0.6)) : 0; v([x + Math.sin(a) * g, y + Math.cos(a) * g, cu * (0.42 - u)], [Math.sin(a) * lado, Math.cos(a) * lado, lado > 0 ? 0.35 - u * 0.5 : 0], [-1 - (Math.abs(t) > 0.62 ? 1 : 0) - (u > 0.5 && lado > 0 ? 2 : 0), lado > 0 ? 1 : 0.7, 0]); } }
  for (const s of [0, 1]) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = s * (n + 1) * 4 + i * 4 + j, b = a + 4; s ? I.push(a, a + 1, b, b, a + 1, b + 1) : I.push(a, b, a + 1, b, b + 1, a + 1); }
  const hilo = (a, b, w) => { const k = [0.03, 0.03, 0.035]; const o = [[a[0] - w, a[1], a[2]], [a[0] + w, a[1], a[2]], b].map((p) => v(p, [0, 0, 1], k)); I.push(...o); }; for (const t of [-0.92, -0.6, -0.25, 0.25, 0.6, 0.92]) for (const z of [0.7, -0.5]) { const a = t * 0.98; hilo([Math.sin(a) * Rr, H + (Math.cos(a) - 1) * Rr, z], [Math.sign(t) * 0.22, 0.55, 0], 0.012); }
  const caja = (x, y, z, w, h, d, c, rx = 0) => { const s = Math.sin(rx), k = Math.cos(rx); for (const [nx, ny, nz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const u = nx ? [0, 1, 0] : [1, 0, 0], t = [ny * u[2] - nz * u[1], nz * u[0] - nx * u[2], nx * u[1] - ny * u[0]], f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = [(nx + u[0] * a + t[0] * b) * w, (ny + u[1] * a + t[1] * b) * h, (nz + u[2] * a + t[2] * b) * d]; return v([x + p[0], y + p[1] * k - p[2] * s, z + p[1] * s + p[2] * k], [nx, ny * k - nz * s, ny * s + nz * k], c); }); I.push(f[0], f[1], f[2], f[0], f[2], f[3]); } };
  caja(0, 0.30, -0.02, 0.17, 0.30, 0.13, [0.10, 0.11, 0.13], -0.5); caja(0, 0.72, 0.05, 0.10, 0.12, 0.12, [0.62, 0.62, 0.62]); caja(0, 0.02, 0.34, 0.15, 0.09, 0.40, [0.03, 0.032, 0.04], -0.12); caja(0, 0.12, -0.22, 0.20, 0.30, 0.10, [0.04, 0.04, 0.05], -0.5);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}

/** Parapentes: todo el vuelo en la tarjeta gráfica, como las aves. De noche y con mal tiempo no salen. */
export class Parapentes {
  constructor(hf) {
    const r = rng(909), A = [], B = [], g = velero(); for (const t of THERMALS) for (let i = 0; i < 2 + (r() < 0.4 ? 1 : 0); i++) { let y = -1e9; for (let k = 0; k < 16; k++) for (const d of [0, 70, 150]) y = Math.max(y, hf.base(t.x + Math.cos(k * 0.393) * d, t.z + Math.sin(k * 0.393) * d)); A.push(t.x + (r() - 0.5) * 60, y + 55 + i * 60 + r() * 40, t.z + (r() - 0.5) * 60, 58 + r() * 45); B.push(r() * TAU, (r() < 0.5 ? 1 : -1) * (9 + r() * 2), r(), r()); }
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = A.length / 4;
    this.mesh = new THREE.Mesh(g, mat({
      side: THREE.DoubleSide,
      vs: /* glsl */ `in vec3 aCol; in vec4 iA, iB; out vec3 vC, vN, vW;
      vec3 orb(float t){ float a = iB.x + t * iB.y / iA.w; return iA.xyz + vec3(cos(a) * iA.w * (1.0 + 0.25 * sin(a * 0.43 + iB.x)), 22.0 * sin(t * 0.021 + iB.x * 5.0), sin(a) * iA.w); }
      void main(){
        vec3 o = orb(uTime), f = normalize(orb(uTime + 0.2) - o), h = normalize(orb(uTime + 1.2) - orb(uTime + 1.0)), Y = vec3(0.0, 1.0, 0.0); float bk = clamp(cross(f, h).y * 3.2, -0.55, 0.55) + 0.04 * sin(uTime * 0.8 + iB.x * 9.0);
        vec3 r = normalize(cross(Y, f)), u = cross(f, r), r2 = r * cos(bk) + u * sin(bk), u2 = cross(f, r2), p = position, n = normal; if (p.y > 1.2) p.y += 0.05 * sin(p.x * 2.0 + uTime * 5.0) * abs(p.x) * 0.16;
        vec3 c = aCol; if (c.r < 0.0) { vec3 K[6] = vec3[6](vec3(0.75, 0.06, 0.03), vec3(0.95, 0.50, 0.02), vec3(0.03, 0.22, 0.62), vec3(0.05, 0.42, 0.18), vec3(0.66, 0.66, 0.66), vec3(0.50, 0.05, 0.36)); int a = int(iB.z * 5.99), b = (a + 1 + int(iB.w * 4.99)) % 6; float k = -c.r; c = (k > 3.5 ? K[a] * 0.8 : k > 2.5 ? K[b] : k > 1.5 ? K[b] : K[a]) * c.g; }
        vC = c; vW = o + r2 * p.x + u2 * p.y + f * p.z; vN = r2 * n.x + u2 * n.y + f * n.z; gl_Position = distance(o, uCam) > 5200.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: LIT + `in vec3 vC, vN, vW; void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 c = lit(vC, n, vW, 90.0, 1.0, 0.7, 0.10, 0.2); c += vC * uSunCol * 0.32 * max(-dot(n, uSunDir), 0.0); outColor = finish(applyFog(c, vW), 1.0); }`,
    })); this.mesh.frustumCulled = false;
  }
  update(L) { this.mesh.visible = L.night < 0.25 && (L.w.wind || 0) < 0.6 && (L.w.snow || 0) < 0.25; }
}
