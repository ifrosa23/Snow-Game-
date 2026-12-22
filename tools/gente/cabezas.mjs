// Cabezas humanas: mezcla los moldes CC0 de MakeHuman en las personas de gente.mjs, recorta cabeza y cuello, los encaja en el esqueleto del juego y prepara los niveles de detalle.
// uso: node tools/gente/cabezas.mjs <carpeta assets de ara3d-data> <carpeta de trabajo>
import fs from 'fs'; import path from 'path';
import { lee, Moldes, ajusta } from './pack.mjs'; import { GENTE, receta, GESTOS } from './gente.mjs';
import { reduce } from './reduce.mjs'; import { Rayos, ABANICO } from './rayos.mjs'; import { decodePNG } from '../../src/core/png.js'; import { encodePNG } from '../lib/png.mjs';
const [D, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const B = lee(D + '/base.pack'), M = new Moldes(D + '/targets.pack'), FV = B.A.faceVerts, FU = B.A.faceUVs, UV = B.A.uvs, nq = FV.length / 4, px = (n) => lee(`${D}/proxies/${n}.pack`);
const PX = 2048, EJE = 1060; // la isla de la cabeza en la piel original: rotada, con la coronilla a la izquierda y la barbilla a la derecha
export const TILE = [768, 576]; // las últimas 64 filas son del cuello, desenrollado
/** De la piel original (píxeles) a la casilla de cada persona: la cara casi a tamaño natural; nuca y coronilla, apretadas. */
const casilla = (x, y) => { const d = y - EJE, a = Math.abs(d), s = a < 375 ? a * 0.8 : 300 + (a - 375) * (81 / 330), e = PX - x, t = e < 508 ? e * 0.8 : 406.4 + (e - 508) * (101 / 240); return [384 + Math.sign(d) * s, 509 - t]; };

// --- Qué caras forman la isla de la cabeza ---
const isla = (() => { // caras unidas por vértices de textura a partir de una de la nariz
  const nu = UV.length / 2, P = new Int32Array(nu).map((_, i) => i), f = (x) => { while (P[x] !== x) x = P[x] = P[P[x]]; return x; };
  for (let q = 0; q < nq; q++) for (let k = 1; k < 4; k++) { const a = f(FU[q * 4]), b = f(FU[q * 4 + k]); if (a !== b) P[a] = b; }
  const n = {}, c = {}; for (let q = 0; q < nq; q++) { const r = f(FU[q * 4]); n[r] = (n[r] || 0) + 1; const b = (c[r] ||= [9, 9, -9, -9]); for (let k = 0; k < 4; k++) { const u = UV[FU[q * 4 + k] * 2], v = UV[FU[q * 4 + k] * 2 + 1]; b[0] = Math.min(b[0], u); b[1] = Math.min(b[1], v); b[2] = Math.max(b[2], u); b[3] = Math.max(b[3], v); } }
  console.log('islas', Object.keys(n).map((r) => n[r] + ' px ' + [c[r][0] * PX, (1 - c[r][3]) * PX, c[r][2] * PX, (1 - c[r][1]) * PX].map(Math.round).join(',')).join(' | '));
  const cab = Object.keys(n).find((r) => c[r][0] * PX > 1250 && c[r][2] - c[r][0] > 0.25 && n[r] > 1500); return { de: (q) => f(FU[q * 4]), cab: +cab, c, n, f };
})();
const caras = [], boca = []; { const red = Object.keys(isla.n).find((r) => isla.n[r] === 398); for (let q = 0; q < nq; q++) { const r = isla.de(q); if (r === isla.cab) caras.push(q); else if (r === +red) boca.push(q); } }

// --- Personas ---
const AF = (n) => n.map((q) => q), pestanas = px('eyelashes_eyelashes02'), ojos = px('eyes_high-poly'), dientes = px('teeth_teeth_base'), cejas = {}; for (const g of GENTE) cejas[g.cejas] ||= px('eyebrows_' + g.cejas);
/** Esfera que mejor ajusta la parte blanca de un ojo. */
function globo(E, lado) {
  const L = []; let m = [0, 0, 0], z1 = -9; for (let i = 0; i < E.length / 3; i++) if (E[i * 3] * lado > 0) { L.push([E[i * 3], E[i * 3 + 1], E[i * 3 + 2]]); z1 = Math.max(z1, E[i * 3 + 2]); }
  for (const p of L) for (let e = 0; e < 3; e++) m[e] += p[e] / L.length; const N = L.filter((p) => Math.hypot(p[0] - m[0], p[1] - m[1]) > 0.075);
  let c = [m[0], m[1], z1 - 0.15], r = 0.15; for (let k = 0; k < 200; k++) { const g = [0, 0, 0]; let s = 0; for (const p of N) { const d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]); s += d; } r = s / N.length; for (const p of N) { const v = p.map((q, e) => q - c[e]), d = Math.hypot(...v); for (let e = 0; e < 3; e++) g[e] += (v[e] / d) * (d - r); } for (let e = 0; e < 3; e++) c[e] += g[e] / N.length; }
  return { c, r };
}
/** Todas las piezas de una persona en decímetros: cuerpo, ojos, dientes, pestañas y cejas. */
function persona(rec, ce) { const P = B.A.positions.slice(); for (const [n, w] of rec) M.suma(P, n, w); return { P, pe: ajusta(pestanas, P), oj: ajusta(ojos, P), di: ajusta(dientes, P), ce: ce && ajusta(cejas[ce], P) }; }
const triq = (F, qs) => { const T = []; for (const q of qs) { const [a, b, c, d] = [0, 1, 2, 3].map((k) => F[q * 4 + k]); T.push(a, b, c); if (d !== c) T.push(a, c, d); } return T; };
const MEDIA = { sexo: 0.5, raza: { caucasian: 0.5, african: 0.25, asian: 0.25 }, edad: { young: 0.9, old: 0.1 }, musculo: 0.5, peso: 0.5, m: [] }, media = persona(receta(MEDIA));

// --- Vértices: piel y boca (partidos por textura), falda del cuello, ojos, dientes y pestañas ---
const V = []; // { k: pieza, v: índice en ella, u: [s, t] en la casilla, z: qué es }
const clave = new Map(), pon = (k, v, uv, z, o = [0, 0]) => { const c = `${k}/${v}/${uv ? uv.map((x) => x.toFixed(4)).join() : ''}/${z}`; let i = clave.get(c); if (i === undefined) { clave.set(c, (i = V.length)); V.push({ k, v, u: uv || [0, 0], z, o }); } return i; };
const Z = { piel: 7, boca: 20, ojo: 21, diente: 23, encia: 24, pestana: 25 };
const Tpiel = [], esq = (q, j) => { const t = FU[q * 4 + j]; const o = [UV[t * 2] * PX, (1 - UV[t * 2 + 1]) * PX]; return pon('P', FV[q * 4 + j], casilla(...o), Z.piel, o); };
for (const q of caras) { const e = [0, 1, 2, 3].map((j) => esq(q, j)); Tpiel.push(e[0], e[1], e[2], e[0], e[2], e[3]); }
// Cuello: está en la isla del tronco; se desenrolla en su propia franja.
{ const e0 = encaja(media), at = (v) => e0.mm(media.P, v), en = new Set(caras.concat(boca)); let n = 0; for (let q = 0; q < nq; q++) { if (en.has(q) || FV[q * 4] >= 13380) continue; const p = [0, 1, 2, 3].map((j) => at(FV[q * 4 + j])); if (!p.every((v) => v[1] > 1.43 && Math.hypot(v[0], v[2] + 0.014) < 0.05 + 0.4 * Math.max(0, v[1] - 1.42) + 0.022)) continue; n++; let a = p.map((v) => Math.atan2(v[0], v[2] + 0.012)); if (Math.max(...a) - Math.min(...a) > Math.PI) a = a.map((v) => (v < 0 ? v + 2 * Math.PI : v)); const e = p.map((v, j) => { const t = FU[q * 4 + j]; return pon('P', FV[q * 4 + j], [384 + (a[j] / Math.PI) * 340, 515 + ((1.565 - v[1]) / 0.145) * 58], Z.piel, [UV[t * 2] * PX, (1 - UV[t * 2 + 1]) * PX]); }); Tpiel.push(e[0], e[1], e[2], e[0], e[2], e[3]); } console.log('caras del cuello', n); }
const Tboca = []; for (const q of boca) { const e = [0, 1, 2, 3].map((j) => pon('P', FV[q * 4 + j], null, Z.boca)); Tboca.push(e[0], e[1], e[2], e[0], e[2], e[3]); }
// Borde del cuello: la cara se prolonga hacia abajo para que el cuello de la chaqueta lo tape siempre.
const Tfalda = []; { const m = new Map(); for (let i = 0; i < Tpiel.length; i += 3) for (let j = 0; j < 3; j++) { const a = V[Tpiel[i + j]].v, b = V[Tpiel[i + ((j + 1) % 3)]].v, k = a < b ? a + '_' + b : b + '_' + a; (m.get(k) || m.set(k, []).get(k)).push([Tpiel[i + j], Tpiel[i + ((j + 1) % 3)]]); }
  let n = 0; for (const L of m.values()) if (L.length === 1) { const [a, b] = L[0], y = media.P[V[a].v * 3 + 1]; if (y < 6.6) { n++; const c = pon('F', V[a].v, V[a].u, Z.piel, V[a].o), d = pon('F', V[b].v, V[b].u, Z.piel, V[b].o); Tfalda.push(a, d, b, a, c, d); } } console.log('borde del cuello', n, 'aristas; altura', Math.min(...[...m.values()].filter((L) => L.length === 1).map((L) => media.P[V[L[0][0]].v * 3 + 1])).toFixed(2)); }
// Ojos: casquete de esfera con la córnea algo abombada; el iris lo pinta el sombreador.
const EJES = [], Tojo = [[], []]; for (const [n, [A, R]] of [[20, 9], [10, 4]].entries()) for (const l of [1, -1]) { const g = []; for (let j = 0; j <= R; j++) for (let i = 0; i < (j ? A : 1); i++) { const a = (i / A) * Math.PI * 2, t = Math.pow(j / R, 0.85) * 1.62; EJES.push([Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t), l]); g.push(pon('O', EJES.length - 1, [EJES[EJES.length - 1][0] * 0.5 + 0.5, EJES[EJES.length - 1][1] * 0.5 + 0.5], l > 0 ? Z.ojo : Z.ojo + 1)); } const at = (j, i) => (j ? g[1 + (j - 1) * A + (i % A)] : g[0]); for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { if (j) Tojo[n].push(at(j, i), at(j + 1, i), at(j + 1, i + 1), at(j, i), at(j + 1, i + 1), at(j, i + 1)); else Tojo[n].push(at(0, 0), at(1, i), at(1, i + 1)); } }
const Tdien = [];
// Pestañas: cuatro tiras; a cada una se le da su sitio en una textura mínima (arriba las de arriba).
const Tpest = [], TIRAS = []; { const { faceVerts: F, faceUVs: U2, uvs } = pestanas.A, n = F.length / 4, P = new Int32Array(pestanas.A.refs.length / 3).map((_, i) => i), f = (x) => { while (P[x] !== x) x = P[x]; return x; }; for (let q = 0; q < n; q++) for (let j = 1; j < 4; j++) { const a = f(F[q * 4]), b = f(F[q * 4 + j]); if (a !== b) P[a] = b; }
  const G = {}; for (let q = 0; q < n; q++) (G[f(F[q * 4])] ||= []).push(q); for (const qs of Object.values(G)) { const c = [9, 9, -9, -9]; for (const q of qs) for (let j = 0; j < 4; j++) { const u = uvs[U2[q * 4 + j] * 2], v = 1 - uvs[U2[q * 4 + j] * 2 + 1]; c[0] = Math.min(c[0], u); c[1] = Math.min(c[1], v); c[2] = Math.max(c[2], u); c[3] = Math.max(c[3], v); } let y = 0; for (const q of qs) y += media.pe[F[q * 4] * 3 + 1] / qs.length; TIRAS.push({ qs, c, y, x: media.pe[F[qs[0] * 4] * 3] }); }
  const ym = TIRAS.reduce((a, t) => a + t.y, 0) / TIRAS.length; for (const t of TIRAS) { t.arriba = t.y > ym; for (const q of t.qs) { const e = [0, 1, 2, 3].map((j) => { const u = uvs[U2[q * 4 + j] * 2], v = 1 - uvs[U2[q * 4 + j] * 2 + 1]; return pon('E', F[q * 4 + j], [(u - t.c[0]) / (t.c[2] - t.c[0]), ((v - t.c[1]) / (t.c[3] - t.c[1])) * 0.5 + (t.arriba ? 0 : 0.5)], Z.pestana); }); Tpest.push(e[0], e[1], e[2], e[0], e[2], e[3]); } } console.log('pestañas', TIRAS.map((t) => t.qs.length + (t.arriba ? '↑' : '↓') + t.x.toFixed(2)).join(' ')); }
console.log('triángulos: piel', Tpiel.length / 3, 'boca', Tboca.length / 3, 'falda', Tfalda.length / 3, 'ojos', Tojo.map((t) => t.length / 3).join('+'), 'dientes', Tdien.length / 3, 'pestañas', Tpest.length / 3, '· vértices', V.length);

/** Lleva las piezas al esqueleto del juego: decímetros → metros, ojos a 1,667 de alto y la frente donde la espera el casco. */
function encaja(p) {
  const O = [globo(p.oj, 1), globo(p.oj, -1)], y0 = 1.667 - ((O[0].c[1] + O[1].c[1]) / 2) * 0.1, f = p.P[0] !== undefined ? 0.1 : 0.1; let zf = -9, zn = 9; for (const q of caras) { const v = FV[q * 4], y = p.P[v * 3 + 1] * f + y0; if (Math.abs(p.P[v * 3]) < 0.25 && y > 1.70 && y < 1.715) zf = Math.max(zf, p.P[v * 3 + 2] * f); }
  const z0 = (globalThis.FRENTE ?? 0.103) - zf, mm = (A, i) => [A[i * 3] * f, A[i * 3 + 1] * f + y0, A[i * 3 + 2] * f + z0]; return { O: O.map((o) => ({ c: [o.c[0] * f, o.c[1] * f + y0, o.c[2] * f + z0], r: o.r * f })), mm, y0, z0 };
}
/** Posiciones de todos los vértices en metros. */
function puntos(p, enc = encaja(p)) {
  const X = new Float32Array(V.length * 3), { O, mm } = enc;
  V.forEach(({ k, v }, i) => {
    let q; if (k === 'P') q = mm(p.P, v); else if (k === 'E') q = mm(p.pe, v); else if (k === 'D') q = mm(p.di, v);
    else if (k === 'F') { q = mm(p.P, v); q = [q[0] * 0.93, 1.385, (q[2] + 0.012) * 0.93 - 0.014]; }
    else { const [x, y, z, l] = EJES[v], o = O[l > 0 ? 0 : 1], t = Math.acos(Math.min(1, z)), r = o.r * (1 + 0.065 * Math.max(0, 1 - (t / 0.52) ** 2)) - 0.0001; q = [o.c[0] + x * r, o.c[1] + y * r, o.c[2] + z * r]; }
    X.set(q, i * 3);
  }); return X;
}
/** Normales suavizadas uniendo los vértices que comparten sitio. */
const junta = [], mj = new Map();
let TODO = [...Tpiel, ...Tboca, ...Tfalda, ...Tojo[0], ...Tojo[1], ...Tdien, ...Tpest];
function normales(X) {
  while (junta.length < V.length) { const { k, v } = V[junta.length], c = k + v; if (!mj.has(c)) mj.set(c, mj.size); junta.push(mj.get(c)); } const A = new Float64Array(mj.size * 3), N = new Float32Array(V.length * 3); for (let i = 0; i < TODO.length; i += 3) { const [a, b, c] = [TODO[i], TODO[i + 1], TODO[i + 2]], u = [0, 1, 2].map((e) => X[b * 3 + e] - X[a * 3 + e]), w = [0, 1, 2].map((e) => X[c * 3 + e] - X[a * 3 + e]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const v of [a, b, c]) for (let e = 0; e < 3; e++) A[junta[v] * 3 + e] += n[e]; }
  for (let i = 0; i < V.length; i++) { const j = junta[i] * 3, l = Math.hypot(A[j], A[j + 1], A[j + 2]) || 1; for (let e = 0; e < 3; e++) N[i * 3 + e] = A[j + e] / l; } return N;
}
const X0 = puntos(media), N0 = normales(X0); { let o = 0; for (let i = 0; i < Tojo[0].length; i += 3) { const v = Tojo[0][i]; o += N0[v * 3 + 2]; } console.log('ojos hacia fuera', o > 0); if (o < 0) for (const T of Tojo) for (let i = 0; i < T.length; i += 3) [T[i + 1], T[i + 2]] = [T[i + 2], T[i + 1]]; }

// --- Dientes: fuera las muelas y el paladar; encía o diente, según el color de su textura ---
const Dv = []; { const im = await decodePNG(fs.readFileSync(D + '/textures/' + (dientes.meta.material.diffuse || 'teeth_teeth_base.png'))), { faceVerts: F, faceUVs: U2, uvs } = dientes.A, n = F.length / 4, col = (u, v) => { const x = Math.min(im.width - 1, u * im.width) | 0, y = Math.min(im.height - 1, (1 - v) * im.height) | 0, o = (y * im.width + x) * im.channels; return [im.data[o], im.data[o + 1], im.data[o + 2]]; };
  let zm = -9; for (let i = 2; i < media.di.length; i += 3) zm = Math.max(zm, media.di[i]);
  for (let q = 0; q < n; q++) { let u = 0, v = 0, z = 0; for (let j = 0; j < 4; j++) { u += uvs[U2[q * 4 + j] * 2] / 4; v += uvs[U2[q * 4 + j] * 2 + 1] / 4; z += media.di[F[q * 4 + j] * 3 + 2] / 4; } if (z < zm - 0.27) continue; const c = col(u, v), en = c[0] > c[1] * 1.5; let nz = 0; const t = [0, 1, 2, 3].map((j) => F[q * 4 + j]).map((k) => [0, 1, 2].map((e) => media.di[k * 3 + e])), a = t[1].map((k, e) => k - t[0][e]), b = t[2].map((k, e) => k - t[0][e]), nn = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...nn) || 1, cx = (t[0][0] + t[2][0]) / 2; nz = nn[2] / l; if (nz * 0.8 + (nn[0] / l) * Math.sign(cx) * 0.6 < (en ? 0.1 : -0.35)) continue; const e = [0, 1, 2, 3].map((j) => pon('D', F[q * 4 + j], null, en ? Z.encia : Z.diente)); Dv.push(e[0], e[1], e[2], e[0], e[2], e[3]); } }
TODO = TODO.concat(Dv);
const X1 = puntos(media), de = (T) => { const m = new Map(), P = [], d = new Int32Array(V.length).fill(-1); for (const s of T) if (d[s] < 0) { const c = V[s].k + V[s].v; if (!m.has(c)) { m.set(c, P.length / 3); P.push(X1[s * 3], X1[s * 3 + 1], X1[s * 3 + 2]); } d[s] = m.get(c); } return { P: Float64Array.from(P), d }; };
const O1 = encaja(media).O, dist = (P, v, c) => Math.hypot(P[v * 3] - c[0], P[v * 3 + 1] - c[1], P[v * 3 + 2] - c[2]);
const bocaC = (() => { let m = [0, 0, 0]; for (const s of Tboca) for (let e = 0; e < 3; e++) m[e] = 0; let z = -9; for (const s of Tboca) if (X1[s * 3 + 2] > z) { z = X1[s * 3 + 2]; m = [0, X1[s * 3 + 1], z]; } return m; })(); console.log('boca en', bocaC.map((v) => v.toFixed(3)).join(' '), 'ojos en', O1.map((o) => o.c.map((v) => v.toFixed(3)).join(' ') + ' r ' + o.r.toFixed(4)).join(' | '));
// --- Niveles de detalle: cuentan más ojos, boca y nariz; menos el cráneo, las orejas y el cuello ---
const t0 = Date.now(), Tp = [...Tpiel, ...Tboca], { P: Pp, d: dp } = de(Tp), peso = (v) => { const x = Math.abs(Pp[v * 3]), y = Pp[v * 3 + 1], z = Pp[v * 3 + 2], eo = Math.min(dist(Pp, v, O1[0].c), dist(Pp, v, O1[1].c)), eb = Math.hypot(Pp[v * 3] * 0.7, y - bocaC[1], Math.min(0, z - bocaC[2] + 0.02)), en = Math.hypot(x, (y - 1.635) * 0.7, z - 0.11); return z < 0.0 || y > 1.735 ? 0.35 : eo < 0.024 ? 5 : eb < 0.024 ? 4.5 : en < 0.025 ? 3.5 : x > 0.066 ? 0.6 : y < 1.54 ? 0.5 : 1.4; };
const LOD = reduce(Pp, dp, Tp, [4700, 1500, 380, 120], { peso }), { P: Pd, d: dd } = de(Dv), LD = reduce(Pd, dd, Dv, [460, 90]);
console.log('reducción', LOD.map((l) => l.length / 3).join(' '), '· dientes', Dv.length / 3, '→', LD.map((l) => l.length / 3).join(' '), `(${Date.now() - t0} ms)`);
// Con casco sobran cráneo y orejas; con gorro, solo el cráneo.
const zona = (T) => { const S = { cara: [], sien: [], craneo: [] }; for (let i = 0; i < T.length; i += 3) { const c = [0, 1, 2].map((e) => (X1[T[i] * 3 + e] + X1[T[i + 1] * 3 + e] + X1[T[i + 2] * 3 + e]) / 3), [x, y, z] = c, ab = Math.hypot(x / 0.094, (y - 1.6) / 0.125, (z - 0.1) / 0.086); S[y > 1.712 + z * 0.12 && ab > 1.12 ? 'craneo' : y > 1.612 && ab > 1.17 ? 'sien' : 'cara'].push(T[i], T[i + 1], T[i + 2]); } return S; };
const PARTES = {}; LOD.forEach((T, n) => { const s = zona([...T, ...(n < 2 ? Tfalda : [])]); for (const k in s) PARTES[k + n] = s[k]; if (n < 2) PARTES['cara' + n].push(...LD[n]); PARTES['ojos' + n] = n === 0 ? [...Tojo[0], ...Tpest] : n === 1 ? [...Tojo[1]] : []; });
// De lejos el ojo es un parche: el casquete pequeño reducido a su silueta.
{ const T = Tojo[1], q = []; for (let i = 0; i < T.length; i += 3) q.push(T[i], T[i + 1], T[i + 2]); PARTES.ojos2 = q; PARTES.ojos3 = q; }
console.log('partes', Object.entries(PARTES).map(([k, v]) => k + ' ' + v.length / 3).join(' · '));
// --- Solo los vértices que alguien usa ---
const usa = new Int32Array(V.length).fill(-1), orden = []; for (const k of ['cara3', 'cara2', 'sien3', 'sien2', 'craneo3', 'craneo2', 'ojos1', 'cara1', 'sien1', 'craneo1', 'cara0', 'sien0', 'craneo0', 'ojos0']) for (const s of PARTES[k]) if (usa[s] < 0) { usa[s] = orden.length; orden.push(s); } const n = orden.length; console.log('vértices finales', n);
/** Oclusión por el propio cuerpo (con caída por distancia) y grosor. */
function oclusion(X, N) {
  const TT = [...Tp, ...Tojo[0], ...Dv], R = new Rayos(X, Uint32Array.from(TT)), ao = new Float32Array(n), fino = new Float32Array(n); // las pestañas y la falda no tapan
  orden.forEach((s, i) => {
    const x = X[s * 3], y = X[s * 3 + 1], z = X[s * 3 + 2], a = N[s * 3], b = N[s * 3 + 1], c = N[s * 3 + 2], ta = Math.abs(b) < 0.9 ? [c, 0, -a] : [0, -c, b], tl = Math.hypot(...ta), t = ta.map((q) => q / tl), u = [b * t[2] - c * t[1], c * t[0] - a * t[2], a * t[1] - b * t[0]]; let o = 0; const e = V[s].k === 'E' ? 0.003 : 0.0006;
    for (const [p, q, r] of ABANICO) { const dx = t[0] * p + u[0] * q + a * r, dy = t[1] * p + u[1] * q + b * r, dz = t[2] * p + u[2] * q + c * r, h = R.tira(x + a * e, y + b * e, z + c * e, dx, dy, dz, 0.075); if (h < 0.075) o += 1 - (h / 0.075) ** 1.5 * 0.85; }
    ao[i] = 1 - o / ABANICO.length; const g = R.tira(x - a * 0.0008, y - b * 0.0008, z - c * 0.0008, -a, -b, -c, 0.02); fino[i] = V[s].k === 'P' && V[s].z === Z.piel ? Math.max(0, 1 - g / 0.0115) : 0;
  }); return { ao, fino };
}
// --- Salida ---
const G = GENTE.length, Q = 1e5, B0 = 1.65, blo = [], cab = { n, gente: [], partes: {}, gestos: GESTOS.length }, ap = (k, a) => { cab[k] = [blo.reduce((s, b) => s + b.byteLength, 0), a.length]; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), r = u.length % 4; blo.push(r ? Buffer.concat([u, Buffer.alloc(4 - r)]) : u); };
ap('uv', Uint16Array.from(orden.flatMap((s) => ['EO'.includes(V[s].k) ? V[s].u[0] * 65535 : (V[s].u[0] / TILE[0]) * 65535, 'EO'.includes(V[s].k) ? V[s].u[1] * 65535 : (V[s].u[1] / TILE[1]) * 65535].map((v) => Math.max(0, Math.min(65535, Math.round(v))))))); ap('z', Uint8Array.from(orden, (s) => V[s].z));
ap('w', Uint8Array.from(orden, (s) => { const y = X1[s * 3 + 1], t = Math.max(0, Math.min(1, (y - 1.445) / 0.085)); return 255 * t * t * (3 - 2 * t); }));
const pos = new Int16Array(n * 3 * G), nor = new Int8Array(n * 3 * G), aos = new Uint8Array(n * G); let finos = null;
GENTE.forEach((g, k) => {
  const p = persona(receta(g), g.cejas), en = encaja(p), X = puntos(p, en), N = normales(X), { ao, fino } = oclusion(X, N); finos ||= fino; orden.forEach((s, i) => { for (let e = 0; e < 3; e++) { pos[(k * n + i) * 3 + e] = Math.round((X[s * 3 + e] - (e === 1 ? B0 : 0)) * Q); nor[(k * n + i) * 3 + e] = Math.round(N[s * 3 + e] * 127); } aos[k * n + i] = Math.round(ao[i] * 255); });
  let top = 0, men = 9, an = 0; for (const s of Tpiel) { top = Math.max(top, X[s * 3 + 1]); an = Math.max(an, X[s * 3]); if (Math.abs(X[s * 3]) < 0.01 && X[s * 3 + 2] > 0.06) men = Math.min(men, X[s * 3 + 1]); }
  cab.gente.push({ id: g.id, nino: !!g.nino, sexo: g.sexo, pelo: g.pelo, ojos: g.ojos, y0: +en.y0.toFixed(5), z0: +en.z0.toFixed(5), c: en.O.map((o) => o.c.map((v) => +v.toFixed(5))), r: +en.O[0].r.toFixed(5) }); console.log(g.id.padEnd(8), 'coronilla', top.toFixed(3), 'barbilla', men.toFixed(3), 'ancho', (an * 200).toFixed(1), 'cm · ojo', en.O[0].c.map((v) => v.toFixed(3)).join(' '), 'r', en.O[0].r.toFixed(4));
  // Para pintar la piel: posiciones, normales y cejas.
  const T = LOD[0], cj = cejas[g.cejas].A, w = (nm, a) => fs.writeFileSync(`${OUT}/${g.id}.${nm}`, Buffer.from(a.buffer, a.byteOffset, a.byteLength)); w('pos', Float32Array.from(X)); w('nor', Float32Array.from(N)); w('cpos', Float32Array.from({ length: p.ce.length / 3 }, (_, i) => en.mm(p.ce, i)).constructor === Float32Array ? Float32Array.from(Array.from({ length: p.ce.length / 3 }, (_, i) => en.mm(p.ce, i)).flat()) : null);
  { const F = cj.faceVerts, U2 = cj.faceUVs, T2 = []; for (let q = 0; q < F.length / 4; q++) for (const j of [0, 1, 2, 0, 2, 3]) T2.push(F[q * 4 + j], cj.uvs[U2[q * 4 + j] * 2], 1 - cj.uvs[U2[q * 4 + j] * 2 + 1]); w('ctri', Float32Array.from(T2)); }
});
ap('pos', pos); ap('nor', nor); ap('ao', aos); ap('fino', Uint8Array.from(finos, (v) => v * 255));
{ // Gestos: diferencia con la cara media, que se suma a cualquiera.
  const A = oclusion(X1, normales(X1)), n1 = normales(X1), mp = new Int16Array(n * 3 * GESTOS.length), mn = new Int8Array(n * 3 * GESTOS.length), ma = new Int8Array(n * GESTOS.length), e0 = encaja(media);
  GESTOS.forEach((f, k) => { const p = persona([...receta(MEDIA), ...f({ raza: { caucasian: 1 } })]), X = puntos(p, { ...e0, mm: encaja(media).mm }), N = normales(X), o = oclusion(X, N); let mx = 0; orden.forEach((s, i) => { for (let e = 0; e < 3; e++) { const d = V[s].k === 'O' ? 0 : X[s * 3 + e] - X1[s * 3 + e]; mx = Math.max(mx, Math.abs(d)); mp[(k * n + i) * 3 + e] = Math.round(d * Q); mn[(k * n + i) * 3 + e] = Math.round(Math.max(-1, Math.min(1, (N[s * 3 + e] - n1[s * 3 + e]) / 2)) * 127); } ma[k * n + i] = Math.round((o.ao[i] - A.ao[i]) * 127); }); console.log('gesto', k, 'mueve hasta', (mx * 1000).toFixed(1), 'mm'); });
  ap('mpos', mp); ap('mnor', mn); ap('mao', ma);
}
{ // Pestañas: una tira de arriba y otra de abajo, en blanco sobre negro.
  const im = await decodePNG(fs.readFileSync(D + '/textures/' + pestanas.meta.material.diffuse)), W = 256, H = 64, a = new Uint8Array(W * H * 2); for (const [k, up] of [[0, true], [1, false]]) { const t = TIRAS.find((q) => q.arriba === up && q.x > 0), [x0, y0, x1, y1] = t.c; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let j = 0; j < 9; j++) { const u = x0 + ((x + (j % 3) / 3) / W) * (x1 - x0), v = y0 + ((y + ((j / 3) | 0) / 3) / H) * (y1 - y0), o = (Math.min(im.height - 1, (v * im.height) | 0) * im.width + Math.min(im.width - 1, (u * im.width) | 0)) * im.channels; s += im.data[o + 3]; } a[(k * H + y) * W + x] = s / 9; } } ap('pest', a);
}
{ const I = [], P = {}; for (const [k, T] of Object.entries(PARTES)) { P[k] = [I.length, T.length]; for (const s of T) I.push(usa[s]); } cab.partes = P; ap('idx', Uint16Array.from(I)); }
fs.writeFileSync(`${OUT}/piel.tri`, Buffer.from(Uint32Array.from(Tpiel).buffer)); fs.writeFileSync(`${OUT}/piel.uv`, Buffer.from(Float32Array.from(V.flatMap((v) => v.u)).buffer)); fs.writeFileSync(`${OUT}/piel.src`, Buffer.from(Float32Array.from(V.flatMap((v) => v.o)).buffer));
fs.writeFileSync(`${OUT}/gente.json`, JSON.stringify({ gente: GENTE, tile: TILE }));
const H = Buffer.from(JSON.stringify(cab)), pre = Buffer.alloc(8 + H.length + ((4 - (H.length % 4)) % 4), 32); pre.writeUInt32LE(0x44554c41, 0); pre.writeUInt32LE(pre.length, 4); H.copy(pre, 8); const todo = Buffer.concat([pre, ...blo]), W = 4096, alto = Math.ceil(todo.length / W), im = Buffer.alloc(W * alto); todo.copy(im);
const png = encodePNG(W, alto, 1, im, { filter: 'none' }); fs.mkdirSync(OUT + '/../', { recursive: true }); fs.writeFileSync(`${OUT}/cabezas.png`, png); console.log('cabezas.png', (png.length / 1024) | 0, 'KB de', (todo.length / 1024) | 0);
