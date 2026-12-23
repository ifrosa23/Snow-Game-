// Laderas de nieve. Sin esto, una pala empinada es un plano que sube y las pistas la cortan a cuchillo.
import { Noise, clamp, lerp, smooth } from './noise.mjs';
import { blur } from './erosion.mjs';
import { CELL, toWorld } from './grid.mjs';

const VEC = (N) => [[1, 1], [-1, 1], [N, 1], [-N, 1], [N + 1, Math.SQRT2], [N - 1, Math.SQRT2], [-N + 1, Math.SQRT2], [-N - 1, Math.SQRT2]];
/** Mínimo sin arista: las dos superficies se funden en r metros. */
const funde = (a, b, r) => { const t = clamp(0.5 + (b - a) / (2 * r), 0, 1); return lerp(b, a, t) - r * t * (1 - t); };

/** Taludes de una pista: por encima, el terreno se tumba hacia atrás hasta encontrar la ladera, y por debajo se rellena un poco. Todo se mide desde la altura
 *  que lleva la pista en ese punto, así el pie del talud baja con ella. celdas y D: lo que tiene cerca y a qué distancia; P: altura de la pista en su punto más próximo;
 *  fijo(k): suelo que no se mueve; libre: 0 = no se toca. */
export function tiendeTaludes(h, celdas, D, w, P, fijo, libre, N, s) {
  const n1 = new Noise(6121 + s), n2 = new Noise(787 + s), nb = VEC(N), L = [], U = new Map(), A = new Map(), T = new Map();
  for (const k of celdas) {
    const d = D[k] - w; if (fijo(k) || d <= 3) { U.set(k, h[k] - P[k]); A.set(k, h[k] - P[k]); continue; }
    // Pie tendido, y más arriba espolones donde aguanta empinado y vaguadas donde cede.
    const x = toWorld(k % N), z = toWorld((k / N) | 0), v = clamp(n1.fbm(x / 95, z / 95, 3) * 1.5 + 0.35 * n2.n(x / 34, z / 34), -1, 1);
    T.set(k, lerp(0.42, 0.97 + 0.33 * v, smooth(2, 26, d))); U.set(k, 1e9); A.set(k, -1e9); L.push(k);
  }
  L.sort((a, b) => D[a] - D[b]);
  for (let it = 0; it < 4; it++) for (const k of L) { let u = U.get(k), a = A.get(k); const t = T.get(k) * CELL; for (const [q, d] of nb) { const b = U.get(k + q); if (b === undefined) continue; if (b + t * d < u) u = b + t * d; const c = A.get(k + q) - t * d; if (c > a) a = c; } U.set(k, u); A.set(k, a); }
  let mn = 0, mx = 0; const e = new Float32Array(L.length);
  L.forEach((k, i) => {
    const d = D[k] - w, y = h[k]; let c = 0; if (U.get(k) < 1e8) c = (funde(y, P[k] + U.get(k), 5) - y) * (1 - smooth(110, 200, d)); if (A.get(k) > -1e8) c += Math.min(18, -funde(-y, -P[k] - A.get(k), 5) - y) * (1 - smooth(45, 100, d));
    e[i] = c * libre[k] * smooth(3, 9, d); if (e[i] < mn) mn = e[i]; if (e[i] > mx) mx = e[i];
  });
  L.forEach((k, i) => { h[k] += e[i]; }); return [mn, mx];
}

/** Relieve de las palas: panzas y vaguadas anchas, la erosión de la roca que hay debajo asomando a través de la nieve, y canales y lomos que bajan por la línea de caída.
 *  libre: 0 = terreno de juego, para el relieve fino; amplio: lo mismo para el ancho, que necesita apagarse más despacio; hecho: 0..1 donde ya se han tallado crestas o paredes. Devuelve lo que ha subido o bajado cada punto. */
export function modelaLaderas(h, base, libre, amplio, hecho, N) {
  const M = N * N, G = blur(h, N, 5), B1 = blur(base, N, 0.8), B2 = blur(base, N, 9), n1 = new Noise(4177), n2 = new Noise(2909), n3 = new Noise(1553), e = new Float32Array(M), gx = new Float32Array(M), gz = new Float32Array(M), W = new Float32Array(M), V = new Float32Array(M), E = new Float32Array(M);
  for (let j = 3; j < N - 3; j++) for (let i = 3; i < N - 3; i++) {
    const k = j * N + i, a = (G[k + 1] - G[k - 1]) / (2 * CELL), b = (G[k + N] - G[k - N]) / (2 * CELL), g = Math.hypot(a, b) || 1e-6; gx[k] = -a / g; gz[k] = -b / g;
    W[k] = (1 - hecho[k]) * smooth(0.26, 0.60, g) * (1 - smooth(1.25, 1.7, g)); V[k] = W[k] * amplio[k]; W[k] *= libre[k]; E[k] = smooth(0.75, 1.15, g);
  }
  // Vetas a lo largo de la línea de caída: se promedia un ruido siguiendo la pendiente cuesta arriba y cuesta abajo.
  const veta = (i, j, L, n, lado) => { let s = 0, c = 0; const q = toWorld(i), r = toWorld(j), ox = 24 * n2.n(q / 62, r / 62) + 4 * n1.n(q / 23, r / 23), oz = 24 * n2.n(q / 62 + 31, r / 62) + 4 * n1.n(q / 23 + 31, r / 23); // torcidas: ni rectas ni a la misma distancia
    for (const d of [1, -1]) { let x = i, z = j; for (let t = 0; t < L; t++) { const k = Math.round(z) * N + Math.round(x); x += gx[k] * 2 * d; z += gz[k] * 2 * d; if (x < 2 || z < 2 || x > N - 3 || z > N - 3) break; const p = 1 - t / L, X = x * CELL, Z = z * CELL; s += n.n((X + ox) / lado, (Z + oz) / lado) * p; c += p; } } return s / Math.max(c, 1); };
  for (let j = 3; j < N - 3; j++) for (let i = 3; i < N - 3; i++) {
    const k = j * N + i, w = W[k]; if (w <= 0.004 && V[k] <= 0.004) continue; const x = toWorld(i), z = toWorld(j), alt = smooth(1750, 2150, h[k]);
    const Y = 9.5 * n1.fbm(x / 210, z / 210, 2) + 7 * n2.fbm(x / 88 + 3, z / 88, 2); let y = clamp(B1[k] - B2[k], -9, 9) * 0.7;
    const v = veta(i, j, 8, n3, 34) * 4.6, r = 1 - Math.min(1.6, Math.abs(v)) * 1.25; // aristas finas entre canales redondos
    y += (r - 0.25) * lerp(3, 4.6, E[k]) * (lerp(0.35, 0.75, E[k]) + 1.1 * smooth(-0.35, 0.35, n1.n(x / 170 + 40, z / 170))); // más hondos y seguidos cuanto más empinado
    y += veta(i, j, 5, n2, 14) * 1.8;
    e[k] = Y * V[k] * lerp(0.62, 1, alt) + y * w * lerp(0.4, 1, alt); // en el bosque, más suave
  }
  for (let k = 0; k < M; k++) h[k] += e[k];
  return e;
}
