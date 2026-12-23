// Partículas sin estado: la CPU solo escribe el nacimiento; el movimiento entero se calcula en la GPU.
import { THREE, U, mat, ALUD_GLSL } from './shared.js';
import { soplo, VIENTO_GLSL } from '../world/viento.js';

export const P = { POLVO: 0, GRANO: 1, HUMO: 2, CHISPA: 3, CONFETI: 4, ALUD: 5, FUEGO: 6, VAHO: 7, CORTINA: 8, TERRON: 9, VELO: 10 };
//             rozamiento, gravedad, crece hasta ×, opacidad
const KIND = [[2.4, 0.9, 4.6, 0.56], [0.45, 9.0, 1.0, 1.0], [1.6, -0.7, 5.0, 0.30], [0.7, 9.0, 1.0, 1.0], [2.4, 2.4, 1.0, 1.0], [0.8, -0.15, 2.3, 0.85], [3.2, -1.2, 2.6, 0.9], [3.0, -0.35, 5.0, 0.085], [1.3, 8.0, 3.2, 0.80], [0.3, 9.0, 1.0, 1.0], [1.8, 0.95, 2.6, 0.46]];

// Luz de las lámparas en algo suelto en el aire, por vértice. A contraluz los granos la mandan casi toda hacia delante y la nube se enciende; lo que pasa por encima de la lámpara se queda a oscuras.
const LAMPARAS = /* glsl */ `
vec3 lamparas(vec3 p, vec3 V, float alto, float contra){
  if (uLuces < 0.01) return vec3(0.0);
  vec3 s = farolas(p, vec3(0.0)) * smoothstep(17.0, 9.0, alto), c = vec3(0.0);
  for (int i = 0; i < LUCES; i++) {
    if (uLzP[i].w <= 0.0) continue; vec2 e = p.xz - uLzQ[i].xy; float q = dot(e, e) * uLzQ[i].z; if (q > 9.0) continue;
    vec3 L = normalize(uLzP[i].xyz - p); float f = max(-dot(V, L), 0.0); f *= f; c += uLzC[i].rgb * charco(q) * uLzQ[i].w * uLzP[i].w * (f * f * contra - 0.8 * smoothstep(0.12, -0.12, L.y));
  }
  return max(s + c * uLuces * 1.5, 0.0);
}
`;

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
      vs: ALUD_GLSL + LAMPARAS + /* glsl */ `
      in vec4 aP, aV, aS; uniform float uNow;
      const vec4 KI[${KIND.length}] = vec4[${KIND.length}](${KIND.map((k) => `vec4(${k.map((v) => v.toFixed(2)).join(',')})`).join(',')});
      out vec2 vQ; out vec3 vW; out vec4 vL; out vec3 vZ; flat out vec4 vI; flat out vec3 vSd; out float vG; flat out float vSz;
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
          vec3 hv = uHero - uCam, rp = p - uCam; float hl = length(hv), hz = dot(rp, hv) / hl; if (hl < 16.0) { vec3 lv = rp - hv * (hz / hl); lv.y = max(0.0, abs(lv.y + 0.15) - 0.35); al *= 1.0 - (k == 8 ? 0.75 : 0.9) * smoothstep(k == 8 ? 0.7 + sz : 0.9 + 0.8 * sz, 0.25 + sz * 0.5, length(lv)) * smoothstep(0.45, -0.45, hz - hl); } // solo lo que cae justo encima de su cuerpo: el chorro del canto se ve entero
        }
        if (al < 0.003) { gl_Position = vec4(3.0); return; }
        float hon = k == 0 || k == 8 || k == 10 ? mix(k == 8 ? 0.62 : 0.50, 1.0, smoothstep(0.0, 0.55 + 0.9 * sz, vG * max(sz, 0.02))) : 1.0; // lo de abajo queda a la sombra de la propia nube
        vL = vec4(uSunCol * hon * mountainSun(p.xz, 2.0) * (k > 7 && d < 60.0 ? 0.22 + 0.78 * castShadow(k == 10 ? vW : p, vec3(0.0, 1.0, 0.0)) : 1.0), al); // la nieve que cae bajo los árboles entra y sale del sol
        vI = vec4(float(k), aS.z, u, cos(a)); vSd = vec3(dot(uSunDir, R), dot(uSunDir, Uu), sin(a)); vSz = dot(uSunDir, vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));
        { vec3 V = normalize(uCam - p), N = normalize(V + vec3(0.0, 1.6, 0.0)); bool nube = k == 0 || k == 8 || k == 10; vZ = lamparas(p, V, 0.0, nube || k == 1 ? 3.2 : 1.2) * (nube ? 0.5 + 1.1 * hon : 1.15) + frontal(p, N) + (uFocos > 0.5 ? focos(p, N) : vec3(0.0)); } // el polvo reparte la luz de las lámparas hacia todas partes: se ve casi tan claro como la nieve que hay debajo
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: /* glsl */ `
      in vec2 vQ; in vec3 vW; in vec4 vL; in vec3 vZ; flat in vec4 vI; flat in vec3 vSd; in float vG; flat in float vSz;
      void main(){
        int k = int(vI.x + 0.5); float r = length(vQ), a, add = 0.0; vec3 c;
        vec3 V = normalize(uCam - vW), amb = mix(uBounce, uHor, 0.6);
        if (k == 1) { a = vL.a * pow(max(0.0, 1.0 - r * r), 1.6); c = 0.9 * (vL.rgb * 0.75 + amb + vZ); }
        else if (k == 3) { a = vL.a * smoothstep(1.0, 0.0, abs(vQ.x)) * smoothstep(1.0, 0.2, abs(vQ.y)); c = vec3(2.6, 1.1, 0.25) * 5.0 * (1.0 - vI.z); add = 1.0; }
        else if (k == 4) { a = vL.a * step(abs(vQ.y), 0.55); float h = fract(vI.y * 7.0); vec3 t = h < 0.25 ? vec3(0.75, 0.05, 0.03) : h < 0.5 ? vec3(0.9, 0.6, 0.03) : h < 0.75 ? vec3(0.03, 0.3, 0.65) : vec3(0.9); c = t * (vL.rgb * 0.8 + amb) + t * uNight * 0.6; }
        else if (k == 9) { // terrón: un trozo opaco con caras
          vec2 o = vec2(vI.y * 13.7, vI.y * 7.3); a = vL.a * smoothstep(0.90, 0.70, r + (texture(uNoiseT, vQ * 0.10 + o).g - 0.5) * 1.1); if (a < 0.02) discard;
          vec3 n = normalize(vec3(vQ.x * vI.w - vQ.y * vSd.z, vQ.x * vSd.z + vQ.y * vI.w, sqrt(max(0.05, 1.0 - r * r))) + vec3(texture(uNoiseT, vQ * 0.21 + o.yx).rg - 0.5, 0.0) * 1.6);
          float w = sat(dot(n, vec3(vSd.xy, vSz)) * 0.62 + 0.38); c = 0.92 * (vL.rgb * (0.30 + 0.70 * w * w) + ambient(normalize(n * mat3(viewMatrix) + vec3(0.0, 0.6, 0.0)), 1.0) * 1.12 + vZ); // tan pequeño que la luz lo atraviesa: nunca se ve oscuro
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
          float wr = sat((dot(n, S) + 0.7) / 1.7), bk = pow(max(dot(-V, uSunDir), 0.0), 4.0);
          float alb = k == 2 ? 0.30 : k == 6 ? 0.74 : 0.88;
          // La luz del cielo entra azul en las sombras del polvo; los pliegues profundos se oscurecen.
          vec3 wn = normalize(vec3(n.x * viewMatrix[0][0] + n.y * viewMatrix[0][1] + n.z * viewMatrix[0][2], n.x * viewMatrix[1][0] + n.y * viewMatrix[1][1] + n.z * viewMatrix[1][2], n.x * viewMatrix[2][0] + n.y * viewMatrix[2][1] + n.z * viewMatrix[2][2]));
          vec3 amS = k == 2 || k == 6 ? amb * (0.72 + 0.28 * n.y) : ambient(normalize(wn + vec3(0.0, 0.5, 0.0)), 0.78 + 0.34 * nz);
          c = alb * vec3(0.97, 0.985, 1.0) * (vL.rgb * vec3(0.92, 0.98, 1.08) * (0.36 + 0.68 * wr * wr + bk * (k == 10 ? 2.6 : k == 0 || k == 8 ? mix(1.9, 0.45, sat(a * 1.4)) : 0.9 * (1.0 - a))) + amS + vZ * (k == 0 || k == 8 ? mix(1.12, 0.80, sat(a * 1.5)) * (0.80 + 0.40 * nz) : 1.0));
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

/** Copos delante de la cámara, en dos capas: los de cerca y los que llenan el fondo. Se estiran con la velocidad relativa. Con buen tiempo el aire no está vacío: quedan cristales de hielo diminutos, la mayoría al alcance de la mano, que solo se ven cuando una cara devuelve el sol, un foco o el frontal, y que al correr pasan rozando. */
export class Snowfall {
  constructor(n = 15000) {
    this.n = n; const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4);
    for (let i = 0; i < a.length; i++) a[i] = Math.random();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4));
    this.uD = { value: new THREE.Vector3() }; this.uV = { value: new THREE.Vector3() }; this.uK = { value: 0 };
    this.mesh = new THREE.Mesh(g, mat({
      uniforms: { uD: this.uD, uV: this.uV, uK: this.uK }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vs: LAMPARAS + /* glsl */ `
      in vec4 aS; uniform vec3 uD, uV; uniform float uK, uPix; uniform highp sampler2D uHeightT;
      out vec2 vQ; out vec3 vW; out vec4 vC; flat out float vB;
      void main(){
        vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), F = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        float nv = smoothstep(0.05, 0.35, uK), lejos = step(0.42, fract(aS.w * 17.31)) * step(0.1, uK), ante = step(0.985, fract(aS.w * 91.7)) * step(0.1, uK); bool roce = uK < 0.1 && fract(aS.w * 17.31) > 0.30; // con buen tiempo son cristales de hielo, no copos
        vec3 B = mix(vec3(26.0, 18.0, 26.0), vec3(104.0, 54.0, 104.0), lejos), o = uCam + F * mix(mix(0.0, 10.5, nv), 46.0, lejos);
        if (roce) { B = vec3(10.0, 6.0, 10.0); o = uCam + F * 3.8; }
        if (ante > 0.5) { B = vec3(4.0, 2.5, 4.0); o = uCam + F * 1.5; lejos = 0.0; } // unos pocos pasan rozando el objetivo
        vec3 d = uD + vec3(sin(uTime * 0.9 + aS.w * 40.0), 0.0, cos(uTime * 0.7 + aS.w * 31.0)) * mix(0.35, 0.8, lejos);
        vec3 q = mod(aS.xyz * B + d - o, B) - B * 0.5, p = o + q, e = abs(q) / B; float dist = distance(p, uCam);
        vec3 rp = p - uCam; vec2 v = vec2(dot(uV, R), dot(uV, Y)) - vec2(dot(rp, R), dot(rp, Y)) / max(dot(rp, F), 0.4) * dot(uV, F); float L = min(length(v), 60.0); v = L > 0.01 ? normalize(v) : vec2(0, 1); // lo que corre por la imagen: al ir deprisa los copos se abren desde el punto al que se va
        float s = mix(0.007, 0.016, aS.w * aS.w) * mix(0.65, 1.35 + uK * 0.45, nv); vB = smoothstep(4.5, 0.8, dist) * nv; // muy cerca se desenfocan
        s = max(roce ? s * 0.42 : s, dist * mix(0.00092, 0.00105, nv)) * (1.0 + vB * 2.2);
        float raf = smoothstep(0.6, 1.0, uK), rf = step(0.978, fract(aS.w * 53.7)) * lejos * step(0.01, raf), largo = 1.0; // con ventisca, alguno es una racha entera de nieve arrastrada
        if (ante > 0.5) { s = 0.004 + 0.030 * dist * smoothstep(1.9, 0.5, dist) + dist * 0.0022; vB = 1.0; }
        if (rf > 0.5) { s = mix(1.5, 3.6, aS.x); largo = 2.4; vB = 2.0 + aS.x; }
        float me = dist * uPix * 0.95, fino = min(1.0, s / me); s = max(s, me); // lo que no llega a dos píxeles de ancho se pinta con dos y más tenue: así no sale a puntos
        vW = p + (R * v.x + Y * v.y) * position.y * (s * largo + L * mix(roce ? 0.0034 : 0.0012, mix(0.0080, 0.0130, raf), nv) * (ante > 0.5 ? 0.30 : 1.0)) + (R * -v.y + Y * v.x) * position.x * s; vQ = position.xy;
        float gi = 0.5 + 0.5 * sin(uTime * 7.0 + aS.w * 90.0), tw = mix(pow(gi, mix(6.0, 14.0, uNight)) * 1.3, 1.0, smoothstep(0.1, 0.3, uK)), bri = 1.0 + 9.0 * uNight * tw * (1.0 - smoothstep(0.02, 0.2, uK)); // polvo de diamante: las caras del cristal devuelven la luna y las lámparas un instante
        vec3 V = normalize(uCam - p); float raso = 1.0 - nv, sol = mountainSun(p.xz, 3.0); if (raso > 0.5) { sol *= castShadow(p, vec3(0.0, 1.0, 0.0)) * (0.7 + 7.0 * pow(max(-dot(V, uSunDir), 0.0), 9.0)); tw = mix(tw, 0.9, 0.75 * smoothstep(5.0, 22.0, L)) * mix(0.62, 1.0, smoothstep(2.0, 16.0, L)); } // mirando hacia el sol se encienden; parado son un destello aquí y allá y al correr, rayitas
        float al = smoothstep(roce ? 0.45 : mix(2.2, 0.6, nv), roce ? 1.5 : mix(7.5, 2.2, nv), dist) * (1.0 - smoothstep(0.36, 0.5, max(e.x, max(e.y, e.z)))) * mix(1.0, smoothstep(9.0, 20.0, dist) * 0.8, lejos) * tw / ((1.0 + L * 0.02) * (1.0 + min(vB, 1.0) * 3.0));
        ivec2 c = clamp(ivec2((p.xz + 4096.0) / 4.0), ivec2(0), ivec2(2047)); float alto = p.y - texelFetch(uHeightT, c, 0).r; vec3 hv = uHero - uCam; float hl = length(hv), hz = dot(p - uCam, hv) / hl; if (hl < 16.0 && hz < hl) al *= mix(0.25, 1.0, smoothstep(0.35, 1.0, length(p - uCam - hv * (hz / hl)))); // delante del deportista casi no se ven
        if (ante > 0.5) al = mix(0.50, 0.15, smoothstep(1.9, 0.5, dist)) * smoothstep(0.30, 0.55, dist) * (1.0 - smoothstep(0.38, 0.5, max(e.x, max(e.y, e.z)))) / (1.0 + L * 0.02);
        if (rf > 0.5) al = 0.34 * raf * smoothstep(5.0, 18.0, dist) * (1.0 - smoothstep(0.34, 0.5, max(e.x, max(e.y, e.z)))) * smoothstep(0.2 * s, 1.3 * s, alto) * smoothstep(26.0, 10.0, alto);
        al *= roce ? fino * 0.62 : mix(1.0, fino, 0.8); vC = vec4(bri * ((uSunCol * sol * 0.8 + mix(uBounce, uHor, 0.6)) * (0.95 + 0.30 * cerrado()) + lamparas(p, V, alto, 2.2) * 1.5 + frontal(p, V) * 1.4), al * 0.9);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: 'in vec2 vQ; in vec3 vW; in vec4 vC; flat in float vB; void main(){ float r = length(vQ), a = vC.a; if (vB > 1.5) a *= smoothstep(1.0, 0.1, r) * smoothstep(0.34, 0.74, texture(uNoiseT, vQ.yx * vec2(0.22, 0.09) + vB * 7.3).g * 0.65 + texture(uNoiseT, vQ.yx * vec2(0.55, 0.20) + vB * 3.1).r * 0.35); else a *= smoothstep(1.0, mix(0.35, 0.72, vB), r); outColor = vec4(finish(vC.rgb, 1.0).rgb * a, a); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 940; this.k = 1; this.pc = null; this.mesh.add((this.cintas = new Cintas()).mesh);
  }
  /** so: cuántas veces el viento medio sopla donde está la cámara. */
  update(dt, light, cam, so = 1) {
    const s = light.w.snow, B = [104, 54, 104], f = 1.1 + s * 1.4, d = this.uD.value, wx = light.windX * 0.75 * so, wz = light.windZ * 0.75 * so;
    d.x = (d.x + wx * dt) % B[0]; d.y = (d.y - f * dt) % B[1]; d.z = (d.z + wz * dt) % B[2];
    if (this.pc && dt > 0) { const v = this.uV.value, k = 1 - Math.exp(-14 * dt); v.x += (wx - (cam.position.x - this.pc.x) / dt - v.x) * k; v.y += (-f - (cam.position.y - this.pc.y) / dt - v.y) * k; v.z += (wz - (cam.position.z - this.pc.z) / dt - v.z) * k; if (v.lengthSq() > 14000) v.setLength(118); }
    (this.pc ||= new THREE.Vector3()).copy(cam.position); this.cintas.update(light, this.k);
    this.uK.value = s; this.mesh.geometry.instanceCount = Math.floor(this.n * this.k * (0.052 + 0.045 * light.night + (0.948 - 0.045 * light.night) * Math.min(1, s * 1.7)));
  }
}

/** Cintas de nieve que el viento arrastra a ras de suelo: tiras largas que siguen el terreno, corren con la racha y se deshilachan. Sin estado: todo se calcula en la tarjeta; donde no sopla no se dibuja nada. */
export class Cintas {
  constructor(n = 260, tramos = 9) {
    this.n = n; const g = new THREE.InstancedBufferGeometry(), v = [], ix = [], a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random();
    for (let i = 0; i <= tramos; i++) { v.push(i / tramos, -1, 0, i / tramos, 1, 0); if (i < tramos) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4));
    this.mesh = new THREE.Mesh(g, mat({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vs: VIENTO_GLSL + LAMPARAS + /* glsl */ `
      in vec4 aS; uniform highp sampler2D uHeightT; out vec3 vQ; out vec3 vW, vL; out vec2 vI;
      int mi(int i){ i &= 4095; return i < 2048 ? i : 4095 - i; }
      float al4(ivec2 i){ return texelFetch(uHeightT, ivec2(mi(i.x), mi(i.y)), 0).r; }
      vec3 suelo(vec2 q){ vec2 e = (q + 4096.0) / 4.0 - 0.5; ivec2 i = ivec2(floor(e)); vec2 f = e - floor(e); float a = al4(i), b = al4(i + ivec2(1, 0)), c = al4(i + ivec2(0, 1)), d = al4(i + 1); return vec3(mix(mix(a, b, f.x), mix(c, d, f.x), f.y), vec2(mix(b - a, d - c, f.y), mix(c - a, d - b, f.x)) / 4.0); }
      void main(){
        const float T = 76.0; float vv = max(length(uWind), 0.01), pa = 0.55 + 0.40 * aS.z; vec2 w = uWind / vv, n = vec2(-w.y, w.x);
        vec2 c = mod(aS.xy * T + uRacha.xy * pa - uCam.xz, T) - T * 0.5 + uCam.xz; float ra = racha(c), d = distance(c, uCam.xz);
        float kw = min(1.0, max(uDrift.z, 0.30 * smoothstep(2350.0, 3000.0, uCam.y) * step(0.001, uDrift.z)) * (0.45 + 0.75 * ra) + 0.55 * ra * smoothstep(4.0, 11.0, vv * (1.0 + 0.7 * uRacha.w)));
        vec4 m = texture(uMaskT, c / 8192.0 + 0.5); float al = kw * (0.55 + 0.45 * aS.x) * smoothstep(1.8, 6.0, d) * (1.0 - smoothstep(0.30 * T, 0.47 * T, d)) * (1.0 - smoothstep(0.3, 0.8, m.r)) * (1.0 - 0.8 * smoothstep(0.1, 0.5, m.b));
        if (al < 0.02) { gl_Position = vec4(3.0); return; }
        float t = position.x, len = mix(5.0, 14.0, aS.w), x = (t - 0.5) * len, onda = sin(x * 0.60 + uTime * 2.3 + aS.w * 40.0) * 0.22 + sin(x * 0.23 - uTime * 1.2 + aS.z * 30.0) * 0.60; vec2 q = c + w * x + n * onda;
        vec3 g = suelo(q), A = normalize(vec3(w.x, dot(g.yz, w), w.y)); float a = mix(0.10, 0.30, aS.x) * (0.55 + 0.45 * sin(t * 3.1416)); vec3 p = vec3(q.x, g.x + 0.06 + a * 0.75 + 0.05 * sin(x * 0.9 + uTime * 3.1 + aS.y * 20.0), q.y);
        vec3 F = p - uCam; float D = length(F); F /= D; vec3 B = cross(A, F); float bl = length(B); B *= (B.y < 0.0 ? -1.0 : 1.0) / max(bl, 0.05);
        vec3 hv = uHero - uCam; float hl = length(hv), hz = dot(p - uCam, hv) / hl; if (hl < 16.0) al *= 1.0 - 0.9 * smoothstep(1.7, 0.5, length(p - uCam - hv * (hz / hl))) * smoothstep(0.5, -0.4, hz - hl); // nunca por delante del deportista
        vW = p + B * position.y * a; vQ = vec3(x, position.y, sin(t * 3.1416)); vI = vec2(aS.y, al * smoothstep(0.08, 0.40, bl) * smoothstep(1.4, 4.0, D)); vec3 V = -F;
        vL = uSunCol * mountainSun(c, 0.5) * castShadow(p, vec3(0.0, 1.0, 0.0)) * (0.66 + 1.9 * pow(max(-dot(V, uSunDir), 0.0), 5.0)); vL += lamparas(p, V, 0.0, 2.6) + frontal(p, normalize(V + vec3(0.0, 1.6, 0.0)));
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: /* glsl */ `
      in vec3 vQ; in vec3 vW, vL; in vec2 vI; // vQ: metros a lo largo, de lado a lado (-1 a 1) y cuánto falta para las puntas
      void main(){
        float y = 1.0 - vQ.y * vQ.y, n = texture(uNoiseT, vec2(vQ.x * 0.045 - uTime * 0.33, vQ.y * 0.10 + vI.x * 9.0)).g * 0.6 + texture(uNoiseT, vec2(vQ.x * 0.130 - uTime * 0.72, vQ.y * 0.24 + vI.x * 5.0)).r * 0.4; // hebras que corren más que la propia cinta
        float a = 0.74 * vI.y * y * sqrt(max(y, 0.0)) * smoothstep(0.0, 0.55, vQ.z) * smoothstep(0.34, 0.66, n); if (a < 0.004) discard;
        vec3 c = 0.88 * (vL + ambient(vec3(0.0, 1.0, 0.0), 1.0)); outColor = vec4(finish(sinQuemar(applyFog(c, vW)), 1.0).rgb * a, a);
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 904;
  }
  /** k: densidad según calidad (la misma que los copos). Sin viento que la mueva, ni se manda. */
  update(L, k) { this.mesh.geometry.instanceCount = Math.floor(this.n * Math.min(1, 0.15 + k)); this.mesh.visible = Math.hypot(L.windX, L.windZ) > 0.6; }
}

void U;
