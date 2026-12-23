// Cables: cintas que miran a la cámara y nunca bajan de dos píxeles de ancho. Lo que les falta de grueso lo pierden en opacidad: de lejos son un hilo fino y seguido, no una línea de puntos.
import { THREE, mat, LIT } from '../gfx/shared.js';

export class Cables {
  constructor() { this.p = []; this.d = []; this.s = []; this.i = []; this.uAlto = { value: 720 }; }

  /** Cable por una lista de puntos [x, y, z]; r: su radio en metros. */
  tira(P, r) {
    const n = this.p.length / 3;
    P.forEach((q, k) => {
      const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], o = n + k * 2;
      for (const s of [-1, 1]) { this.p.push(...q); this.d.push(b[0] - a[0], b[1] - a[1], b[2] - a[2]); this.s.push(s, r); }
      if (k) this.i.push(o - 2, o - 1, o, o, o - 1, o + 1);
    });
  }

  build() {
    const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); F('position', this.p, 3); F('aD', this.d, 3); F('aS', this.s, 2); g.setIndex(this.i);
    const o = new THREE.Mesh(g, mat({
      uniforms: { uAlto: this.uAlto }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vs: /* glsl */ `
      in vec3 aD; in vec2 aS; uniform float uAlto; out float vS, vA; out vec3 vW, vL;
      void main(){
        vec3 V = position - uCam, L = cross(normalize(aD), V); float d = length(V), l = length(L); L = l > 1e-3 ? L / l : vec3(1.0, 0.0, 0.0);
        float px = 2.0 * max(0.1, -(viewMatrix * vec4(position, 1.0)).z) / (projectionMatrix[1][1] * uAlto), w = max(aS.y, px); // dos píxeles en triángulo: el hilo pesa lo mismo caiga donde caiga
        vS = aS.x; vL = L; vA = 0.85 * sqrt(aS.y / w) * (1.0 - smoothstep(1300.0, 2400.0, d)); vW = position + L * aS.x * w;
        gl_Position = vA < 0.01 ? vec4(3.0) : projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: LIT + /* glsl */ `
      in float vS, vA; in vec3 vW, vL;
      void main(){
        float a = vA * sat((1.0 - abs(vS)) / max(fwidth(vS), 1e-3)); vec3 V = normalize(uCam - vW);
        vec3 c = lit(vec3(0.035), normalize(vL * vS + V * sqrt(max(0.05, 1.0 - vS * vS))), vW, 9.0, 1.0, 0.45, 0.4, 0.0);
        outColor = finish(applyFog(c, vW) * a, a);
      }`,
    }));
    o.frustumCulled = false; o.renderOrder = 902; return o;
  }
}
