// Bóveda celeste: degradado, sol, luna, estrellas, nubes, aurora. Se dibuja al fondo, tras lo opaco.
import { THREE, mat } from '../gfx/shared.js';

export class Sky {
  constructor(light, clouds) {
    this.light = light; this.clouds = clouds;
    this.uInv = { value: new THREE.Matrix4() };
    this.uCloud = { value: 0.3 };
    this.uSunReal = { value: new THREE.Vector3() };
    this.uAurora = { value: 1 };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.material = mat({
      uniforms: { uInv: this.uInv, uCloud: this.uCloud, uSunReal: this.uSunReal, uAurora: this.uAurora, uDome0: clouds.uDome0, uDome1: clouds.uDome1, uDomeK: clouds.uDomeK },
      depthWrite: false,
      vs: /* glsl */ `
      uniform mat4 uInv;
      out vec3 vD;
      void main(){
        vec4 a = uInv * vec4(position.xy, 1.0, 1.0);
        vD = a.xyz / a.w - uCam;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
      fs: /* glsl */ `
      uniform float uCloud, uAurora, uDomeK; uniform sampler2D uDome0, uDome1;
      uniform vec3 uSunReal;
      in vec3 vD;
      void main(){
        vec3 d = normalize(vD);
        vec3 c = skyBase(d);
        float up = max(d.y, 0.0);
        // Nubes con volumen, ya calculadas en la cúpula: r = sol, g = luz del cielo, b = lejanía, a = opacidad
        vec4 k = vec4(0.0); float fade = smoothstep(0.0005, 0.035, d.y);
        if (d.y > 0.0005) {
          vec2 q = d.xz / (d.y + 0.22), uv = vec2(atan(d.x, d.z) / 6.2831853 + 0.5, sqrt(d.y));
          // Borde deshilachado por debajo de la resolución de la cúpula
          vec2 f = textureLod(uNoiseT, q * 3.7 + uTime * 0.0004, 0.0).ba - 0.5, g = textureLod(uNoiseT, q * 9.1 - uTime * 0.0006, 0.0).gb - 0.5; f.x = f.y * 0.6 + g.x * 0.4;
          uv += (f * 0.0011 + g * 0.0007) * vec2(1.0 / max(0.35, sqrt(1.0 - d.y * d.y)), 1.8);
          k = mix(textureLod(uDome0, uv, 0.0), textureLod(uDome1, uv, 0.0), uDomeK) * fade;
        }
        float clr = (1.0 - k.a) * (1.0 - k.a);
        // Estrellas y vía láctea
        if (uNight > 0.02 && d.y > -0.05) {
          vec3 q = d * 210.0; vec3 ip = floor(q + 0.5);
          float h = hash12(ip.xy + ip.z * 37.0);
          vec3 off = (hash32(ip.xy * 1.3 + ip.z) - 0.5) * 0.7;
          float r = length(q - ip - off);
          float tw = 0.7 + 0.3 * sin(uTime * (2.0 + h * 5.0) + h * 90.0);
          float st = step(0.955, h) * smoothstep(0.16, 0.0, r) * (0.4 + 3.0 * pow(fract(h * 71.0), 6.0)) * tw;
          float mw = exp(-pow(dot(d, normalize(vec3(0.55, 0.35, -0.6))) * 3.2, 2.0));
          float mn = texture(uNoiseT, d.xz * 0.9 + d.y).r * texture(uNoiseT, d.zy * 2.1).g;
          c += clr * (vec3(0.8, 0.88, 1.0) * st * (1.0 + mw * 1.5) + vec3(0.10, 0.12, 0.19) * mw * mn * 0.55) * uNight * smoothstep(-0.02, 0.2, d.y);
          // Aurora
          if (uAurora > 0.01 && d.y > 0.02) {
            vec2 p = d.xz / (d.y + 0.22);
            float s = 0.0, y = 0.0;
            for (int i = 0; i < 5; i++) {
              float fi = float(i);
              vec2 q2 = p * (0.55 + fi * 0.05) + vec2(uTime * 0.006, fi * 0.013);
              float w = texture(uNoiseT, q2 * 0.21).r - 0.5;
              float b = smoothstep(0.055, 0.0, abs(w + 0.05 * sin(q2.x * 3.0 + uTime * 0.05)));
              float ray = 0.55 + 0.45 * texture(uNoiseT, vec2(q2.x * 2.6 + w * 3.0, uTime * 0.004)).b;
              s += b * ray * (1.0 - fi * 0.17);
            }
            float mask = smoothstep(0.02, 0.22, d.y) * smoothstep(0.95, 0.35, d.y) * smoothstep(0.35, -0.5, d.z + 0.1);
            vec3 ac = mix(vec3(0.08, 0.85, 0.42), vec3(0.45, 0.22, 0.85), smoothstep(0.15, 0.65, d.y));
            c += ac * s * mask * 0.11 * uNight * uAurora;
          }
        }
        // Sol y luna
        float cs = dot(d, uSunReal);
        float vis = 1.0 - smoothstep(0.5, 0.85, uCloud);
        if (uSunReal.y > -0.12) {
          float disc = smoothstep(0.99986, 0.99993, cs);
          c += uGlow * vis * clr * (disc * 26.0 + pow(max(cs, 0.0), 900.0) * 2.2 + pow(max(cs, 0.0), 90.0) * 0.22) * smoothstep(-0.10, 0.02, uSunReal.y);
        }
        if (uNight > 0.2) {
          vec3 md = normalize(vec3(0.42, 0.62, 0.55));
          float cm = dot(d, md);
          float r = acos(clamp(cm, -1.0, 1.0)) / 0.021;
          if (r < 1.0) {
            vec3 t = normalize(cross(md, vec3(0, 1, 0))), b = cross(t, md);
            vec2 q = vec2(dot(d, t), dot(d, b)) / 0.021;
            float ph = sat(dot(vec3(q, sqrt(max(0.0, 1.0 - dot(q, q)))), normalize(vec3(-0.5, 0.35, 0.75))) * 1.6);
            float cr = 0.72 + 0.4 * texture(uNoiseT, q * 0.13 + 0.4).r;
            c = mix(c, vec3(0.95, 0.96, 1.0) * ph * cr * 0.9, smoothstep(1.0, 0.93, r) * uNight * vis * clr);
          }
          c += vec3(0.35, 0.45, 0.65) * pow(max(cm, 0.0), 220.0) * 0.16 * uNight * vis;
        }
        if (k.a > 0.0) {
          float s = max(dot(d, uSunDir), 0.0), hg = 0.55 + 0.75 * pow(s, 5.0) + 2.6 * pow(s, 60.0) * (1.0 - k.a * 0.85), grey = smoothstep(0.45, 0.95, uCloud);
          vec3 amb = mix(mix(uHor, uZen, 0.25) * 0.92 + uBounce * 0.25, vec3(dot(uHor, vec3(0.33))) * vec3(1.50, 1.54, 1.60), grey * 0.9);
          vec3 cc = uSunCol * k.r * hg * mix(0.66, 0.50, grey) + uGlow * k.r * pow(s, 9.0) * 0.8 + amb * k.g * mix(1.18, 0.95, grey);
          float z = k.b / max(fade, 1e-3), hz = 1.0 - exp(-z * 1.9 - z * z * 3.0); c = c * (1.0 - k.a) + mix(cc, skyBase(d) * k.a, hz * 0.85);
        }
        c = mix(c, fogColor(d), uWhite * 0.85 * smoothstep(0.9, 0.0, up));
        outColor = finish(c, 1.0);
      }`,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 900;
    this.m = new THREE.Matrix4();
  }
  update(camera) {
    this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.uInv.value.copy(this.m).invert();
    this.uCloud.value = this.light.w.cloud;
    this.light.constructor.sunAt(this.light.hour, this.uSunReal.value);
  }
}
