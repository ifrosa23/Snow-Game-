// Pelo: el peinado de cada persona de `cara.js`, con brillo a lo largo del mechón, vaivén en lo que cuelga y aplastado bajo el casco o el gorro.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { decodePNG } from '../core/png.js';
import { CARAS } from './cara.js';
import { clamp } from '../core/util.js';

/** geo: por persona, sus cuatro niveles de detalle (`null` si va rapada). bajo: los mismos, solo con lo que asoma por debajo de un gorro. tipo: 0 cae desde la coronilla, 1 rizado, 2 peinado hacia atrás. */
export const PELO = { ok: false, geo: [], bajo: [], largo: [], tipo: [], tex: null };
/** Borde del gorro según el acimut, con algo de margen (el del casco queda más bajo): por encima, el pelo no se ve. */
const borde = (x, z) => { const a = (Math.abs(Math.atan2(x, z - 0.003)) * 180) / Math.PI, t = clamp((a - 31.5) / 88.8); return 1.722 - 0.066 * t * t * (3 - 2 * t); };

export async function cargaPelo(base = '', mitad = false) {
  if (PELO.ok) return PELO;
  const img = (async () => { const b = await (await fetch(base + 'assets/gente/pelo.jpg')).blob(); if (typeof createImageBitmap === 'function') try { return await createImageBitmap(b, mitad ? { resizeWidth: 512, resizeHeight: 1024, resizeQuality: 'high' } : {}); } catch { /* entera, por el camino de siempre */ } const i = new Image(), u = URL.createObjectURL(b); i.src = u; await i.decode(); URL.revokeObjectURL(u); return i; })();
  const { data } = await decodePNG(await (await fetch(base + 'assets/gente/pelo.png')).arrayBuffer()), dv = new DataView(data.buffer, data.byteOffset), ini = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(data.subarray(8, ini)));
  const lee = (C, [o, n]) => new C(data.slice(ini + o, ini + o + n * C.BYTES_PER_ELEMENT).buffer);
  H.gente.forEach((g, k) => {
    PELO.tipo.push(!g ? 0 : /afro/.test(H.estilos[g.e]) ? 1 : /short04|pony|braid/.test(H.estilos[g.e]) ? 2 : 0); if (!g) { PELO.geo.push(null); PELO.bajo.push(null); PELO.largo.push(0); return; }
    const q = lee(Int16Array, g.pos), n = q.length / 3, P = new Float32Array(n * 3), K = new Uint8Array(n * 4), W = new Float32Array(n * 4), Z = new Float32Array(n * 3), nor = lee(Int8Array, g.nor), N = new Float32Array(n * 3); let y1 = 9;
    for (let i = 0; i < n; i++) { for (let e = 0; e < 3; e++) { P[i * 3 + e] = q[i * 3 + e] / 6e4 + (e === 1 ? 1.5 : 0); N[i * 3 + e] = nor[i * 4 + e] / 127; } y1 = Math.min(y1, P[i * 3 + 1]); const y = P[i * 3 + 1], a = clamp((y - 1.34) / 0.2), m = a >= 0.5; K[i * 4] = m ? 3 : 2; K[i * 4 + 1] = m ? 2 : 3; W[i * 4] = m ? a : 1 - a; W[i * 4 + 1] = m ? 1 - a : a; Z[i * 3] = 26; Z[i * 3 + 1] = nor[i * 4 + 3] / 127; Z[i * 3 + 2] = 1; }
    const at = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3), aK: new THREE.BufferAttribute(K, 4), aW: new THREE.BufferAttribute(W, 4), aZ: new THREE.BufferAttribute(Z, 3), aU: new THREE.BufferAttribute(lee(Uint16Array, g.uv), 2, true) };
    const hace = (I) => { const o = new THREE.BufferGeometry(); for (const a in at) o.setAttribute(a, at[a]); o.setIndex(new THREE.BufferAttribute(I, 1)); return o; }, L = g.idx.map((r) => lee(Uint16Array, r)), bajo = (i) => P[i * 3 + 1] < borde(P[i * 3], P[i * 3 + 2]) && P[i * 3 + 2] < 0.052;
    PELO.geo.push(L.map(hace)); PELO.bajo.push(L.map((I) => { const o = []; for (let i = 0; i < I.length; i += 3) if (bajo(I[i]) || bajo(I[i + 1]) || bajo(I[i + 2])) o.push(I[i], I[i + 1], I[i + 2]); return hace(Uint16Array.from(o)); })); PELO.largo.push(Math.max(0, 1.56 - y1));
  });
  const t = (PELO.tex = new THREE.Texture(await img)); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; PELO.ok = true; return PELO;
}

const lin = (h) => [16, 8, 0].map((s) => Math.pow(((h >> s) & 255) / 255, 2.2).toFixed(4)).join(', ');
/** Desplazamiento del pelo suelto (columna `dat + 5`) y aplastado bajo lo que se lleve en la cabeza. */
export const PELO_VS = (dat) => /* glsl */ `
vec4 peloMov; vec3 pelo(vec3 q, int id){
  peloMov = texelFetch(uBones, ivec2(${dat + 5}, id), 0); peloMov.w = float(int(peloMov.w + 0.5) & 3);
  if (peloMov.w > 0.5) { vec3 e = peloMov.w > 1.5 ? vec3(0.0865, 0.104, 0.112) : vec3(0.0925, 0.104, 0.115), d = q - vec3(0.0, 1.69, 0.003); float a = abs(atan(d.x, d.z)), b = peloMov.w > 1.5 ? mix(1.717, 1.646, smoothstep(0.55, 2.1, a)) : mix(1.717, 1.614, smoothstep(0.8, 1.45, a)), k = length(d / vec3(e.x, d.y > 0.0 ? e.y : 0.30, e.z)); if (k > 1.0) q = mix(q, vec3(0.0, 1.69, 0.003) + d / k, smoothstep(b - 0.022, b + 0.004, q.y)); } else q = prieta(q, id, 0.0015);
  return q;
}
/** Cuánto cuelga cada punto: nada pegado al cráneo, todo en la punta. */
float cuelga(vec3 q){ return clamp((length((q - vec3(0.0, 1.69, 0.0)) * vec3(1.0, 1.0, 0.9)) - 0.125) / 0.22, 0.0, 1.3); }
vec3 vaiven(vec3 w, vec3 q){ float k = cuelga(q); vec3 o = peloMov.xyz * k * k; return w + o + vec3(0.0, dot(o, o) * 1.6, 0.0); }
`;
export function materialPelo(SKIN_VS, SILUETA, CERCA, uniforms, dat) {
  const G = CARAS.gente, n = G.length, TIPO = `const int TIPO[${n}] = int[](${G.map((_, k) => PELO.tipo[k] || 0).join(', ')}); bool cola(vec3 q){ return q.z < -0.085 && q.y < 1.69; }`;
  return mat({
    uniforms: { ...uniforms, uPeloT: { value: PELO.tex } }, side: THREE.DoubleSide, alphaToCoverage: true,
    vs: SKIN_VS + PELO_VS(dat) + TIPO + /* glsl */ `
    in vec2 aU; out vec3 vW, vN, vB, vT; out vec4 vX; out vec3 vU; flat out ivec2 vI;
    void main(){
      int id = int(aId + 0.5), quien = int(texelFetch(uBones, ivec2(${dat + 2}, id), 0).w + 0.5), ti = TIPO[quien]; vec3 q = pelo(position, id), m = ti == 1 ? normalize(q - vec3(0.0, 1.69, -0.01)) : normal; skin(id); vW = vaiven(put(q), q); vN = vec3(dot(R0.xyz, m), dot(R1.xyz, m), dot(R2.xyz, m)); // el rizo se ilumina como un ovillo
      vec3 f = q - vec3(0.0, 1.80, -0.02); f = mix(f, vec3(0.0, -1.0, 0.0), smoothstep(1.62, 1.5, q.y)); if (ti == 2 && !cola(q)) f = vec3(0.0, 0.0, -1.0); f -= normal * dot(f, normal); vT = vec3(dot(R0.xyz, f), dot(R1.xyz, f), dot(R2.xyz, f));
      vB = q; vU = vec3(aU, aZ.y); vX = texelFetch(uBones, ivec2(${dat}, id), 0); vI = ivec2(quien, int(peloMov.w + 0.5));
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); ${CERCA}
    }`,
    fs: LIT + /* glsl */ `
    uniform sampler2D uPeloT; in vec3 vW, vN, vB, vT; in vec4 vX; in vec3 vU; flat in ivec2 vI;
    const vec3 PEL[${n}] = vec3[](${G.map((g) => `vec3(${lin(g.pelo)})`).join(', ')}); ${TIPO}
    ${SILUETA}
    /** Mechón a mechón: el ángulo alrededor de la coronilla (o de la línea de la frente a la nuca, en lo peinado hacia atrás) apenas cambia de la raíz a la punta, así que un ruido estirado a lo largo dibuja cada uno. x: hebras; y: mechones. De lejos se promedia solo. */
    vec2 hebras(vec3 q, int ti){
      if (ti == 1) return vec2(texture(uNoiseT, q.xy * 2.3 + q.zz * vec2(1.7, 2.9)).b, texture(uNoiseT, q.zy * 3.1 + q.xx * vec2(1.3, -0.9)).g) - 0.5;
      bool at = ti == 2 && !cola(q); float s = at ? q.z : q.y, a = (at ? atan(q.x, q.y - 1.66) : atan(q.x, q.z + 0.02)) / 6.2832, b = fract(a), u = fwidth(a) <= fwidth(b) + 1e-5 ? a : b; // la costura, siempre fuera del píxel
      u += 0.010 * (texture(uNoiseT, vec2(u * 2.0, s * 1.1)).r - 0.5); return vec2(texture(uNoiseT, vec2(u * 3.0, s * 0.09)).a, texture(uNoiseT, vec2(u * 2.0, s * 0.30)).b) - 0.5;
    }
    void main(){
      if (vX.w > 1.5) { luz(vX.w); return; } float al = roza(vX.w);
      if (vI.y > 0) { float a = abs(atan(vB.x, vB.z - 0.003)), b = vI.y > 1 ? mix(1.717, 1.646, smoothstep(0.55, 2.1, a)) : mix(1.717, 1.614, smoothstep(0.8, 1.45, a)); if (vB.y > b + 0.012 || vB.z > 0.056) discard; } // bajo el casco no asoma flequillo
      vec4 t = texture(uPeloT, vU.xy); int ti = TIPO[vI.x]; vec2 he = hebras(vB, ti); float a = t.g + (he.x * 0.75 + he.y * 0.5) * smoothstep(0.02, 0.2, t.g) * smoothstep(1.0, 0.8, t.g), l = clamp(t.r + he.x * 0.34 + he.y * 0.42, 0.03, 1.0), w = max(fwidth(a), 0.10); a = clamp((a - 0.42) / w + 0.5, 0.0, 1.0); // en el borde, hebra a hebra
    #if HQ
      al *= a; if (al < 0.03) discard;
    #else
      if (a < 0.5) discard;
    #endif
      vec3 n = normalize(vN), V = normalize(uCam - vW), T = normalize(vT), base = PEL[vI.x]; if (dot(n, V) < 0.0) n = normalize(n - 2.0 * dot(n, V) * V * 0.9); n = normalize(n + normalize(cross(n, T) + 1e-4) * (he.x * 0.5 + he.y * 1.1));
      float AO = vU.z * (0.55 + 0.75 * l), ve = l - 0.46; vec3 A = base * (0.45 + 1.25 * l) * mix(vec3(1.0), vec3(1.10, 1.0, 0.86), clamp(ve * 2.0, 0.0, 1.0));
      float nie = smoothstep(0.30, 0.55, l * 0.5 + 0.5 * texture(uNoiseT, vB.xz * 5.0).g + 0.25 * (vX.y - 0.5)) * smoothstep(0.30, 0.9, vX.y) * smoothstep(-0.2, 0.5, n.y); A = mix(A, vec3(0.70, 0.73, 0.78), nie * 0.8);
      float sm = mountainSun(vW.xz, vX.x + 1.0), sh = min(castShadow(vW + n * 0.012, n), castShadow(vW + uSunDir * 0.05, vec3(0.0)) * 0.5 + 0.5) * sm, ndl = dot(n, uSunDir), tl = dot(T, uSunDir), dif = mix(clamp((ndl + 0.35) / 1.35, 0.0, 1.0), sqrt(max(0.0, 1.0 - tl * tl)) * smoothstep(-0.35, 0.35, ndl), 0.45);
      vec3 c = A * (uSunCol * dif * sh * (0.45 + 0.55 * AO) + ambient(n, 1.0) * AO + headlamp(vW, n));
      // Dos brillos a lo largo del mechón: uno claro en la superficie y otro, teñido, que ha pasado por dentro.
      vec3 H = normalize(V + uSunDir), T1 = normalize(T + n * (0.10 + ve * 0.55)), T2 = normalize(T + n * (-0.16 + ve * 0.55)); float h1 = dot(T1, H), h2 = dot(T2, H), s1 = pow(sqrt(max(0.0, 1.0 - h1 * h1)), 140.0), s2 = pow(sqrt(max(0.0, 1.0 - h2 * h2)), 34.0), ver = smoothstep(-0.1, 0.35, ndl) * (1.0 - nie) * (ti == 1 ? 0.12 : 1.0);
      c += uSunCol * sh * ver * (0.035 * s1 + s2 * 0.42 * (base + 0.01)) * (0.4 + 1.2 * l) * AO;
      float tr = pow(max(0.0, dot(-V, uSunDir)), 5.0) * (1.0 - abs(dot(n, V))); c += uSunCol * sm * castShadow(vW + uSunDir * 0.12, vec3(0.0)) * base * tr * 1.6; // contraluz
      c += skyBase(reflect(-V, n)) * AO * (0.010 + 0.05 * pow(1.0 - abs(dot(n, V)), 3.0));
      outColor = finish(applyFog(c, vW), al);
    }`,
  });
}

/** Péndulo del pelo suelto: se queda atrás al arrancar, vuela con la velocidad y rebota en los botes. `B`: matriz de datos; `o`: dónde escribir. */
export class Vaiven {
  constructor() { this.x = this.y = this.z = this.vx = this.vy = this.vz = 0; this.p = null; }
  mueve(p, v, dt, t, sem) { // p: cabeza en el mundo; v: velocidad del personaje
    if (dt < 1e-4) return; const P = this.p || (this.p = { x: p.x, y: p.y, z: p.z, ux: v.x, uy: v.y, uz: v.z }), d = Math.min(dt, 0.05), ux = (p.x - P.x) / dt, uy = (p.y - P.y) / dt, uz = (p.z - P.z) / dt, k = 95, c = 7.5; let ax = -(ux - P.ux) / dt, ay = -(uy - P.uy) / dt, az = -(uz - P.uz) / dt; const l = Math.hypot(ax, ay, az), m = l > 45 ? 45 / l : 1; ax *= m; ay *= m; az *= m; P.x = p.x; P.y = p.y; P.z = p.z; P.ux = ux; P.uy = uy; P.uz = uz;
    const s = Math.hypot(ux, uy, uz), dr = Math.min(1.05, s * 0.045), r = s > 2 ? 1 + 0.35 * Math.sin(t * 17 + sem * 9) + 0.2 * Math.sin(t * 29 + sem * 5) : 1, f = s > 0.1 ? (-dr * r * k * 0.16) / s : 0;
    this.vx += (ax * 0.32 + ux * f - k * this.x - c * this.vx) * d; this.vy += (ay * 0.22 + uy * f + (s > 3 ? dr * 2.6 : 0) - k * this.y - c * this.vy) * d; this.vz += (az * 0.32 + uz * f - k * this.z - c * this.vz) * d;
    this.x += this.vx * d; this.y += this.vy * d; this.z += this.vz * d; const q = Math.hypot(this.x, this.y, this.z), mx = 0.24; if (q > mx) { const e = mx / q; this.x *= e; this.y *= e; this.z *= e; }
  }
  escribe(B, o, gorro) { B[o] = this.x; B[o + 1] = this.y; B[o + 2] = this.z; B[o + 3] = gorro; }
}
