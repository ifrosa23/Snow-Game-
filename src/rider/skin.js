// Dibujo de personajes por lotes: huesos y paletas en texturas, una llamada por prenda y nivel de detalle.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { SHADOW_LAYER } from '../gfx/shadows.js';
import { BONES } from './body.js';

const W = BONES * 3 + 1; // tres filas por hueso + un texel de datos (altura sobre el suelo, nieve pegada, brillo)

const SKIN_VS = /* glsl */ `
in vec4 aK, aW; in float aZ, aId;
uniform highp sampler2D uBones;
vec3 skinP(vec3 q, int id){
  vec4 P = vec4(q, 1.0); vec3 r = vec3(0.0); float s = 0.0;
  for (int j = 0; j < 4; j++) { float w = aW[j]; if (w < 0.004) break; s += w; int k = int(aK[j] + 0.5) * 3; r += w * vec3(dot(texelFetch(uBones, ivec2(k, id), 0), P), dot(texelFetch(uBones, ivec2(k + 1, id), 0), P), dot(texelFetch(uBones, ivec2(k + 2, id), 0), P)); }
  return r / s;
}
vec3 skinN(vec3 q, int id){
  vec3 r = vec3(0.0);
  for (int j = 0; j < 4; j++) { float w = aW[j]; if (w < 0.004) break; int k = int(aK[j] + 0.5) * 3; r += w * vec3(dot(texelFetch(uBones, ivec2(k, id), 0).xyz, q), dot(texelFetch(uBones, ivec2(k + 1, id), 0).xyz, q), dot(texelFetch(uBones, ivec2(k + 2, id), 0).xyz, q)); }
  return r;
}`;

export class Skins {
  constructor(max = 56) {
    this.max = max; this.group = new THREE.Group(); this.parts = new Map();
    this.bones = new Float32Array(W * max * 4); this.pal = new Uint8Array(16 * max * 4);
    const T = (d, w, type) => { const t = new THREE.DataTexture(d, w, max, THREE.RGBAFormat, type); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
    this.tB = T(this.bones, W, THREE.FloatType); this.tP = T(this.pal, 16, THREE.UnsignedByteType);
    const uniforms = { uBones: { value: this.tB }, uPal: { value: this.tP } };
    const make = (membrane) => mat({
      uniforms, side: membrane ? THREE.DoubleSide : THREE.FrontSide,
      vs: SKIN_VS + /* glsl */ `
      out vec3 vW, vN, vB, vG; out vec4 vX; flat out ivec2 vI;
      uniform float uFlap;
      void main(){
        int id = int(aId + 0.5);
        vec3 q = position;
        ${membrane ? 'q.z += sin(uTime * 31.0 + q.y * 21.0 + q.x * 17.0) * 0.008 * smoothstep(0.16, 0.3, abs(q.x) + 0.1);' : ''}
        vW = skinP(q, id); vN = skinN(normal, id); vB = position; vG = normal; vI = ivec2(int(aZ + 0.5), id);
        vX = texelFetch(uBones, ivec2(${W - 1}, id), 0);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: LIT + /* glsl */ `
      uniform sampler2D uPal;
      in vec3 vW, vN, vB, vG; in vec4 vX; flat in ivec2 vI;
      vec4 pal(int z){ return texelFetch(uPal, ivec2(z, vI.y), 0); }
      vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
      float vor(vec2 p){ vec2 c = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(i, j), r = o + 0.15 + 0.7 * hash32(c + o).xy - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
      void main(){
        int z = vI.x; vec4 pc = pal(z), pr = pal(15); vec3 a = lin(pc.rgb), b = vB, n = normalize(vN), g = normalize(vG);
        ${membrane ? 'if (!gl_FrontFacing) { n = -n; g = -g; }' : ''}
        int pt = int(pr.r * 255.0 + 0.5);
        float rough = 0.85, spec = 0.10, ao = 0.72 + 0.28 * smoothstep(-0.7, 0.5, n.y);
        float an = atan(b.x, b.z);
        vec3 ac = lin(pal(10).rgb);
        bool cloth = z <= 1 || z == 9 || z == 10;
        if (cloth) {
          // Arrugas de la tela
          vec2 uv = abs(b.x) > 0.23 ? vec2(b.z * 1.4 + b.x * 0.6, b.x * 1.1 - b.y * 0.8) : vec2(an * 0.16, b.y * 0.55);
          vec2 w = texture(uDetSlopeT, uv * 1.9 + float(vI.y) * 0.13).rg * 2.0 - 1.0;
          n = normalize(n + vec3(w.x, w.y, -w.x) * 0.30);
          ao *= 0.92 + 0.10 * w.y;
        }
        if (z == 0) {
          float ax = abs(b.x);
          if (pt == 0) { float y0 = 1.335 + 0.10 * smoothstep(0.0, 0.2, ax); a = mix(a, ac, smoothstep(y0 - 0.002, y0 + 0.002, b.y) * step(ax, 0.30)); a = mix(a, ac, step(0.44, ax) * step(ax, 0.485)); }
          else if (pt == 1) { float s = b.y + b.x * 0.5; vec3 c2 = lin(pal(4).rgb), c3 = lin(pal(8).rgb); a = mix(a, ac, step(1.20, s) * step(s, 1.262)); a = mix(a, c2, step(1.262, s) * step(s, 1.312)); a = mix(a, c3, step(1.312, s) * step(s, 1.35)); }
          else if (pt == 2) { float k = texture(uNoiseT, b.xy * 1.1 + 0.3).g * 0.6 + texture(uNoiseT, b.zy * 1.7).g * 0.4; a = mix(a, ac, smoothstep(0.515, 0.525, k)); a *= mix(1.0, 0.35, smoothstep(0.40, 0.39, k)); }
          else if (pt == 3) a = mix(a, ac, smoothstep(0.10, 0.13, vor(vec2(an * 1.7 + b.x * 5.0, b.y * 7.5))));
          else if (pt == 4) a = mix(ac, a, smoothstep(0.92, 1.38, b.y + ax * 0.3));
          else if (pt == 5) { vec2 q = vec2(an * 0.17 + b.x, b.y) * 11.0; vec2 k = step(vec2(0.5), fract(q)); a = mix(a, ac, (k.x + k.y) * 0.5); }
          else if (pt == 6) { float s = step(0.5, fract((b.y + ax * 0.35 + 0.02 * sin(an * 5.0 + b.y * 31.0)) * 7.5)); a = mix(a, ac, s); }
          if (pr.g > 0.5) { // plumas: acolchado por franjas
            float q = (b.y - ax * 0.62 * step(0.2, ax)) * 15.5, s = fract(q); n = normalize(n + vec3(0.0, (s - 0.5) * 0.95, 0.0)); ao *= 0.72 + 0.28 * smoothstep(0.0, 0.22, s) * smoothstep(1.0, 0.85, s); spec = 0.22; rough = 0.55;
          }
          if (g.z > 0.3 && ax < 0.007 && b.y < 1.48) { a = vec3(0.03); }
          float pk = smoothstep(0.004, 0.0, abs(length(vec2((ax - 0.105) * 1.0, (b.y - 1.07) * 0.55)) - 0.028)); a *= 1.0 - 0.45 * pk * step(0.0, g.z);
          // Tirantes de la mochila
          if (pr.b > 0.5 && b.y > 1.17 && ax < 0.17) { float s = smoothstep(0.024, 0.021, abs(ax - 0.108 - 0.02 * smoothstep(1.4, 1.2, b.y))); a = mix(a, lin(pal(8).rgb) * 0.8, s * step(-0.4, g.z)); }
        } else if (z == 1) {
          float ax = abs(b.x), out1 = smoothstep(0.72, 0.8, g.x * sign(b.x));
          if (pt == 1 || pt == 0) a = mix(a, ac, out1 * step(0.34, b.y) * step(b.y, 0.84));
          else if (pt == 2) { float k = texture(uNoiseT, b.xy * 1.1 + 0.3).g * 0.6 + texture(uNoiseT, b.zy * 1.7).g * 0.4; a = mix(a, ac * 0.7, smoothstep(0.52, 0.53, k)); }
          else if (pt == 3) a = mix(a, ac, smoothstep(0.10, 0.13, vor(vec2(b.x * 9.0 + b.z * 6.0, b.y * 7.5))));
          else if (pt == 6) a = mix(a, ac, step(0.5, fract((b.y + 0.02 * sin(b.x * 40.0 + b.z * 30.0)) * 7.5)));
          a *= 1.0 - 0.35 * smoothstep(0.012, 0.0, abs(b.y - 0.5 - 0.02) - 0.05) * step(0.4, g.z) * 0.4;
        } else if (z == 2) { rough = 0.4; spec = 0.35; float s = step(0.5, fract(b.y * 21.0)) * step(0.2, g.z) * step(b.y, 0.24) * step(0.07, b.y); a = mix(a, vec3(0.35), s * 0.55); }
        else if (z == 4) { rough = 0.25; spec = 0.6; if (pt == 1) a = mix(a, ac, step(abs(b.x), 0.022)); float v = step(abs(abs(b.x) - 0.05), 0.012) * step(1.74, b.y) * step(abs(b.z), 0.05); a *= 1.0 - v * 0.8; }
        else if (z == 5) { rough = 0.4; spec = 0.3; }
        else if (z == 6) {
          // Lente espejada
          vec3 V = normalize(uCam - vW), R = reflect(-V, n);
          vec3 sk = skyBase(normalize(vec3(R.x, abs(R.y) * 0.8 + 0.04, R.z)));
          sk = mix(sk, vec3(0.5, 0.52, 0.56) * dot(uHor, vec3(0.33)) * 1.3, smoothstep(0.05, -0.1, R.y));
          float f = 0.35 + 0.65 * pow(1.0 - max(dot(n, V), 0.0), 2.0);
          vec3 c = sk * mix(a * 2.4, vec3(1.0), 0.15 + 0.5 * f) * (0.55 + f * 0.6) + uSunCol * pow(max(dot(R, uSunDir), 0.0), 300.0) * 9.0;
          outColor = finish(applyFog(c, vW), 1.0); return;
        } else if (z == 8) { rough = 0.7; float s = smoothstep(0.004, 0.0, abs(b.y - 1.33) - 0.004) + smoothstep(0.004, 0.0, abs(b.y - 1.17) - 0.004); a *= 1.0 - 0.5 * min(s, 1.0); }
        else if (z == 11 && pt == 3) a = mix(a, lin(pal(12).rgb), smoothstep(0.10, 0.13, vor(vec2(an * 1.7, b.y * 9.0))));
        // Nieve pegada tras caídas o polvo
        float sn = vX.y * smoothstep(0.35, 0.62, texture(uNoiseT, b.xy * 1.9 + b.zz * 1.3).g + 0.25 * n.y * vX.y + 0.10);
        a = mix(a, vec3(0.62, 0.64, 0.68), sn); spec *= 1.0 - sn; rough = mix(rough, 1.0, sn);
        vec3 V = normalize(uCam - vW);
        vec3 c = lit(a, n, vW, vX.x + 1.0, ao, rough, spec, cloth ? 0.18 : 0.05);
        ${membrane ? 'c += a * uSunCol * 0.35 * max(0.0, -dot(n, uSunDir)) * mountainSun(vW.xz, vX.x + 1.0);' : ''}
        // Pelusilla de la tela a contraluz
        if (cloth) c += a * ambient(n, 1.0) * pow(1.0 - max(dot(n, V), 0.0), 3.0) * 0.7;
        c += a * vX.z;
        outColor = finish(applyFog(c, vW), 1.0);
      }`,
    });
    this.mat = make(false); this.matW = make(true);
    this.depth = mat({ uniforms, side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, defines: { SHADOWS: 0 },
      vs: SKIN_VS + 'void main(){ gl_Position = projectionMatrix * viewMatrix * vec4(skinP(position, int(aId + 0.5)), 1.0); }', fs: 'void main(){ outColor = vec4(1.0); }' });
  }
  /** Registra una prenda (una geometría). */
  add(key, geo, { membrane = false, shadow = true, main = true } = {}) {
    const g = new THREE.InstancedBufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(geo.index);
    const ids = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1); ids.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aId', ids); g.instanceCount = 0;
    const m = new THREE.Mesh(g, membrane ? this.matW : this.mat); m.frustumCulled = false; m.renderOrder = 1; m.visible = false;
    let s = null;
    if (shadow) { s = new THREE.Mesh(g, this.depth); s.frustumCulled = false; s.layers.set(SHADOW_LAYER); this.group.add(s); }
    if (main) this.group.add(m);
    this.parts.set(key, { m, s, ids, n: 0, g });
    return this;
  }
  has(key) { return this.parts.has(key); }
  begin() { for (const p of this.parts.values()) p.n = 0; }
  push(key, id) { const p = this.parts.get(key); if (p) p.ids.array[p.n++] = id; }
  end() {
    for (const p of this.parts.values()) {
      p.g.instanceCount = p.n; p.m.visible = p.n > 0; if (p.s) p.s.visible = p.n > 0;
      if (p.n) { p.ids.clearUpdateRanges(); p.ids.addUpdateRange(0, p.n); p.ids.needsUpdate = true; }
    }
    this.tB.needsUpdate = true;
  }
  setPalette(id, cols, pattern = 0, quilt = 0, straps = 1) {
    const o = id * 64;
    for (let z = 0; z < 15; z++) { const c = cols[z] ?? 0x808080; this.pal[o + z * 4] = (c >> 16) & 255; this.pal[o + z * 4 + 1] = (c >> 8) & 255; this.pal[o + z * 4 + 2] = c & 255; this.pal[o + z * 4 + 3] = 255; }
    this.pal[o + 60] = pattern; this.pal[o + 61] = quilt ? 255 : 0; this.pal[o + 62] = straps ? 255 : 0; this.pal[o + 63] = 255;
    this.tP.needsUpdate = true;
  }
  data(id, agl, snow, glow) { const o = (id * W + W - 1) * 4; this.bones[o] = agl; this.bones[o + 1] = snow; this.bones[o + 2] = glow; }
  offset(id) { return id * W * 4; }
}

/** Piezas rígidas (esquís, tablas, bicis, velas) instanciadas con dos tintes por copia. */
export class Rigids {
  constructor(max = 72) { this.max = max; this.group = new THREE.Group(); this.parts = new Map(); this.mats = {}; }
  _mat(kind) {
    if (this.mats[kind]) return this.mats[kind];
    const cloth = kind === 'cloth', glow = kind === 'glow';
    return (this.mats[kind] = mat({
      side: cloth ? THREE.DoubleSide : THREE.FrontSide, ...(glow ? { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } : {}),
      vs: /* glsl */ `
      in vec3 aCol; in vec2 aMat; in vec4 aT1, aT2;
      out vec3 vC, vN, vW; out vec3 vM;
      void main(){
        vec3 q = position;
        ${cloth ? 'float fl = sin(uTime * 9.0 + q.x * 2.2 + q.z * 3.0) * 0.5 + sin(uTime * 14.0 - q.x * 3.7) * 0.3; q.y += fl * 0.035 * smoothstep(0.2, -1.4, q.z) * step(2.0, q.y);' : ''}
        ${glow ? 'q.xz *= 0.8 + 0.25 * sin(uTime * 71.0 + q.y * 9.0);' : ''}
        vec4 w = instanceMatrix * vec4(q, 1.0); vW = w.xyz; vN = mat3(instanceMatrix) * normal;
        vC = aCol.r < 0.0 ? aT1.rgb * -aCol.r : aCol.g < 0.0 ? aT2.rgb * -aCol.g : aCol; vM = vec3(aMat, aT1.w);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
      fs: LIT + /* glsl */ `
      in vec3 vC, vN, vW; in vec3 vM;
      void main(){
        vec3 n = normalize(vN);
        ${glow ? 'outColor = finish(vC * vM.x, 1.0); return;' : ''}
        ${cloth ? 'if (!gl_FrontFacing) n = -n;' : ''}
        vec3 c = lit(vC, n, vW, vM.z + 1.0, 0.8 + 0.2 * n.y, ${cloth ? '0.8, 0.08, 0.25' : '0.32, 0.38, 0.0'});
        ${cloth ? 'c += vC * uSunCol * 0.55 * max(0.0, -dot(n, uSunDir)) * mountainSun(vW.xz, vM.z + 1.0);' : ''}
        c += vC * vM.x * 3.0;
        outColor = finish(applyFog(c, vW), 1.0);
      }`,
    }));
  }
  add(key, geo, { kind = 'solid', shadow = true, max = this.max } = {}) {
    const m = new THREE.InstancedMesh(geo, this._mat(kind), max), t1 = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), t2 = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    geo.setAttribute('aT1', t1); geo.setAttribute('aT2', t2);
    for (const a of [m.instanceMatrix, t1, t2]) a.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.visible = false; m.renderOrder = kind === 'glow' ? 950 : 1;
    let s = null;
    if (shadow && kind !== 'glow') {
      this.dm ||= mat({ side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, defines: { SHADOWS: 0 }, vs: 'void main(){ gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }', fs: 'void main(){ outColor = vec4(1.0); }' });
      s = new THREE.InstancedMesh(geo, this.dm, max); s.instanceMatrix = m.instanceMatrix; s.frustumCulled = false; s.layers.set(SHADOW_LAYER); this.group.add(s);
    }
    this.group.add(m);
    this.parts.set(key, { m, s, t1, t2, n: 0, max });
    return this;
  }
  begin() { for (const p of this.parts.values()) p.n = 0; }
  push(key, M, c1, c2, agl = 0) {
    const p = this.parts.get(key);
    if (!p || p.n >= p.max) return;
    const i = p.n++;
    M.toArray(p.m.instanceMatrix.array, i * 16);
    const a = p.t1.array, b = p.t2.array, o = i * 4;
    a[o] = c1[0]; a[o + 1] = c1[1]; a[o + 2] = c1[2]; a[o + 3] = agl; b[o] = c2[0]; b[o + 1] = c2[1]; b[o + 2] = c2[2];
  }
  end() {
    for (const p of this.parts.values()) {
      p.m.count = p.n; p.m.visible = p.n > 0; if (p.s) { p.s.count = p.n; p.s.visible = p.n > 0; }
      if (!p.n) continue;
      for (const [a, k] of [[p.m.instanceMatrix, 16], [p.t1, 4], [p.t2, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, p.n * k); a.needsUpdate = true; }
    }
  }
}
