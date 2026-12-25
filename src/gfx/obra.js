// Cuentas de la obra quieta (lote.js): junta las piezas, saca de cada una sus versiones simples y las deja ordenadas por casillas. Sin nada del motor gráfico: mientras carga el juego se hace en otro núcleo (core/taller.js).
import { medias } from './cuentas.js';

/** Tipos de pieza que apunta GeoB (geo.js): triángulos sueltos, caja, rejilla y abanico. LAZO: la rejilla se cierra sobre sí misma a lo largo o a lo ancho. */
export const PIEZA = { SUELTA: 0, CAJA: 1, MALLA: 2, TAPA: 3 }, LAZO_U = 4, LAZO_V = 8;
export const DETALLE = [0, 0.1, 0.2, 0.4, 0.8, 1.6, 3.2], NIV = DETALLE.length; // metros de menos que se le consienten a cada versión
const PASO = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 48, 64, 96];
const LUZ = 0.5, GIRO = 0.04; // lo que cuenta como metros un cambio de color y uno de orientación
const lo = [0, 0, 0], hi = [0, 0, 0];

/** Error (m) de quedarse con uno de cada `s` vértices de una rejilla a lo largo (o a lo ancho, `w`). */
function falla(A, v, nu, nv, s, w) {
  const { P, N, C } = A, T = nv + 1, n = w ? nv : nu, m = w ? nu : nv, st = (w ? 1 : T) * 3, so = (w ? T : 1) * 3, salto = Math.max(1, m >> 2); let e = 0;
  for (let j = 0; j <= m; j += salto) for (let a = 0; a < n; a += s) {
    const b = Math.min(n, a + s), p = v * 3 + a * st + j * so, q = v * 3 + b * st + j * so, dx = P[q] - P[p], dy = P[q + 1] - P[p + 1], dz = P[q + 2] - P[p + 2], l = dx * dx + dy * dy + dz * dz;
    for (let k = p + st; k < q; k += st) {
      const x = P[k] - P[p], y = P[k + 1] - P[p + 1], z = P[k + 2] - P[p + 2], t = l > 1e-9 ? Math.min(1, Math.max(0, (x * dx + y * dy + z * dz) / l)) : 0;
      let d = Math.sqrt((x - dx * t) ** 2 + (y - dy * t) ** 2 + (z - dz * t) ** 2) + GIRO * (Math.abs(N[k] - N[p] - (N[q] - N[p]) * t) + Math.abs(N[k + 1] - N[p + 1] - (N[q + 1] - N[p + 1]) * t) + Math.abs(N[k + 2] - N[p + 2] - (N[q + 2] - N[p + 2]) * t));
      if (C) d += LUZ * Math.abs(C[k + 1] - C[p + 1] - (C[q + 1] - C[p + 1]) * t); if (d > e) e = d;
    }
  }
  return e;
}
/** Paso con que se recorre la rejilla en cada versión. */
function pasos(A, v, nu, nv, w, out) {
  const n = w ? nv : nu; out.fill(1); let l = 1; for (const s of PASO) { if (s > 1) { if (s >= n) break; const e = falla(A, v, nu, nv, s, w); while (l < NIV && DETALLE[l] * 0.55 < e) l++; if (l === NIV) return; for (let k = l; k < NIV; k++) out[k] = s; } }
  const e = n > 1 ? falla(A, v, nu, nv, n, w) : 9; for (let k = l; k < NIV; k++) if (DETALLE[k] * 0.55 >= e) out[k] = n;
}
const su = new Int32Array(NIV), sv = new Int32Array(NIV);

/** Normal, color y acabado de cada vértice, en la mitad de sitio o menos: con eso basta, y es lo que la tarjeta tiene que leer en cada dibujo. Devuelve [datos, cuántos por vértice, si van de 0 a 1, si son de media precisión]. */
function encoge(k, a, w) {
  if (k === 'position' || k === 'aUV' || k === 'uv') return [a, w, false, false]; if (k === 'aMat') return [medias(a), w, false, true];
  const n = a.length / w, W = w === 3 ? 4 : w, nor = k === 'normal', m = nor ? 127 : 65535, o = new (nor ? Int8Array : Uint16Array)(n * W);
  for (let i = 0, p = 0, q = 0; i < n; i++, q += W - w) for (let e = 0; e < w; e++, p++, q++) o[q] = Math.round(a[p] * m);
  return [o, W, true, false];
}

/** Reparte una pieza entre las casillas (`casas`, de `lado` metros): sus triángulos enteros y los de cada versión simple. */
function pieza(A, casas, lado, q, I, tipo, v, a, b, pat, i0, n) {
  const P = A.P, w = q.v0, V = v + w, nv = tipo === PIEZA.MALLA ? (a + 1) * (b + 1) : tipo === PIEZA.TAPA ? a + 2 : a; for (let k = 0; k < 3; k++) { let m = 1e9, x = -1e9; for (let i = V * 3 + k, e = (V + nv) * 3; i < e; i += 3) { const y = P[i]; if (y < m) m = y; if (y > x) x = y; } lo[k] = m; hi[k] = x; }
  const cx = Math.floor((lo[0] + hi[0]) / 2 / lado), cz = Math.floor((lo[2] + hi[2]) / 2 / lado), clave = `${cx},${cz},${q.lejos},${q.baja},${q.sombra}`; let p = casas.get(clave); if (!p) casas.set(clave, (p = { o: morton(cx + 512, cz + 512), L: Array.from({ length: NIV }, () => []), s: null, c: null, caja: [...lo, ...hi], lejos: q.lejos, baja: q.baja, sombra: q.sombra, x: 0, y: 0, z: 0, r: 0, n: 0 }));
  const c = p.caja; for (let k = 0; k < 3; k++) { if (lo[k] < c[k]) c[k] = lo[k]; if (hi[k] > c[k + 3]) c[k + 3] = hi[k]; }
  const L = p.L, todo = (l) => { const o = L[l]; for (let i = i0; i < i0 + n; i++) o.push(I[i] + w); }; todo(0);
  // Largo y grueso de la pieza: por debajo de lo que se consiente, sobra.
  const mide = (i, j) => Math.hypot(P[(V + i) * 3] - P[(V + j) * 3], P[(V + i) * 3 + 1] - P[(V + j) * 3 + 1], P[(V + i) * 3 + 2] - P[(V + j) * 3 + 2]); let g1 = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), g2 = g1;
  if (tipo === PIEZA.CAJA || (tipo === PIEZA.SUELTA && a < 5)) { const e = [mide(0, 1), mide(1, 2), tipo === PIEZA.CAJA ? mide(8, 9) : 0].sort((x, y) => y - x); g1 = e[0]; g2 = e[1]; }
  if (tipo === PIEZA.CAJA || tipo === PIEZA.SUELTA) { for (let l = 1; l < NIV; l++) if (g1 > 0.7 * DETALLE[l] && g2 > 0.3 * DETALLE[l]) todo(l); return; }
  if (tipo === PIEZA.TAPA) { const r = V + 1; for (let l = 1, s = 1; l < NIV; l++) { while ((s + 1) * 3 <= a && g1 * (1 - Math.cos((Math.PI * (s + 1)) / a)) < DETALLE[l]) s++; if (g1 > 0.7 * DETALLE[l]) for (let j = 0; j < a; j += s) { const k = Math.min(a, j + s); if (pat) L[l].push(V, r + k, r + j); else L[l].push(V, r + j, r + k); } } return; }
  const T = b + 1, lu = pat & LAZO_U, lv = pat & LAZO_V, k = pat & 3; pasos(A, V, a, b, 0, su); pasos(A, V, a, b, 1, sv);
  if (lu || lv) { const m = lu ? a : b, h = lu ? T : 1, j = lu ? Math.floor(b / 2) : Math.floor(a / 2) * T; g2 = Math.max(mide(j, j + (m >> 1) * h), mide(0, (m >> 1) * h)); } // grueso del tubo
  for (let l = 1; l < NIV; l++) {
    if (g1 < 0.7 * DETALLE[l] || g2 < 0.3 * DETALLE[l]) continue; const o = L[l]; if (lu) su[l] = Math.min(su[l], Math.ceil(a / 3)); if (lv) sv[l] = Math.min(sv[l], Math.ceil(b / 3));
    for (let i = 0; i < a; i += su[l]) for (let j = 0; j < b; j += sv[l]) { const e = V + i * T + j, f = V + Math.min(a, i + su[l]) * T + j, d = Math.min(b, j + sv[l]) - j; if (k === 1) o.push(e, f, e + d, e + d, f, f + d); else if (k) o.push(e, e + d, f + d, e, f + d, f); else o.push(e, e + d, f, f, e + d, f + d); }
  }
}
/** Orden de casillas en el que las vecinas quedan seguidas. */
function morton(x, z) { let o = 0; for (let b = 0; b < 11; b++) o |= ((x >> b) & 1) << (2 * b) | ((z >> b) & 1) << (2 * b + 1); return o; }

/** Junta en unos solos búferes las obras de G ({ at: { nombre: [datos, cuántos] }, I: índices, f: piezas, lejos, baja, sombra }) y saca las versiones de cada trozo. Devuelve los datos de los vértices (`at`), dónde empiezan los de cada obra (`v0`), los índices (`ix`) y los trozos (`P`), con dónde empieza (`s`) y cuánto mide (`c`) cada versión. */
export function obra(G, lado) {
  const nombres = [], casas = new Map(), de = {}, at = {}, v0 = []; let nv = 0; for (const q of G) for (const k in q.at) if (!nombres.includes(k)) nombres.push(k); for (const q of G) { v0.push((q.v0 = nv)); nv += q.at.position[0].length / 3; }
  for (const k of nombres) { const w = G.find((q) => q.at[k]).at[k][1], a = (de[k] = new Float32Array(nv * w)); for (const q of G) if (q.at[k]) a.set(q.at[k][0], q.v0 * w); at[k] = encoge(k, a, w); }
  const A = { P: de.position, N: de.normal, C: de.aCol };
  for (const q of G) {
    const { I, f } = q; let i = 0; const suelta = (a, b) => { let m = 1e9, n = 0; for (let k = a; k < b; k++) { if (I[k] < m) m = I[k]; if (I[k] > n) n = I[k]; } pieza(A, casas, lado, q, I, PIEZA.SUELTA, m, n - m + 1, 0, 0, a, b - a); }; // lo que se añadió a mano, sin apuntar
    for (let k = 0; k < f.length; k += 7) { if (f[k + 5] > i) suelta(i, f[k + 5]); pieza(A, casas, lado, q, I, f[k], f[k + 1], f[k + 2], f[k + 3], f[k + 4], f[k + 5], f[k + 6]); i = f[k + 5] + f[k + 6]; } if (i < I.length) suelta(i, I.length);
  }
  const P = [...casas.values()].sort((a, b) => a.o - b.o), sc = new Int32Array(P.length * NIV * 2); let n = 0;
  P.forEach((p, i) => { const { L } = p; p.s = sc.subarray(i * 2 * NIV, (i * 2 + 1) * NIV); p.c = sc.subarray((i * 2 + 1) * NIV, (i * 2 + 2) * NIV); let u = L[0]; n += u.length; for (let l = 1; l < NIV; l++) if (L[l].length > 0.88 * u.length) L[l] = null; else n += (u = L[l]).length; }); // la versión que apenas ahorra no merece sitio
  const ix = new Uint32Array(n); n = 0; for (let l = 0; l < NIV; l++) for (const p of P) { const L = p.L[l]; if (L) { p.s[l] = n; p.c[l] = L.length; ix.set(L, n); n += L.length; } else { p.s[l] = p.s[l - 1]; p.c[l] = p.c[l - 1]; } }
  for (const p of P) { p.L = null; const c = p.caja; p.x = (c[0] + c[3]) / 2; p.y = (c[1] + c[4]) / 2; p.z = (c[2] + c[5]) / 2; p.r = Math.hypot(c[3] - c[0], c[4] - c[1], c[5] - c[2]) / 2; }
  return { at, v0, ix, P };
}
