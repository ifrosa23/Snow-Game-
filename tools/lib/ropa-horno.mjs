// Horno de la ropa: oclusión, normales en postura de reposo y mallas de cuatro niveles a partir de la tela simulada.
import fs from 'node:fs'; import path from 'node:path';
import { execFileSync } from 'node:child_process'; import { mezcla, inversa } from './tela.mjs'; import { encodePNG } from './png.mjs'; import { Noise, clamp, lerp, smooth, rng } from './noise.mjs'; import { J } from '../../src/rider/body.js';

const LADO = 1024, CALIDAD = +process.env.CALIDAD || 90, ANCHO = 768; // ANCHO: del PNG gris que lleva los bytes de las mallas; múltiplo de 12 para que cada fila se parezca a la de arriba
/** Sitio de cada pieza en el atlas: x, y, ancho y alto de su dibujo, sin contar el margen. */
const CARTAS = [[8, 8, 752, 470], [776, 8, 240, 494], [776, 522, 240, 494], [8, 494, 368, 522], [392, 494, 368, 522]], MARGEN = 7;
/** Anillos y columnas de cada nivel: cuerpo, manga y pernera. */
const NIVELES = [{ c: [60, 26, 32], f: [33, 34, 44] }, { c: [30, 13, 16], f: [15, 15, 20] }, { c: [14, 7, 8], f: [7, 8, 10] }, { c: [8, 4, 5], f: [4, 4, 5] }];

let G_ = null; // el generador: patrones, pesos y posturas
export function hornea(G, cache, salida) {
  G_ = G; const t0 = performance.now(), log = (...a) => console.log(((performance.now() - t0) / 1000).toFixed(1) + 's', ...a), P = [];
  for (const [id, zona] of [['chaqueta', 0], ['pantalon', 1]]) { const q = G.prenda(id); let o = 0; const X = [0, 1].map((k) => { const b = fs.readFileSync(path.join(cache, `${id}${k}.f32`)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }); for (const p of q.piezas) { const n = p.nu * p.nv * 3; P.push({ ...p, id, zona, n: P.length, X: X.map((x) => alisa(p, x.subarray(o, o + n))) }); o += n; } }
  const M = G.POSTURAS.map((p) => G.matrices(G.locales(p), 1));
  // Dobleces de uso que la simulación alisa: se le devuelven en parte, más en el cuerpo, que es lo más liso
  for (const p of P) { const q = p.zona ? p.n - 3 : p.n, c = p.n ? 0.25 : 0.55; p.X.forEach((x) => { const N = normales(p, x); for (let j = 0; j < p.nv; j++) for (let i = 0; i < p.nu; i++) { const k = j * p.nu + i; if (p.suave[k] > 0.5) continue; const h = c * G.pliegues(p.id, q, i, j, p); for (let e = 0; e < 3; e++) x[k * 3 + e] += N[k * 3 + e] * h; } }); }
  // Normales de la tela y oclusión en cada postura
  for (const p of P) { p.N = p.X.map((x) => normales(p, arruguilla(p, x, normales(p, x)))); p.NR = normales(p, p.R); p.AO = [null, null]; p.G = [null, null]; }
  for (const k of [0, 1]) { oclusion(P, k); log('oclusión', k); for (const p of P) p.G[k] = alReposo(p, M[k], p.N[k]); }
  fs.mkdirSync(salida, { recursive: true });
  const at = path.join(salida, 'ropa.jpg'); execFileSync('python3', ['-c', `import sys; from PIL import Image; Image.frombytes('RGB', (${LADO}, ${LADO * 2}), sys.stdin.buffer.read()).save(sys.argv[1], quality=${CALIDAD}, subsampling=0, optimize=True)`, at], { input: Buffer.concat([0, 1].map((k) => atlas(P, k))) }); log(at, (fs.statSync(at).size / 1024) | 0, 'KB');
  // Mallas
  const niv = NIVELES.map((L, l) => malla(P, M, L, l)), cab = { posiciones: 1 / 16000, delta: 1 / 40000, flex: G.flexiones(), niveles: [] }, partes = []; let o = 0;
  const mete = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), r = o; partes.push(b); o += b.length; while (o & 3) { partes.push(Buffer.alloc(1)); o++; } return r; }, i16 = (v) => { const a = Int16Array.from(v, (x) => clamp(Math.round(x), -32767, 32767)); return a; };
  for (const m of niv) cab.niveles.push({ n: m.P.length / 3, i: m.I.length, pos: mete(i16(m.P.map((v) => v * 16000))), del: mete(i16(m.D.map((v) => v * 40000))), tela: mete(i16(m.R.map((v) => v * 16000))), nor: mete(Int8Array.from(m.N, (v) => Math.round(v * 127))), uv: mete(i16(m.U.map((v) => v * 32767))), hue: mete(Uint8Array.from(m.K)), pes: mete(Uint8Array.from(m.W)), fle: mete(Uint8Array.from(m.F, (v) => Math.round(v * 255))), zon: mete(Uint8Array.from(m.Z)), ind: mete(Uint16Array.from(m.I)) });
  const h = Buffer.from(JSON.stringify(cab)), hl = Buffer.alloc(4), pad = Buffer.alloc((4 - (h.length & 3)) & 3, 32); hl.writeUInt32LE(h.length + pad.length); const f = path.join(salida, 'ropa.png'), todo = Buffer.concat([hl, h, pad, ...partes]), al = Math.ceil(todo.length / ANCHO), px = new Uint8Array(ANCHO * al); px.set(todo); fs.writeFileSync(f, encodePNG(ANCHO, al, 1, px));
  log(f, (fs.statSync(f).size / 1024) | 0, 'KB', niv.map((m, i) => `nivel ${i}: ${m.P.length / 3} vértices, ${m.I.length / 3} triángulos, delta máx ${m.D.reduce((a, v) => Math.max(a, Math.abs(v)), 0).toFixed(3)}`).join(' · '));
}

/** Quita el temblor de una celda que deja la simulación; los pliegues, de tres centímetros para arriba, no se enteran. */
function alisa(p, x, veces = 3) {
  const { nu, nv, suave } = p; let a = Float32Array.from(x), b = new Float32Array(a.length); for (let q = 0; q < veces; q++) { for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * nu + i, w = [j * nu + ((i + 1) % nu), j * nu + ((i + nu - 1) % nu), j ? k - nu : -1, j < nv - 1 ? k + nu : -1]; for (let e = 0; e < 3; e++) { let h = a[k * 3 + e] * 4, n = 4; if (j && j < nv - 1) for (const t of w) { h += a[t * 3 + e]; n++; } else for (const t of w.slice(0, 2)) { h += a[t * 3 + e]; n++; } b[k * 3 + e] = suave[k] > 0.5 ? a[k * 3 + e] : h / n; } } [a, b] = [b, a]; } return a;
}
/** Arruguilla fina de tela usada, de uno a tres centímetros y menos de un milímetro: solo entra en las normales. */
const FI = new Noise(5);
function arruguilla(p, x, N) {
  const { nu, nv, R } = p, o = Float32Array.from(x), lu = p.zona === 0 && p.n === 0 ? 1.18 : p.zona === 1 ? 0.62 : 0.42, lv = p.zona === 1 ? 0.9 : p.n === 0 ? 0.8 : 0.55, s = p.n * 9.1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = (j * nu + i) * 3, u = (i / nu) * lu, v = (j / (nv - 1)) * lv, a = FI.n(u * 9 + s, v * 9) * 1.6, b = FI.n(u * 7 - s, v * 7 + 4) * 1.6, m = smooth(-0.25, 0.45, FI.n(u * 5 + s, v * 5 - 7)), h = (0.0011 * Math.abs(FI.n(u * 24 + a, v * 27 + b)) + 0.0006 * Math.abs(FI.n(u * 52 + b * 1.5, v * 58 - a * 1.5))) * (0.35 + m) * (p.zona === 0 && R[k + 1] > 1.46 ? 0.4 : 1); for (let e = 0; e < 3; e++) o[k + e] += N[k + e] * h * 1.6; }
  return o;
}
/** Normales por celdas, sin contar las que son relleno. */
function normales(p, x) {
  const { nu, nv, lado, suave, R } = p, N = new Float32Array(nu * nv * 3), interior = (k) => suave[k] > 0.5 || (p.zona === 1 && Math.abs(R[k * 3]) < 0.003 && R[k * 3 + 1] > 0.8);
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu; i++) {
    const a = j * nu + i, b = j * nu + ((i + 1) % nu), c = a + nu, d = b + nu; if (interior(a) && interior(b) && interior(c) && interior(d)) continue;
    const e = (k) => [x[k * 3], x[k * 3 + 1], x[k * 3 + 2]], A = e(a), B = e(b), C = e(c), D = e(d), u = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], v = [C[0] - B[0], C[1] - B[1], C[2] - B[2]], n = [(u[1] * v[2] - u[2] * v[1]) * lado, (u[2] * v[0] - u[0] * v[2]) * lado, (u[0] * v[1] - u[1] * v[0]) * lado];
    for (const k of [a, b, c, d]) for (let q = 0; q < 3; q++) N[k * 3 + q] += n[q];
  }
  for (let k = 0; k < nu * nv; k++) { const l = Math.hypot(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]) || 1; for (let q = 0; q < 3; q++) N[k * 3 + q] /= l; } return N;
}
/** Lleva las normales de la postura simulada al reposo, con el mismo marco que usa el sombreador. */
function alReposo(p, M, N) {
  const n = p.nu * p.nv, o = new Float32Array(n * 3), m = new Float64Array(12), I = new Float64Array(9);
  for (let i = 0; i < n; i++) { mezcla(M, p.K, p.W, i, m); marco(m); inversa(m, I); const a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2], x = I[0] * a + I[1] * b + I[2] * c, y = I[3] * a + I[4] * b + I[5] * c, z = I[6] * a + I[7] * b + I[8] * c, l = Math.hypot(x, y, z) || 1; o[i * 3] = x / l; o[i * 3 + 1] = y / l; o[i * 3 + 2] = z / l; }
  return o;
}
function marco(m) { const l1 = Math.hypot(m[0], m[4], m[8]), l2 = Math.hypot(m[1], m[5], m[9]); for (const e of [0, 4, 8]) { m[e] /= l1; m[e + 1] /= l2; } m[2] = m[4] * m[9] - m[8] * m[5]; m[6] = m[8] * m[1] - m[0] * m[9]; m[10] = m[0] * m[5] - m[4] * m[1]; }

/** Oclusión por trazado de rayos cortos contra las dos prendas, en uno de cada dos puntos. */
function oclusion(P, k, { rayos = 44, D = 0.17 } = {}) {
  const T = [], paso = 2, q = 0.016; let lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of P) { const x = p.X[k], { nu, nv } = p, v = (j, i) => { const o = (Math.min(nv - 1, j) * nu + (i % nu)) * 3; return [x[o], x[o + 1], x[o + 2]]; }; for (let j = 0; j < nv - 1; j += paso) for (let i = 0; i < nu; i += paso) { if (p.suave[j * nu + i] > 0.5) continue; const a = v(j, i), b = v(j, i + paso), c = v(j + paso, i), d = v(j + paso, i + paso); T.push(a, b, c, b, d, c); for (const e of [a, d]) for (let h = 0; h < 3; h++) { lo[h] = Math.min(lo[h], e[h] - 0.03); hi[h] = Math.max(hi[h], e[h] + 0.03); } } }
  const n = [0, 1, 2].map((h) => Math.ceil((hi[h] - lo[h]) / q)), N = n[0] * n[1] * n[2], cab = new Int32Array(N + 1), nt = T.length / 3, each = (t, fn) => { const a = [0, 1, 2].map((h) => clamp(Math.floor((Math.min(T[t * 3][h], T[t * 3 + 1][h], T[t * 3 + 2][h]) - lo[h]) / q), 0, n[h] - 1)), b = [0, 1, 2].map((h) => clamp(Math.floor((Math.max(T[t * 3][h], T[t * 3 + 1][h], T[t * 3 + 2][h]) - lo[h]) / q), 0, n[h] - 1)); for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) fn((z * n[1] + y) * n[0] + x); };
  for (let t = 0; t < nt; t++) each(t, (c) => cab[c + 1]++); for (let c = 0; c < N; c++) cab[c + 1] += cab[c]; const lista = new Int32Array(cab[N]), pos = cab.slice(); for (let t = 0; t < nt; t++) each(t, (c) => (lista[pos[c]++] = t));
  const F = new Float64Array(nt * 9); for (let t = 0; t < nt; t++) for (let h = 0; h < 3; h++) { F[t * 9 + h] = T[t * 3][h]; F[t * 9 + 3 + h] = T[t * 3 + 1][h] - T[t * 3][h]; F[t * 9 + 6 + h] = T[t * 3 + 2][h] - T[t * 3][h]; }
  const sello = new Int32Array(nt); let turno = 0; const r = rng(7), dirs = Array.from({ length: rayos }, (_, i) => { const u = (i + 0.5) / rayos, a = i * 2.39996, s = Math.sqrt(u); return [s * Math.cos(a), s * Math.sin(a), Math.sqrt(1 - u)]; });
  const traza = (ox, oy, oz, dx, dy, dz) => {
    turno++; let m = D, c = [Math.floor((ox - lo[0]) / q), Math.floor((oy - lo[1]) / q), Math.floor((oz - lo[2]) / q)]; const s = [Math.sign(dx) || 1, Math.sign(dy) || 1, Math.sign(dz) || 1], d = [dx || 1e-12, dy || 1e-12, dz || 1e-12], o = [ox, oy, oz], tn = [0, 1, 2].map((h) => (lo[h] + (c[h] + (s[h] > 0 ? 1 : 0)) * q - o[h]) / d[h]), td = [0, 1, 2].map((h) => q / Math.abs(d[h])); let t = 0;
    while (t < m) { if (c[0] < 0 || c[1] < 0 || c[2] < 0 || c[0] >= n[0] || c[1] >= n[1] || c[2] >= n[2]) break; const g = (c[2] * n[1] + c[1]) * n[0] + c[0];
      for (let z = cab[g]; z < cab[g + 1]; z++) { const w = lista[z]; if (sello[w] === turno) continue; sello[w] = turno; const f = w * 9, ax = F[f + 3], ay = F[f + 4], az = F[f + 5], bx = F[f + 6], by = F[f + 7], bz = F[f + 8], px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz; if (Math.abs(det) < 1e-14) continue; const i = 1 / det, sx = ox - F[f], sy = oy - F[f + 1], sz = oz - F[f + 2], u = (sx * px + sy * py + sz * pz) * i; if (u < 0 || u > 1) continue; const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = (dx * qx + dy * qy + dz * qz) * i; if (v < 0 || u + v > 1) continue; const e = (bx * qx + by * qy + bz * qz) * i; if (e > 1e-4 && e < m) m = e; }
      const h = tn[0] < tn[1] ? (tn[0] < tn[2] ? 0 : 2) : tn[1] < tn[2] ? 1 : 2; t = tn[h]; tn[h] += td[h]; c[h] += s[h]; }
    return m;
  };
  for (const p of P) { const { nu, nv } = p, U = nu / 2, V = (nv - 1) / 2 + 1, A = new Float32Array(U * V), x = p.X[k], Nn = p.N[k];
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const o = (j * 2 * nu + i * 2) * 3, a = Nn[o], b = Nn[o + 1], c = Nn[o + 2], sg = c >= 0 ? 1 : -1, w = -1 / (sg + c), e = a * b * w, tx = 1 + sg * a * a * w, ty = sg * e, tz = -sg * a, bx = e, by = sg + b * b * w, bz = -b, g = r() * 6.283, cg = Math.cos(g), s = Math.sin(g); let m = 0; for (const [q0, q1, q2] of dirs) { const X = q0 * cg - q1 * s, Y = q0 * s + q1 * cg, d = traza(x[o] + a * 0.005, x[o + 1] + b * 0.005, x[o + 2] + c * 0.005, tx * X + bx * Y + a * q2, ty * X + by * Y + b * q2, tz * X + bz * Y + c * q2); m += Math.pow(d / D, 0.75); } A[j * U + i] = m / dirs.length; }
    // suaviza el grano y vuelve a la rejilla fina
    const B = new Float32Array(U * V); for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { let s = 0, w = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const jj = clamp(j + b, 0, V - 1), g = (a ? 1 : 2) * (b ? 1 : 2); s += g * A[jj * U + ((i + a + U) % U)]; w += g; } B[j * U + i] = s / w; }
    const O = (p.AO[k] = new Float32Array(nu * nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const y = j / 2, z = i / 2, j0 = Math.min(V - 1, y | 0), j1 = Math.min(V - 1, j0 + 1), i0 = z | 0, i1 = (i0 + 1) % U, fy = y - j0, fx = z - i0; O[j * nu + i] = lerp(lerp(B[j0 * U + i0], B[j0 * U + i1], fx), lerp(B[j1 * U + i0], B[j1 * U + i1], fx), fy); }
  }
}

const cub = (t) => { const t2 = t * t, t3 = t2 * t; return [-0.5 * t3 + t2 - 0.5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + 0.5 * t, 0.5 * t3 - 0.5 * t2]; };
/** Dibuja en el atlas una postura: en rojo y verde, cuánto se inclina la normal respecto a la de la prenda lisa; en azul, la oclusión. El marco es el de `relieve()` en skin.js: el eje vertical girado hasta la normal lisa. */
function atlas(P, k) {
  const O = Buffer.alloc(LADO * LADO * 3), V = new Uint8Array(LADO * LADO), D = new Float32Array(LADO * LADO * 3);
  P.forEach((p, q) => { const [X, Y, W, H] = CARTAS[q], { nu, nv, NR } = p, g = p.G[k], ao = p.AO[k];
    for (let y = -MARGEN; y < H + MARGEN; y++) for (let x = -MARGEN; x < W + MARGEN; x++) {
      const u = ((((x + 0.5) / W) % 1) + 1) % 1 * nu, v = clamp((y + 0.5) / H, 0, 1) * (nv - 1), i = Math.floor(u), j = Math.min(nv - 2, Math.floor(v)), a = cub(u - i), b = cub(v - j), o = ((Y + y) * LADO + X + x) * 3, n = [0, 0, 0], r = [0, 0, 0]; let s = 0, mal = 0;
      for (let f = 0; f < 4; f++) for (let e = 0; e < 4; e++) { const t = clamp(j + f - 1, 0, nv - 1) * nu + ((i + e - 1 + nu) % nu), w = a[e] * b[f]; if (p.suave[t] > 0.5) { mal = 1; continue; } for (let c = 0; c < 3; c++) { n[c] += w * g[t * 3 + c]; r[c] += w * NR[t * 3 + c]; } s += w * ao[t]; }
      if (mal) continue; const ln = Math.hypot(...n) || 1, lr = Math.hypot(...r) || 1, [rx, ry, rz] = r.map((c) => c / lr), h = -1 / (1 + ry), c = rx * rz * h, [nx, ny, nz] = n.map((c) => c / ln); let dx = nx * (1 + rx * rx * h) - ny * rx + nz * c, dy = nx * c - ny * rz + nz * (1 + rz * rz * h);
      if (nx * rx + ny * ry + nz * rz < 0.05) { const l = Math.hypot(dx, dy) || 1; dx *= 0.998 / l; dy *= 0.998 / l; } // lo que mira hacia dentro se queda de canto
      D[o] = dx; D[o + 1] = dy; D[o + 2] = clamp(s, 0, 1) * 2 - 1; V[o / 3] = 1;
    } });
  // Lo que queda entre dibujos se rellena con lo más cercano, para que los niveles lejanos del mapa no traigan bordes
  let cola = []; for (let o = 0; o < V.length; o++) if (!V[o]) cola.push(o);
  while (cola.length) { const sig = [], pon = []; for (const o of cola) { const x = o % LADO, y = (o / LADO) | 0; let n = 0, s = [0, 0, 0]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= LADO || Y >= LADO) continue; const t = Y * LADO + X; if (V[t] !== 1) continue; n++; for (let e = 0; e < 3; e++) s[e] += D[t * 3 + e]; } if (n) { for (let e = 0; e < 3; e++) D[o * 3 + e] = s[e] / n; pon.push(o); } else sig.push(o); } for (const o of pon) V[o] = 1; if (!pon.length) break; cola = sig; }
  for (let o = 0; o < D.length; o++) O[o] = Math.round(D[o] * 127 + 128); return O;
}

/** Muestra una rejilla en (u, v) promediando un entorno de anchura su × sv celdas: así los niveles bajos conservan el volumen y no el ruido. */
function muestra(p, x, u, v, su, sv) {
  const { nu, nv } = p; if (v <= 0 || v >= nv - 1) sv = 0; const ru = Math.max(1, Math.ceil(su * 2)), rv = sv ? Math.max(1, Math.ceil(sv * 2)) : 0, o = [0, 0, 0], i0 = Math.round(u), j0 = Math.round(v); let w = 0;
  if (su < 0.3) { const i = Math.floor(u), f = u - i, j = Math.min(nv - 2, Math.floor(v)), h = v - j; for (const [a, b, g] of [[i, j, (1 - f) * (1 - h)], [i + 1, j, f * (1 - h)], [i, j + 1, (1 - f) * h], [i + 1, j + 1, f * h]]) { const t = (b * nu + ((a + nu) % nu)) * 3; for (let e = 0; e < 3; e++) o[e] += g * x[t + e]; } return o; }
  for (let j = j0 - rv; j <= j0 + rv; j++) { if (j < 0 || j >= nv) continue; const b = sv ? Math.exp(-0.5 * ((j - v) / sv) ** 2) : j === j0 ? 1 : 0; if (!b) continue; for (let i = i0 - ru; i <= i0 + ru; i++) { const g = b * Math.exp(-0.5 * ((i - u) / su) ** 2), t = (j * nu + ((i % nu) + nu) % nu) * 3; w += g; for (let e = 0; e < 3; e++) o[e] += g * x[t + e]; } }
  return o.map((v) => v / w);
}
/** Filas de cada pieza: más juntas donde la prenda se dobla o acaba. */
function filas(p, n, tipo) {
  const d = (t) => (tipo === 0 ? 1 + 0.9 * Math.exp(-((t / 0.07) ** 2)) + 0.7 * smooth(0.8, 0.9, t) : tipo === 1 ? 1 + 0.6 * Math.exp(-(((t - 0.5) / 0.14) ** 2)) + 0.8 * smooth(0.82, 0.95, t) : 0.75 + 0.7 * Math.exp(-(((t - 0.55) / 0.1) ** 2)) + 0.8 * smooth(0.72, 0.9, t)), N = 800, c = [0]; for (let k = 1; k <= N; k++) c.push(c[k - 1] + d((k - 0.5) / N)); const o = []; let k = 0; for (let j = 0; j < n; j++) { const m = (c[N] * j) / (n - 1); while (k < N && c[k + 1] < m) k++; o.push(clamp((k + (m - c[k]) / (c[k + 1] - c[k] || 1)) / N, 0, 1) * (p.nv - 1)); } o[0] = 0; o[n - 1] = p.nv - 1; return o;
}

/** Curva de la sisa en la rejilla del cuerpo: puntos [columna, fila] por donde la tela entra en la boca de la manga. */
function costura(p) {
  const { nu, nv, boca } = p, o = [], b = (j, i) => Math.min(1.5, boca[j * nu + (i % nu)]) - 1, corte = (a, c) => a / (a - c);
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu; i++) { const a = b(j, i), d = b(j, i + 1), e = b(j + 1, i); if (a * d < 0) o.push([i + corte(a, d), j]); if (a * e < 0) o.push([i, j + corte(a, e)]); }
  return o.map(([u, v]) => ({ u, v, r: muestra(p, p.R, u, v, 0, 0) }));
}
function malla(P, M, L, l) {
  const m = { P: [], D: [], R: [], N: [], U: [], K: [], W: [], F: [], Z: [], I: [] }, iq = M.map(() => new Float64Array(12)), inv = new Float64Array(9);
  P.forEach((p, q) => {
    const tipo = q === 0 ? 0 : q < 3 ? 1 : 2, nc = L.c[tipo], F = filas(p, L.f[tipo], tipo), nf = F.length, cu = p.nu / nc, sd = p.lado, [CX, CY, CW, CH] = CARTAS[q], s0 = l === 0 ? 0.36 : 0.40, g = [];
    // Posiciones en las dos posturas, con el volumen de cada anillo compensado cuando tiene pocos lados
    for (let j = 0; j < nf; j++) { const cv = (F[Math.min(nf - 1, j + 1)] - F[Math.max(0, j - 1)]) / (j && j < nf - 1 ? 2 : 1), fila = [0, 1].map((k) => Array.from({ length: nc }, (_, i) => muestra(p, p.X[k], i * cu, F[j], cu * s0, cv * s0))), R = Array.from({ length: nc }, (_, i) => muestra(p, p.R, i * cu, F[j], 0, 0)), Nn = Array.from({ length: nc }, (_, i) => muestra(p, p.NR, i * cu, F[j], 1.5, 1.5));
      for (const k of [0, 1]) { const jj = Math.round(F[j]), denso = Array.from({ length: p.nu / 4 }, (_, i) => muestra(p, p.X[k], i * 4, jj, 0, 0)), a = area(denso), b = area(fila[k]), s = Math.min(1.35, Math.sqrt(a.a / b.a)); for (const v of fila[k]) for (let e = 0; e < 3; e++) v[e] = b.c[e] + (v[e] - b.c[e]) * s; }
      g.push({ v: F[j], x: fila, R, N: Nn }); }
    if (tipo === 1) g[0] = remete(g[0], g[1], 0, 1.045); // monta tres milímetros sobre el cuerpo
    // Sisa del cuerpo: las celdas que caen dentro de la manga se quitan y las que la pisan se recortan por la costura, llevando a ella las esquinas de dentro
    const recorta = tipo === 0 && l < 2, dentroBoca = (j, i) => p.boca[Math.round(g[j].v) * p.nu + (Math.round(i * cu) % p.nu)] < 1;
    if (recorta) { const C = costura(p), D = g.map((_, j) => Array.from({ length: nc }, (_, i) => dentroBoca(j, i))); g.forEach((h, j) => { h.uv = []; for (let i = 0; i < nc; i++) { if (!D[j][i] || [-1, 0, 1].every((a) => [-1, 0, 1].every((c) => D[j + a]?.[(i + c + nc) % nc] !== false))) continue; let q = null, md = 1; for (const c of C) { const d = Math.hypot(c.r[0] - h.R[i][0], c.r[1] - h.R[i][1], c.r[2] - h.R[i][2]); if (d < md) { md = d; q = c; } } h.uv[i] = [q.u, q.v]; h.R[i] = q.r; h.N[i] = muestra(p, p.NR, q.u, q.v, 1.5, 1.5); for (const k of [0, 1]) h.x[k][i] = muestra(p, p.X[k], q.u, q.v, 0, 0); } }); }
    // Entrepierna: la pared que comparten las dos perneras lleva los mismos puntos en las dos, para que no se abra al separar las piernas
    const pared = (j, i) => { const k = (Math.round(g[j].v) * p.nu + (Math.round(i * cu) % p.nu)) * 3; return tipo === 2 && Math.abs(p.R[k]) < 0.003 && p.R[k + 1] > 0.8; };
    g.forEach((h, j) => { for (let i = 0; i < nc; i++) if (pared(j, i)) { h.R[i][0] = 0; for (const k of [0, 1]) { const [a, b] = [P[3], P[4]].map((t) => muestra(t, t.X[k], i * cu, h.v, 0, 0)); h.x[k][i] = a.map((v, e) => (v + b[e]) / 2); } } });
    /** El puño cabe en la boca del guante, con un radio máximo según lo que falta hasta la muñeca, y acaba a 7,2 cm de ella: más abajo el guante ya gira con la mano y la manga asomaría. */
    const puno = (r) => { if (tipo !== 1) return r; const w = [J[6][0] * sd, J[6][1], J[6][2]], u = [J[5][0] * sd - w[0], J[5][1] - w[1], J[5][2] - w[2]], lu = Math.hypot(...u), t0 = (u[0] * (r[0] - w[0]) + u[1] * (r[1] - w[1]) + u[2] * (r[2] - w[2])) / lu; if (t0 > 0.125) return r; const t = Math.max(0.072, t0), d = r.map((v, e) => v - w[e] - (u[e] / lu) * t0), h = Math.hypot(...d), m = lerp(0.0455, 0.0480, smooth(0.072, 0.092, t)) + 0.02 * smooth(0.094, 0.125, t); return w.map((v, e) => v + (u[e] / lu) * t + d[e] * Math.min(1, m / h)); };
    const pon = (x0, x1, R, N, u, v, dentro) => { const w = (tipo < 2 ? G_.pesosChaqueta : (r) => G_.pesosPantalon(r, sd))(R), K = w.map((a) => a[0]), W = w.map((a) => a[1]); m.K.push(...K); m.W.push(...W); const Wf = W.map((a) => a / 255), r = [x0, x1].map((x, k) => { mezcla(M[k], K, Wf, 0, iq[k]); inversa(iq[k], inv); const a = x[0] - iq[k][3], b = x[1] - iq[k][7], c = x[2] - iq[k][11]; return [inv[0] * a + inv[1] * b + inv[2] * c, inv[3] * a + inv[4] * b + inv[5] * c, inv[6] * a + inv[7] * b + inv[8] * c]; }).map(puno); m.P.push(...r[0]); m.D.push(r[1][0] - r[0][0], r[1][1] - r[0][1], r[1][2] - r[0][2]); m.R.push(...R); const h = Math.hypot(...N) || 1; m.N.push(N[0] / h, N[1] / h, N[2] / h); m.F.push(...G_.repartoFlex(q, R)); m.Z.push(p.zona, q, dentro ? 1 : 0, 0); if (dentro) m.U.push(-1, -1); else m.U.push((CX + (u / p.nu) * CW) / LADO, (CY + (v / (p.nv - 1)) * CH) / LADO); return m.P.length / 3 - 1; };
    const cara = (a, b, c, d, corta) => { if (sd < 0) [b, c] = [c, b]; corta ? m.I.push(a, b, d, a, d, c) : m.I.push(a, b, c, b, d, c); }, dist = (a, b) => Math.hypot(m.P[a * 3] - m.P[b * 3], m.P[a * 3 + 1] - m.P[b * 3 + 1], m.P[a * 3 + 2] - m.P[b * 3 + 2]);
    const anillo = (h, v, dentro) => { const o = []; for (let i = 0; i <= nc; i++) { const c = i % nc; const [a, b] = h.uv?.[c] || [i * cu, v]; o.push(pon(h.x[0][c], h.x[1][c], h.R[c], h.N[c], i * cu + ((((a - i * cu) % p.nu) + p.nu * 1.5) % p.nu) - p.nu / 2, b, dentro)); } return o; };
    const une = (A, B, vale) => { for (let i = 0; i < nc; i++) { const a = A[i], b = A[i + 1], c = B[i], d = B[i + 1]; if (vale && !vale(i)) continue; cara(a, b, c, d, dist(a, d) < dist(b, c)); } };
    const hueco = (j, i) => { const t = recorta ? dentroBoca : tipo === 0 ? (a, c) => p.suave[Math.round(g[a].v) * p.nu + (Math.round(c * cu) % p.nu)] > 0.5 : pared; return t(j, i) && t(j, i + 1) && t(j + 1, i) && t(j + 1, i + 1); };
    // La manga nace hondo dentro del cuerpo: así la sisa no se abre en ninguna postura
    const A = g.map((h) => anillo(h, h.v, false)); if (tipo === 1) [...(l < 2 ? [[-0.028, 0.5], [-0.010, 0.84]] : [[-0.028, 0.6]]).map(([d, s]) => anillo(remete(g[0], g[1], d, s), 0, false)), A[0]].reduce((a, b) => (une(a, b), b)); for (let j = 0; j + 1 < nf; j++) une(A[j], A[j + 1], (i) => !hueco(j, i));
    // Vueltas hacia dentro: el cuello y los bajos tienen grueso y forro
    if (l < 3) { const vuelta = (j, dj, hondos) => { let ant = null; const r = g[j]; for (const [d, f] of hondos) { const h = dobla(r, g[j + dj], d, f); const B = anillo(h, r.v, true); if (ant) dj > 0 ? une(B, ant) : une(ant, B); ant = B; } }; const H = l === 0 ? [[0, 0], [0.0035, 0.0045], [0.006, 0.028], [0.007, 0.062]] : [[0, 0], [0.006, 0.05]], S = l === 0 ? [[0, 0], [0.005, 0.004], [0.007, 0.05]] : [[0, 0], [0.007, 0.045]]; if (tipo === 0) { vuelta(nf - 1, -1, H); vuelta(0, 1, S); } if (tipo === 2) vuelta(nf - 1, -1, S); }
  });
  return m;
}
const area = (A) => { const c = [0, 0, 0]; for (const p of A) for (let e = 0; e < 3; e++) c[e] += p[e] / A.length; const n = [0, 0, 0]; for (let i = 0; i < A.length; i++) { const a = A[i], b = A[(i + 1) % A.length], u = [a[0] - c[0], a[1] - c[1], a[2] - c[2]], v = [b[0] - c[0], b[1] - c[1], b[2] - c[2]]; n[0] += u[1] * v[2] - u[2] * v[1]; n[1] += u[2] * v[0] - u[0] * v[2]; n[2] += u[0] * v[1] - u[1] * v[0]; } return { c, a: Math.hypot(...n) || 1e-9 }; };
/** Anillo desplazado a lo largo del tubo y encogido hacia su centro. */
function remete(h, sig, d, s) { const x = h.x.map((F, k) => { const a = area(F).c, b = area(sig.x[k]).c, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...u) || 1; return F.map((p) => p.map((v, e) => a[e] + (v - a[e]) * s + (u[e] / l) * d)); }); return { ...h, x }; }
/** Vuelta de un borde: `g` hacia dentro y `f` metros de vuelta por el interior, siguiendo la propia tela. */
function dobla(h, sig, g, f) { const n = h.R.length, x = h.x.map((F, k) => F.map((p, i) => { const q = sig.x[k][i], c = area(F).c, t = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...t) || 1, u = [c[0] - p[0], c[1] - p[1], c[2] - p[2]], du = (u[0] * t[0] + u[1] * t[1] + u[2] * t[2]) / l, w = u.map((v, e) => v - (t[e] / l) * du), wl = Math.hypot(...w) || 1; return p.map((v, e) => v + (w[e] / wl) * g + (t[e] / l) * f); })); void n; return { ...h, x, N: h.N.map((v) => v.map((e) => -e)) }; }
