// Bloques de nieve sueltos: los del alud, las bolas que ruedan por las laderas y los trozos de muñeco.
import { mat, LIT, ALUD_GLSL } from './shared.js';
import { rockGeometry } from './geo.js';

/** Bloque de nieve: terrón compacto con caras rotas; la superficie grumosa la pone el sombreador. */
export const clod = (detalle = 4) => rockGeometry(91, detalle, { cuts: 7, hard: 0.8, flat: 0.9, bump: 2.2 });
export const clodMat = () => mat({
  vs: ALUD_GLSL + 'out vec3 vW, vN, vO; out float vA; void main(){ mat3 m = mat3(instanceMatrix) * smoothstep(1.3, 3.6, distance(instanceMatrix[3].xyz, uCam)); vec4 w = vec4(m * position + instanceMatrix[3].xyz, 1.0); vW = w.xyz; vA = aludVer(vW.xz, 0.8); vO = position * (0.6 + length(m[0])); vN = m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))); gl_Position = projectionMatrix * viewMatrix * w; }',
  fs: LIT + /* glsl */ `
  in vec3 vW, vN, vO; in float vA;
  void main(){
    gAlud = vA;     vec3 N = normalize(vN), w = pow(abs(normalize(vO)), vec3(4.0)); w /= w.x + w.y + w.z;
    vec4 t = texture(uSnowT, vO.zy * 0.34) * w.x + texture(uSnowT, vO.xz * 0.34) * w.y + texture(uSnowT, vO.xy * 0.34) * w.z, u = texture(uSnowT, vO.zy * 1.1) * w.x + texture(uSnowT, vO.xz * 1.1) * w.y + texture(uSnowT, vO.xy * 1.1) * w.z;
    vec3 n = normalize(N + vec3(t.r - 0.5, 0.0, t.g - 0.5) * 1.1 + vec3(0.0, u.r - 0.5, u.g - 0.5) * 0.6);
    float ao = clamp(0.80 + 0.22 * N.y + (t.b - 0.5) * 0.5 + (u.b - 0.5) * 0.35, 0.4, 1.15), s = mountainSun(vW.xz, 1.0) * castShadow(vW, N), nl = sat((dot(n, uSunDir) + 0.40) / 1.40);
    vec3 c = vec3(0.80, 0.84, 0.90) * (uSunCol * s * nl * nl * mix(0.8, 1.0, ao) + ambient(normalize(n + vec3(0.0, 0.9, 0.0)), ao) + headlamp(vW, n));
    outColor = finish(applyFog(c, vW), 1.0);
  }`,
});
