// Braga de cuello (bajada y subida), capucha caída y mochila: superficies trazadas a medida de la chaqueta simulada, con pliegues de tela y bordes limpios.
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

// --- Capucha --- caída sobre los hombros: nace por fuera del cuello, hace un cuenco que enseña el forro, vuelve en el ribete y cuelga por la espalda.
// Perfil [radio, altura] del cuello a la espalda para cinco acimuts, en grados desde la nuca; en los extremos se queda en nada contra el pie del cuello.
const CAPU = [
  [0, [0.0755, 0.0940, 0.1120, 0.1310, 0.1460, 0.1640, 0.1740, 0.1610, 0.1180], [1.500, 1.480, 1.474, 1.496, 1.521, 1.494, 1.432, 1.370, 1.334]],
  [55, [0.0770, 0.0935, 0.1080, 0.1235, 0.1370, 0.1520, 0.1610, 0.1540, 0.1270], [1.504, 1.493, 1.490, 1.507, 1.522, 1.502, 1.460, 1.424, 1.408]],
  [94, [0.0800, 0.0925, 0.1030, 0.1140, 0.1245, 0.1365, 0.1440, 0.1440, 0.1370], [1.502, 1.499, 1.503, 1.513, 1.519, 1.508, 1.488, 1.470, 1.452]],
  [120, [0.0835, 0.0910, 0.0975, 0.1040, 0.1105, 0.1175, 0.1220, 0.1220, 0.1170], [1.492, 1.493, 1.497, 1.502, 1.504, 1.497, 1.483, 1.468, 1.448]],
  [143, [0.0860, 0.0880, 0.0890, 0.0900, 0.0910, 0.0915, 0.0915, 0.0905, 0.0890], [1.480, 1.481, 1.482, 1.483, 1.483, 1.480, 1.474, 1.466, 1.456]],
];
export function capucha(res) {
  const lejos = res > 0.03, m = lejos ? 15 : 49, n = lejos ? 6 : 22, F = [];
  for (let j = 0; j <= n; j++) F.push(Array.from({ length: m }, (_, i) => {
    const s = j / n, g = (i / (m - 1) - 0.5) * 2 * 143, a = g * G, f = Math.abs(g), q = CAPU.map((c) => [hilo(c[1], s), hilo(c[2], s)]); let k = 0; while (k < CAPU.length - 2 && f > CAPU[k + 1][0]) k++;
    const t = clamp((f - CAPU[k][0]) / (CAPU[k + 1][0] - CAPU[k][0])), en = (e) => { const x = [q[Math.max(0, k - 1)][e], q[k][e], q[k + 1][e], q[Math.min(4, k + 2)][e]]; if (!k) x[0] = q[1][e]; return hilo([x[0], x[1], x[2], x[3]], (1 + t) / 3); };
    let r = en(0), y = en(1); const cae = st(0.50, 0.66, s) * st(1.0, 0.93, s), pun = st(143, 112, f); // cuánto cuelga la tela, y cuánto hay de ella
    // Ondas en U que cuelgan de los dos hombros, frunces que salen del cuello y ribete algo desigual
    const u = (y + 0.075 * Math.cos(a * 0.95 + 0.06) + 0.012 * Math.sin(a * 2.3 + 0.8)) * 150, h = lejos ? 0 : cae * pun * (0.0135 * pliegue(u * 0.60, a * 1.3 + 0.7) + 0.0050 * pliegue(a * 5.2 + s * 3, s * 5)) + pun * st(0.04, 0.2, s) * st(0.52, 0.36, s) * 0.0050 * pliegue(a * 7 + 1.2, s * 6), bo = Math.exp(-(((s - 0.5) / 0.10) ** 2)) * pun;
    r += h; y += h * 0.4 + bo * (0.0050 * Math.sin(a * 3.1 + 0.9) + 0.0028 * Math.sin(a * 7.3) - 0.003 * a); const o = s < 0.5 ? mez(1, 0.34, st(0.46, 0.22, s) * pun) : clamp(0.9 + h * 45, 0.45, 1);
    return [Math.sin(a) * r, y, EJE - Math.cos(a) * r, o * clamp(0.95 + h * 30, 0.6, 1)];
  })); return rejilla(F, false);
}

// --- Mochila --- de montaña, de unos veinte litros: espalda plana, cuerpo que se estrecha arriba y bolsillo delantero con su bulto. Columna 0 en el centro del lomo, 0.5 en el centro de la cara de fuera.
export function mochila(res) {
  const lejos = res > 0.03, m = lejos ? 16 : 44, n = lejos ? 8 : 26, F = [], Y0 = 0.975, Y1 = 1.432;
  for (let j = 0; j <= n; j++) {
    const v = (j / n) * 2 - 1, t = 0.5 + 0.275 * Math.sin((v * PI) / 2) + 0.225 * v, c = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 4.2)), 1 / 3.4), w = (0.124 + 0.010 * st(0, 0.35, t) - 0.024 * st(0.55, 1, t)) * c, d0 = 0.060 + 0.006 * st(0.1, 0.4, t) - 0.018 * st(0.5, 1, t), d = d0 * c, zc = -0.132 - 0.022 * st(0.95, 0.35, t) - d0;
    F.push(Array.from({ length: m }, (_, i) => { const a = (i / m) * 2 * PI, sn = Math.sin(a), cs = Math.cos(a), e = cs > 0 ? 5 : 2.9, r = Math.pow(Math.pow(Math.abs(sn), e) + Math.pow(Math.abs(cs), e), -1 / e), fu = st(0.2, -0.75, cs), bo = lejos ? 0 : 0.014 * fu * st(0.08, 0.15, t) * st(0.56, 0.46, t) * st(0.84, 0.68, Math.abs(sn * r)), ar = lejos ? 0 : 0.0042 * fu * pliegue(t * 13 + sn * 2.6, sn * 3.2 + 1) + 0.0034 * pliegue(t * 8 - 1, a * 2.4) * (1 - st(0.4, 0.9, cs)); return [sn * r * (w + ar * c), mez(Y0, Y1, t) - 0.010 * fu * (1 - t), zc + cs * r * (d + (bo + ar) * c), clamp(0.92 + ar * 40, 0.6, 1)]; }));
  } return rejilla(F, true);
}
