// Cables: cintas que miran a la cámara y nunca bajan de dos píxeles de ancho. Lo que les falta de grueso lo pierden en opacidad: de lejos son un hilo fino y seguido, no una línea de puntos.
import { THREE, U, mat, LIT } from '../gfx/shared.js';

export class Cables {
  constructor() { this.p = []; this.d = []; this.s = []; this.i = []; this.T = []; this.uAlto = { value: 720 }; }

  /** Cable por una lista de puntos [x, y, z]; r: su radio en metros. */
  tira(P, r) {
    const n = this.p.length / 3; this.T.push([P, r]);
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
    o.frustumCulled = false; o.renderOrder = 902;
    o.add(this._sombra()); return o;
  }

  /** Su sombra: otra cinta, tendida sobre la nieve allí donde el sol la deja caer. Como el sol no es un punto, con los metros se ensancha y se aclara; de lejos, igual que el cable, pierde fuerza en vez de romperse en trazos. */
  _sombra() {
    const p = [], d = [], s = [], ix = [];
    for (const [P, r] of this.T) for (let k = 1; k < P.length; k++) {
      const a = P[k - 1], b = P[k], v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...v), m = Math.ceil(L / 3.2);
      for (let i = 0; i <= m; i++) { const t = i / m, o = p.length / 3; for (const e of [-1, 1]) { p.push(a[0] + v[0] * t, a[1] + v[1] * t, a[2] + v[2] * t); d.push(v[0] / L, v[1] / L, v[2] / L); s.push(e, r); } if (i) ix.push(o - 2, o - 1, o, o, o - 1, o + 1); }
    }
    const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); F('position', p, 3); F('aD', d, 3); F('aS', s, 2); g.setIndex(ix);
    const o = new THREE.Mesh(g, mat({
      uniforms: { uAlto: this.uAlto, uHeightT: U.uHeightT }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, // oscurece lo que ya está pintado
      vs: /* glsl */ `
      in vec3 aD; in vec2 aS; uniform float uAlto; uniform highp sampler2D uHeightT; out float vS, vA; out vec3 vW, vN;
      float alt(vec2 xz){ vec2 f = (xz + 4096.0) / 4.0 - 0.5; ivec2 i = ivec2(floor(f)); f -= vec2(i); return mix(mix(texelFetch(uHeightT, i, 0).r, texelFetch(uHeightT, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHeightT, i + ivec2(0, 1), 0).r, texelFetch(uHeightT, i + ivec2(1, 1), 0).r, f.x), f.y); }
      vec3 cae(vec3 c, out float t){ vec3 q = c; t = 0.0; for (int i = 0; i < 6; i++) { t += 0.75 * (q.y - alt(q.xz)) / uSunDir.y; q = c - uSunDir * t; } q.y = alt(q.xz); return q; }
      void main(){
        gl_Position = vec4(3.0); vS = aS.x; vA = 0.0; vW = vN = vec3(0.0);
        if (uSunDir.y < 0.06 || distance(position.xz - uSunDir.xz * ((position.y - uCam.y + 2.0) / uSunDir.y), uCam.xz) > 130.0) return;
        float t, u; vec3 c = cae(position, t), e = cae(position + aD * 1.5, u) - c, n = normalize(vec3(alt(c.xz - vec2(3.0, 0.0)) - alt(c.xz + vec2(3.0, 0.0)), 6.0, alt(c.xz - vec2(0.0, 3.0)) - alt(c.xz + vec2(0.0, 3.0))));
        float s = 0.0047 * max(t, 1.0), w = aS.y + s, d = distance(c, uCam), m = 1.0; vec3 L = normalize(cross(n, e + aD * 1e-3)); mat4 M = projectionMatrix * viewMatrix;
        vec4 C = M * vec4(c, 1.0), E = M * vec4(c + L * w, 1.0), G = M * vec4(c + normalize(e + aD * 1e-3) * 0.5, 1.0);
        if (C.w > 1.0 && E.w > 1.0 && G.w > 0.5) { vec2 as = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0) * uAlto * 0.5, k = (E.xy / E.w - C.xy / C.w) * as, g = normalize((G.xy / G.w - C.xy / C.w) * as + 1e-5); m = max(1.0, 1.1 / max(abs(k.x * g.y - k.y * g.x), 1e-3)); } // en la imagen, por lo menos dos píxeles de grueso
        vA = 0.92 * min(1.0, 1.27 * aS.y / s) / m * (1.0 - smoothstep(60.0, 110.0, d)) * smoothstep(0.06, 0.13, uSunDir.y); if (vA < 0.004) return;
        vW = c + L * aS.x * w * min(m, 60.0); vN = n; gl_Position = M * vec4(vW, 1.0);
        vec4 z = M * vec4(vW + (uCam - vW) * min(0.5, 0.02 + 0.22 / max(d, 0.5)), 1.0); if (z.w > 0.2) gl_Position.z = z.z / z.w * gl_Position.w; // algo por delante, que la nieve que se ve tiene más relieve que esta
      }`,
      fs: /* glsl */ `
      in float vS, vA; in vec3 vW, vN;
      void main(){
        vec3 n = normalize(vN), b = ambient(n, 1.0), s = uSunCol * max(dot(n, uSunDir), 0.0) * mountainSun(vW.xz, 0.0) * castShadow(vW, n);
        outColor = vec4(mix(vec3(1.0), b / max(b + s, vec3(1e-4)), vA * max(0.0, 1.0 - vS * vS)), 1.0);
      }`,
    }));
    o.frustumCulled = false; o.renderOrder = 901; return (this.sombra = o);
  }
}
