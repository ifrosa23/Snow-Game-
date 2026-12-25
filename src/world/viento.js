// Viento a rachas: un dibujo de ráfagas que viaja ladera abajo con el viento y que leen igual los remontes, la nieve suelta, las velas y el sonido.
import { clamp, lerp, smooth, damp } from '../core/util.js';

const R = { x: 0, y: 0, z: 0.3, w: 1.5 }, F = { x: 0, y: 0 }; // metros que lleva recorridos el dibujo (x, z), umbral para que haya racha y cuánto suma una entera; hacia dónde va, para que entre de golpe y se vaya despacio
/** El viento medio, en metros por segundo. */
export const V = { x: 2, z: 1 };

const S = Math.sin;
/** Racha en un punto (0..1). */
export function racha(x, z) {
  const p = x - R.x, q = z - R.y; let a = p * 0.0205 + 1.7 * S(q * 0.0127 + 1.3), b = q * 0.0178 + 1.5 * S(p * 0.0109 + 4.1); a = S(a + F.x * S(a)); b = S(b + F.y * S(b));
  return smooth(R.z, R.z + 0.52, a * b + 0.28 * S(p * 0.067 + 1.2 * S(q * 0.049)) * S(q * 0.059 + 1.2 * S(p * 0.043 + 2)));
}
/** Cuántas veces el viento medio sopla en un punto. */
export const soplo = (x, z) => 1 - 0.3 * R.w + R.w * racha(x, z);
/** Metros por segundo que sopla en un punto. */
export const sopla = (x, z) => soplo(x, z) * Math.hypot(V.x, V.z);

export class Viento {
  constructor() { this.g = 0; this.aqui = 1; this.v = 3.5; this.sube = 0; }
  /** Con buen tiempo, calma y alguna racha suelta; en la ventisca sopla siempre y las rachas se pisan unas a otras. (x, z): quien escucha. */
  update(dt, L, x, z) {
    const w = L.w.wind, v = (this.v = Math.max(0.01, Math.hypot(L.windX, L.windZ))), dx = L.windX / v, dz = L.windZ / v, c = (this.c = 9 + v * 0.9);
    R.x += dx * c * dt; R.y += dz * c * dt; R.z = lerp(0.34, -0.30, smooth(0.1, 1, w)); R.w = lerp(2.2, 0.95, smooth(0.15, 1, w)); F.x = -0.62 * dx; F.y = -0.62 * dz; V.x = L.windX; V.z = L.windZ;
    const g = racha(x, z), a = this.g; this.g = dt > 0 ? damp(a, g, 3.5, dt) : a; this.sube = dt > 0 ? damp(this.sube, clamp((g - a) * 3), 4, dt) : this.sube; this.aqui = 1 - 0.3 * R.w + R.w * this.g; // g: racha donde se está, sin saltos; sube: está llegando
  }
}
