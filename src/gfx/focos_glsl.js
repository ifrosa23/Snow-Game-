// Luz de farolas y focos en el sombreador. Va aparte, sin dependencias, porque forma parte del GLSL común a todos los materiales.
export const LUZ_TOPE = 2.4, LUZ_MAX = 5; // luz que cabe en el mapa del suelo y focos que caben en el sombreador
export const PUEBLO = [-150, 2120], CALIDA = [1.0, 0.64, 0.31], BLANCA = [0.79, 0.91, 1.03]; // las del pueblo tiran a ámbar; las de las pistas, a blanco frío: así lo que queda en sombra de la luna no parece barro
const v3 = (c) => `vec3(${c.map((x) => x.toFixed(2)).join(', ')})`;

/** Luz que deja una lámpara en suelo llano según el cuadrado de la distancia al centro de su charco, medida en radios. Es la misma cuenta que `charco` en el sombreador. */
export const charco = (q) => (q >= 9 ? 0 : Math.pow(1 + q, -1.5) * (1 - q / 9) ** 2);

/** Lo que usa todo el que recibe luz de noche. Va dentro del GLSL común. */
export const FOCOS_GLSL = /* glsl */ `
#if HQ > 1
#define LUCES 5
#elif HQ > 0
#define LUCES 4
#else
#define LUCES 3
#endif
uniform float uLzN, uBruma; uniform vec4 uLzP[LUCES], uLzQ[LUCES], uLzC[LUCES]; // lámpara y cuánto cuenta; centro del charco, 1/radio² y fuerza; color y sombra (signo: recuadro)
float charco(float q){ float w = max(1.0 - q / 9.0, 0.0), s = inversesqrt(1.0 + q); return s * s * s * w * w; }
#if SHADOWS > 0 && !defined(VERTICE)
uniform mat4 uLzV[2];
// Sombra que deja un foco: los dos recuadros van encima del mapa nítido del sol, en la misma textura.
float sombraFoco(int k, vec3 p){
  vec4 q = uLzV[k] * vec4(p, 1.0); if (q.w <= 0.0) return 1.0; vec3 c = q.xyz / q.w; vec2 e = abs(c.xy - 0.5); float m = max(e.x, e.y); if (m > 0.48 || c.z > 1.0) return 1.0;
  vec3 o = vec3((c.x + float(k)) * 0.5, uSMp.z + c.y * (1.0 - uSMp.z), c.z); vec2 t = vec2(uSMp.x, uSMp.x * uSMp.z) * 1.35;
  float s = texture(uSM0, o + vec3(-0.46, -0.93, 0.0) * vec3(t, 0.0)) + texture(uSM0, o + vec3(0.93, -0.42, 0.0) * vec3(t, 0.0)) + texture(uSM0, o + vec3(0.42, 0.95, 0.0) * vec3(t, 0.0)) + texture(uSM0, o + vec3(-0.94, 0.45, 0.0) * vec3(t, 0.0));
  return mix(s * 0.25, 1.0, smoothstep(0.38, 0.48, m));
}
#endif
// Luz de farolas y focos que llega a un punto con su normal. Con normal nula, la que recibe algo suelto en el aire, venga de donde venga.
vec3 farolas(vec3 wp, vec3 n){
  if (uLuces < 0.01) return vec3(0.0);
  vec2 uv = wp.xz / 8192.0 + 0.5; float b = textureLod(uLampT, uv, 0.0).r, r = b * b * ${LUZ_TOPE.toFixed(1)}, aire = step(dot(n, n), 0.01); vec3 s = vec3(0.0);
  if (uLzN > 0.5) for (int i = 0; i < LUCES; i++) {
    if (uLzP[i].w <= 0.0) continue; vec2 e = wp.xz - uLzQ[i].xy; float q = dot(e, e) * uLzQ[i].z; if (q > 9.0) continue;
    float g = charco(q) * uLzQ[i].w * uLzP[i].w; r -= g; vec3 L = uLzP[i].xyz - wp; float d2 = dot(L, L); L *= inversesqrt(d2);
    float nl = dot(n, L), k = g * mix(clamp((nl + 0.04) / max(L.y, 0.45), 0.0, 1.8), 0.8, aire);
#if SHADOWS > 0 && !defined(VERTICE)
    float sm = uLzC[i].w; if (sm != 0.0 && k > 0.004) k *= mix(1.0, sombraFoco(sm > 0.0 ? 0 : 1, wp + n * 0.05 + L * 0.06), abs(sm));
#endif
    s += uLzC[i].rgb * k;
  }
  r -= 0.010;
  if (r > 0.0) {
    // El resto, del mapa: viene de donde crece, y así marca surcos, pliegues y espaldas en vez de aplanarlo todo.
    const float e = 5.0 / 8192.0; float f = 1.0;
    if (aire < 0.5) { vec2 g = vec2(textureLod(uLampT, uv + vec2(e, 0.0), 0.0).r - textureLod(uLampT, uv - vec2(e, 0.0), 0.0).r, textureLod(uLampT, uv + vec2(0.0, e), 0.0).r - textureLod(uLampT, uv - vec2(0.0, e), 0.0).r) * 2.0 / (b + 0.06); g *= min(1.0, 1.5 / max(length(g), 1e-3)) * 1.8; f = 0.12 + 1.06 * sat((dot(n, normalize(vec3(g.x, 1.0, g.y))) + 0.08) / 1.08); }
    s += mix(${v3(CALIDA)}, ${v3(BLANCA)}, smoothstep(420.0, 640.0, distance(wp.xz, vec2(${PUEBLO[0].toFixed(1)}, ${PUEBLO[1].toFixed(1)})))) * r * f; // cálidas en el pueblo, blancas en la montaña
  }
  return s * uLuces * 1.5;
}
float ang(float x){ return 1.5708 * x / (0.9 + abs(x)); } // arco tangente barato
// Haz de los focos cercanos: luz que el aire frío, lleno de cristales, devuelve a lo largo de la mirada hasta d metros.
vec3 haces(vec3 dir, float d){
  vec3 s = vec3(0.0);
  for (int i = 0; i < LUCES; i++) {
    if (uLzP[i].w <= 0.0) continue; vec3 v = uLzP[i].xyz - uCam; float t0 = dot(v, dir), h = sqrt(max(dot(v, v) - t0 * t0, 0.09)), a = (ang((d - t0) / h) + ang(t0 / h)) / h; if (a <= 0.0) continue;
    vec3 A = normalize(vec3(uLzQ[i].x, uLzP[i].y - 9.0, uLzQ[i].y) - uLzP[i].xyz), P = uCam + dir * clamp(t0, 0.0, d) - uLzP[i].xyz; float c = dot(P, A) / max(length(P), 1e-3); // cono: hacia dónde queda el punto del rayo más próximo a la lámpara
    s += uLzC[i].rgb * uLzQ[i].w * uLzP[i].w * a * (0.10 + 0.90 * smoothstep(0.30, 0.92, c));
  }
  return s * uBruma * uLuces;
}
`;
