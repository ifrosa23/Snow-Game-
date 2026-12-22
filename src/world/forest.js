// Bosque de abetos nevados: malla de ramas cerca del jugador, siluetas orientadas a media distancia.
import { THREE, U, mat, LIT } from '../gfx/shared.js';
import { SHADOW_NEAR, SHADOW_FAR } from '../gfx/shadows.js';
import { rng, hash2, clamp, lerp } from '../core/util.js';
import { HALF, SIZE } from './height.js';

const CH = 256, NC = SIZE / CH, STEP = 7.6;

/** Atlas de ramas dibujado a mano alzada: arriba nevada, abajo verde. */
function branchTexture() {
  const W = 512, H = 512, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), r = rng(8);
  // Ramilla: agujas cortas y densas alrededor de un eje.
  const twig = (x0, y0, ang, len, w) => {
    const n = Math.ceil(len / 1.7);
    for (let i = 0; i < n; i++) {
      const t = i / n, x = x0 + Math.cos(ang) * len * t, y = y0 + Math.sin(ang) * len * t, L = w * (1 - t * 0.5) * (0.6 + r() * 0.7);
      for (const s of [-1, 1]) {
        const a = ang + s * (0.45 + r() * 0.75), k = 14 + r() * 30 + (r() < 0.12 ? 18 : 0);
        g.strokeStyle = `rgb(${k * 0.62 + 4},${k + 20},${k * 0.66 + 16})`;
        g.lineWidth = 1.2 + r() * 1.1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
      }
    }
  };
  // Nieve posada en montoncitos irregulares sobre el eje.
  const snow = (x0, y0, ang, len, size, dens) => {
    for (let i = 0; i < len * dens; i++) {
      const t = Math.pow(r(), 0.8) * 0.92, x = x0 + Math.cos(ang) * len * t, y = y0 + Math.sin(ang) * len * t;
      const R = size * (0.45 + r()) * (1 - t * 0.45), v = 205 + r() * 48;
      g.fillStyle = `rgba(${v - 10},${v - 2},${Math.min(255, v + 9)},${0.75 + r() * 0.25})`;
      g.beginPath(); g.ellipse(x + (r() - 0.5) * size * 1.3, y + (r() - 0.5) * size * 1.3, R * 1.35, R * 0.8, ang + (r() - 0.5), 0, 7); g.fill();
    }
  };
  for (const [y0, dens, size] of [[128, 0.085, 12], [384, 0.022, 7]]) {
    g.save(); g.beginPath(); g.rect(0, y0 - 127, W, 254); g.clip();
    const tw = [];
    for (let i = 0; i < 26; i++) {
      const t = (i + 0.2 + r() * 0.5) / 26, x = 6 + t * 456, L = (104 * Math.pow(1 - t, 0.55) + 14) * (0.62 + r() * 0.6);
      for (const s of [-1, 1]) { const a = s * (0.52 + 0.42 * r()), q = L * (0.75 + r() * 0.5); tw.push([x + r() * 8, y0, a, q]); }
    }
    for (const q of tw) { twig(...q, 15); if (r() < 0.6) twig(q[0] + Math.cos(q[2]) * q[3] * 0.45, q[1] + Math.sin(q[2]) * q[3] * 0.45, q[2] * 0.35, q[3] * 0.5, 12); }
    twig(2, y0, 0, 496, 20);
    for (const q of tw) snow(...q, size, dens);
    snow(2, y0, 0, 470, size * 1.25, dens * 1.3);
    g.restore();
  }
  const img = g.getImageData(0, 0, W, H).data;
  // Rellena el color bajo los píxeles transparentes para que los mipmaps no oscurezcan los bordes.
  for (let i = 0; i < img.length; i += 4) if (img[i + 3] < 8) { const top = i < img.length / 2; img[i] = top ? 118 : 26; img[i + 1] = top ? 136 : 52; img[i + 2] = top ? 138 : 40; }
  const t = new THREE.DataTexture(new Uint8Array(img.buffer), W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** Abeto por verticilos de ramas caídas. Altura unitaria ~1 (se escala por instancia). */
function treeGeometry(seed, { whorls, per, radius, droop, top }) {
  const r = rng(seed), P = [], Nn = [], Uv = [], C = [], I = [];
  const quad = (a, b, w0, w1, side, up, v0, ao, tip) => {
    const k = P.length / 3;
    for (const [p, w, u] of [[a, w0, 0.0], [b, w1, 1]]) for (const s of [-1, 1]) {
      const x = p[0] + side[0] * w * s, y = p[1] + side[1] * w * s, z = p[2] + side[2] * w * s;
      P.push(x, y, z);
      const l = Math.hypot(x, z) + 1e-4;
      const n = [x / l * 0.72 + up[0] * 0.35, 0.42 + up[1] * 0.35, z / l * 0.72 + up[2] * 0.35], q = Math.hypot(...n);
      Nn.push(n[0] / q, n[1] / q, n[2] / q);
      Uv.push(lerp(tip[0], tip[1], u), v0 + (s * 0.5 + 0.5) * 0.496 + 0.002);
      C.push(ao * (0.45 + 0.55 * u));
    }
    I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  };
  for (let i = 0; i < whorls; i++) {
    const t = i / (whorls - 1), y = 0.09 + 0.86 * Math.pow(t, 0.92), R = radius * Math.pow(1 - t * 0.93, 0.86) * (0.86 + 0.28 * r());
    const n = Math.max(3, Math.round(per * (1 - t * 0.35))), a0 = r() * 6.28;
    for (let j = 0; j < n; j++) {
      const a = a0 + (j / n) * 6.283 + (r() - 0.5) * 0.45, L = R * (0.8 + r() * 0.35), dx = Math.cos(a), dz = Math.sin(a);
      const dr = droop * (0.55 + 0.7 * (1 - t)) * (0.8 + r() * 0.4), yy = y + (r() - 0.5) * 0.03;
      const m = [dx * L * 0.52, yy - dr * L * 0.30, dz * L * 0.52], e = [dx * L, yy - dr * L * 0.92, dz * L], s0 = [0, yy, 0];
      const roll = (r() - 0.5) * 0.9, side = [-dz * Math.cos(roll), Math.sin(roll), dx * Math.cos(roll)];
      const v0 = r() < 0.7 ? 0 : 0.5, w = L * 0.34, up = [dx * dr * 0.6, 1, dz * dr * 0.6], ao = 0.62 + 0.38 * t;
      quad(s0, m, w * 0.62, w, side, up, v0, ao * 0.8, [0.02, 0.5]);
      quad(m, e, w, w * 0.72, side, up, v0, ao, [0.5, 1]);
    }
    // Ramas interiores, cortas y oscuras: tapan el tronco.
    for (let j = 0; j < 5 && t < 0.95; j++) {
      const a = a0 + 0.4 + (j / 5) * 6.283 + r() * 0.5, L = R * 0.56, dx = Math.cos(a), dz = Math.sin(a), yy = y + 0.02 + r() * 0.03, dr = droop * 1.15;
      quad([0, yy, 0], [dx * L, yy - dr * L, dz * L], L * 0.42, L * 0.5, [-dz, 0, dx], [0, 0.6, 0], 0.5, 0.42 + 0.3 * t, [0.12, 0.9]);
    }
  }
  // Copa: láminas verticales cruzadas.
  for (let j = 0; j < 3; j++) { const a = (j / 3) * 3.1416, s = [Math.cos(a), 0, Math.sin(a)]; quad([0, 0.86 - top, 0], [0, 1.02, 0], 0.055, 0.02, s, [0, 1, 0], 0, 1, [0.35, 1]); }
  // Tronco.
  const k = P.length / 3, S = 6;
  for (const [y, w] of [[-0.06, 0.021], [0.9, 0.005]]) for (let j = 0; j < S; j++) {
    const a = (j / S) * 6.283; P.push(Math.cos(a) * w, y, Math.sin(a) * w); Nn.push(Math.cos(a), 0, Math.sin(a)); Uv.push(-1, 0); C.push(0.7);
  }
  for (let j = 0; j < S; j++) { const a = k + j, b = k + ((j + 1) % S); I.push(a, a + S, b, b, a + S, b + S); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2));
  g.setAttribute('aAo', new THREE.Float32BufferAttribute(C, 1));
  g.setIndex(I);
  return g;
}

const HEIGHTS = [12.5, 10.5, 14.5];
export const ABETO_PLAZA = [-112, 2104, 13.4]; // el de las luces, en Valdenieve
/** Siembra el bosque según la máscara: por celda de 256 m, [x, y, z, altura, tipo, azar]. No necesita GPU. */
export function sowTrees(hf) {
  const cells = Array.from({ length: NC * NC }, () => []), M = (SIZE / STEP) | 0;
  let count = 0;
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const h1 = hash2(i, j), h2 = hash2(i + 9001, j), h3 = hash2(i, j + 7717);
    const x = -HALF + (i + 0.12 + 0.76 * h1) * STEP, z = -HALF + (j + 0.12 + 0.76 * h2) * STEP;
    const xi = ((x + HALF) / 4) | 0, zi = ((z + HALF) / 4) | 0, t = hf.masks[(zi * 2048 + xi) * 4 + 2] / 255;
    if (t < 0.12 || h3 > t * 1.05 - 0.06) continue;
    const y = hf.at(x, z), alt = clamp((y - 1500) / 520), h4 = hash2(i * 3 + 1, j * 5 + 2);
    const s = lerp(1.12, 0.62, alt * alt) * (0.62 + 0.62 * Math.pow(h4, 0.8)) * (t < 0.5 ? 0.82 : 1);
    const kind = h4 < 0.42 ? 0 : h4 < 0.74 ? 1 : 2;
    const c = Math.min(NC - 1, ((z + HALF) / CH) | 0) * NC + Math.min(NC - 1, ((x + HALF) / CH) | 0);
    cells[c].push(x, y - 0.18, z, s * HEIGHTS[kind], kind, h1);
    count++;
  }
  { const [x, z, h] = ABETO_PLAZA; cells[(((z + HALF) / CH) | 0) * NC + (((x + HALF) / CH) | 0)].unshift(x, hf.at(x, z) - 0.1, z, h, 1, 0.31); count++; }
  return { cells, count };
}

const DITHER = /* glsl */ `float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
const ALPHA = /* glsl */ `
float alphaFix(sampler2D t, vec2 uv, float a, float size){
  vec2 dx = dFdx(uv) * size, dy = dFdy(uv) * size;
  float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-8));
  return a * (1.0 + lod * 0.28);
}`;

export class Forest {
  constructor(hf, renderer) {
    this.hf = hf;
    this.near = 95; this.far = 2300; this.moved = new THREE.Vector3(1e9, 0, 0);
    this.group = new THREE.Group();
    this.uLod = { value: new THREE.Vector4(this.near, 14, this.far, 420) };
    this.kinds = [
      { h: HEIGHTS[0], geo: treeGeometry(3, { whorls: 17, per: 8, radius: 0.215, droop: 0.66, top: 0.02 }) },
      { h: HEIGHTS[1], geo: treeGeometry(11, { whorls: 14, per: 9, radius: 0.265, droop: 0.55, top: 0.0 }) },
      { h: HEIGHTS[2], geo: treeGeometry(27, { whorls: 19, per: 7, radius: 0.175, droop: 0.8, top: 0.02 }) },
    ];
    this.tex = branchTexture();
    const sown = sowTrees(hf);
    this.cells = sown.cells; this.count = sown.count;
    this._impostors(renderer);
    this._near();
    this._far();
  }

  /** Retrata cada abeto en un atlas para las siluetas lejanas. */
  _impostors(renderer) {
    const W = 256, H = 512, rt = new THREE.WebGLRenderTarget(W * 3, H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 4 });
    rt.texture.anisotropy = 4;
    const m = mat({
      uniforms: { uBr: { value: this.tex } }, side: THREE.DoubleSide, defines: { TONEMAP_INLINE: 0, SHADOWS: 0 },
      vs: 'in float aAo; out vec2 vUv; out float vA; out vec3 vN; void main(){ vUv = uv; vA = aAo; vN = normal; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
      fs: `uniform sampler2D uBr; in vec2 vUv; in float vA; in vec3 vN;
      void main(){
        if (vUv.x < -0.5) { outColor = vec4(0.30, 0.23, 0.19, 1.0); return; }
        vec4 t = texture(uBr, vUv);
        if (t.a < 0.45) discard;
        outColor = vec4(t.rgb * mix(0.55, 1.0, vA) * (gl_FrontFacing ? 1.0 : 0.82), 1.0);
      }`,
    });
    const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.27, 0.27, 1.04, -0.04, -2, 2), mesh = new THREE.Mesh(this.kinds[0].geo, m);
    s.add(mesh);
    const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor(0x3c4a48, 0); renderer.clear();
    const ac = renderer.autoClear; renderer.autoClear = false;
    this.kinds.forEach((k, i) => { mesh.geometry = k.geo; rt.viewport.set(i * W, 0, W, H); rt.scissor.set(i * W, 0, W, H); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(s, cam); });
    renderer.autoClear = ac; renderer.setRenderTarget(null); renderer.setClearColor(old, oa);
    this.atlas = rt.texture;
  }

  _near() {
    const MAX = 900;
    this.nearMat = mat({
      uniforms: { uBr: { value: this.tex }, uLod: this.uLod }, side: THREE.DoubleSide, alphaToCoverage: true,
      vs: /* glsl */ `
      in float aAo; in vec4 aP; in vec2 aR;
      uniform vec4 uLod;
      out vec2 vUv; out float vA, vD, vH, vT; out vec3 vN, vW;
      void main(){
        float a = aR.x * 6.283, c = cos(a), s = sin(a);
        vec3 p = position * vec3(aP.w);
        p.xz = mat2(c, -s, s, c) * p.xz;
        float w = position.y * position.y * aP.w * 0.006;
        p.xz += uWind * w * (0.35 + 0.35 * sin(uTime * 1.7 + aP.x * 0.31 + aP.z * 0.17 + position.y * 2.0));
        vW = p + aP.xyz;
        vN = normal; vN.xz = mat2(c, -s, s, c) * vN.xz;
        vUv = uv; vA = aAo; vH = p.y; vT = aR.y;
        vD = distance(aP.xyz, uCam);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: LIT + DITHER + ALPHA + /* glsl */ `
      uniform sampler2D uBr; uniform vec4 uLod;
      in vec2 vUv; in float vA, vD, vH, vT; in vec3 vN, vW;
      void main(){
        if (ign(gl_FragCoord.xy) < (vD - uLod.x + uLod.y) / uLod.y) discard;
        vec3 alb; float al = 1.0;
        if (vUv.x < -0.5) alb = vec3(0.075, 0.052, 0.038);
        else {
          vec4 t = texture(uBr, vUv);
          al = alphaFix(uBr, vUv, t.a, 512.0);
          if (al < 0.25) discard;
          al = clamp((al - 0.5) / max(fwidth(al), 1e-3) + 0.5, 0.0, 1.0);
          alb = pow(t.rgb, vec3(2.2));
          float under = gl_FrontFacing ? 0.0 : 1.0;
          alb = mix(alb, alb * vec3(0.5, 0.62, 0.52), under * 0.7) * mix(0.82, 1.12, vT);
        }
        vec3 n = normalize(vN);
        vec3 c = lit(alb, n, vW, max(vH, 0.0), vA, 1.0, 0.0, 0.45);
        // Luz que atraviesa las agujas a contraluz.
        vec3 V = normalize(uCam - vW);
        c += alb * uSunCol * pow(max(dot(-V, uSunDir), 0.0), 4.0) * 0.32 * vA * mountainSun(vW.xz, max(vH, 0.0));
        outColor = finish(applyFog(c, vW), al);
      }`,
    });
    this.nearShadow = mat({
      uniforms: { uBr: { value: this.tex } }, side: THREE.DoubleSide, colorWrite: false, defines: { SHADOWS: 0 },
      vs: 'in vec4 aP; in vec2 aR; out vec2 vUv; void main(){ float a = aR.x * 6.283, c = cos(a), s = sin(a); vec3 p = position * aP.w; p.xz = mat2(c, -s, s, c) * p.xz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(p + aP.xyz, 1.0); }',
      fs: 'uniform sampler2D uBr; in vec2 vUv; void main(){ if (vUv.x > -0.5 && texture(uBr, vUv).a < 0.4) discard; outColor = vec4(1.0); }',
    });
    this.nearMesh = this.kinds.map((k) => {
      const g = new THREE.InstancedBufferGeometry();
      for (const a in k.geo.attributes) g.setAttribute(a, k.geo.attributes[a]);
      g.setIndex(k.geo.index);
      g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage));
      g.instanceCount = 0;
      const m = new THREE.Mesh(g, this.nearMat), s = new THREE.Mesh(g, this.nearShadow);
      m.frustumCulled = s.frustumCulled = false; s.layers.set(SHADOW_NEAR); m.renderOrder = 2;
      this.group.add(m, s);
      return m;
    });
    this.maxNear = MAX;
  }

  _far() {
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute([-0.27, -0.04, 0, 0.27, -0.04, 0, -0.27, 1.04, 0, 0.27, 1.04, 0], 3));
    base.setIndex([0, 1, 2, 2, 1, 3]);
    const vs = (shadow) => /* glsl */ `
      in vec4 aP; in vec2 aR;
      uniform vec4 uLod;
      out vec2 vUv; out float vD, vH, vT; out vec3 vN, vW, vF;
      void main(){
        vec3 b = aP.xyz;
        vD = distance(b, uCam);
        ${shadow ? 'vec3 f = uSunDir;' : 'vec3 f = uCam - b; if (vD < uLod.x - uLod.y - 1.0 || vD > uLod.z) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }'}
        vec3 h = normalize(vec3(f.x, 0.0, f.z) + 1e-5);
        vec3 r = vec3(h.z, 0.0, -h.x);
        // Se inclina un poco hacia la cámara para no desaparecer visto desde arriba.
        float e = clamp(normalize(f).y, -0.9, 0.9);
        vec3 up = normalize(vec3(-h.x * e * 0.75, 1.0, -h.z * e * 0.75));
        float fl = aR.x > 0.5 ? -1.0 : 1.0;
        ${shadow ? 'const float en = 0.0;' : 'float en = smoothstep(260.0, 1300.0, vD);'} // de lejos engordan un poco: la copa pierde ramas finas al encoger
        vec3 p = b + (r * position.x * fl * (1.0 + 0.62 * en) + up * position.y * (1.0 + 0.22 * en)) * aP.w;
        vW = p; vF = h; vN = r * (position.x * fl * 3.2); vH = position.y * aP.w; vT = fract(aR.x * 7.31);
        vUv = vec2((aR.y + position.x / 0.54 + 0.5) / 3.0, (position.y + 0.04) / 1.08);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`;
    this.farMat = mat({
      uniforms: { uAt: { value: this.atlas }, uLod: this.uLod }, alphaToCoverage: true,
      vs: vs(false),
      fs: LIT + DITHER + ALPHA + /* glsl */ `
      uniform sampler2D uAt; uniform vec4 uLod;
      in vec2 vUv; in float vD, vH, vT; in vec3 vN, vW, vF;
      void main(){
        float q = ign(gl_FragCoord.xy);
        if (q > (vD - uLod.x + uLod.y) / uLod.y || q < (vD - uLod.z + uLod.w) / uLod.w) discard;
        vec4 t = texture(uAt, vUv);
        float al = alphaFix(uAt, vUv, t.a, 700.0);
        if (al < 0.28) discard;
        vec3 alb = pow(t.rgb / max(t.a, 0.2), vec3(2.2)) * mix(0.82, 1.12, vT);
        vec3 n = normalize(vN * 0.9 + vF * 0.5 + vec3(0.0, 0.62, 0.0));
        float ao = 0.55 + 0.45 * smoothstep(0.0, 0.8, vUv.y);
        vec3 V = normalize(uCam - vW);
        float ndl = dot(n, uSunDir), sun = mountainSun(vW.xz, max(vH, 0.0));
        if (vD < 260.0) sun *= mix(castShadow(vW, n), 1.0, 0.35);
        vec3 c = alb * (uSunCol * sat((ndl + 0.45) / 1.45) * sun + ambient(n, ao) + headlamp(vW, n));
        c += alb * uSunCol * pow(max(dot(-V, uSunDir), 0.0), 4.0) * 0.45 * sun;
        al = clamp((al - 0.5) / max(fwidth(al), 1e-3) + 0.5, 0.0, 1.0);
        outColor = finish(applyFog(c, vW), al);
      }`,
    });
    this.farShadow = mat({
      uniforms: { uAt: { value: this.atlas }, uLod: this.uLod }, colorWrite: false, side: THREE.DoubleSide, defines: { SHADOWS: 0 },
      vs: vs(true), fs: 'uniform sampler2D uAt; in vec2 vUv; void main(){ if (texture(uAt, vUv).a < 0.4) discard; outColor = vec4(1.0); }',
    });
    this.chunks = [];
    const r = rng(5);
    this.cells.forEach((l, c) => {
      const n = l.length / 6;
      if (!n) return;
      const P = new Float32Array(n * 4), R = new Float32Array(n * 2), g = new THREE.InstancedBufferGeometry();
      let lo = 1e9, hi = -1e9;
      const ord = Array.from({ length: n }, (_, i) => i);
      for (let i = n - 1; i > 1; i--) { const j = 1 + ((r() * i) | 0); [ord[i], ord[j]] = [ord[j], ord[i]]; } // barajado (menos el primero): permite recortar densidad
      ord.forEach((o, i) => {
        P[i * 4] = l[o * 6]; P[i * 4 + 1] = l[o * 6 + 1]; P[i * 4 + 2] = l[o * 6 + 2]; P[i * 4 + 3] = l[o * 6 + 3];
        R[i * 2] = l[o * 6 + 5]; R[i * 2 + 1] = l[o * 6 + 4];
        lo = Math.min(lo, l[o * 6 + 1]); hi = Math.max(hi, l[o * 6 + 1] + l[o * 6 + 3]);
      });
      g.setAttribute('position', base.attributes.position); g.setIndex(base.index);
      g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(R, 2));
      g.instanceCount = n;
      const x = -HALF + ((c % NC) + 0.5) * CH, z = -HALF + (((c / NC) | 0) + 0.5) * CH;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, (lo + hi) / 2, z), Math.hypot(CH * 0.72, (hi - lo) / 2));
      const m = new THREE.Mesh(g, this.farMat), s = new THREE.Mesh(g, this.farShadow);
      m.renderOrder = 3; s.layers.set(SHADOW_FAR);
      this.group.add(m, s);
      this.chunks.push({ m, s, x, z, n });
    });
  }

  setRange(near, far, density = 1) {
    this.near = near; this.far = far; this.density = density;
    this.uLod.value.set(near, 14, far, Math.min(420, far * 0.3));
    U.uFocus.value.y = far - Math.min(420, far * 0.3); U.uFocus.value.z = far;
    for (const c of this.chunks) c.m.geometry.instanceCount = Math.ceil(c.n * density);
    this.moved.set(1e9, 0, 0);
  }

  update(cam) {
    for (const c of this.chunks) {
      const d = Math.hypot(c.x - cam.x, c.z - cam.z);
      c.m.visible = d < this.far + 190;
      c.s.visible = d < 480;
    }
    if (Math.hypot(this.moved.x - cam.x, this.moved.z - cam.z) < 5 && Math.abs(this.moved.y - cam.y) < 12) return;
    this.moved.copy(cam);
    const R = this.near + 7, n = [0, 0, 0];
    this._cells(cam.x, cam.z, R, (l) => {
      for (let i = 0; i < l.length; i += 6) {
        const dx = l[i] - cam.x, dy = l[i + 1] - cam.y, dz = l[i + 2] - cam.z;
        if (dx * dx + dy * dy + dz * dz > R * R) continue;
        const k = l[i + 4], a = this.nearMesh[k].geometry.attributes, q = n[k];
        if (q >= this.maxNear) continue;
        a.aP.array[q * 4] = l[i]; a.aP.array[q * 4 + 1] = l[i + 1]; a.aP.array[q * 4 + 2] = l[i + 2]; a.aP.array[q * 4 + 3] = l[i + 3];
        a.aR.array[q * 2] = l[i + 5]; a.aR.array[q * 2 + 1] = l[i + 5];
        n[k]++;
      }
    });
    this.nearMesh.forEach((m, k) => {
      const a = m.geometry.attributes;
      m.geometry.instanceCount = n[k]; m.visible = n[k] > 0;
      a.aP.clearUpdateRanges(); a.aP.addUpdateRange(0, n[k] * 4); a.aP.needsUpdate = true;
      a.aR.clearUpdateRanges(); a.aR.addUpdateRange(0, n[k] * 2); a.aR.needsUpdate = true;
    });
  }
  _cells(x, z, R, fn) {
    const i0 = clamp(Math.floor((x - R + HALF) / CH), 0, NC - 1), i1 = clamp(Math.floor((x + R + HALF) / CH), 0, NC - 1);
    const j0 = clamp(Math.floor((z - R + HALF) / CH), 0, NC - 1), j1 = clamp(Math.floor((z + R + HALF) / CH), 0, NC - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(this.cells[j * NC + i]);
  }
}

/** Índice de colisión: devuelve el tronco más cercano a menos de r metros. */
export class TreeIndex {
  constructor(forest) {
    this.g = new Map();
    for (const l of forest.cells) for (let i = 0; i < l.length; i += 6) this.add(l[i], l[i + 1], l[i + 2], 0.13 + l[i + 3] * 0.018, l[i + 3]);
  }
  add(x, y, z, r, h, kind = 0) {
    const k = Math.floor(x / 16) * 65536 + Math.floor(z / 16);
    let c = this.g.get(k);
    if (!c) this.g.set(k, (c = []));
    c.push({ x, y, z, r, h, kind });
  }
  /** Recorre lo que hay a menos de R metros (lo usa la oclusión del suelo). */
  around(x, z, R, put) {
    const i0 = Math.floor((x - R) / 16), i1 = Math.floor((x + R) / 16), j0 = Math.floor((z - R) / 16), j1 = Math.floor((z + R) / 16);
    // De cerca a lejos para que, si no caben todos, falten los del borde.
    const L = []; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = this.g.get(i * 65536 + j); if (c) L.push([(i * 16 + 8 - x) ** 2 + (j * 16 + 8 - z) ** 2, c]); }
    L.sort((a, b) => a[0] - b[0]);
    for (const [, c] of L) for (const t of c) put(t.x, t.z, t.kind === 1 ? t.r * 2.6 + 0.35 : 1.1 + t.h * 0.17, t.kind === 1 ? 1 : 0);
  }
  hit(x, y, z, rad) {
    const cx = Math.floor(x / 16), cz = Math.floor(z / 16);
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) {
      const c = this.g.get(i * 65536 + j);
      if (!c) continue;
      for (const t of c) { const dx = x - t.x, dz = z - t.z, R = t.r + rad; if (dx * dx + dz * dz < R * R && y < t.y + t.h && y > t.y - 1.5) return t; }
    }
    return null;
  }
}
