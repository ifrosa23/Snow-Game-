// Viento a rachas: un dibujo de ráfagas que viaja ladera abajo con el viento y que leen igual los árboles, la hierba, las telas, la nieve suelta y el sonido.
// La misma cuenta, con senos y sin texturas, en JS y en GLSL: así la racha que se ve venir por el bosque es la que después se oye y levanta polvo.
import { THREE, U } from '../gfx/shared.js';
import { clamp, lerp, smooth, damp } from '../core/util.js';

const R = (U.uRacha = { value: new THREE.Vector4(0, 0, 0.3, 1.5) }).value; // metros que lleva recorridos el dibujo (x, z), umbral para que haya racha y cuánto suma una entera
const F = (U.uRachaF = { value: new THREE.Vector2() }).value; // hacia dónde va, para que entre de golpe y se vaya despacio

export const VIENTO_GLSL = /* glsl */ `
uniform vec4 uRacha; uniform vec2 uRachaF;
// 0 = calma, 1 = en plena racha. Manchas de unos 150 m con los bordes deshilachados y el frente más brusco que la cola.
float racha(vec2 xz){
  vec2 p = xz - uRacha.xy, a = vec2(p.x * 0.0205 + 1.7 * sin(p.y * 0.0127 + 1.3), p.y * 0.0178 + 1.5 * sin(p.x * 0.0109 + 4.1)); a = sin(a + uRachaF * sin(a));
  return smoothstep(uRacha.z, uRacha.z + 0.52, a.x * a.y + 0.28 * sin(p.x * 0.067 + 1.2 * sin(p.y * 0.049)) * sin(p.y * 0.059 + 1.2 * sin(p.x * 0.043 + 2.0)));
}
// Cuántas veces el viento medio sopla en un sitio.
float soplo(vec2 xz){ return 1.0 - 0.3 * uRacha.w + uRacha.w * racha(xz); }
// Metros que se va la punta de un árbol de H metros con s m/s de viento: se tumba con la racha y vuelve a su compás; los altos, más despacio.
vec2 cimbreo(vec2 pie, float H, float z, float s){
  float L = s * sqrt(s) * 0.0142, f = uTime * 7.2 / sqrt(H + 1.0) + z * 6.283 + dot(pie, vec2(0.043, 0.031)); vec2 d = uWind / max(length(uWind), 0.01); L *= 0.15 * H / (1.0 + L);
  return d * L * (0.70 + 0.44 * sin(f)) + vec2(-d.y, d.x) * L * 0.24 * sin(f * 0.83 + z * 9.0);
}
`;

const S = Math.sin;
/** Racha en un punto (0..1); la misma cuenta que en la tarjeta. */
export function racha(x, z) {
  const p = x - R.x, q = z - R.y; let a = p * 0.0205 + 1.7 * S(q * 0.0127 + 1.3), b = q * 0.0178 + 1.5 * S(p * 0.0109 + 4.1); a = S(a + F.x * S(a)); b = S(b + F.y * S(b));
  return smooth(R.z, R.z + 0.52, a * b + 0.28 * S(p * 0.067 + 1.2 * S(q * 0.049)) * S(q * 0.059 + 1.2 * S(p * 0.043 + 2)));
}
/** Cuántas veces el viento medio sopla en un punto. */
export const soplo = (x, z) => 1 - 0.3 * R.w + R.w * racha(x, z);
/** Metros por segundo que sopla en un punto. */
export const sopla = (x, z) => soplo(x, z) * Math.hypot(U.uWind.value.x, U.uWind.value.y);

export class Viento {
  constructor() { this.g = 0; this.aqui = 1; this.v = 3.5; this.sube = 0; }
  /** Con buen tiempo, calma y alguna racha suelta; en la ventisca sopla siempre y las rachas se pisan unas a otras. (x, z): quien escucha. */
  update(dt, L, x, z) {
    const w = L.w.wind, v = (this.v = Math.max(0.01, Math.hypot(L.windX, L.windZ))), dx = L.windX / v, dz = L.windZ / v, c = (this.c = 9 + v * 0.9);
    R.x += dx * c * dt; R.y += dz * c * dt; R.z = lerp(0.34, -0.30, smooth(0.1, 1, w)); R.w = lerp(2.2, 0.95, smooth(0.15, 1, w)); F.set(-0.62 * dx, -0.62 * dz);
    const g = racha(x, z), a = this.g; this.g = dt > 0 ? damp(a, g, 3.5, dt) : a; this.sube = dt > 0 ? damp(this.sube, clamp((g - a) * 3), 4, dt) : this.sube; this.aqui = 1 - 0.3 * R.w + R.w * this.g; // g: racha donde se está, sin saltos; sube: está llegando
  }
}
