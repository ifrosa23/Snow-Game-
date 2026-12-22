// Partículas sin estado: la CPU solo escribe el nacimiento; el movimiento entero se calcula en la GPU.
import { THREE, U, mat } from './shared.js';

export const P = { POLVO: 0, GRANO: 1, HUMO: 2, CHISPA: 3, CONFETI: 4, ALUD: 5, FUEGO: 6, VAHO: 7, CORTINA: 8 };
//             rozamiento, gravedad, crece hasta ×, opacidad
const KIND = [[2.4, 0.9, 4.2, 0.42], [0.45, 9.0, 1.0, 1.0], [1.6, -0.7, 5.0, 0.30], [0.7, 9.0, 1.0, 1.0], [2.4, 2.4, 1.0, 1.0], [0.8, -0.15, 2.3, 0.85], [3.2, -1.2, 2.6, 0.9], [3.0, -0.35, 5.0, 0.13], [1.3, 8.0, 3.0, 0.70]];

export class Particles {
  constructor(max = 9000) {
    this.max = max; this.i = 0; this.lo = max; this.hi = 0; this.t = 0; this.k = 1; // k = densidad según calidad
    this.a = new Float32Array(max * 12);
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, 12); this.buf.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < max; i++) this.a[i * 12 + 3] = -1e3;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aP', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('aV', new THREE.InterleavedBufferAttribute(this.buf, 4, 4)); g.setAttribute('aS', new THREE.InterleavedBufferAttribute(this.buf, 4, 8));
    g.instanceCount = max;
    this.uNow = { value: 0 };
    this.mesh = new THREE.Mesh(g, mat({
      uniforms: { uNow: this.uNow }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vs: /* glsl */ `
      in vec4 aP, aV, aS; uniform float uNow;
      const vec4 KI[9] = vec4[9](${KIND.map((k) => `vec4(${k.map((v) => v.toFixed(2)).join(',')})`).join(',')});
      out vec2 vQ; out vec3 vW; out vec4 vL; flat out vec4 vI; flat out vec3 vSd; out float vG; flat out float vSz;
      uniform highp sampler2D uHeightT;
      int mi(int i){ i &= 4095; return i < 2048 ? i : 4095 - i; }
      void main(){
        float t = uNow - aP.w, u = t / aV.w;
        if (u < 0.0 || u >= 1.0) { gl_Position = vec4(3.0); return; }
        int k = int(aS.y + 0.5); vec4 K = KI[k];
        float e = (1.0 - exp(-K.x * t)) / K.x;
        vec3 vt = vec3(uWind.x * 0.35, -K.y / K.x, uWind.y * 0.35);
        if (k == 1 || k == 3) vt.xz *= 0.2;
        vec3 p = aP.xyz + aV.xyz * e + vt * (t - e);
        vec3 vel = aV.xyz * exp(-K.x * t) + vt * (1.0 - exp(-K.x * t));
        float sz = aS.x * mix(1.0, K.z, pow(u, 0.6));
        vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Uu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float a = aS.z * 6.283 + (k == 4 ? t * 5.0 : (aS.z - 0.5) * t * 1.2), c = cos(a), s = sin(a);
        vec2 q = position.xy; vec3 off;
        if (k == 8) { vec2 d = vec2(dot(vel, R), dot(vel, Uu)); float L = length(d); d = L > 0.01 ? d / L : vec2(0, 1); c = d.y; s = -d.x; q.y *= 1.0 + min(L * 0.16, 2.2); } // nieve lanzada: se alarga en el sentido en que vuela
        if (k == 1 || k == 3) { // estelas cortas en el sentido del movimiento
          vec3 vv = vel - (k == 1 ? vec3(0.0) : vec3(0.0)); vec2 d = vec2(dot(vv, R), dot(vv, Uu)); float L = length(d); d = L > 0.01 ? d / L : vec2(0, 1);
          float len = sz + L * (k == 3 ? 0.022 : 0.0045); off = (R * d.x + Uu * d.y) * q.y * len + (R * -d.y + Uu * d.x) * q.x * sz;
        } else { q = vec2(q.x * c - q.y * s, q.x * s + q.y * c); if (k == 4) q.x *= cos(t * 9.0 + aS.z * 20.0); off = (R * q.x + Uu * q.y) * sz; }
        vW = p + off; vQ = position.xy;
        // Plano del suelo bajo la partícula: evita el corte recto al atravesarlo.
        { vec2 g = (p.xz + 4096.0) / 4.0 - 0.5; ivec2 i = ivec2(floor(g)); vec2 f = g - floor(g);
          float ha = texelFetch(uHeightT, ivec2(mi(i.x), mi(i.y)), 0).r, hb = texelFetch(uHeightT, ivec2(mi(i.x + 1), mi(i.y)), 0).r, hc = texelFetch(uHeightT, ivec2(mi(i.x), mi(i.y + 1)), 0).r, hd = texelFetch(uHeightT, ivec2(mi(i.x + 1), mi(i.y + 1)), 0).r;
          vec2 sl = vec2(mix(hb - ha, hd - hc, f.y), mix(hc - ha, hd - hb, f.x)) / 4.0;
          vG = (vW.y - mix(mix(ha, hb, f.x), mix(hc, hd, f.x), f.y) - dot(sl, off.xz)) / sqrt(1.0 + dot(sl, sl)) / max(sz, 0.02); }
        float d = distance(p, uCam);
        float al = K.w * smoothstep(0.0, k == 8 ? 0.015 : 0.08, u) * (1.0 - smoothstep(k == 1 || k == 4 ? 0.8 : 0.25, 1.0, u)) * smoothstep(k == 1 ? 1.2 : 0.5, k == 1 ? 4.5 : 3.2, d - sz * 0.4) * aS.w;
        vL = vec4(uSunCol * mountainSun(p.xz, 2.0), al);
        vI = vec4(float(k), aS.z, u, cos(a)); vSd = vec3(dot(uSunDir, R), dot(uSunDir, Uu), sin(a)); vSz = dot(uSunDir, vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: /* glsl */ `
      in vec2 vQ; in vec3 vW; in vec4 vL; flat in vec4 vI; flat in vec3 vSd; in float vG; flat in float vSz;
      void main(){
        int k = int(vI.x + 0.5); float r = length(vQ), a, add = 0.0; vec3 c;
        vec3 V = normalize(uCam - vW), amb = mix(uBounce, uHor, 0.6);
        if (k == 1) { a = vL.a * pow(max(0.0, 1.0 - r * r), 1.6); c = 0.9 * (vL.rgb * 0.75 + amb) + headlamp(vW, V) * 0.7; }
        else if (k == 3) { a = vL.a * smoothstep(1.0, 0.0, abs(vQ.x)) * smoothstep(1.0, 0.2, abs(vQ.y)); c = vec3(2.6, 1.1, 0.25) * 5.0 * (1.0 - vI.z); add = 1.0; }
        else if (k == 4) { a = vL.a * step(abs(vQ.y), 0.55); float h = fract(vI.y * 7.0); vec3 t = h < 0.25 ? vec3(0.75, 0.05, 0.03) : h < 0.5 ? vec3(0.9, 0.6, 0.03) : h < 0.75 ? vec3(0.03, 0.3, 0.65) : vec3(0.9); c = t * (vL.rgb * 0.8 + amb) + t * uNight * 0.6; }
        else {
          vec2 o = vec2(vI.y * 13.7, vI.y * 7.3);
          float nz = texture(uNoiseT, vQ * 0.17 + o).g * 0.62 + texture(uNoiseT, vQ * 0.43 + o.yx).r * 0.38;
          a = smoothstep(1.0, 0.0, r + (nz - 0.5) * 1.35) * smoothstep(1.0, 0.8, r);
          if (k == 8) a *= smoothstep(0.30, 0.58, texture(uSnowT, vQ * vec2(0.26, 0.40) + o).b * 0.6 + texture(uNoiseT, vQ * 0.9 + o).g * 0.4 + 0.22 * (1.0 - vI.z)); // granulada, no de algodón
          a = pow(a, k == 5 ? 0.65 : 1.0) * vL.a * smoothstep(-0.12, 0.62, vG);
          if (a < 0.004) discard;
          // Volumen: normal de esfera en el espacio de la cámara, girada con la partícula
          vec3 n = vec3(vQ.x * vI.w - vQ.y * vSd.z, vQ.x * vSd.z + vQ.y * vI.w, sqrt(max(0.0, 1.0 - r * r)));
          vec3 S = vec3(vSd.xy, vSz);
          float wr = sat((dot(n, S) + 0.7) / 1.7), bk = pow(max(dot(-V, uSunDir), 0.0), 5.0);
          float alb = k == 2 ? 0.30 : k == 6 ? 0.74 : 0.88;
          // La luz del cielo entra azul en las sombras del polvo; los pliegues profundos se oscurecen.
          vec3 wn = normalize(vec3(n.x * viewMatrix[0][0] + n.y * viewMatrix[0][1] + n.z * viewMatrix[0][2], n.x * viewMatrix[1][0] + n.y * viewMatrix[1][1] + n.z * viewMatrix[1][2], n.x * viewMatrix[2][0] + n.y * viewMatrix[2][1] + n.z * viewMatrix[2][2]));
          vec3 amS = k == 2 || k == 6 ? amb * (0.72 + 0.28 * n.y) : ambient(normalize(wn + vec3(0.0, 0.5, 0.0)), 0.78 + 0.34 * nz);
          c = alb * vec3(0.97, 0.985, 1.0) * (vL.rgb * vec3(0.92, 0.98, 1.08) * (0.40 + 0.64 * wr * wr + bk * 0.9 * (1.0 - a)) + amS + headlamp(vW, V) * 0.8);
          if (k == 6) { float f = 1.0 - vI.z, h = pow(f, 11.0); c += mix(vec3(1.6, 0.35, 0.05), vec3(2.4, 1.6, 0.8), h) * h * 7.0; add = h * 0.9; } // llama al salir de la tobera y, enseguida, vapor blanco
        }
        vec3 o3 = finish(applyFog(c, vW), 1.0).rgb;
        outColor = vec4(o3 * a, a * (1.0 - add));
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 930;
  }
  emit(kind, x, y, z, vx, vy, vz, size, life, alpha = 1) {
    const k = this.i, o = k * 12, a = this.a; this.i = (k + 1) % this.max;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = this.t; a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = life; a[o + 8] = size; a[o + 9] = kind; a[o + 10] = Math.random(); a[o + 11] = alpha;
    if (k < this.lo) this.lo = k; if (k + 1 > this.hi) this.hi = k + 1;
  }
  clear() { for (let i = 0; i < this.max; i++) this.a[i * 12 + 3] = -1e3; this.lo = 0; this.hi = this.max; }
  update(dt) {
    this.t += dt; this.uNow.value = this.t;
    if (this.hi > this.lo) { this.buf.addUpdateRange(this.lo * 12, (this.hi - this.lo) * 12); this.buf.needsUpdate = true; this.lo = this.max; this.hi = 0; }
  }
}

/** Copos alrededor de la cámara; se estiran con la velocidad relativa. Con buen tiempo quedan unos cristales flotando. */
export class Snowfall {
  constructor(n = 5000) {
    this.n = n; const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4);
    for (let i = 0; i < a.length; i++) a[i] = Math.random();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4));
    this.uD = { value: new THREE.Vector3() }; this.uV = { value: new THREE.Vector3() }; this.uK = { value: 0 };
    this.mesh = new THREE.Mesh(g, mat({
      uniforms: { uD: this.uD, uV: this.uV, uK: this.uK }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vs: /* glsl */ `
      in vec4 aS; uniform vec3 uD, uV; uniform float uK;
      out vec2 vQ; out vec3 vW; out vec4 vC;
      const vec3 B = vec3(44.0, 30.0, 44.0);
      void main(){
        vec3 d = uD + vec3(sin(uTime * 0.9 + aS.w * 40.0), 0.0, cos(uTime * 0.7 + aS.w * 31.0)) * 0.35;
        vec3 q = mod(aS.xyz * B + d - uCam, B) - B * 0.5, p = uCam + q;
        vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec2 v = vec2(dot(uV, R), dot(uV, Y)); float L = length(v); v = L > 0.01 ? v / L : vec2(0, 1);
        float nv = smoothstep(0.05, 0.35, uK), s = mix(0.008, 0.017, aS.w) * mix(0.62, 1.0 + uK * 0.6, nv), dist = length(q); // con buen tiempo son cristales de hielo, no copos
        vW = p + (R * v.x + Y * v.y) * position.y * (s + L * mix(0.0012, 0.0065, nv)) + (R * -v.y + Y * v.x) * position.x * s; vQ = position.xy;
        float tw = mix(pow(0.5 + 0.5 * sin(uTime * 7.0 + aS.w * 90.0), 6.0) * 1.3, 1.0, smoothstep(0.1, 0.3, uK));
        float al = smoothstep(mix(2.2, 0.7, nv), mix(7.5, 3.0, nv), dist) * (1.0 - smoothstep(14.0, 22.0, max(abs(q.x), abs(q.z)))) * tw / (1.0 + L * 0.02);
        vC = vec4((uSunCol * mountainSun(p.xz, 3.0) * 0.8 + mix(uBounce, uHor, 0.6)) * 0.95 + headlamp(p, normalize(uCam - p)), al * 0.85);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: 'in vec2 vQ; in vec3 vW; in vec4 vC; void main(){ float a = vC.a * smoothstep(1.0, 0.35, length(vQ)); outColor = vec4(finish(vC.rgb, 1.0).rgb * a, a); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 940; this.k = 1; this.pc = null;
  }
  update(dt, light, cam) {
    const s = light.w.snow, B = [44, 30, 44], f = 1.1 + s * 1.4, d = this.uD.value, wx = light.windX * 0.75, wz = light.windZ * 0.75;
    d.x = (d.x + wx * dt) % B[0]; d.y = (d.y - f * dt) % B[1]; d.z = (d.z + wz * dt) % B[2];
    if (this.pc && dt > 0) { const v = this.uV.value, k = 1 - Math.exp(-14 * dt); v.x += (wx - (cam.position.x - this.pc.x) / dt - v.x) * k; v.y += (-f - (cam.position.y - this.pc.y) / dt - v.y) * k; v.z += (wz - (cam.position.z - this.pc.z) / dt - v.z) * k; if (v.lengthSq() > 14000) v.setLength(118); }
    (this.pc ||= new THREE.Vector3()).copy(cam.position);
    this.uK.value = s; this.mesh.geometry.instanceCount = Math.floor(this.n * this.k * Math.min(1, 0.05 + s)); 
  }
}

/** Mar de nubes: capa ondulante que rellena los valles y se deshilacha contra las laderas. */
export class CloudSea {
  constructor(level = 1470) {
    this.level = level; const g = new THREE.BufferGeometry(), R = 76, S = 120, P2 = [], I = [];
    for (let i = 0; i <= R; i++) for (let j = 0; j < S; j++) { const r = 26000 * Math.pow(i / R, 2.6) + i * 3, a = ((j + (i & 1) * 0.5) / S) * Math.PI * 2; P2.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
    for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + ((j + 1) % S), c = a + S, d = b + S; I.push(a, b, c, b, d, c); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); g.setIndex(I);
    this.uSea = { value: new THREE.Vector2(level, 0) };
    this.mesh = new THREE.Mesh(g, mat({
      uniforms: { uSea: this.uSea }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vs: /* glsl */ `
      uniform vec2 uSea; out vec3 vW;
      void main(){
        vec2 p = position.xz + uCam.xz; vec2 w = uWind * uTime * 0.0000035;
        float n = texture(uNoiseT, p / 5200.0 + w).r * 0.65 + texture(uNoiseT, p / 1500.0 - w * 2.0).g * 0.35;
        vW = vec3(p.x, uSea.x + (n - 0.5) * 190.0 * smoothstep(20000.0, 6000.0, length(position.xz)), p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: /* glsl */ `
      uniform vec2 uSea; uniform highp sampler2D uHeightT; in vec3 vW;
      float nn(vec2 p){ vec2 w = uWind * uTime * 0.0000035; return texture(uNoiseT, p / 5200.0 + w).r * 0.65 + texture(uNoiseT, p / 1500.0 - w * 2.0).g * 0.35 + texture(uNoiseT, p / 610.0 + w * 5.0).b * 0.13 + texture(uNoiseT, p / 230.0 - w * 9.0).b * 0.055; }
      int mi(int i){ i &= 4095; return i < 2048 ? i : 4095 - i; }
      float H(vec2 xz){ vec2 f = (xz + 4096.0) / 4.0 - 0.5; ivec2 i = ivec2(floor(f)); vec2 u = f - floor(f);
        float a = texelFetch(uHeightT, ivec2(mi(i.x), mi(i.y)), 0).r, b = texelFetch(uHeightT, ivec2(mi(i.x + 1), mi(i.y)), 0).r, c = texelFetch(uHeightT, ivec2(mi(i.x), mi(i.y + 1)), 0).r, d = texelFetch(uHeightT, ivec2(mi(i.x + 1), mi(i.y + 1)), 0).r;
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y); }
      void main(){
        float d = distance(vW, uCam), e = max(16.0, d * 0.012), n0 = nn(vW.xz), nx = nn(vW.xz + vec2(e, 0.0)), nz = nn(vW.xz + vec2(0.0, e));
        vec3 n = normalize(vec3((n0 - nx) * 230.0 / e, 1.0, (n0 - nz) * 230.0 / e)), V = (uCam - vW) / d;
        float under = step(uCam.y, vW.y), th = vW.y + (n0 - 0.5) * 60.0 - H(vW.xz);
        float a = smoothstep(-6.0, 62.0, th) * uSea.y * smoothstep(3.0, 90.0, d) * mix(1.0, 0.75, under);
        if (a < 0.004) discard;
        float sh = mountainSun(vW.xz, max(th, 0.0) + 2.0), nl = dot(n, uSunDir);
        vec3 c = uSunCol * sh * (0.22 + 0.62 * sat((nl + 0.35) / 1.35)) + mix(uBounce, uHor, 0.55) * (0.62 + 0.55 * smoothstep(0.35, 0.75, n0));
        c += uSunCol * sh * pow(max(dot(-V, uSunDir), 0.0), 8.0) * 0.45 * smoothstep(0.62, 0.42, n0);
        if (under > 0.5) c = fogColor(-V) * 0.9;
        outColor = finish(applyFog(c, vW), a);
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 910; this.mesh.visible = false;
  }
  update(light) { const s = light.w.sea; this.uSea.value.y = s; this.mesh.visible = s > 0.02; }
}
void U;
