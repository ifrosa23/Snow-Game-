// Líneas del plano: pistas, remontes y rutas pintadas sobre el terreno, solo visibles en la Vista de Montaña.
import { THREE, mat } from '../gfx/shared.js';
import { Track } from '../core/util.js';

const DIF = { verde: [0.03, 0.42, 0.14], azul: [0.03, 0.2, 0.78], roja: [0.78, 0.03, 0.03], negra: [0.012, 0.013, 0.02] };
const RUTA = [0.95, 0.42, 0.02], CABLE = [0.03, 0.035, 0.05];

export class Lineas {
  constructor(hf) {
    const P = [], A = [], B = [], S = [], C = [], K = [], I = [];
    // tipo: 0 pista (flechas que bajan), 1 remonte (cable con pinzas), 2 ruta fuera de pista (guiones).
    const strip = (pts, col, w, kind) => {
      const k = P.length / 3, n = pts.length; let s = 0;
      for (let i = 0; i < n; i++) {
        const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; if (i) s += Math.hypot(p[0] - a[0], p[2] - a[2]);
        for (const e of [-1, 1]) { P.push(...p); A.push(...a); B.push(...b); S.push(e, w, s, kind); C.push(...col); K.push(i === 0 ? -1 : i === n - 1 ? 1 : 0); }
        if (i) { const o = k + i * 2; I.push(o - 2, o - 1, o, o, o - 1, o + 1); }
      }
    };
    const W = hf.world, q = {}, drape = (t, up, st) => { const L = [], n = Math.max(2, Math.round(t.length / st)); for (let i = 0; i <= n; i++) { t.at((i / n) * t.length, q); let y = -1e9; for (const [dx, dz] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) y = Math.max(y, hf.base(q.x + dx, q.z + dz)); L.push([q.x, y + up, q.z]); } return L; };
    for (const id in W.routes) strip(drape(new Track(W.routes[id]), 7, 16), RUTA, 2.6, 2);
    for (const l of W.lifts) { const [x0, z0] = l.from, [x1, z1] = l.to, L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / 60)); strip(Array.from({ length: n + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; return [x, hf.base(x, z) + 13, z]; }), CABLE, 2.4, 1); }
    for (const p of W.pistes) strip(drape(new Track(p.pts), 8, 14), DIF[p.dif], 5.2, 0);
    const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', P, 3); f('aA', A, 3); f('aB', B, 3); f('aS', S, 4); f('aC', C, 3); f('aK', K, 1); g.setIndex(I);
    this.uRes = { value: new THREE.Vector3(1280, 720, 1) };
    this.mesh = new THREE.Mesh(g, mat({
      uniforms: { uRes: this.uRes }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vs: /* glsl */ `
      in vec3 aA, aB, aC; in vec4 aS; in float aK; uniform vec3 uRes; out vec3 vC; out vec3 vS; flat out float vK; out float vPx;
      void main(){
        mat4 M = projectionMatrix * viewMatrix; vec4 p = M * vec4(position, 1.0), a = M * vec4(aA, 1.0), b = M * vec4(aB, 1.0);
        vec2 R = uRes.xy * 0.5, pa = a.xy / max(a.w, 1.0) * R, pb = b.xy / max(b.w, 1.0) * R, d = pb - pa; float l = length(d); d = l > 1e-3 ? d / l : vec2(1.0, 0.0);
        float w = aS.y * uRes.z * mix(1.35, 0.8, smoothstep(700.0, 4200.0, p.w));
        p.xy += (vec2(-d.y, d.x) * aS.x + d * aK) * (w + 1.0) / R * p.w; p.z -= 0.0006 * p.w;
        vC = aC; vS = vec3(aS.x * (w + 1.0) / w, aS.z, w); vK = aS.w; vPx = p.w / (projectionMatrix[1][1] * uRes.y * 0.5); gl_Position = p;
      }`,
      fs: /* glsl */ `
      in vec3 vC; in vec3 vS; flat in float vK; in float vPx;
      void main(){
        float x = abs(vS.x), aa = 1.0 / vS.z, a = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, x), m = vS.y / max(vPx, 0.05); vec3 c = vC; // m = recorrido en píxeles
        if (vK < 0.5) { float q = fract((m + x * vS.z * 1.1) / 34.0 - uTime * 0.45), ar = smoothstep(0.0, 0.05, q) * smoothstep(0.24, 0.19, q); c = mix(c, vec3(1.0), ar * 0.9 * (1.0 - smoothstep(0.55, 0.62, x))); c = mix(c, vec3(1.0), smoothstep(0.62 - aa, 0.62 + aa, x)); }
        else if (vK < 1.5) { float q = abs(fract(m / 18.0) - 0.5) * 18.0; c = mix(vec3(1.0), c, max(1.0 - smoothstep(0.4 - aa, 0.4 + aa, x), smoothstep(2.6, 1.6, q))); }
        else { float q = abs(fract(m / 15.0 - uTime * 0.3) - 0.5) * 15.0; a *= smoothstep(5.4, 4.4, q); c = mix(c, vec3(1.0), smoothstep(0.6 - aa, 0.6 + aa, x) * 0.85); }
        outColor = vec4(c * 0.82 / uExposure, a);
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 950; this.mesh.visible = false;
  }
  update(on, w, h, k = 1) { this.mesh.visible = on; if (on) this.uRes.value.set(w, h, k); }
}
