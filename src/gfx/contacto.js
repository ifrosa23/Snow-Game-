// Contacto con la nieve: la parte del cielo que botas, tablas, ruedas y patas le tapan a la que tienen debajo y al lado.
// Con el sol detrás de una nube o de la montaña es lo único que los pega al suelo. Va en uniformes: el suelo lo calcula con los apoyos del mismo fotograma, a cualquier calidad.
import { U } from './shared.js';

export const CUERPOS = 5, APOYOS = 3;
const L = []; // los más cercanos a la cámara: [metros, x, y, z, función que dice sus apoyos, de quién]

/** Apunta un cuerpo que pisa en (x, y, z), a d metros de la cámara. Si queda entre los más cercanos se llamará a pon(i, quien), que da sus apoyos. */
export function cuerpo(d, x, y, z, pon, quien) {
  let i = L.length; while (i > 0 && L[i - 1][0] > d) i--; if (i >= CUERPOS) return;
  L.splice(i, 0, [d, x, y, z, pon, quien]); if (L.length > CUERPOS) L.length = CUERPOS;
}
/** Apoyo k del cuerpo i, una plancha y lo que sube de ella: centro, medio largo (dx, dz) y medio ancho w, a h metros de la nieve; f = cuánto tapa (la nieve deja pasar luz: nunca del todo); g = radio de la pierna, bota o rueda. */
export function apoyo(i, k, x, z, dx, dz, w, h, f = 0.72, g = 0) { const n = i * APOYOS + k; U.uPie.value[n].set(x, z, dx, dz); U.uPieK.value[n].set(w, h > 0.012 ? h : 0.012, f, g); }
/** Pasa los apuntados a la tarjeta. */
export function pega() {
  for (let i = 0; i < CUERPOS; i++) {
    const b = L[i], u = U.uBlob.value[i]; if (!b) { u.w = 0; continue; }
    u.set(b[1], b[2], b[3], 1); for (let k = 0; k < APOYOS; k++) U.uPieK.value[i * APOYOS + k].set(0, 1, 0, 0); b[4](i, b[5]);
  }
  L.length = 0;
}

export const CONTACTO_GLSL = /* glsl */ `
uniform vec4 uBlob[${CUERPOS}], uPie[${CUERPOS * APOYOS}], uPieK[${CUERPOS * APOYOS}]; // dónde pisa cada cuerpo (w = lo hay); centro y medio largo de cada apoyo; medio ancho, altura, fuerza y grosor
/** Parte del cielo tapada (0..1). Lo de una plancha horizontal se sabe exacto: sale del seno de los ángulos con que se ven sus cantos. */
float contacto(vec2 p){
  float o = 1.0;
  for (int i = 0; i < ${CUERPOS}; i++) {
    vec2 q = p - uBlob[i].xz; float d = uBlob[i].w > 0.5 ? dot(q, q) : 9.0, c = 1.0; if (d > 2.9) continue;
    for (int k = i * ${APOYOS}; k < i * ${APOYOS} + ${APOYOS}; k++) {
      vec4 A = uPie[k], K = uPieK[k]; vec2 r = p - A.xy; float l = length(A.zw) + 1e-4, s = abs(dot(r, A.zw)) / l, t = abs(r.x * A.w - r.y * A.z) / l, h = K.y * K.y;
      vec4 e = vec4(K.x - t, K.x + t, l - s, l + s); e *= inversesqrt(e * e + vec2(h, h + 0.025 * l * l).xxyy); // las puntas se levantan: a lo largo se acaba más despacio
      c *= (1.0 - K.z * 0.25 * (e.x + e.y) * (e.z + e.w)) * (1.0 - 0.5 * K.w * inversesqrt(dot(r, r) + K.w * K.w + 4.0 * h));
    }
    o *= mix(1.0, c, smoothstep(2.9, 1.2, d));
  }
  return 1.0 - o;
}
`;
