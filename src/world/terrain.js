// Terreno: LOD continuo por cuadrantes (CDLOD) con la altura leída en la GPU y sombreado de nieve, roca y hielo.
import { THREE, U, mat } from '../gfx/shared.js';
import { N, SIZE, HALF, CELL, slopeTexels } from './height.js';

export const HEIGHT_GLSL = /* glsl */ `
uniform highp sampler2D uHeightT, uDetailT;
int mi(int i){ i &= 4095; return i < 2048 ? i : 4095 - i; }
float hT(ivec2 p){ return texelFetch(uHeightT, ivec2(mi(p.x), mi(p.y)), 0).r; }
float baseH(vec2 xz){
  vec2 f = (xz + 4096.0) / 4.0 - 0.5; ivec2 i = ivec2(floor(f)); vec2 u = f - floor(f);
  vec2 u2 = u * u, u3 = u2 * u;
  vec2 a0 = (1.0 - 3.0 * u + 3.0 * u2 - u3) / 6.0, a1 = (4.0 - 6.0 * u2 + 3.0 * u3) / 6.0, a2 = (1.0 + 3.0 * u + 3.0 * u2 - 3.0 * u3) / 6.0, a3 = u3 / 6.0;
  float s = 0.0;
  float b[4] = float[4](a0.y, a1.y, a2.y, a3.y);
  for (int j = 0; j < 4; j++) s += b[j] * (a0.x * hT(i + ivec2(-1, j - 1)) + a1.x * hT(i + ivec2(0, j - 1)) + a2.x * hT(i + ivec2(1, j - 1)) + a3.x * hT(i + ivec2(2, j - 1)));
  return s;
}
float detH(vec2 xz){
  vec2 f = xz * 4.0; ivec2 i = ivec2(floor(f)); vec2 u = f - floor(f);
  float a = texelFetch(uDetailT, i & 255, 0).r, b = texelFetch(uDetailT, (i + ivec2(1, 0)) & 255, 0).r;
  float c = texelFetch(uDetailT, (i + ivec2(0, 1)) & 255, 0).r, d = texelFetch(uDetailT, (i + ivec2(1, 1)) & 255, 0).r;
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`;

/** Sombreado del suelo; lo reutilizan los saltos esculpidos. */
export const GROUND_GLSL = /* glsl */ `
vec4 trail(vec2 xz){
  vec2 a = (xz - uTrailR.xy) * uTrailR.z;
  vec2 e = abs(a);
  if (max(e.x, e.y) < 0.49) {
    float t = 1.0 / 1024.0;
    vec2 uv = a + 0.5;
    vec4 c = texture(uTrail0, uv);
    float x = texture(uTrail0, uv + vec2(t, 0)).r - texture(uTrail0, uv - vec2(t, 0)).r;
    float y = texture(uTrail0, uv + vec2(0, t)).r - texture(uTrail0, uv - vec2(0, t)).r;
    float f = 1.0 - smoothstep(0.42, 0.49, max(e.x, e.y));
    return vec4(c.r * f, vec2(x, y) * f, c.g * f);
  }
  vec2 b = (xz - uTrailR.xy) * uTrailR.w;
  e = abs(b);
  if (max(e.x, e.y) < 0.49) return vec4(texture(uTrail1, b + 0.5).r * 0.8, 0.0, 0.0, 0.0);
  return vec4(0.0);
}
float sparkle(vec3 wp, vec3 n, vec3 V, float d){
  float s = 0.011 * exp2(floor(log2(max(d, 2.0) / 2.6)));
  vec2 p = wp.xz / s, c = floor(p);
  vec3 r = hash32(c);
  vec2 f = fract(p) - 0.5 - (r.xy - 0.5) * 0.5;
  vec3 rn = normalize(n + (r - 0.5) * 1.5);
  float g = pow(max(dot(reflect(-V, rn), uSunDir), 0.0), 260.0);
  return g * smoothstep(0.42, 0.12, length(f));
}
// Corteza de roca triplanar.
vec4 rockTri(vec3 p, vec3 w, vec3 dx, vec3 dy, float s){
  vec4 a = textureGrad(uRockT, p.zy * s, dx.zy * s, dy.zy * s);
  vec4 b = textureGrad(uRockT, p.xz * s, dx.xz * s, dy.xz * s);
  vec4 c = textureGrad(uRockT, p.xy * s, dx.xy * s, dy.xy * s);
  return a * w.x + b * w.y + c * w.z;
}
vec3 shadeGround(vec3 wp, vec2 S, vec4 m, float groomExtra){
  float d = distance(wp, uCam);
  vec3 V = (uCam - wp) / d;
  vec3 dx = dFdx(wp), dy = dFdy(wp);
  float groom = max(m.g, groomExtra);
  vec3 nb = normalize(vec3(-S.x, 1.0, -S.y));
  vec4 nzA = texture(uNoiseT, wp.xz * 0.0031), nzB = texture(uNoiseT, wp.xz * 0.043);
  float iceD = distance(wp.xz, uLakeC.xy);
  float ice = (1.0 - smoothstep(0.02, 0.16, abs(wp.y - uLakeY))) * step(iceD, uLakeC.z);

  // --- Nieve
  float amp = mix(0.17, 0.025, groom);
  vec2 sl = S;
  vec4 t1 = texture(uDetSlopeT, wp.xz / 64.0);
  sl += (t1.rg * 2.0 - 1.0) * 3.0 * amp * (1.0 - ice);
  float f2 = 1.0 - smoothstep(60.0, 220.0, d), f3 = 1.0 - smoothstep(10.0, 46.0, d);
  vec4 t2 = texture(uSnowT, wp.xz * 0.105);
  sl += (t2.rg * 2.0 - 1.0) * mix(0.42, 0.10, groom) * f2 * (0.45 + 0.9 * nzA.g) * (1.0 - ice);
#if HQ
  vec4 t3 = texture(uSnowT, wp.zx * 0.62);
  sl += (t3.rg * 2.0 - 1.0) * mix(0.22, 0.12, groom) * f3 * (1.0 - ice);
#endif
  vec4 tr = trail(wp.xz);
  sl += tr.yz * 1.25;
  vec3 n = normalize(vec3(-sl.x, 1.0, -sl.y));
  vec3 alb = mix(vec3(0.86, 0.89, 0.94), vec3(0.93, 0.945, 0.965), nzB.r * 0.6 + t2.b * 0.4);
  alb = mix(alb, vec3(0.90, 0.925, 0.96), groom * 0.6);
  alb *= 0.68 * (1.0 - tr.x * 0.10) * mix(0.90, 1.04, mix(t1.b, 0.6, groom)) * mix(1.0, 0.90 + 0.2 * t2.b, f2);
  float ao = mix(1.0, m.a, 0.85) * (1.0 - tr.x * 0.22);
  float glit = 1.0 - groom * 0.35, spec = 0.05;

  // --- Roca: aflora según la máscara; el propio relieve de la piedra decide el borde con la nieve
  float rock = 0.0, mr = m.r * (1.0 - groom);
  if (mr > 0.04) {
    vec3 w = pow(abs(nb), vec3(5.0)); w /= w.x + w.y + w.z;
    vec4 r2 = rockTri(wp, w, dx, dy, 0.0094), r3 = rockTri(wp.zxy * vec3(1.0, 0.55, 1.0), w, dx.zxy, dy.zxy, 0.0031);
    vec4 r1 = d < 900.0 ? rockTri(wp, w, dx, dy, 0.043) : vec4(0.5);
    float hgt = r2.a * 0.55 + r3.a * 0.45 + (r1.a - 0.5) * 0.25;
    rock = smoothstep(0.50, 0.62, mr * 1.05 + (hgt - 0.52) * 1.5);
    float v = r1.b * 0.42 + r2.b * 0.42 + r3.b * 0.35;
    float strat = texture(uNoiseT, vec2(wp.y * 0.0085 + nzA.r * 0.12, 0.37)).g;
    vec3 rc = mix(vec3(0.055, 0.055, 0.064), vec3(0.285, 0.255, 0.235), sat(v * 1.9 - 0.55));
    rc = mix(rc, rc * vec3(1.30, 1.0, 0.74), smoothstep(0.45, 0.75, strat) * 0.7);
    rc = mix(rc, rc * vec3(0.8, 0.88, 1.0), smoothstep(0.55, 0.2, strat) * 0.6);
    vec2 rs = (r1.rg * 2.0 - 1.0) * 0.85 + (r2.rg * 2.0 - 1.0) * 1.1 + (r3.rg * 2.0 - 1.0) * 0.6;
    // Perturba la normal en el plano tangente aproximado.
    vec3 tx = normalize(cross(vec3(0.0, 0.0, 1.0), nb)), tz = cross(nb, tx);
    vec3 nr = normalize(nb - tx * rs.x - tz * rs.y);
    // Nieve en repisas.
    float dust = smoothstep(0.58, 0.80, nr.y + (r1.a - 0.5) * 0.4 + (r2.a - 0.5) * 0.5);
    rc = mix(rc, vec3(0.585, 0.605, 0.64), dust * 0.92);
    alb = mix(alb, rc, rock);
    n = normalize(mix(n, nr, rock));
    ao *= mix(1.0, 0.55 + 0.6 * hgt, rock);
    glit *= 1.0 - rock * (1.0 - dust);
    spec = mix(spec, 0.03, rock);
  }
  // --- Hielo del ibón
  if (ice > 0.003) {
    vec4 c1 = texture(uRockT, wp.xz * 0.013), c2 = texture(uRockT, wp.zx * 0.061);
    float cr = smoothstep(0.30, 0.08, c1.a) * 0.7 + smoothstep(0.22, 0.06, c2.a) * 0.35;
    float dust = smoothstep(0.42, 0.70, nzB.r * 0.6 + nzA.g * 0.55);
    vec3 ic = mix(vec3(0.10, 0.24, 0.32), vec3(0.32, 0.52, 0.60), nzB.g) + cr * vec3(0.4, 0.5, 0.52);
    alb = mix(alb, mix(ic, vec3(0.60, 0.62, 0.65), dust), ice);
    n = normalize(mix(n, vec3(0.0, 1.0, 0.0), ice * (1.0 - dust * 0.4)));
    spec = mix(spec, 0.75 * (1.0 - dust * 0.85), ice);
    glit *= 1.0 - ice * (1.0 - dust);
  }
  // --- Bosque lejano: a partir de donde ya no se dibujan árboles
  float far = smoothstep(uFocus.y, uFocus.z, d) * sat(m.b * 1.35);
  ao *= 1.0 - 0.30 * m.b;
  if (far > 0.0) {
    float cn = texture(uNoiseT, wp.xz * 0.0165).a, tn = sat(m.b * 1.7 - cn * 0.5);
    float tex2 = texture(uNoiseT, wp.xz * 0.031).b;
    alb = mix(alb, mix(vec3(0.035, 0.068, 0.062), vec3(0.34, 0.42, 0.47), sat(tex2 * 1.1 - 0.28 + 0.25 * cn)), far * tn);
    glit *= 1.0 - far;
  }

  // --- Luz
  float sun = mountainSun(wp.xz, 0.0);
  float ndl = dot(n, uSunDir), nbl = dot(nb, uSunDir);
  if (sun > 0.001 && d < 420.0) sun *= castShadow(wp, nb);
  sun *= smoothstep(-0.08, 0.10, nbl);
  float dif = sat((ndl + 0.08) / 1.08);
  dif = mix(dif * mix(0.72, 1.0, dif), dif, rock);
  vec3 c = alb * (uSunCol * dif * sun + ambient(n, ao) + headlamp(wp, n));
  // Luz que se cuela bajo la nieve en los bordes de sombra.
  c += vec3(0.05, 0.12, 0.20) * uSunCol.g * 0.22 * sat(1.0 - abs(ndl) * 3.0) * sun * (1.0 - rock);
  // Brillo rasante a contraluz.
  float back = pow(max(dot(-V, uSunDir), 0.0), 3.0);
  c += uSunCol * sun * back * pow(1.0 - max(dot(n, V), 0.0), 3.0) * 0.20 * glit;
  if (spec > 0.06) {
    vec3 R = reflect(-V, n);
    float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
    c = mix(c, skyBase(normalize(vec3(R.x, abs(R.y), R.z))), spec * fr);
    c += uSunCol * sun * spec * pow(max(dot(R, uSunDir), 0.0), 220.0) * 6.0;
  }
#if HQ
  if (d < 160.0) c += uSunCol * sun * sparkle(wp, n, V, d) * 5.0 * glit * (1.0 - smoothstep(70.0, 160.0, d));
#endif
  return c;
}
`;

const LEVELS = 10, ROOT = 8192, Q = 16;

export class Terrain {
  constructor(hf, textures, maxAniso) {
    this.hf = hf;
    const F = THREE;
    const ht = new F.DataTexture(hf.h, N, N, F.RedFormat, F.FloatType);
    ht.minFilter = ht.magFilter = F.NearestFilter; ht.needsUpdate = true;
    U.uHeightT.value = ht;

    // Pendientes en media precisión con mipmaps calculados a mano.
    let s = slopeTexels(hf.h), n = N;
    const half = F.DataUtils.toHalfFloat, mips = [];
    while (n >= 1) {
      const u = new Uint16Array(n * n * 2);
      for (let i = 0; i < u.length; i++) u[i] = half(s[i]);
      mips.push({ data: u, width: n, height: n });
      if (n === 1) break;
      const m = n >> 1, d = new Float32Array(m * m * 2);
      for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let c = 0; c < 2; c++)
        d[(y * m + x) * 2 + c] = (s[(y * 2 * n + x * 2) * 2 + c] + s[(y * 2 * n + x * 2 + 1) * 2 + c] + s[((y * 2 + 1) * n + x * 2) * 2 + c] + s[((y * 2 + 1) * n + x * 2 + 1) * 2 + c]) * 0.25;
      s = d; n = m;
    }
    const st = new F.DataTexture(mips[0].data, N, N, F.RGFormat, F.HalfFloatType);
    st.mipmaps = mips; st.generateMipmaps = false;
    st.minFilter = F.LinearMipmapLinearFilter; st.magFilter = F.LinearFilter;
    st.wrapS = st.wrapT = F.MirroredRepeatWrapping; st.anisotropy = Math.min(8, maxAniso); st.needsUpdate = true;
    U.uSlopeT.value = st;
    const mt = new F.DataTexture(hf.masks, N, N, F.RGBAFormat, F.UnsignedByteType);
    mt.generateMipmaps = true; mt.minFilter = F.LinearMipmapLinearFilter; mt.magFilter = F.LinearFilter;
    mt.wrapS = mt.wrapT = F.MirroredRepeatWrapping; mt.anisotropy = 4; mt.needsUpdate = true;
    U.uMaskT.value = mt;
    U.uDetailT.value = textures.detail; U.uDetSlopeT.value = textures.detSlope;
    U.uSnowT.value = textures.snow; U.uRockT.value = textures.rock; U.uNoiseT.value = textures.noise;
    const L = hf.world.lake;
    U.uLakeY.value = L.y; U.uLakeC.value.set(L.x, L.z, 400);

    this._minmax();
    // Malla: cuadrante de 16×16 celdas instanciado.
    const g = new F.InstancedBufferGeometry(), v = [], ix = [];
    for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) v.push(i, 0, j);
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) {
      const a = j * (Q + 1) + i, b = a + 1, c = a + Q + 1, d = c + 1;
      if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b);
    }
    g.setAttribute('position', new F.Float32BufferAttribute(v, 3));
    g.setIndex(ix);
    this.max = 2600;
    this.inst = new F.InstancedBufferAttribute(new Float32Array(this.max * 4), 4);
    this.inst.setUsage(F.DynamicDrawUsage);
    g.setAttribute('aI', this.inst);
    g.instanceCount = 0;
    this.uRange = { value: new Float32Array(LEVELS) };
    this.setDetail(120);
    this.material = mat({
      uniforms: { uRange: this.uRange },
      vs: HEIGHT_GLSL + /* glsl */ `
      in vec4 aI; // x, z, tamaño de celda, nivel
      uniform float uRange[${LEVELS}];
      out vec3 vW;
      void main(){
        vec2 g = position.xz;
        vec2 p = aI.xy + g * aI.z;
        float hc = baseH(p);
        int L = int(aI.w + 0.5);
        float r = uRange[L];
        float k = sat((distance(vec3(p.x, hc, p.y), uCam) - r * 0.72) / (r * 0.24));
        vec2 odd = fract(g * 0.5) * 2.0;
        if (k > 0.0 && (odd.x + odd.y) > 0.0) {
          p -= odd * aI.z * k;
          hc = baseH(p);
        }
        float y = hc;
        float dc = distance(p, uCam.xz);
        if (dc < 260.0) {
          vec4 m = textureLod(uMaskT, p / 8192.0 + 0.5, 0.0);
          float a = mix(0.17, 0.025, m.g) + m.r * 0.75;
          float ice = step(abs(hc - uLakeY), 0.35) * step(distance(p, uLakeC.xy), uLakeC.z);
          y += a * detH(p) * (1.0 - ice) * (1.0 - smoothstep(170.0, 260.0, dc));
        }
        vW = vec3(p.x, y, p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: GROUND_GLSL + /* glsl */ `
      in vec3 vW;
      void main(){
        vec2 uv = vW.xz / 8192.0 + 0.5;
        vec2 par = 1.0 - 2.0 * mod(floor(uv), 2.0);
        vec2 S = texture(uSlopeT, uv).rg * par;
        vec4 m = texture(uMaskT, uv);
        vec3 c = shadeGround(vW, S, m, 0.0);
        outColor = finish(applyFog(c, vW), 1.0);
      }`,
    });
    this.mesh = new F.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.frustum = new F.Frustum();
    this.box = new F.Box3();
    this.pv = new F.Matrix4();
    this.list = [];
  }

  /** r0 = radio (m) del nivel más fino; más grande = más detalle. */
  setDetail(r0) {
    this.r0 = r0;
    for (let l = 0; l < LEVELS; l++) this.uRange.value[l] = r0 * 2 ** l;
  }

  _minmax() {
    // Pirámide de mínimos/máximos: nivel 0 = bloques de 16 m.
    let n = N / 4, lo = new Float32Array(n * n).fill(1e9), hi = new Float32Array(n * n).fill(-1e9);
    const h = this.hf.h;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = (j >> 2) * n + (i >> 2), v = h[j * N + i]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    this.mm = [{ n, lo, hi }];
    while (n > 1) {
      const m = n >> 1, a = new Float32Array(m * m).fill(1e9), b = new Float32Array(m * m).fill(-1e9);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j >> 1) * m + (i >> 1), q = j * n + i; if (lo[q] < a[k]) a[k] = lo[q]; if (hi[q] > b[k]) b[k] = hi[q]; }
      lo = a; hi = b; n = m;
      this.mm.push({ n, lo, hi });
    }
  }
  _bounds(x, z, size, box) {
    const lv = Math.max(0, Math.round(Math.log2(size / 16))), { n, lo, hi } = this.mm[Math.min(lv, this.mm.length - 1)];
    let i = Math.floor((x + HALF) / size), j = Math.floor((z + HALF) / size);
    const p = 2 * n;
    i = ((i % p) + p) % p; j = ((j % p) + p) % p;
    if (i >= n) i = p - 1 - i;
    if (j >= n) j = p - 1 - j;
    const k = j * n + i;
    box.min.set(x, lo[k] - 3, z); box.max.set(x + size, hi[k] + 3, z + size);
  }

  _select(x, z, size, lv, cam) {
    const b = this.box;
    this._bounds(x, z, size, b);
    const dx = Math.max(b.min.x - cam.x, 0, cam.x - b.max.x), dy = Math.max(b.min.y - cam.y, 0, cam.y - b.max.y), dz = Math.max(b.min.z - cam.z, 0, cam.z - b.max.z);
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > this.uRange.value[lv] && lv < LEVELS - 1) return false;
    if (!this.frustum.intersectsBox(b)) return true;
    const h = size / 2;
    if (lv === 0 || d > this.uRange.value[lv - 1]) {
      for (let q = 0; q < 4; q++) this._emit(x + (q & 1) * h, z + (q >> 1) * h, h, lv, d);
      return true;
    }
    for (let q = 0; q < 4; q++) {
      const cx = x + (q & 1) * h, cz = z + (q >> 1) * h;
      if (!this._select(cx, cz, h, lv - 1, cam)) this._emit(cx, cz, h, lv, d);
    }
    return true;
  }
  _emit(x, z, half, lv, d) {
    if (half >= 16) { this._bounds(x, z, half, this.box); if (!this.frustum.intersectsBox(this.box)) return; }
    this.list.push([x, z, half / Q, lv, d]);
  }

  update(camera) {
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv);
    const cam = camera.position, R = 2;
    this.list.length = 0;
    const ci = Math.floor((cam.x + HALF) / ROOT), cj = Math.floor((cam.z + HALF) / ROOT);
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) this._select(-HALF + i * ROOT, -HALF + j * ROOT, ROOT, 8, cam);
    this.list.sort((a, b) => a[4] - b[4]);
    const n = Math.min(this.list.length, this.max), a = this.inst.array;
    for (let i = 0; i < n; i++) { const l = this.list[i]; a[i * 4] = l[0]; a[i * 4 + 1] = l[1]; a[i * 4 + 2] = l[2]; a[i * 4 + 3] = l[3]; }
    this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, n * 4); this.inst.needsUpdate = true;
    this.mesh.geometry.instanceCount = n;
    this.count = n;
  }
}
void SIZE; void CELL;
