// Casco, correa, gafas y gorro de lana: superficies trazadas a medida de las cabezas de `cara.js`, con los bordes limpios.
const PI = Math.PI, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), st = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Interpola una lista [[x, y], …] con curva suave. */
export const curva = (L) => (x) => { let i = 0; while (i < L.length - 2 && x > L[i + 1][0]) i++; const [a, b] = [L[i], L[i + 1]], p = L[i - 1] || a, q = L[i + 2] || b, h = b[0] - a[0], t = clamp((x - a[0]) / h), m0 = ((b[1] - p[1]) / (b[0] - p[0] || 1)) * h, m1 = ((q[1] - a[1]) / (q[0] - a[0] || 1)) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * m1; };
/** Malla en rejilla con normales promediadas; `cierra` une la primera columna con la última. */
export function rejilla(F, m, cierra) { // F: filas de puntos
  const P = [], N = [], I = [], n = F.length, at = (j, i) => j * m + (cierra ? (i + m) % m : clamp(i, 0, m - 1)); for (const f of F) for (const p of f) P.push(...p);
  const A = new Float64Array(P.length), suma = (a, b, c) => { const u = [0, 1, 2].map((e) => P[b * 3 + e] - P[a * 3 + e]), w = [0, 1, 2].map((e) => P[c * 3 + e] - P[a * 3 + e]), k = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const v of [a, b, c]) for (let e = 0; e < 3; e++) A[v * 3 + e] += k[e]; };
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i < (cierra ? m : m - 1); i++) { const a = at(j, i), b = at(j, i + 1), c = at(j + 1, i), d = at(j + 1, i + 1); for (const t of [[a, c, b], [b, c, d]]) { const q = t.map((v) => P[v * 3] + ',' + P[v * 3 + 1] + ',' + P[v * 3 + 2]); if (q[0] === q[1] || q[1] === q[2] || q[0] === q[2]) continue; I.push(...t); suma(...t); } }
  for (let i = 0; i < P.length; i += 3) { const l = Math.hypot(A[i], A[i + 1], A[i + 2]) || 1; N.push(A[i] / l, A[i + 1] / l, A[i + 2] / l); }
  return { P, N, I };
}
export const junta = (...M) => { const o = { P: [], N: [], I: [] }; for (const m of M) { const b = o.P.length / 3; o.P.push(...m.P); o.N.push(...m.N); for (const i of m.I) o.I.push(i + b); } return o; };
/** Vuelve del revés una malla que mira hacia dentro. */
const fuera = (m, c) => { let s = 0; for (let i = 0; i < m.P.length; i += 3) s += m.N[i] * (m.P[i] - c[0]) + m.N[i + 1] * (m.P[i + 1] - c[1]) + m.N[i + 2] * (m.P[i + 2] - c[2]); if (s < 0) { for (let i = 0; i < m.N.length; i++) m.N[i] = -m.N[i]; for (let i = 0; i < m.I.length; i += 3) [m.I[i + 1], m.I[i + 2]] = [m.I[i + 2], m.I[i + 1]]; } return m; };

const C = [0, 1.69, 0.003];
/** Radio de la calota en la dirección (acimut desde el frente, altura): superelipsoide algo lleno, con visera corta y nuca baja. */
function calota(az, el, [a, b, bd, c, cb] = [0.103, 0.114, 0.2, 0.125, 0.127], n = 2.3) {
  const h = Math.cos(el), x = Math.abs(Math.sin(az) * h), y = Math.sin(el), z = Math.cos(az) * h; return (((x / a) ** n) + (Math.abs(y) / (y > 0 ? b : bd)) ** n + (Math.abs(z) / (z > 0 ? c : cb)) ** n) ** (-1 / n);
}
const punto = (az, el, r) => [C[0] + Math.sin(az) * Math.cos(el) * r, C[1] + Math.sin(el) * r, C[2] + Math.cos(az) * Math.cos(el) * r];
/** Altura angular a la que una superficie de radio r(az, el) cruza la cota y. */
const cota = (r, az, y) => { let a = -1.3, b = 1.5; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (C[1] + Math.sin(m) * r(az, m) > y) b = m; else a = m; } return (a + b) / 2; };
const G = PI / 180, BORDE = curva([[0, 1.7185], [30, 1.7175], [44, 1.712], [54, 1.690], [62, 1.652], [71, 1.622], [84, 1.609], [98, 1.611], [116, 1.621], [140, 1.622], [180, 1.618]]);
export const bordeCasco = (az) => BORDE(Math.min(Math.abs(az), 2 * PI - Math.abs(az)) / G);
const cuerpo = (az, el) => { const y = Math.sin(el), f = Math.abs(az > PI ? az - 2 * PI : az) / G, r = calota(az, el); return r + 0.0085 * (1 - st(38, 58, f)) * st(0.42, 0.24, y) * st(0.10, 0.22, y) + 0.0022 * st(0.02, 0.03, r * y + 0.035 - 0.02 * st(60, 100, f)) - 0.0016 * (1 - st(0.018, 0.024, Math.abs(Math.sin(az) * Math.cos(el) * r))) * st(0.5, 0.7, y); };
/** Marca qué filas de una rejilla son interior: el sombreador las pinta de acolchado. */
const dentro = (M, F, m, desde) => { M.U = []; for (let j = 0; j < F; j++) for (let i = 0; i < m; i++) M.U.push(j >= desde ? 1 : 0, 0); return M; };
/** Calota con su borde vuelto hacia dentro y el acolchado que llega hasta la cabeza. */
export function casco(res) {
  const m = res > 0.03 ? 24 : 72, n = res > 0.03 ? 9 : 26, F = []; for (let j = 0; j <= n + (res > 0.03 ? 3 : 5); j++) { const f = []; for (let i = 0; i < m; i++) { const az = (i / m) * 2 * PI, e = cota(cuerpo, az, bordeCasco(az)), k = Math.min(1, j / n), el = PI / 2 + (e - PI / 2) * Math.pow(k, 0.92), r = cuerpo(az, el); const d = j <= n ? 0 : [0.0042, 0.0125, 0.021, 0.029, 0.047][j - n - 1], q = punto(az, el + (j > n ? [-0.028, -0.022, 0, 0.055, 0.13][j - n - 1] : 0), r - d); f.push(q); } F.push(f); } return dentro(fuera(rejilla(F, m, true), C), F.length, m, n + 2);
}
/** Cinta plana que sigue una línea, con el canto algo levantado. L: puntos; w: ancho; fuera de `cen`; `rev`: también por dentro. */
export function cinta(L, w, g, cen, arriba, rev) {
  const F = [[], [], [], []]; L.forEach((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], t = b.map((v, e) => v - a[e]); let o = arriba ? arriba(p, i) : p.map((v, e) => v - cen[e]); const l0 = Math.hypot(...o); o = o.map((v) => v / l0); const s = [t[1] * o[2] - t[2] * o[1], t[2] * o[0] - t[0] * o[2], t[0] * o[1] - t[1] * o[0]], l = Math.hypot(...s) || 1; const W = typeof w === 'function' ? w(i / (L.length - 1)) : w; [[-1, 0], [-0.86, 1], [0.86, 1], [1, 0]].forEach(([u, k], j) => F[j].push(p.map((v, e) => v + (s[e] / l) * u * W * 0.5 + o[e] * k * g))); }); return fuera(rejilla(rev ? [...F, F[3], F[0]] : F, L.length, false), cen);
}
const barra = (c, h, m) => { const P = [], N = [], I = []; for (let e = 0; e < 3; e++) for (const s of [-1, 1]) { const u = (e + 1) % 3, v = (e + 2) % 3, b = P.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0]; p[e] = s * h[e]; p[u] = i * h[u]; p[v] = j * h[v]; const n = [0, 0, 0]; n[e] = s; const g = (q) => [0, 1, 2].map((k) => m[0][k] * q[0] + m[1][k] * q[1] + m[2][k] * q[2]); P.push(...g(p).map((x, k) => x + c[k])); N.push(...g(n)); } if (s > 0) I.push(b, b + 1, b + 2, b, b + 2, b + 3); else I.push(b, b + 2, b + 1, b, b + 3, b + 2); } return { P, N, I }; };
/** Correa bajo la barbilla con su hebilla. */
export function correa(res) {
  const n = res > 0.03 ? 11 : 29, X = curva([[-1, -0.086], [-0.72, -0.0735], [-0.4, -0.048], [0, 0], [0.4, 0.048], [0.72, 0.0735], [1, 0.086]]), Y = curva([[-1, 1.628], [-0.72, 1.586], [-0.4, 1.5525], [0, 1.5415], [0.4, 1.5525], [0.72, 1.586], [1, 1.628]]), Zz = curva([[-1, 0.010], [-0.72, 0.022], [-0.4, 0.039], [0, 0.048], [0.4, 0.039], [0.72, 0.022], [1, 0.010]]);
  const L = Array.from({ length: n }, (_, i) => { const t = -1 + (2 * i) / (n - 1); return [X(t), Y(t), Zz(t)]; }), cen = [0, 1.61, 0.02], a = cinta(L, 0.0155, 0.0022, cen, null, res <= 0.03); if (res > 0.03) return a;
  const p = [X(0.5), Y(0.5), Zz(0.5)], q = [X(0.53), Y(0.53), Zz(0.53)], t = q.map((v, e) => v - p[e]), lt = Math.hypot(...t), T = t.map((v) => v / lt), o = p.map((v, e) => v - cen[e]), lo = Math.hypot(...o), O = o.map((v) => v / lo), S = [T[1] * O[2] - T[2] * O[1], T[2] * O[0] - T[0] * O[2], T[0] * O[1] - T[1] * O[0]]; return junta(a, barra(p.map((v, e) => v + O[e] * 0.003), [0.013, 0.0045, 0.0105], [T, O, S]));
}

// --- Gafas --- contorno de la pantalla (t: 0 = lado izquierdo de quien las lleva, sube por la frente)
const LX = 0.0795, contorno = (t, k = 1) => { const c = Math.cos(t), s = Math.sin(t), n = s > 0 ? 3.0 : 2.5, r = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n), x = c * r * LX * k; let y = s * r * (s > 0 ? 0.0435 : 0.0415) * k; if (s < 0) y += 0.0150 * Math.exp(-((x / 0.019) ** 2)) * k; return [x, 1.6685 + y]; };
/** Profundidad de la pantalla: cilindro de 9 cm de radio, algo curvado de arriba abajo e inclinado hacia las mejillas. */
export const pantalla = (x, y) => { const v = y - 1.6685; return 0.1365 - (0.093 - Math.sqrt(Math.max(0, 0.093 ** 2 - x * x))) - v * v * 2.2 + Math.min(0, v) * 0.10; };
export function lente(res) {
  const m = res > 0.03 ? 24 : 60, F = []; for (const k of res > 0.03 ? [0, 0.55, 1] : [0, 0.25, 0.5, 0.75, 0.92, 1]) F.push(Array.from({ length: m }, (_, i) => { const [x, y] = contorno((i / m) * 2 * PI, k); return [x, y, pantalla(x, y) + 0.0012]; })); return fuera(rejilla(F, m, true), [0, 1.667, -0.2]);
}
/** Marco y espuma: un perfil que recorre el contorno y se acerca a la cara. */
export function marco(res) {
  const m = res > 0.03 ? 24 : 72, PF = [[-0.0030, 0.0008], [-0.0008, 0.0034], [0.0030, 0.0030], [0.0052, 0.0000], [0.0054, -0.0090], [0.0040, -0.0110], [0.0046, -0.0125], [0.0020, -1]], F = PF.map(() => []);
  for (let i = 0; i < m; i++) { const t = (i / m) * 2 * PI, a = contorno(t - 0.02), b = contorno(t + 0.02), p = contorno(t), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = dy / l, ny = -dx / l, z = pantalla(p[0], p[1]), ax = Math.abs(p[0]), al = p[1] > 1.6685 ? 0.027 - 0.004 * st(0.04, 0.08, ax) : 0.012 + 0.021 * st(0.008, 0.045, ax) - 0.006 * st(0.06, 0.08, ax); PF.forEach(([o, d], j) => { const x = p[0] + nx * o, y = p[1] + ny * o, k = d === -1 ? -al : d; F[j].push([x - (d === -1 ? Math.sign(x) * 0.005 * st(0.05, 0.08, ax) : 0), y, z + k]); }); }
  return fuera(rejilla(F, m, true), [0, 1.667, 0.10]);
}
/** Cinta ancha que abraza el casco (o el gorro) de sien a sien por detrás, con su enganche. */
export function banda(res, forma = cuerpo) {
  const n = res > 0.03 ? 17 : 49, a0 = 57 * G, a1 = 2 * PI - a0, L = [], y = (a) => 1.6705 + 0.010 * st(70, 150, Math.min(a, 2 * PI - a) / G), e0 = [0.0865, 1.6695, 0.079]; for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / (n - 1), el = cota(forma, a, y(a)); L.push(punto(a, el, forma(a, el) + 0.0012)); }
  const M = cinta([e0, ...L, [-e0[0], e0[1], e0[2]]], (t) => 0.036 - 0.004 * Math.cos(t * 2 * PI) - 0.003, 0.0026, [0, 1.6705, 0.0], (p) => [p[0], 0, p[2]], res <= 0.03); if (res > 0.03) return M;
  const z = punto(PI, cota(forma, PI, 1.681), forma(PI, cota(forma, PI, 1.681)) + 0.005); return junta(M, barra(z, [0.0155, 0.024, 0.0035], [[1, 0, 0], [0, 1, 0], [0, 0, 1]]));
}

// --- Gorro de lana ---
const LANA = [0.0875, 0.106, 0.2, 0.1135, 0.110], BG = curva([[0, 1.7165], [40, 1.713], [62, 1.695], [82, 1.672], [105, 1.660], [140, 1.650], [180, 1.645]]), bordeG = (az) => BG(Math.min(az, 2 * PI - az) / G);
export const lana = (az, el) => calota(az, el, LANA, 2.15);
/** Cuerpo del gorro (canalé) y su vuelta. */
export function gorro(res) {
  const m = res > 0.03 ? 26 : 132, n = res > 0.03 ? 7 : 20, F = []; for (let j = 0; j <= n; j++) F.push(Array.from({ length: m }, (_, i) => { const az = (i / m) * 2 * PI, y0 = bordeG(az) + 0.020, e = cota(lana, az, y0), el = PI / 2 + (e - PI / 2) * (j / n), s = Math.sin(el), pl = res > 0.03 ? 0 : 0.0014 * Math.cos(az * 33) * st(1, 0.86, s) + 0.0022 * Math.sin(az * 3 + 1 + el * 4) * st(0.95, 0.5, s); return punto(az, el, lana(az, el) + 0.0035 + pl + 0.005 * st(0.55, 0.85, s)); })); return fuera(rejilla(F, m, true), C);
}
export function vuelta(res) {
  const m = res > 0.03 ? 26 : 132, PF = [[0.0, 1.0, 0.002], [0.0055, 0.98, 1], [0.0075, 0.75, 1], [0.0082, 0.45, 1], [0.0078, 0.18, 1], [0.0055, 0.03, 1], [0.0005, 0, 1], [-0.006, 0.05, 1], ...(res > 0.03 ? [] : [[-0.016, 0.16, 1], [-0.038, 0.42, 1]])], F = PF.map(() => []); for (let i = 0; i < m; i++) { const az = (i / m) * 2 * PI, b = bordeG(az), rb = res > 0.03 ? 0 : 0.0016 * Math.cos(az * 44); PF.forEach(([o, h], j) => { const el = cota(lana, az, b + h * 0.040); F[j].push(punto(az, el, lana(az, el) + 0.003 + o + rb * (j && j < 6 ? 1 : 0))); }); } return dentro(fuera(rejilla(F, m, true), C), F.length, m, 8);
}
