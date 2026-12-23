// Matas del primer plano: hierba seca, enebros nevados, abetos jóvenes y piedras sueltas. Se siembran por celdas alrededor de la cámara,
// siempre las mismas en el mismo sitio, y se quedan fuera de pistas, rutas, casas y lago.
import { THREE, U, mat, LIT } from '../gfx/shared.js';
import { SHADOW_NEAR } from '../gfx/shadows.js';
import { rng, hash2, clamp, lerp, smooth } from '../core/util.js';
import { VIENTO_GLSL } from './viento.js';

const C = 2.6, MAX = { hierba: 900, arbusto: 90, joven: 60, piedra: 200 };

/** Ruido suave de valor para agrupar las plantas en manchas. */
const manchas = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(hash2(i, j), hash2(i + 1, j), a), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), a), b); };

function mataDeHierba(seed, n) {
  const r = rng(seed), P = [], B = [], I = [];
  for (let k = 0; k < n; k++) {
    const a = r() * 6.283, R = 0.03 + r() * 0.13, lean = 0.10 + r() * 0.42, h = 0.55 + r() * 0.45, w = 0.7 + r() * 0.6, bx = Math.cos(a), bz = Math.sin(a), s = a + 1.2 + r() * 0.8, sx = Math.cos(s) * w, sz = Math.sin(s) * w, o = P.length / 3;
    for (const [t, e] of [[0, -1], [0, 1], [0.38, -1], [0.38, 1], [0.74, -1], [0.74, 1], [1, 0]]) { const d = R + lean * t * t; P.push(bx * d, h * (t - 0.18 * t * t) - 0.04, bz * d); B.push(sx * e, sz * e, t); }
    I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4, o + 4, o + 3, o + 5, o + 4, o + 5, o + 6);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3)); g.setIndex(I); return g;
}

export class Matas {
  /** fuera(x, z): verdadero donde no debe crecer nada (rutas, casas, estaciones). */
  constructor(hf, forest, props, fuera) {
    this.hf = hf; this.fuera = fuera; this.R = 46; this.k = 1; this.at = new THREE.Vector3(1e9, 0, 0); this.cache = new Map(); this.group = new THREE.Group(); this.uR = { value: 46 };
    const inst = (geo, m, max, sombra) => {
      const g = geo.isInstancedBufferGeometry ? geo : new THREE.InstancedBufferGeometry(); if (g !== geo) { for (const a of ['position', 'normal', 'uv', 'aAo', 'aB']) g.setAttribute(a, geo.attributes[a]); g.setIndex(geo.index); }
      const P = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), R = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); P.setUsage(THREE.DynamicDrawUsage); R.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', P); g.setAttribute('aR', R); g.instanceCount = 0;
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 2; this.group.add(o); if (sombra) { const s = new THREE.Mesh(g, sombra); s.frustumCulled = false; s.layers.set(SHADOW_NEAR); this.group.add(s); }
      return { g, P, R, o, max, n: 0 };
    };
    const hierba = mat({
      uniforms: { uR: this.uR }, side: THREE.DoubleSide,
      vs: VIENTO_GLSL + /* glsl */ `
      in vec3 aB; in vec4 aP; in vec2 aR; uniform float uR; out vec3 vW; out vec3 vT;
      void main(){
        float a = aR.x * 6.283, c = cos(a), s = sin(a), t = aB.z, d = distance(aP.xyz, uCam), H = aP.w * smoothstep(uR, uR - 9.0, d);
        vec3 p = position * H; p.xz = mat2(c, -s, s, c) * p.xz;
        float wv = sin(uTime * 2.3 + aP.x * 0.7 + aP.z * 0.5) + 0.5 * sin(uTime * 5.1 + aP.x * 2.1 + position.x * 20.0);
        float so = soplo(aP.xz); vec2 vi = uWind * so; vi *= min(1.0, 16.0 / max(length(vi), 0.01)); wv *= 0.5 + 0.7 * so;
        p.xz += (vi * (0.034 + 0.019 * wv) + vec2(0.012, 0.007) * wv) * t * t * H * 2.0; p.y *= 1.0 - min(0.45, dot(vi, vi) * 0.0021) * t; // con la racha se tumba
        vec3 q = aP.xyz + p - uHero + vec3(0.0, 0.9, 0.0); float dh = length(q.xz), k = smoothstep(1.25, 0.15, dh) * step(abs(q.y), 1.6) * t; p.xz += q.xz / max(dh, 0.05) * k * 0.55 * H; p.y *= 1.0 - 0.65 * k; // se aparta a tu paso
        p.xz += mat2(c, -s, s, c) * aB.xy * max(0.0095 * (1.0 - 0.75 * t), d * 0.00042 * (1.0 - 0.5 * t)) * step(0.02, H); // nunca más fina que un píxel
        vW = p + aP.xyz; vT = vec3(t, aR.y, a); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: LIT + /* glsl */ `
      in vec3 vW; in vec3 vT;
      void main(){
        vec3 alb = mix(vec3(0.115, 0.080, 0.042), mix(vec3(0.42, 0.30, 0.135), vec3(0.33, 0.27, 0.17), vT.y), smoothstep(0.0, 0.85, vT.x));
        alb = mix(vec3(0.56, 0.59, 0.64), alb, smoothstep(0.02, 0.22, vT.x + (vT.y - 0.5) * 0.10)); // el pie sale de la nieve
        vec3 n = normalize(vec3(cos(vT.z) * 0.35, 1.0, sin(vT.z) * 0.35)), V = normalize(uCam - vW); float s = mountainSun(vW.xz, 0.3) * castShadow(vW, n);
        vec3 c = alb * (uSunCol * s * (0.42 + 0.40 * sat(dot(n, uSunDir))) + ambient(n, 0.55 + 0.45 * vT.x) + headlamp(vW, n)); c += alb * uSunCol * s * pow(max(dot(-V, uSunDir), 0.0), 3.0) * 1.1 * vT.x;
        outColor = finish(applyFog(c, vW), 1.0);
      }`,
    });
    const [nearMat, sombra] = forest.nearMaterials(this.uLod = { value: new THREE.Vector4(46, 14, 1, 1) }), [bajaMat, bajaS] = forest.nearMaterials(this.uBaja = { value: new THREE.Vector4(46, 14, 1, 2) }); // las bajas siguen la ladera; los abetos jóvenes crecen derechos
    this.S = { hierba: inst(mataDeHierba(5, 17), hierba, MAX.hierba), arbusto: inst(forest.bush, bajaMat, MAX.arbusto, bajaS), joven: inst(forest.kinds[0].geo, nearMat, MAX.joven, sombra) };
    this.piedra = props.pebbles(MAX.piedra); this.group.add(...this.piedra.meshes);
  }

  setRange(R, k) { this.R = R; this.k = k; this.uR.value = R; this.uLod.value.set(R, 14, 1, 1); this.uBaja.value.set(R, 14, 1, 2); this.at.set(1e9, 0, 0); }

  /** Lo que crece en una celda: nada o [tipo, x, y, z, tamaño, azar, tono]. */
  _celda(i, j) {
    const h = hash2(i * 3 + 11, j * 7 - 5); if (h > 0.62) return null;
    const { hf } = this, x = (i + hash2(i, j + 31)) * C, z = (j + hash2(i + 17, j)) * C; if (Math.abs(x) > 4000 || Math.abs(z) > 4000 || hf.mask(x, z, 1) > 0.02) return null;
    const y = hf.base(x, z), ro = hf.mask(x, z, 0), t = hf.mask(x, z, 2); if (y > 2720 || hf.onLake(x, z) || this.fuera(x, z)) return null;
    const m = manchas(x * 0.046, z * 0.046), m2 = manchas(x * 0.021 + 40, z * 0.021), low = 1 - smooth(1850, 2300, y), n = hf.normal(x, z, 2, {}), u = hash2(i + 77, j * 3), tono = hash2(j, i * 5); if (n.y < 0.66) return null;
    let p = 0; const es = (k) => h < (p += k * 0.62), at = () => hf.at(x, z);
    if (es(smooth(0.10, 0.34, ro) * (1 - smooth(0.8, 0.97, ro)) * 0.30)) return ['piedra', x, at(), z, 0.14 + 0.46 * u * u, tono, u];
    if (es(smooth(0.06, 0.3, t) * (1 - 0.45 * smooth(0.6, 0.9, t)) * 0.055 * low)) return ['joven', x, at() - 0.12, z, 0.9 + 2.1 * u * u, tono, u];
    if (es(smooth(0.45, 0.72, m2) * 0.085 * (1 - smooth(2150, 2420, y)))) return ['arbusto', x, at() - 0.10, z, 0.55 + 0.75 * u, tono, u];
    if (es(Math.max(smooth(0.52, 0.80, m) * low * (1 - 0.8 * smooth(0.35, 0.85, t)), smooth(0.02, 0.12, ro) * (1 - smooth(0.35, 0.7, ro)) * 0.30) * 0.85)) return ['hierba', x, at(), z, 0.24 + 0.34 * u, tono, u];
    return null;
  }

  /** Arbustos y abetos jóvenes a un paso de (x, z). */
  junto(x, z, fn) { for (let i = Math.floor((x - 1.3) / C); i <= Math.floor((x + 1.3) / C); i++) for (let j = Math.floor((z - 1.3) / C); j <= Math.floor((z + 1.3) / C); j++) { const k = (i + 4096) * 8192 + j + 4096, c = this.cache.get(k); if (c && c[5] <= this.k && (c[0] === 'joven' || c[0] === 'arbusto')) fn(k, c); } }
  /** Da o quita (n = 0) hueco de sacudida a la mata de una celda. */
  marca(k, n) {
    const c = this.cache.get(k); if (!c) return false; c[6] = (c[6] % 1) * 0.9999 + n; const s = this.S[c[0]], X = Math.fround(c[1]);
    for (let i = 0; i < s.g.instanceCount; i++) if (s.P.array[i * 4] === X) { s.R.array[i * 2 + 1] = c[6]; s.R.needsUpdate = true; break; }
    return true;
  }

  update(cam) {
    if (Math.hypot(this.at.x - cam.x, this.at.z - cam.z) < 3 && Math.abs(this.at.y - cam.y) < 8) return; this.at.copy(cam);
    const { S, R } = this, n = { hierba: 0, arbusto: 0, joven: 0, piedra: 0 }, i0 = Math.floor((cam.x - R) / C), i1 = Math.floor((cam.x + R) / C), j0 = Math.floor((cam.z - R) / C), j1 = Math.floor((cam.z + R) / C); this.group.visible = cam.y - this.hf.base(cam.x, cam.z) < 70; if (!this.group.visible) return;
    if (this.cache.size > 9000) this.cache.clear();
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) * C - cam.x, dz = (j + 0.5) * C - cam.z; if (dx * dx + dz * dz > R * R) continue;
      const key = (i + 4096) * 8192 + j + 4096; let c = this.cache.get(key); if (c === undefined) this.cache.set(key, (c = this._celda(i, j))); if (!c || c[5] > this.k) continue;
      const k = c[0], e = n[k]; if (e >= MAX[k]) continue; n[k]++;
      if (k === 'piedra') this.piedra.put(e, c); else { S[k].P.array.set([c[1], c[2], c[3], c[4]], e * 4); S[k].R.array[e * 2] = c[5]; S[k].R.array[e * 2 + 1] = c[6]; }
    }
    for (const k in S) { const s = S[k]; s.g.instanceCount = n[k]; s.o.visible = n[k] > 0; for (const [a, m] of [[s.P, 4], [s.R, 2]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[k] * m); a.needsUpdate = true; } }
    this.piedra.count(n.piedra); this.n = n; void clamp;
  }
}
