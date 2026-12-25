// Taller de formas: caras planas con su color y su materia, que la tarjeta pinta a pinceladas. De aquí sale todo lo que no es montaña, árbol ni persona.
// Color: 0xrrggbb; T1 y T2, los dos colores de cada copia (con `tono` más claro u oscuro); luz(c), ventanas y faroles que se encienden de noche; brilla(c), siempre encendido.
// Materias: tablas de pie o tumbadas, piedra de muro, nieve, tejas, revoco, veta de madera (a lo largo de la pieza) y roca viva.
export const T1 = { k: 1, c: 0xffffff }, T2 = { k: 2, c: 0xffffff }, tono = (t, f) => ({ k: t.k, c: Math.round(f * 255) * 0x10101 }), luz = (c) => ({ k: 10, c }), brilla = (c) => ({ k: 11, c });
export const tablas = (c) => ({ k: 20, c }), tumbadas = (c) => ({ k: 21, c }), muro = (c) => ({ k: 22, c }), nevado = (c) => ({ k: 23, c }), tejas = (c) => ({ k: 24, c }), revoco = (c) => ({ k: 25, c }), veta = (c) => ({ k: 26, c }), roca = (c) => ({ k: 28, c });
/** Aclara (f > 1) u oscurece un color. */
export const matiz = (c, f) => { if (typeof c === 'object') return { k: c.k, c: matiz(c.c, f) }; const m = (s) => Math.min(255, Math.round(((c >> s) & 255) * f)) << s; return m(16) | m(8) | m(0); };
export const mezclaC = (a, b, t) => { const m = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s; return m(16) | m(8) | m(0); };
const TAU = Math.PI * 2;

export class Forma {
  constructor() { this.P = []; this.N = []; this.C = []; this.I = []; this.A = []; // A: cuánta luz del cielo llega a cada punto, 0..1
    this.m = null; this.pila = []; }
  get n() { return this.P.length / 3; }
  /** Lo que venga va colocado en (x, y, z), girado (ry, rx, rz, en ese orden) y a escala s. */
  pon(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    this.pila.push(this.m); const a = Math.cos(ry), b = Math.sin(ry), c = Math.cos(rx), d = Math.sin(rx), e = Math.cos(rz), f = Math.sin(rz), L = [a * e + b * d * f, b * d * e - a * f, c * b, c * f, c * e, -d, a * d * f - b * e, b * f + a * d * e, a * c].map((v) => v * s), M = this.m;
    this.m = M ? [0, 3, 6].flatMap((i) => [0, 1, 2].map((j) => M[i] * L[j] + M[i + 1] * L[3 + j] + M[i + 2] * L[6 + j])).concat([0, 3, 6].map((i, k) => M[i] * x + M[i + 1] * y + M[i + 2] * z + M[9 + k])) : [...L, x, y, z]; return this;
  }
  quita() { this.m = this.pila.pop(); return this; }
  _v(p) { const m = this.m; return m ? [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[9], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + m[10], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + m[11]] : p; }
  /** Cara plana y convexa: puntos en sentido contrario al reloj vistos desde fuera. N: normal, si no es la suya. */
  cara(Q, col, N = null) {
    const o = this.n, V = Q.map((p) => this._v(p)); let x = 0, y = 0, z = 0; for (let i = 0; i < V.length; i++) { const a = V[i], b = V[(i + 1) % V.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); } const l = Math.hypot(x, y, z); if (l < 1e-9) return this; if (N) { const m = this.m, q = m ? [m[0] * N[0] + m[1] * N[1] + m[2] * N[2], m[3] * N[0] + m[4] * N[1] + m[5] * N[2], m[6] * N[0] + m[7] * N[1] + m[8] * N[2]] : N, g = Math.hypot(...q); [x, y, z] = q.map((v) => v / g); } else { x /= l; y /= l; z /= l; }
    const k = typeof col === 'number' ? 255 : col.k, c = typeof col === 'number' ? col : col.c; for (const p of V) { this.P.push(p[0], p[1], p[2]); this.N.push(x, y, z); this.C.push((c >> 16) & 255, (c >> 8) & 255, c & 255, k); this.A.push(1); } for (let i = 1; i + 1 < V.length; i++) this.I.push(o, o + i, o + i + 1); return this;
  }
  /** Las dos caras de una lámina. */
  lamina(Q, col, col2 = col) { return this.cara(Q, col).cara([...Q].reverse(), col2); }
  /** Caja centrada en (x, y, z). ax, az: cuánto se estrecha arriba. col: uno, o [lados, arriba, abajo]. */
  caja(w, h, d, x, y, z, col, { ax = 1, az = 1, ry = 0, rx = 0, rz = 0, sin = '' } = {}) {
    if (col.k === 26 && (w > h || d > h)) col = { k: 27, c: col.c }; const g = ry || rx || rz; if (g) this.pon(x, y, z, ry, rx, rz); const [L, U, D] = Array.isArray(col) ? [col[0], col[1], col[2] ?? col[0]] : [col, col, col], X = g ? 0 : x, Y = g ? 0 : y, Z = g ? 0 : z, a = w / 2, b = h / 2, c = d / 2, e = a * ax, f = c * az, p = (i, j, k) => [X + (j > 0 ? e : a) * i, Y + b * j, Z + (j > 0 ? f : c) * k];
    if (!sin.includes('z')) this.cara([p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)], L); if (!sin.includes('t')) this.cara([p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1)], L); this.cara([p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1)], L).cara([p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1)], L);
    if (!sin.includes('a')) this.cara([p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)], U); if (!sin.includes('b')) this.cara([p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)], D); if (g) this.quita(); return this;
  }
  /** Barra de n lados de a a b; r1: grosor al final; suave: como si fuera redonda. */
  barra(a, b, r, col, n = 5, { r1 = r, tapas = true, suave = false, parte = 1 } = {}) {
    if (col.k === 26 && Math.abs(b[1] - a[1]) < Math.hypot(b[0] - a[0], b[2] - a[2])) col = { k: 27, c: col.c }; const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d) || 1; for (let i = 0; i < 3; i++) d[i] /= l; const u0 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], u = [u0[1] * d[2] - u0[2] * d[1], u0[2] * d[0] - u0[0] * d[2], u0[0] * d[1] - u0[1] * d[0]], q = Math.hypot(...u); u.forEach((v, i) => (u[i] = v / q)); const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const e = (i) => { const t = (i / n) * TAU, c = Math.cos(t), s = Math.sin(t); return [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s]; }, p = (t, i) => { const v = e(i), R = r + (r1 - r) * t; return [a[0] + d[0] * l * t + v[0] * R, a[1] + d[1] * l * t + v[1] * R, a[2] + d[2] * l * t + v[2] * R]; };
    for (let k = 0; k < parte; k++) for (let i = 0; i < n; i++) this.cara([p(k / parte, i), p(k / parte, i + 1), p((k + 1) / parte, i + 1), p((k + 1) / parte, i)], Array.isArray(col) ? col[k % col.length] : col, suave ? e(i + 0.5) : null);
    if (tapas) { const c = Array.isArray(col) ? col[0] : col, A = []; for (let i = 0; i < n; i++) A.push(p(1, i)); if (r1 > 1e-3) this.cara(A, c); const B = []; for (let i = n; i > 0; i--) B.push(p(0, i)); if (r > 1e-3) this.cara(B, c); } return this;
  }
  /** Cadena de barras por varios puntos. */
  tubo(P, r, col, n = 5) { for (let i = 0; i + 1 < P.length; i++) this.barra(P[i], P[i + 1], r, col, n, { tapas: i === 0 || i + 2 === P.length }); return this; }
  /** Cuerpo de revolución en y: perfil [[radio, y]…] de abajo arriba. col(j) por anillo. */
  torno(pf, n, col, { x = 0, y = 0, z = 0, sx = 1, sz = 1, g = 0 } = {}) {
    const p = (j, i) => { const a = (i / n) * TAU + g; return [x + Math.sin(a) * pf[j][0] * sx, y + pf[j][1], z + Math.cos(a) * pf[j][0] * sz]; }, C = typeof col === 'function' ? col : () => col;
    for (let j = 0; j + 1 < pf.length; j++) for (let i = 0; i < n; i++) { const Q = pf[j][0] < 1e-5 ? [p(j, i), p(j + 1, i + 1), p(j + 1, i)] : pf[j + 1][0] < 1e-5 ? [p(j, i), p(j, i + 1), p(j + 1, i)] : [p(j, i), p(j, i + 1), p(j + 1, i + 1), p(j + 1, i)]; this.cara(Q, C(j, i)); }
    const A = []; if (pf[pf.length - 1][0] > 1e-5) { for (let i = 0; i < n; i++) A.push(p(pf.length - 1, i)); this.cara(A, C(pf.length - 2, 0)); } if (pf[0][0] > 1e-5) { const B = []; for (let i = n; i > 0; i--) B.push(p(0, i)); this.cara(B, C(0, 0)); } return this;
  }
  bola(r, x, y, z, col, n = 7, m = 4, { sy = 1, sx = 1, sz = 1 } = {}) { const pf = []; for (let j = 0; j <= m; j++) { const a = -Math.PI / 2 + (j / m) * Math.PI; pf.push([j === 0 || j === m ? 0 : Math.cos(a) * r, Math.sin(a) * r * sy]); } return this.torno(pf, n, col, { x, y, z, sx, sz }); }
  /** Polígono [[x, y]…] (contrario al reloj visto desde +z) con fondo d, de z − d/2 a z + d/2. */
  losa(Q, d, col, { x = 0, y = 0, z = 0, canto = col, detras = col } = {}) {
    const p = (q, k) => [x + q[0], y + q[1], z + (d / 2) * k]; if (this.convexo(Q)) this.cara(Q.map((q) => p(q, 1)), col).cara([...Q].reverse().map((q) => p(q, -1)), detras); for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; this.cara([p(a, 1), p(a, -1), p(b, -1), p(b, 1)], canto); } return this;
  }
  convexo() { return true; }
  /** Sábana f(u, v) → punto, con u y v de 0 a 1; col(i, j). doble: con su revés. */
  sabana(f, nu, nv, col, { doble = false } = {}) { const C = typeof col === 'function' ? col : () => col; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const Q = [f(i / nu, j / nv), f((i + 1) / nu, j / nv), f((i + 1) / nu, (j + 1) / nv), f(i / nu, (j + 1) / nv)], c = C(i, j); this.cara(Q, c); if (doble) this.cara(Q.reverse(), typeof doble === 'object' ? doble : c); } return this; }
  /** Superficie lisa f(u, v) → punto, de nu × nv casillas, con la luz redondeada. al(u, v): luz del cielo. */
  manto(f, nu, nv, col, al = null) {
    const o = this.n, k = typeof col === 'number' ? 255 : col.k, c = typeof col === 'number' ? col : col.c, e = 1e-3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, p = this._v(f(u, v)), a = this._v(f(Math.min(1, u + e), v)), b = this._v(f(Math.max(0, u - e), v)), q = this._v(f(u, Math.min(1, v + e))), d = this._v(f(u, Math.max(0, v - e))), x = a.map((w, i) => w - b[i]), y = q.map((w, i) => w - d[i]), n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n) || 1; this.P.push(p[0], p[1], p[2]); this.N.push(n[0] / l, n[1] / l, n[2] / l); this.C.push((c >> 16) & 255, (c >> 8) & 255, c & 255, k); this.A.push(al ? al(u, v) : 1); }
    let rev = false; if (k === 23) { let y = 0; for (let i = o; i < this.n; i++) y += this.N[i * 3 + 1]; if (y < 0) { rev = true; for (let i = o * 3; i < this.N.length; i++) this.N[i] *= -1; } } // la nieve siempre mira hacia arriba
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * (nv + 1) + j, b = a + nv + 1; if (rev) this.I.push(a, a + 1, b, a + 1, b + 1, b); else this.I.push(a, b, a + 1, a + 1, b, b + 1); } return this;
  }
  /** Oscurece desde el vértice `de`: fn(x, y, z, ny) → 0..1. */
  sombrea(fn, de = 0) { for (let i = de; i < this.n; i++) this.A[i] *= fn(this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2], this.N[i * 3 + 1]); return this; }
  /** Tuerce lo hecho desde el vértice `de`: fn(p) → p. */
  tuerce(fn, de = 0) { for (let i = de; i < this.n; i++) { const p = fn([this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2]]); for (let e = 0; e < 3; e++) this.P[i * 3 + e] = p[e]; } return this; }
  /** Copia de otra forma aquí. */
  mete(o) { const b = this.n, m = this.m; for (let i = 0; i < o.P.length; i += 3) { this.P.push(...this._v([o.P[i], o.P[i + 1], o.P[i + 2]])); const n = [o.N[i], o.N[i + 1], o.N[i + 2]]; if (m) { const q = [m[0] * n[0] + m[1] * n[1] + m[2] * n[2], m[3] * n[0] + m[4] * n[1] + m[5] * n[2], m[6] * n[0] + m[7] * n[1] + m[8] * n[2]], l = Math.hypot(...q) || 1; this.N.push(q[0] / l, q[1] / l, q[2] / l); } else this.N.push(...n); } for (const c of o.C) this.C.push(c); for (const a of o.A) this.A.push(a); for (const i of o.I) this.I.push(i + b); return this; }
}
/** Junta formas en un búfer: 20 octetos por vértice (sitio, normal, color). Devuelve los datos y el tramo de índices de cada una. */
export function empaqueta(L) {
  let n = 0, m = 0; for (const f of L) { n += f.n; m += f.I.length; } const B = new ArrayBuffer(n * 20), F = new Float32Array(B), S = new Int8Array(B), U = new Uint8Array(B), I = n > 65535 ? new Uint32Array(m) : new Uint16Array(m), T = []; let v = 0, k = 0;
  for (const f of L) { const v0 = v, k0 = k; for (let i = 0; i < f.n; i++, v++) { F[v * 5] = f.P[i * 3]; F[v * 5 + 1] = f.P[i * 3 + 1]; F[v * 5 + 2] = f.P[i * 3 + 2]; for (let e = 0; e < 3; e++) S[v * 20 + 12 + e] = Math.round(f.N[i * 3 + e] * 127); S[v * 20 + 15] = Math.round(Math.max(0, Math.min(1, f.A[i])) * 127); for (let e = 0; e < 4; e++) U[v * 20 + 16 + e] = f.C[i * 4 + e]; } for (const i of f.I) I[k++] = i + v0; T.push([k0, k - k0]); }
  return { v: F, i: I, T };
}
