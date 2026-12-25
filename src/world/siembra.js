// Dónde hay árboles. Solo cuentas: lo hace el taller (core/taller.js) mientras se levanta la montaña.
import { hash2, clamp, lerp, smooth, manchas } from '../core/util.js';
import { HALF, SIZE } from './mapa.js';

export const CH = 256, NC = SIZE / CH;
export const HEIGHTS = [12.5, 10.5, 14.5], LARCH = 3; // el alerce es el cuarto tipo
export const ABETO_PLAZA = [-112, 2104, 13.4]; // el de las luces, en Valdenieve
const STEP = 7.6;

/** Siembra el bosque según la máscara. Por celda de 256 m, o null: P = x, y, z y altura de cada árbol, R = azar y tipo, y `de` = por dónde empieza cada cuadro de 16 m, que van seguidos. No necesita GPU. */
export function sowTrees(hf) {
  const cells = Array.from({ length: NC * NC }, () => []), M = (SIZE / STEP) | 0;
  let count = 0;
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const h1 = hash2(i, j), h2 = hash2(i + 9001, j);
    const x = -HALF + (i + 0.12 + 0.76 * h1) * STEP, z = -HALF + (j + 0.12 + 0.76 * h2) * STEP;
    const xi = ((x + HALF) / 4) | 0, zi = ((z + HALF) / 4) | 0, t = hf.masks[(zi * 2048 + xi) * 4 + 2] / 255;
    if (t < 0.12 || hash2(i, j + 7717) > t * 1.05 - 0.06) continue;
    const y = hf.at(x, z), alt = clamp((y - 1500) / 520), h4 = hash2(i * 3 + 1, j * 5 + 2);
    const s = lerp(1.12, 0.62, alt * alt) * (0.62 + 0.62 * Math.pow(h4, 0.8)) * (t < 0.5 ? 0.82 : 1);
    const kind = h4 < 0.42 ? 0 : h4 < 0.74 ? 1 : 2;
    const c = Math.min(NC - 1, ((z + HALF) / CH) | 0) * NC + Math.min(NC - 1, ((x + HALF) / CH) | 0);
    // Los alerces van por rodales, sobre todo hacia el límite del bosque; abajo hay alguno suelto.
    const rodal = 0.65 * manchas(x / 210 + 7, z / 210) + 0.35 * manchas(x / 74, z / 74 + 5), ale = hash2(i + 331, j * 7 + 4) < 0.02 + 0.80 * smooth(0.50, 0.68, rodal) * smooth(1450, 1740, y) * (1 - smooth(2140, 2240, y));
    cells[c].push(x, y - 0.18, z, s * HEIGHTS[kind], ale ? LARCH : kind, h1);
    count++;
  }
  { const [x, z, h] = ABETO_PLAZA; cells[(((z + HALF) / CH) | 0) * NC + (((x + HALF) / CH) | 0)].unshift(x, hf.at(x, z) - 0.1, z, h, 1, 0.31); count++; }
  return { count, cells: cells.map((l) => {
    const n = l.length / 6; if (!n) return null; const P = new Float32Array(n * 4), R = new Float32Array(n * 2), de = new Uint16Array(257), q = (o) => (((l[o + 2] + HALF) >> 4) & 15) * 16 + (((l[o] + HALF) >> 4) & 15);
    for (let o = 0; o < l.length; o += 6) de[q(o) + 1]++; for (let k = 0; k < 256; k++) de[k + 1] += de[k]; const va = de.slice();
    for (let o = 0; o < l.length; o += 6) { const k = va[q(o)]++; P[k * 4] = l[o]; P[k * 4 + 1] = l[o + 1]; P[k * 4 + 2] = l[o + 2]; P[k * 4 + 3] = l[o + 3]; R[k * 2] = l[o + 5]; R[k * 2 + 1] = l[o + 4]; }
    return { P, R, de };
  }) };
}
