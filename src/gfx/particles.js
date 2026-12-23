// Partículas sin estado: la CPU solo escribe el nacimiento; el movimiento entero se calcula en la GPU.
import { THREE, U, mat, ALUD_GLSL } from './shared.js';
import { soplo } from '../world/viento.js';

export const P = { POLVO: 0, GRANO: 1, HUMO: 2, CHISPA: 3, CONFETI: 4, ALUD: 5, FUEGO: 6, VAHO: 7, CORTINA: 8, TERRON: 9, VELO: 10 };
//             rozamiento, gravedad, crece hasta ×, opacidad
const KIND = [[2.4, 0.9, 4.2, 0.42], [0.45, 9.0, 1.0, 1.0], [1.6, -0.7, 5.0, 0.30], [0.7, 9.0, 1.0, 1.0], [2.4, 2.4, 1.0, 1.0], [0.8, -0.15, 2.3, 0.85], [3.2, -1.2, 2.6, 0.9], [3.0, -0.35, 5.0, 0.085], [1.3, 8.0, 3.0, 0.70], [0.3, 9.0, 1.0, 1.0], [1.8, 0.95, 2.6, 0.46]];

const BL = 128; // las partículas se reparten por bloques: cada bloque nuevo ocupa el primero que esté libre y solo se dibuja hasta el último con alguna viva

export class Particles {
  constructor(max = 9000) {
    this.max = max; this.i = 0; this.lo = max; this.hi = 0; this.t = 0; this.k = 1; // k = densidad según calidad
    this.a = new Float32Array(max * 12); this.fin = new Float64Array(Math.ceil(max / BL)).fill(-1); // hora a la que muere la última de cada bloque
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
      vs: ALUD_GLSL + /* glsl */ `
      in vec4 aP, aV, aS; uniform float uNow;
      const vec4 KI[${KIND.length}] = vec4[${KIND.length}](${KIND.map((k) => `vec4(${k.map((v) => v.toFixed(2)).join(',')})`).join(',')});
      out vec2 vQ; out vec3 vW; out vec4 vL; flat out vec4 vI; flat out vec3 vSd; out float vG; flat out float vSz;
      uniform highp sampler2D uHeightT;
      int mi(int i){ i &= 4095; return i < 2048 ? i : 4095 - i; }
      void main(){
        float t = uNow - aP.w, u = t / aV.w;
        if (u < 0.0 || u >= 1.0) { gl_Position = vec4(3.0); return; }
        int k = int(aS.y); vec4 K = KI[k]; // la fracción lleva cuánto soplaba donde nació (de 0 a 5 veces el viento medio)
        float e = (1.0 - exp(-K.x * t)) / K.x;
        vec3 vt = vec3(0.0, -K.y / K.x, 0.0); vt.xz = uWind * fract(aS.y) * 5.0 * (k == 1 || k == 3 || k == 9 ? 0.07 : k == 10 ? 0.62 : 0.35);
        vec3 p = aP.xyz + aV.xyz * e + vt * (t - e);
        vec3 vel = aV.xyz * exp(-K.x * t) + vt * (1.0 - exp(-K.x * t));
        float sz = aS.x * mix(1.0, K.z, pow(u, 0.6));
        vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Uu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float a = k == 10 ? 0.0 : aS.z * 6.283 + (k == 4 ? t * 5.0 : (aS.z - 0.5) * t * (k == 9 ? 11.0 : 1.2)), c = cos(a), s = sin(a);
        vec2 q = position.xy; vec3 off;
        if (k == 8) { vec2 d = vec2(dot(vel, R), dot(vel, Uu)); float L = length(d); d = L > 0.01 ? d / L : vec2(0, 1); c = d.y; s = -d.x; q.y *= 1.0 + min(L * 0.09, 1.2); } // nieve lanzada: se alarga en el sentido en que vuela
        if (k == 10) q.y *= 1.7; // el velo cuelga: más alto que ancho
        if (k == 1 || k == 3) { // estelas cortas en el sentido del movimiento
          vec3 vv = vel - (k == 1 ? vec3(0.0) : vec3(0.0)); vec2 d = vec2(dot(vv, R), dot(vv, Uu)); float L = length(d); d = L > 0.01 ? d / L : vec2(0, 1);
          float len = sz + L * (k == 3 ? 0.022 : 0.0045); off = (R * d.x + Uu * d.y) * q.y * len + (R * -d.y + Uu * d.x) * q.x * sz;
        } else { q = vec2(q.x * c - q.y * s, q.x * s + q.y * c); if (k == 4) q.x *= cos(t * 9.0 + aS.z * 20.0); off = (R * q.x + Uu * q.y) * sz; }
        vW = p + off; vQ = position.xy;
        // Plano del suelo bajo la partícula: evita el corte recto al atravesarlo.
        { vec2 g = (p.xz + 4096.0) / 4.0 - 0.5; ivec2 i = ivec2(floor(g)); vec2 f = g - floor(g);
          float ha = texelFetch(uHeightT, ivec2(mi(i.x), mi(i.y)), 0).r, hb = texelFetch(uHeightT, ivec2(mi(i.x + 1), mi(i.y)), 0).r, hc = texelFetch(uHeightT, ivec2(mi(i.x), mi(i.y + 1)), 0).r, hd = texelFetch(uHeightT, ivec2(mi(i.x + 1), mi(i.y + 1)), 0).r;
          vec2 sl = vec2(mix(hb - ha, hd - hc, f.y), mix(hc - ha, hd - hb, f.x)) / 4.0;
          float gy = mix(mix(ha, hb, f.x), mix(hc, hd, f.x), f.y); vG = (vW.y - gy - dot(sl, off.xz)) / sqrt(1.0 + dot(sl, sl)) / max(sz, 0.02); gAlud = aludVer(p.xz, p.y - gy); }
        float d = distance(p, uCam);
        float al = K.w * smoothstep(0.0, k == 8 || k == 9 ? 0.015 : k == 0 ? 0.03 : 0.08, u) * (1.0 - smoothstep(k == 1 || k == 4 || k == 9 ? 0.8 : 0.25, 1.0, u)) * smoothstep(k == 1 ? 1.2 : 0.5, k == 1 ? 4.5 : k == 8 ? 9.0 : k == 10 ? 6.0 : 3.2, d - sz * 0.4) * aS.w;
        if (k == 0 || k == 8 || k == 10) { // el polvo que queda entre la cámara y el deportista se aclara para no taparle los colores
          vec3 hv = uHero - uCam, rp = p - uCam; float hl = length(hv), hz = dot(rp, hv) / hl; if (hl < 16.0) { vec3 lv = rp - hv * (hz / hl); lv.y = max(0.0, abs(lv.y + 0.15) - 0.35); al *= 1.0 - (k == 8 ? 0.75 : 0.9) * smoothstep((k == 8 ? 0.7 : 1.5) + sz, 0.25 + sz * 0.5, length(lv)) * smoothstep(0.3, -0.5, hz - hl); } // solo lo que cae justo encima de su cuerpo: el chorro del canto se ve entero
        }
        if (al < 0.003) { gl_Position = vec4(3.0); return; }
        vL = vec4(uSunCol * mountainSun(p.xz, 2.0) * (k > 7 && d < 60.0 ? 0.22 + 0.78 * castShadow(k == 10 ? vW : p, vec3(0.0, 1.0, 0.0)) : 1.0), al); // la nieve que cae bajo los árboles entra y sale del sol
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
        else if (k == 9) { // terrón: un trozo opaco con caras
          vec2 o = vec2(vI.y * 13.7, vI.y * 7.3); a = vL.a * smoothstep(0.90, 0.70, r + (texture(uNoiseT, vQ * 0.10 + o).g - 0.5) * 1.1); if (a < 0.02) discard;
          vec3 n = normalize(vec3(vQ.x * vI.w - vQ.y * vSd.z, vQ.x * vSd.z + vQ.y * vI.w, sqrt(max(0.05, 1.0 - r * r))) + vec3(texture(uNoiseT, vQ * 0.21 + o.yx).rg - 0.5, 0.0) * 1.6);
          float w = sat(dot(n, vec3(vSd.xy, vSz)) * 0.62 + 0.38); c = 0.92 * (vL.rgb * (0.30 + 0.70 * w * w) + ambient(normalize(n * mat3(viewMatrix) + vec3(0.0, 0.6, 0.0)), 1.0) * 1.12 + headlamp(vW, V) * 0.8); // tan pequeño que la luz lo atraviesa: nunca se ve oscuro
        }
        else {
          vec2 o = vec2(vI.y * 13.7, vI.y * 7.3), e = k == 10 ? vQ * vec2(1.25, 0.62) + vec2(0.0, vI.z * 0.8) : vQ; // el velo se deshilacha según cae
          float nz = texture(uNoiseT, e * 0.17 + o).g * 0.62 + texture(uNoiseT, e * 0.43 + o.yx).r * 0.38; if (k == 10) nz += (texture(uSnowT, vQ * vec2(0.55, 0.36) + o).b - 0.5) * 0.42;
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
          c = alb * vec3(0.97, 0.985, 1.0) * (vL.rgb * vec3(0.92, 0.98, 1.08) * (0.40 + 0.64 * wr * wr + bk * (k == 10 ? 2.6 : 0.9) * (1.0 - a)) + amS + headlamp(vW, V) * 0.8);
          if (k == 6) { float f = 1.0 - vI.z, h = pow(f, 11.0); c += mix(vec3(1.6, 0.35, 0.05), vec3(2.4, 1.6, 0.8), h) * h * 7.0; add = h * 0.9; } // llama al salir de la tobera y, enseguida, vapor blanco
        }
        vec3 o3 = finish(add > 0.0 ? applyFog(c, vW) : sinQuemar(applyFog(c, vW)), 1.0).rgb;
        outColor = vec4(o3 * a, a * (1.0 - add));
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 930;
  }
  /** ret: segundos que tarda en salir; sirve para encadenar caídas sin seguirlas. El viento que la lleva es el que sopla donde nace. */
  emit(kind, x, y, z, vx, vy, vz, size, life, alpha = 1, ret = 0) {
    const k = this.i, o = k * 12, a = this.a, b = (k / BL) | 0; this.fin[b] = Math.max(this.fin[b], this.t + ret + life);
    if ((this.i = k + 1) % BL === 0 || this.i >= this.max) { const n = this.fin.length; let j = 0; while (j < n && this.fin[j] >= this.t) j++; this.i = j < n ? j * BL : ((b + 1) % n) * BL; this.fin[(this.i / BL) | 0] = -1; }
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = this.t + ret; a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = life; a[o + 8] = size; a[o + 9] = kind + Math.min(0.98, soplo(x, z) * 0.2); a[o + 10] = Math.random(); a[o + 11] = alpha;
    if (k < this.lo) this.lo = k; if (k + 1 > this.hi) this.hi = k + 1;
  }
  clear() { for (let i = 0; i < this.max; i++) this.a[i * 12 + 3] = -1e3; this.lo = 0; this.hi = this.max; this.fin.fill(-1); }
  update(dt) {
    this.t += dt; this.uNow.value = this.t; let n = this.fin.length; while (n && this.fin[n - 1] < this.t) n--; this.mesh.visible = n > 0; this.mesh.geometry.instanceCount = Math.min(this.max, n * BL);
    if (this.hi > this.lo) { this.buf.addUpdateRange(this.lo * 12, (this.hi - this.lo) * 12); this.buf.needsUpdate = true; this.lo = this.max; this.hi = 0; }
  }
}

/** Copos delante de la cámara, en dos capas: los de cerca y los que llenan el fondo. Se estiran con la velocidad relativa; con buen tiempo quedan unos cristales flotando. */
export class Snowfall {
  constructor(n = 15000) {
    this.n = n; const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4);
    for (let i = 0; i < a.length; i++) a[i] = Math.random();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4));
    this.uD = { value: new THREE.Vector3() }; this.uV = { value: new THREE.Vector3() }; this.uK = { value: 0 };
    this.mesh = new THREE.Mesh(g, mat({
      uniforms: { uD: this.uD, uV: this.uV, uK: this.uK }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vs: /* glsl */ `
      in vec4 aS; uniform vec3 uD, uV; uniform float uK; uniform highp sampler2D uHeightT;
      out vec2 vQ; out vec3 vW; out vec4 vC; flat out float vB;
      void main(){
        vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), F = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        float nv = smoothstep(0.05, 0.35, uK), lejos = step(0.42, fract(aS.w * 17.31)) * step(0.1, uK); // con buen tiempo son cristales de hielo, no copos
        vec3 B = mix(vec3(26.0, 18.0, 26.0), vec3(104.0, 54.0, 104.0), lejos), o = uCam + F * mix(mix(0.0, 10.5, nv), 46.0, lejos);
        vec3 d = uD + vec3(sin(uTime * 0.9 + aS.w * 40.0), 0.0, cos(uTime * 0.7 + aS.w * 31.0)) * mix(0.35, 0.8, lejos);
        vec3 q = mod(aS.xyz * B + d - o, B) - B * 0.5, p = o + q, e = abs(q) / B; float dist = distance(p, uCam);
        vec2 v = vec2(dot(uV, R), dot(uV, Y)); float L = length(v); v = L > 0.01 ? v / L : vec2(0, 1);
        float s = mix(0.007, 0.016, aS.w * aS.w) * mix(0.65, 1.0 + uK * 0.5, nv); vB = smoothstep(4.0, 0.8, dist) * nv; // muy cerca se desenfocan
        s = max(s, dist * 0.00082) * (1.0 + vB * 2.2);
        float raf = smoothstep(0.6, 1.0, uK), rf = step(0.978, fract(aS.w * 53.7)) * lejos * step(0.01, raf), largo = 1.0; // con ventisca, alguno es una racha entera de nieve arrastrada
        if (rf > 0.5) { s = mix(1.5, 3.6, aS.x); largo = 2.4; vB = 2.0 + aS.x; }
        vW = p + (R * v.x + Y * v.y) * position.y * (s * largo + L * mix(0.0012, mix(0.0060, 0.0100, raf), nv)) + (R * -v.y + Y * v.x) * position.x * s; vQ = position.xy;
        float tw = mix(pow(0.5 + 0.5 * sin(uTime * 7.0 + aS.w * 90.0), 6.0) * 1.3, 1.0, smoothstep(0.1, 0.3, uK));
        float al = smoothstep(mix(2.2, 0.6, nv), mix(7.5, 2.2, nv), dist) * (1.0 - smoothstep(0.36, 0.5, max(e.x, max(e.y, e.z)))) * mix(1.0, smoothstep(9.0, 20.0, dist) * 0.8, lejos) * tw / ((1.0 + L * 0.02) * (1.0 + min(vB, 1.0) * 3.0));
        ivec2 c = clamp(ivec2((p.xz + 4096.0) / 4.0), ivec2(0), ivec2(2047)); float alto = p.y - texelFetch(uHeightT, c, 0).r; vec3 V = normalize(uCam - p); // la farola solo alumbra los copos que pasan bajo su cono
        if (rf > 0.5) al = 0.34 * raf * smoothstep(5.0, 18.0, dist) * (1.0 - smoothstep(0.34, 0.5, max(e.x, max(e.y, e.z)))) * smoothstep(0.2 * s, 1.3 * s, alto) * smoothstep(26.0, 10.0, alto);
        vC = vec4((uSunCol * mountainSun(p.xz, 3.0) * 0.8 + mix(uBounce, uHor, 0.6)) * (0.95 + 0.30 * cerrado()) + farolas(p, V) * 1.5 * smoothstep(9.0, 3.5, alto) + frontal(p, V), al * 0.9);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: 'in vec2 vQ; in vec3 vW; in vec4 vC; flat in float vB; void main(){ float r = length(vQ), a = vC.a; if (vB > 1.5) a *= smoothstep(1.0, 0.1, r) * smoothstep(0.34, 0.74, texture(uNoiseT, vQ.yx * vec2(0.22, 0.09) + vB * 7.3).g * 0.65 + texture(uNoiseT, vQ.yx * vec2(0.55, 0.20) + vB * 3.1).r * 0.35); else a *= smoothstep(1.0, mix(0.35, 0.72, vB), r); outColor = vec4(finish(vC.rgb, 1.0).rgb * a, a); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 940; this.k = 1; this.pc = null;
  }
  /** so: cuántas veces el viento medio sopla donde está la cámara. */
  update(dt, light, cam, so = 1) {
    const s = light.w.snow, B = [104, 54, 104], f = 1.1 + s * 1.4, d = this.uD.value, wx = light.windX * 0.75 * so, wz = light.windZ * 0.75 * so;
    d.x = (d.x + wx * dt) % B[0]; d.y = (d.y - f * dt) % B[1]; d.z = (d.z + wz * dt) % B[2];
    if (this.pc && dt > 0) { const v = this.uV.value, k = 1 - Math.exp(-14 * dt); v.x += (wx - (cam.position.x - this.pc.x) / dt - v.x) * k; v.y += (-f - (cam.position.y - this.pc.y) / dt - v.y) * k; v.z += (wz - (cam.position.z - this.pc.z) / dt - v.z) * k; if (v.lengthSq() > 14000) v.setLength(118); }
    (this.pc ||= new THREE.Vector3()).copy(cam.position);
    this.uK.value = s; this.mesh.geometry.instanceCount = Math.floor(this.n * this.k * (0.012 + 0.988 * Math.min(1, s * 1.7)));
  }
}

void U;
