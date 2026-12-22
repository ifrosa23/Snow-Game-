// Mar de nubes: una capa con bultos que llena los valles. El sombreador marcha dentro de ella, así tiene fondo, sombra propia y se deshilacha contra las laderas.
import { THREE, mat } from '../gfx/shared.js';

export class CloudSea {
  /** vol = ruido celular en 3D de las nubes altas. */
  constructor(vol, level = 1470) {
    this.level = level; const g = new THREE.BufferGeometry(), S = 40, P = [], I = [], R = [0, 60, 600, 5000, 30000];
    // Dos discos que siguen a la cámara: y = 0 para las miradas hacia abajo, y = 1 para las que van hacia arriba.
    for (const y of [0, 1]) { const o = P.length / 3; for (const r of R) for (let j = 0; j < S; j++) { const a = (j / S) * Math.PI * 2; P.push(Math.cos(a) * r, y, Math.sin(a) * r); } for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < S; j++) { const a = o + i * S + j, b = o + i * S + ((j + 1) % S), c = a + S, d = b + S; I.push(a, b, c, b, d, c); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    this.uSea = { value: new THREE.Vector2(level, 0) };
    this.mesh = new THREE.Mesh(g, mat({
      uniforms: { uSea: this.uSea, uVol: { value: vol } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vs: /* glsl */ `
      uniform vec2 uSea; out vec3 vW; flat out vec2 vP;
      void main(){ vP = vec2(projectionMatrix[2][2], projectionMatrix[3][2]);
        float a = uSea.x + 125.0, b = uSea.x - 150.0, y = position.y < 0.5 ? min(a, uCam.y - 4.0) : max(b, uCam.y + 4.0);
        vW = vec3(position.x + uCam.x, y, position.z + uCam.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        if ((position.y > 0.5 && uCam.y > a - 6.0) || (position.y < 0.5 && uCam.y < b)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
      fs: /* glsl */ `
      precision highp sampler3D;
      uniform vec2 uSea; uniform highp sampler2D uHeightT; uniform sampler2D uFarT; uniform sampler3D uVol; in vec3 vW; flat in vec2 vP;
      #if HQ
        #define PASOS 46
      #else
        #define PASOS 26
      #endif
      int mi(int i){ i &= 4095; return i < 2048 ? i : 4095 - i; }
      float H(vec2 xz){ ivec2 i = ivec2(floor((xz + 4096.0) / 4.0)); float h = texelFetch(uHeightT, ivec2(mi(i.x), mi(i.y)), 0).r; vec2 a = abs(xz); float w = smoothstep(4120.0, 6900.0, max(a.x, a.y)); return w > 0.0 ? h + w * textureLod(uFarT, xz / 16384.0 + 0.13, 2.0).r : h; }
      float top(vec2 p, float lod){ // altura del mar: mar de fondo + bultos grandes + bultos pequeños
        vec2 w = uWind * uTime * 0.00001; float s = textureLod(uNoiseT, p / 5200.0 + w * 0.3, 1.0).r, b = 1.0 - textureLod(uVol, vec3(p / 2500.0 + w, 0.23 + uTime * 0.0005), lod).r, c = 1.0 - textureLod(uVol, vec3(p / 830.0 + w * 2.0, 0.61 - uTime * 0.0009), lod + 1.4).r;
        return uSea.x + 26.0 + (s - 0.5) * 130.0 - b * b * 330.0 - c * c * 96.0;
      }
      void main(){
        vec3 v = vW - uCam, d = v / length(v); float Y1 = uSea.x + 125.0, Y0 = uSea.x - 150.0, up = step(0.0, d.y), iy = 1.0 / max(abs(d.y), 1e-4);
        float t0 = max(0.0, up > 0.5 ? (Y0 - uCam.y) * iy : (uCam.y - Y1) * iy), t1 = min(up > 0.5 ? (Y1 - uCam.y) * iy : (uCam.y - Y0) * iy, t0 + 9000.0), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float t = t0 + j * (6.0 + t0 * 0.003), T = 1.0, tm = 0.0, W = 0.0, th = -1.0; vec3 C = vec3(0.0); float fs = max(dot(d, uSunDir), 0.0), under = 1.0 - smoothstep(-60.0, 40.0, uCam.y - uSea.x);
        vec3 amb = mix(uBounce, uHor, 0.55);
        for (int i = 0; i < PASOS; i++) {
          if (t > t1) break; vec3 p = uCam + d * t; float g = H(p.xz); if (p.y < g) break;
          float lod = clamp(log2(max(t, 1.0) / 1400.0), 0.0, 3.5), h = top(p.xz, lod); h -= 70.0 * (1.0 - smoothstep(0.0, 220.0, h - g)); float gap = p.y - h; // contra la ladera se hunde y se abre
          if (gap < 70.0) { gap += (0.62 - textureLod(uVol, p / vec3(330.0, 250.0, 330.0), lod + 0.4).r) * 80.0 * (1.0 - smoothstep(3000.0, 12000.0, t)); if (t < 1600.0) gap += (0.60 - textureLod(uVol, p / 104.0, max(0.0, log2(t / 420.0))).r) * 26.0 * (1.0 - smoothstep(500.0, 1600.0, t)); }
          if (gap > 0.0) { t += max(6.0 + t * 0.0035, gap * 0.8); continue; }
          float k = sat(-gap / 30.0), s = 9.0 + t * 0.0045, a = 1.0 - exp(-k * 0.05 * s), od = 0.0, l = 16.0;
          for (int q = 0; q < 4; q++) { vec3 m = p + uSunDir * l; od += sat((top(m.xz, lod) - m.y) / 40.0) * l; l *= 2.3; }
          float L = exp(-od * 0.030) * 0.66 + exp(-od * 0.0065) * 0.30 + 0.05, sh = mountainSun(p.xz, max(p.y - g, 0.0) + 4.0), hi = sat((p.y - uSea.x + 110.0) / 170.0), w = T * a;
          C += w * (uSunCol * sh * L * (0.80 + 1.5 * pow(fs, 10.0) * (1.0 - k)) + amb * (0.42 + 0.58 * hi) * (0.92 + 0.3 * (1.0 - k))); tm += w * t; W += w; T *= 1.0 - a; if (th < 0.0 && T < 0.75) th = t; if (T < 0.02) { T = 0.0; break; }
          t += s;
        }
        float A = 1.0 - T; if (A < 0.004) discard; C /= max(W, 1e-4); tm /= max(W, 1e-4); vec3 p = uCam + d * tm;
        float vz = (viewMatrix * vec4(uCam + d * (th > 0.0 ? th : tm), 1.0)).z; gl_FragDepth = clamp((vP.x * vz + vP.y) / -vz * 0.5 + 0.5, 0.0, 1.0); // la tapa lo que quede por delante de la nube, no del disco
        C = mix(C, fogColor(d) * 0.9, under); outColor = finish(applyFog(C, p + vec3(0.0, 70.0 * (1.0 - under), 0.0)), A * uSea.y * mix(1.0, 0.8, under * up) * (1.0 - smoothstep(20000.0, 29000.0, tm)));
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 910; this.mesh.visible = false;
  }
  update(light) { const s = light.w.sea; this.uSea.value.y = s; this.mesh.visible = s > 0.02; }
}
