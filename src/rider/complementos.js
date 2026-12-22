// Braga de cuello (bajada y subida) y capucha caída: superficies trazadas a medida del cuello de la chaqueta simulada, con pliegues de tela y bordes limpios.
import { clamp } from '../core/util.js';

const PI = Math.PI, G = PI / 180, st = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mez = (a, b, t) => a + (b - a) * t;
/** Curva suave por una lista de valores repartidos por igual (Catmull-Rom). */
const hilo = (L, t) => { const n = L.length - 1, x = clamp(t) * n, i = Math.min(n - 1, x | 0), f = x - i, a = L[Math.max(0, i - 1)], b = L[i], c = L[i + 1], d = L[Math.min(n, i + 2)]; return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); };
/** Tabla [x, y] con unión suave. */
const tabla = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) return mez(T[i - 1][1], T[i][1], st(T[i - 1][0], T[i][0], x)); return T[T.length - 1][1]; };
/** Pliegue de tela: lomos redondos y valles estrechos que se tuercen y se juntan. */
const pliegue = (x, y) => Math.abs(Math.sin(x + 1.7 * Math.sin(y * 0.9 + 0.4)) * 0.6 + Math.sin(x * 1.9 - y * 1.3 + 2.1 * Math.sin(y * 0.6 + 1.1)) * 0.4) - 0.45;
/** Malla en rejilla con normales promediadas. F: filas de puntos [x, y, z, oclusión]; `cierra` une la primera columna con la última. U: sitio en la prenda (vuelta, largo). */
function rejilla(F, cierra) {
  const P = [], N = [], I = [], O = [], U = [], n = F.length, m = F[0].length, A = new Float64Array(n * m * 3); F.forEach((f, j) => f.forEach((p, i) => { P.push(p[0], p[1], p[2]); O.push(p[3] ?? 1); U.push(i / (cierra ? m : m - 1), j / (n - 1)); }));
  const cara = (...t) => { const [a, b, c] = t.map((v) => v * 3), u = [0, 1, 2].map((e) => P[b + e] - P[a + e]), w = [0, 1, 2].map((e) => P[c + e] - P[a + e]), k = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (Math.hypot(...k) < 1e-9) return; I.push(...t); for (const v of [a, b, c]) for (let e = 0; e < 3; e++) A[v + e] += k[e]; };
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i < (cierra ? m : m - 1); i++) { const a = j * m + i, b = j * m + ((i + 1) % m); cara(a, b, a + m); cara(b, b + m, a + m); }
  for (let i = 0; i < P.length; i += 3) { const l = Math.hypot(A[i], A[i + 1], A[i + 2]) || 1; N.push(A[i] / l, A[i + 1] / l, A[i + 2] / l); } return { P, N, I, O, U };
}

// --- Braga --- tubo de punto alrededor del eje del cuello (z = -0.012), más tupido por delante, que es lo que se ve. f: grados desde el frente
const EJE = -0.012, CUELLO = [[0, 0.0785], [28, 0.0800], [53, 0.0790], [78, 0.0760], [106, 0.0705], [138, 0.0635], [180, 0.0600]], BORDE = [[0, 1.470], [28, 1.525], [53, 1.537], [78, 1.547], [106, 1.557], [138, 1.565], [180, 1.569]]; // por dentro del cuello, y a qué altura acaba este
/** Cuánta luz llega a la braga: casi nada por dentro del cuello, toda por encima de su borde. */
const HONDO = (f, y) => mez(0.22, 1, st(-0.030, 0.012, y - tabla(BORDE, f)));
function tubo(res, n, alto, radio, plie, hondo) {
  const lejos = res > 0.03, m = lejos ? 16 : 46, F = []; if (lejos) n = 5;
  for (let j = 0; j <= n + 1; j++) F.push(Array.from({ length: m }, (_, i) => { const t = (i / m) * 2 * PI, a = t - 0.38 * Math.sin(t), f = Math.min(a, 2 * PI - a) / G, s = Math.min(1, j / n), y = mez(1.432, alto(f), s), h = lejos ? 0 : plie(a, y, s, f), r = radio(f, y, s) + h - (j > n ? 0.011 : 0); return [Math.sin(a) * r, y - (j > n ? 0.005 : 0), EJE + Math.cos(a) * r, j > n ? 0.35 : hondo(f, y, s) * clamp(0.86 + h * 70, 0.35, 1)]; })); return rejilla(F, true);
}
/** Bajada: arrugada dentro del cuello de la chaqueta, por debajo de la barbilla, con la boca al aire. */
export const braga = (res) => tubo(res, 15, (f) => mez(1.527, 1.545, st(25, 115, f)), (f, y, s) => mez(tabla(CUELLO, f), tabla([[0, 0.066], [40, 0.071], [75, 0.073], [106, 0.0700], [138, 0.0630], [180, 0.0595]], f), st(0.5, 1, s)) + 0.007 * st(40, 10, f) * st(1.465, 1.490, y) * st(1, 0.6, s), (a, y, s, f) => 0.0062 * pliegue(y * 130 + Math.sin(a * 2 + 0.5) * 1.5 + a * 0.8, a * 1.6) * st(105, 60, f) * st(1.0, 0.88, s) * mez(0.35, 1, st(-0.020, 0.005, y - tabla(BORDE, f))), HONDO);
const CARA = [[1.48, [[0, 0.075], [40, 0.075], [90, 0.076], [180, 0.0605]]], [1.53, [[0, 0.106], [25, 0.099], [45, 0.082], [70, 0.076], [106, 0.0715], [180, 0.0605]]], [1.56, [[0, 0.1215], [22, 0.113], [42, 0.090], [65, 0.076], [100, 0.071], [180, 0.060]]], [1.59, [[0, 0.1330], [22, 0.1255], [42, 0.103], [62, 0.085], [82, 0.074], [180, 0.060]]], [1.62, [[0, 0.1395], [14, 0.1335], [24, 0.1285], [42, 0.1145], [62, 0.0915], [82, 0.0805], [180, 0.062]]], [1.65, [[0, 0.1400], [14, 0.1290], [24, 0.1200], [42, 0.1140], [62, 0.0940], [82, 0.0840], [180, 0.062]]]];
/** Subida: la misma tela estirada sobre la barbilla, la boca y la nariz, metida bajo las gafas y el casco. */
export const bragaSubida = (res) => tubo(res, 20, (f) => tabla([[0, 1.641], [16, 1.634], [34, 1.622], [60, 1.619], [85, 1.612], [120, 1.585], [180, 1.560]], f), (f, y) => { let i = 0; while (i < CARA.length - 2 && y > CARA[i + 1][0]) i++; return mez(tabla(CARA[i][1], f), tabla(CARA[i + 1][1], f), clamp((y - CARA[i][0]) / (CARA[i + 1][0] - CARA[i][0]))); },
  (a, y, s, f) => (0.0052 * pliegue(y * 112 + Math.cos(a) * 3.2, a * 2.2) * st(1.60, 1.52, y) * st(120, 80, f) + 0.0030 * pliegue(y * 95 - f * 0.06, a * 3 + 2) * st(28, 60, f) * st(110, 80, f)) * st(1.0, 0.86, s) + 0.002, HONDO);
