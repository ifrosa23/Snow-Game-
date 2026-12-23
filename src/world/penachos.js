// Penachos: la nieve que el viento arranca de las crestas altas. Sin estado: todo el movimiento se calcula en la GPU.
import { THREE, mat } from '../gfx/shared.js';
import { rng } from '../core/util.js';
import { VIENTO_GLSL } from './viento.js';

const PER = 12;

export class Penachos {
  constructor(hf) {
    // Crestas: puntos altos que sobresalen de lo que tienen alrededor.
    const c = [], r = rng(77); for (let z = -3900; z < 3900; z += 26) for (let x = -3900; x < 3900; x += 26) {
      const h = hf.base(x, z); if (h < 2250) continue; let s = 0, m = -1e9; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, q = hf.base(x + Math.cos(a) * 58, z + Math.sin(a) * 58); s += q; m = Math.max(m, q); }
      const k = h - s / 8; if (k > 15 && m < h + 34) c.push([x, h, z, k + (h - 2250) * 0.035 + r() * 5]);
    }
    c.sort((a, b) => b[3] - a[3]); const P = []; for (const p of c) { if (P.length >= 150) break; if (P.every((q) => (q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2 > 74 * 74)) P.push(p); }
    const n = P.length * PER, a = new Float32Array(n * 4), b = new Float32Array(n * 4);
    P.forEach((p, i) => { for (let j = 0; j < PER; j++) { const k = (i * PER + j) * 4; a.set([p[0] + (r() - 0.5) * 34, 0, p[2] + (r() - 0.5) * 34, (j + r() * 0.7) / PER], k); a[k + 1] = hf.base(a[k], a[k + 2]); b.set([r(), r(), 0.6 + r() * 0.8, Math.min(1, 0.35 + (p[3] - 15) / 70)], k); } });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n; this.uK = { value: 0 }; this.n = P.length;
    this.mesh = new THREE.Mesh(g, mat({
      uniforms: { uK: this.uK }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vs: VIENTO_GLSL + /* glsl */ `
      in vec4 aP, aS; uniform float uK; out vec2 vQ; out vec3 vW; out vec3 vL; flat out vec4 vI;
      void main(){
        float T = 15.0 + aS.y * 7.0, t = fract(uTime / T + aP.w + aS.x), w = max(length(uWind), 0.01); vec2 d = uWind / w;
        float run = t * T * (6.5 + w * 1.25), sz = mix(4.0, 52.0, pow(t, 0.75)) * aS.z;
        vec3 p = aP.xyz + vec3(d.x, 0.0, d.y) * run + vec3(-d.y, 0.0, d.x) * sin(t * 5.0 + aS.x * 30.0) * 9.0 * t; p.y += 1.0 + 30.0 * sin(t * 2.2) * aS.z - 14.0 * t * t;
        float dist = distance(p, uCam), al = uK * aS.w * (0.5 + 0.85 * racha(p.xz)) * smoothstep(0.0, 0.05, t) * pow(1.0 - t, 1.5) * smoothstep(40.0, 130.0, dist) * (1.0 - smoothstep(6500.0, 9000.0, dist));
        if (al < 0.004) { gl_Position = vec4(3.0); return; }
        // Alargado a favor del viento, siempre de cara a la cámara
        vec3 F = normalize(p - uCam), A = vec3(d.x, -0.12, d.y); A = normalize(A - F * dot(A, F) + 1e-4); vec3 B = cross(F, A); float el = length(cross(F, vec3(d.x, 0.0, d.y))), st = 1.0 + 1.1 * el; A = normalize(mix(normalize(cross(vec3(0.0, 1.0, 0.0), F)) * (dot(cross(vec3(0.0, 1.0, 0.0), F), A) < 0.0 ? -1.0 : 1.0), A, smoothstep(0.15, 0.6, el))); B = cross(F, A);
        vW = p + A * position.x * sz * st + B * position.y * sz * 0.62; vQ = position.xy; vI = vec4(aS.x, al, t, el); vL = uSunCol * mountainSun(p.xz, 12.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: /* glsl */ `
      in vec2 vQ; in vec3 vW; in vec3 vL; flat in vec4 vI;
      void main(){
        float r = length(vQ), n = texture(uNoiseT, vQ * mix(vec2(0.17, 0.2), vec2(0.08, 0.21), vI.w) + vec2(vI.x * 9.0 - uTime * 0.02, vI.x * 5.0)).g * 0.65 + texture(uNoiseT, vQ * mix(vec2(0.42, 0.5), vec2(0.22, 0.6), vI.w) + vI.x * 3.0).r * 0.35;
        float a = smoothstep(1.0, 0.1, r + (n - 0.5) * 1.5) * smoothstep(1.0, 0.75, r) * vI.y; if (a < 0.003) discard;
        vec3 V = normalize(uCam - vW); float bk = pow(max(dot(-V, uSunDir), 0.0), 6.0);
        vec3 c = 0.86 * (vL * (0.62 + bk * 1.5) + ambient(vec3(0.0, 1.0, 0.0), 1.0));
        outColor = vec4(finish(sinQuemar(applyFog(c, vW)), 1.0).rgb * a, a);
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 905;
  }
  /** El viento manda: con calma apenas asoman; en plena tormenta no se distinguen. */
  update(L) { const w = Math.hypot(L.windX, L.windZ); this.uK.value = Math.min(0.78, 0.32 + w * 0.06) * (1 - 0.8 * L.w.snow) * (1 - 0.5 * L.night); this.mesh.visible = this.uK.value > 0.02; }
}
