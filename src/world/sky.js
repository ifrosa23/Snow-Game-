// Bóveda celeste: degradado, sol, luna, estrellas, nubes, aurora. Se dibuja al fondo, tras lo opaco.
import { THREE, mat } from '../gfx/shared.js';

export class Sky {
  constructor(light) {
    this.light = light;
    this.uInv = { value: new THREE.Matrix4() };
    this.uCloud = { value: 0.3 };
    this.uSunReal = { value: new THREE.Vector3() };
    this.uAurora = { value: 1 };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.material = mat({
      uniforms: { uInv: this.uInv, uCloud: this.uCloud, uSunReal: this.uSunReal, uAurora: this.uAurora },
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
      uniform float uCloud, uAurora;
      uniform vec3 uSunReal;
      in vec3 vD;
      float cl(vec2 p){
        float a = texture(uNoiseT, p).r, b = texture(uNoiseT, p * 2.7 + 0.31).g, c = texture(uNoiseT, p * 7.1 + 0.17).b;
        return a * 0.6 + b * 0.28 + c * 0.12;
      }
      void main(){
        vec3 d = normalize(vD);
        vec3 c = skyBase(d);
        float up = max(d.y, 0.0);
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
          c += (vec3(0.8, 0.88, 1.0) * st * (1.0 + mw * 1.5) + vec3(0.10, 0.12, 0.19) * mw * mn * 0.55) * uNight * smoothstep(-0.02, 0.2, d.y);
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
          c += uGlow * vis * (disc * 26.0 + pow(max(cs, 0.0), 900.0) * 2.2 + pow(max(cs, 0.0), 90.0) * 0.22) * smoothstep(-0.10, 0.02, uSunReal.y);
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
            c = mix(c, vec3(0.95, 0.96, 1.0) * ph * cr * 0.9, smoothstep(1.0, 0.93, r) * uNight * vis);
          }
          c += vec3(0.35, 0.45, 0.65) * pow(max(cm, 0.0), 220.0) * 0.16 * uNight * vis;
        }
        // Nubes en dos capas
        if (d.y > 0.004) {
          float s = max(dot(d, uSunDir), 0.0);
          vec2 w = uWind * uTime * 0.000012;
          vec2 p1 = d.xz / (d.y + 0.16) * 0.055 + w;
          float cov = mix(0.70, 0.18, uCloud);
          float n1 = cl(p1), n2 = cl(p1 + uSunDir.xz * 0.012);
          float a = smoothstep(cov, cov + 0.24, n1);
          float li = sat(0.55 + (n1 - n2) * 5.0);
          vec3 cc = mix(mix(uBounce, uHor, 0.55) * 0.9, uHor * 0.75 + uSunCol * 0.26, li) + uGlow * pow(s, 14.0) * 0.55 * (1.0 - a * 0.6);
          cc = mix(cc, vec3(dot(uHor, vec3(0.33))) * (0.72 + 0.5 * n1), smoothstep(0.55, 0.95, uCloud));
          a *= smoothstep(0.004, 0.10, d.y);
          // Cirros altos
          vec2 p2 = d.xz / (d.y + 0.32) * vec2(0.10, 0.034) + w * 2.0;
          float ci = smoothstep(0.52, 0.86, texture(uNoiseT, p2).r * 0.65 + texture(uNoiseT, p2 * vec2(3.1, 6.0)).b * 0.4);
          c = mix(c, uHor + uSunCol * 0.16 + uGlow * pow(s, 8.0) * 0.4, ci * 0.42 * smoothstep(0.03, 0.25, d.y) * (1.0 - uCloud * 0.6));
          c = mix(c, cc, a * mix(0.86, 1.0, uCloud));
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
