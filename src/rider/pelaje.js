// Pelaje de los disfraces peludos: la misma piel repetida en capas cada vez más afuera, con los mechones recortados en cada una y caídos hacia donde los peina el cuerpo.
import { mat, LIT } from '../gfx/shared.js';

/** Sitio en el pelaje de un punto de la postura de reposo, en metros: x, alrededor del brazo, la pierna o el tronco; y, hacia donde cae el pelo. */
export const PEINADO = /* glsl */ `
vec2 peinado(vec3 b){
  float s = b.x < 0.0 ? -1.0 : 1.0, ax = abs(b.x);
  if (ax > 0.235 && b.y > 0.98) { vec2 d = vec2(ax, b.y) - vec2(0.20, 1.42); float v = dot(d, vec2(0.756, -0.654)); return vec2(atan(b.z - 0.22 * max(0.0, v - 0.284), dot(d, vec2(0.654, 0.756))) * 0.095 * s, v); }
  return vec2(b.y < 0.84 ? atan(ax - 0.124, b.z - 0.015) * 0.112 * s : atan(b.x, b.z) * 0.205, -b.y);
}
`;
/** Lo mismo, para labrar los mechones en la malla de quien se ve de lejos. */
export function peinado(x, y, z) {
  const s = x < 0 ? -1 : 1, ax = Math.abs(x), dx = ax - 0.2, dy = y - 1.42, v = dx * 0.756 - dy * 0.654;
  return ax > 0.235 && y > 0.98 ? [Math.atan2(z - 0.22 * Math.max(0, v - 0.284), dx * 0.654 + dy * 0.756) * 0.095 * s, v] : [y < 0.84 ? Math.atan2(ax - 0.124, z - 0.015) * 0.112 * s : Math.atan2(x, z) * 0.205, -y];
}

/** Cada copia lleva en `aId` quién es y, por encima de 128, la altura de su capa (de 0, la piel, a 63, las puntas). `lejos`: a qué distancia deja paso a la malla de siempre. */
export function materialPelaje(SKIN_VS, SILUETA, CERCA, uniforms, dat, lejos) {
  return mat({
    uniforms: { ...uniforms, uPeloD: lejos }, alphaToCoverage: true,
    vs: SKIN_VS + /* glsl */ `
    uniform float uPeloD; out vec3 vW, vN, vB, vT; out vec4 vX; out vec2 vK; flat out int vI;
    void main(){
      int e = int(aId + 0.5), id = e & 127; float k = float(e >> 7) / 63.0; vec3 q = position, m = normal; skin(id); float dc = distance(put(q), uCam);
      vec3 f = mix(vec3(0.0, -1.0, 0.0), vec3(q.x < 0.0 ? -0.756 : 0.756, -0.654, 0.10), smoothstep(0.17, 0.27, abs(q.x)) * step(0.96, q.y)); f -= m * dot(f, m);
      float L = (q.y > 1.56 ? 0.020 : mix(0.040, 0.030, smoothstep(0.9, 1.2, q.y))) * (1.0 - smoothstep(0.7, 1.0, dc / uPeloD)) * smoothstep(0.02, 0.42, dc); vec3 h = q - vec3(0.0, 1.64, 0.14); if (q.y > 1.5) L *= 1.0 - 0.9 * smoothstep(0.1, 0.6, -dot(m, normalize(h))) * step(length(h / vec3(0.088, 0.1, 0.09)), 1.2); // el hueco de la cara, sin pelo hacia dentro
      vec3 t = m * (1.0 - 0.7 * k) + f * (0.15 + 1.5 * k); q += (m * (k - 0.35 * k * k) + f * (0.15 * k + 0.75 * k * k)) * L;
      vX = texelFetch(uBones, ivec2(${dat}, id), 0); vW = put(q); float ra = vX.z * k * k * L; vW += ra * 0.5 * vec3(sin(uTime * 23.0 + position.y * 31.0), sin(uTime * 19.0 + position.x * 27.0 + position.z * 21.0), sin(uTime * 27.0 + position.y * 23.0)); // la velocidad lo hace temblar
      vN = vec3(dot(R0.xyz, m), dot(R1.xyz, m), dot(R2.xyz, m)); vT = vec3(dot(R0.xyz, t), dot(R1.xyz, t), dot(R2.xyz, t)); vB = position; vK = vec2(k, aZ.z); vI = id;
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); ${CERCA}
    }`,
    fs: LIT + PEINADO + /* glsl */ `
    uniform sampler2D uPal; in vec3 vW, vN, vB, vT; in vec4 vX; in vec2 vK; flat in int vI;
    ${SILUETA}
    vec3 dado(ivec2 p){ uvec3 v = uvec3(uint(p.x + 9000), uint(p.y + 9000), uint(p.x * 7 + p.y * 13 + 90000)) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v & 0xffffu) / 65535.0; }
    void main(){
      if (vX.w > 1.5) discard; float al = roza(vX.w), k = vK.x, px = length(fwidth(vB)); vec2 p = peinado(vB);
      // Mechones de un par de centímetros que se afilan hacia la punta, cada columna a su aire, y dentro de cada uno sus hebras, que se juntan con él.
      p.x += 0.0035 * sin(p.y * 61.0 + p.x * 23.0) + 0.0022 * sin(p.y * 149.0 - p.x * 57.0); vec2 q = p / vec2(0.0105, 0.0215); q.y += dado(ivec2(int(floor(q.x)), 31)).x * 9.0; vec2 g = floor(q), d = fract(q) - 0.5; vec3 h = dado(ivec2(g)); d += (h.xy - 0.5) * vec2(0.30, 0.5);
      float u = k / (0.45 + 0.55 * h.z), lj = smoothstep(0.004, 0.011, px), m = 1.10 - pow(u, 1.4) - mix(length(d * vec2(1.0, 0.8)) * 1.5, 0.55, lj), fi = (1.0 - smoothstep(0.0006, 0.0017, px)) * smoothstep(0.0, 0.25, k); vec2 s = (d * (1.0 + 1.1 * u) + g) * vec2(9.0, 18.0); vec3 hs = dado(ivec2(floor(s)) + 977);
      float hebra = 0.66 - 0.40 * u * (0.6 + 0.8 * hs.z) - length(fract(s) - 0.5 + (hs.xy - 0.5) * 0.4); m = min(m + (hs.x - 0.5) * 0.7 * fi, mix(1.0, hebra * 2.4, fi)); float a = clamp(m / max(fwidth(m), 0.10) + 0.5, 0.0, 1.0);
    #if HQ
      al *= a; if (al < 0.04) discard;
    #else
      if (a < 0.5) discard;
    #endif
      float ra = texture(uNoiseT, vec2(p.x * 9.0 + h.x * 0.05, p.y * 0.9)).b - 0.5; vec3 n = normalize(normalize(vN) + (h - 0.5) * 0.22 * (1.0 - lj)), V = normalize(uCam - vW), T = normalize(vT), B = pow(texelFetch(uPal, ivec2(11, vI), 0).rgb, vec3(2.2));
      float AO = vK.y * mix(0.30, 1.0, pow(k, 0.75)) * mix(1.0, 0.62 + 0.62 * hs.y, fi) * (1.0 + 0.5 * ra); vec3 A = B * (0.66 + 0.40 * k) * (0.94 + 0.12 * h.x * (1.0 - lj) + 0.06 * lj + 0.35 * ra);
      float sm = mountainSun(vW.xz, vX.x + 1.0), sh = castShadow(vW + n * 0.02 + uSunDir * 0.03, n) * sm, ndl = dot(n, uSunDir), tl = dot(T, uSunDir), dif = mix(clamp((ndl + 0.4) / 1.4, 0.0, 1.0), sqrt(max(0.0, 1.0 - tl * tl)) * smoothstep(-0.4, 0.4, ndl), 0.5);
      vec3 c = A * (uSunCol * dif * sh * (0.35 + 0.65 * AO) + ambient(n, 1.0) * AO + headlamp(vW, n) * AO), H = normalize(V + uSunDir); float th = dot(T, H); c += uSunCol * sh * (0.10 * pow(sqrt(max(0.0, 1.0 - th * th)), 26.0)) * B * AO * smoothstep(-0.1, 0.4, ndl);
      float ca = 1.0 - abs(dot(n, V)); c += uSunCol * sm * castShadow(vW + uSunDir * 0.14, vec3(0.0)) * B * pow(max(0.0, dot(-V, uSunDir)), 3.0) * ca * k * 1.4 + ambient(n, 1.0) * B * AO * ca * ca * k * 0.35; // a contraluz se encienden las puntas
      outColor = finish(applyFog(c, vW), al);
    }`,
  });
}
