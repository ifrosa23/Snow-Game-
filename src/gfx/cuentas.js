// Cuentas punto a punto que salen siempre igual: microrrelieve, nieve, roca, ruido y volumen de las nubes.
// No tocan la página ni la tarjeta gráfica: mientras carga el juego se hacen en otros núcleos (core/taller.js).
import { rng, clamp } from '../core/util.js';

// Coma flotante de media precisión, con las mismas tablas que three.js: salen los mismos bits.
const BASE = new Uint16Array(512), PASO = new Uint8Array(512);
for (let i = 0; i < 256; i++) { const e = i - 127, [b, s] = e < -27 ? [0, 24] : e < -14 ? [1024 >> (-e - 14), -e - 1] : e <= 15 ? [(e + 15) << 10, 13] : [31744, e < 128 ? 24 : 13]; BASE[i] = b; BASE[i | 256] = b | 32768; PASO[i] = PASO[i | 256] = s; }
/** Una lista de números de coma flotante corta, en media precisión. */
export function medias(a) { const u = new Uint32Array(a.buffer, a.byteOffset, a.length), n = a.length, o = new Uint16Array(n); for (let i = 0; i < n; i++) { const f = u[i], e = f >>> 23; o[i] = BASE[e] + ((f & 8388607) >> PASO[e]); } return o; }

/** Ruido de gradiente periódico. */
function periodicNoise(seed) {
  const r = rng(seed), P = 256, gx = new Float32Array(P * P), gy = new Float32Array(P * P);
  for (let i = 0; i < P * P; i++) { const a = r() * 6.28318; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  return (x, y, per, perY = per) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const X = ((xi % per) + per) % per, Y = ((yi % perY) + perY) % perY, X1 = (X + 1) % per, Y1 = (Y + 1) % perY;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = (Y * P + X) & 65535, b = (Y * P + X1) & 65535, c = (Y1 * P + X) & 65535, d = (Y1 * P + X1) & 65535; // con periodos mayores que la tabla se repite, pero nunca se sale
    const n0 = gx[a] * fx + gy[a] * fy, n1 = gx[b] * (fx - 1) + gy[b] * fy, n2 = gx[c] * fx + gy[c] * (fy - 1), n3 = gx[d] * (fx - 1) + gy[d] * (fy - 1);
    return (n0 + u * (n1 - n0) + v * (n2 + u * (n3 - n2) - n0 - u * (n1 - n0))) * 1.5;
  };
}
const fbm = (n, x, y, per, oct, gain = 0.5) => {
  let s = 0, a = 1, t = 0;
  for (let i = 0; i < oct; i++) { s += a * n(x, y, per); t += a; a *= gain; x *= 2; y *= 2; per *= 2; }
  return s / t;
};

/** De un campo de alturas a RGBA: RG pendiente, B valor, A extra. */
function pack(N, H, V, X, k) {
  const d = new Uint8Array(N * N * 4), m = N - 1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const sx = (H[y * N + ((x + 1) & m)] - H[y * N + ((x - 1) & m)]) * k, sy = (H[((y + 1) & m) * N + x] - H[((y - 1) & m) * N + x]) * k;
    d[i * 4] = Math.max(0, Math.min(255, 127.5 + sx * 127.5));
    d[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 + sy * 127.5));
    d[i * 4 + 2] = Math.max(0, Math.min(255, V[i] * 255));
    d[i * 4 + 3] = Math.max(0, Math.min(255, X[i] * 255));
  }
  return d;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (a, b, x) => { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); };

/** Campo que cambia despacio, calculado a un cuarto de resolución. */
function suave(N, f, q = 4) {
  const m = N / q, A = new Float32Array(m * m), O = new Float32Array(N * N); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) A[y * m + x] = f(x / m, y / m);
  for (let y = 0; y < N; y++) { const j = (y / q) | 0, v = y / q - j, a = j * m, b = ((j + 1) % m) * m; for (let x = 0; x < N; x++) { const i = (x / q) | 0, u = x / q - i, k = (i + 1) % m; O[y * N + x] = (A[a + i] * (1 - u) + A[a + k] * u) * (1 - v) + (A[b + i] * (1 - u) + A[b + k] * u) * v; } }
  return O;
}
/** Piedra partida: cada pico es una pirámide de planos y manda la más alta (o la más honda, si inv = -1), así que las aristas salen rectas. H = altura, E = distancia a la arista, T = tono de cada cara. */
function caras(N, G, F, seed, dirs, jit, inv, W1, W2, w, R = 1) {
  const r = rng(seed), M = G * F, K = dirs.length, S = 3 + K * 2, D = new Float32Array(M * S), tono = new Float32Array(M), A = N * N, H = new Float32Array(A), E = new Float32Array(A), T = new Float32Array(A), L = (R * 2 + 1) ** 2, id = new Int32Array(L), ox = new Float32Array(L), oy = new Float32Array(L);
  for (let i = 0; i < M; i++) { const o = i * S; D[o] = 0.1 + 0.8 * r(); D[o + 1] = 0.1 + 0.8 * r(); D[o + 2] = (r() - 0.5) * 0.45; tono[i] = r() - 0.5; const g = (r() - 0.5) * jit; for (let k = 0; k < K; k++) { const a = dirs[k] + g + (r() - 0.5) * jit, s = 0.35 + 1.1 * r() * r() + 0.25 * r(); D[o + 3 + k * 2] = Math.cos(a) * s; D[o + 4 + k * 2] = Math.sin(a) * s; } }
  const p0 = r(), q0 = r(); let m = 0, va = 0, pc = 1e9, pf = 1e9; // cada capa empieza en otro punto: sus costuras no coinciden
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, gx = (x / N) * G + p0 + W1[i] * w * G, gy = (y / N) * F + q0 + W2[i] * w * F, cx = Math.floor(gx), cy = Math.floor(gy);
    if (cx !== pc || cy !== pf) { pc = cx; pf = cy; let n = 0; for (let q = -R; q <= R; q++) { const f = ((((cy + q) % F) + F) % F) * G; for (let p = -R; p <= R; p++, n++) { const o = (f + ((((cx + p) % G) + G) % G)) * S; id[n] = o; ox[n] = cx + p + D[o]; oy[n] = cy + q + D[o + 1]; } } }
    let f1 = -9, f2 = -9, b = 0;
    for (let n = 0; n < L; n++) { const o = id[n], dx = gx - ox[n], dy = gy - oy[n]; let z = D[o + 3] * dx + D[o + 4] * dy, t = D[o + 5] * dx + D[o + 6] * dy; if (t > z) z = t; t = D[o + 7] * dx + D[o + 8] * dy; if (t > z) z = t; if (K > 3) { t = D[o + 9] * dx + D[o + 10] * dy; if (t > z) z = t; } z = D[o + 2] - z; if (z > f1) { f2 = f1; f1 = z; b = o; } else if (z > f2) f2 = z; }
    H[i] = f1 * inv; m += H[i]; va += f1 * f1; E[i] = f1 - f2; T[i] = tono[b / S];
  }
  m /= A; const s = 1 / Math.sqrt(va / A - m * m); for (let i = 0; i < A; i++) H[i] = (H[i] - m) * s;
  return { H, E, T };
}
/** Roca: bloques, lascas y esquirlas de caras planas, con estratos que asoman por zonas y fisuras oscuras en las aristas. */
function roca(N, n1, n2) {
  const W1 = suave(N, (u, v) => n1(u * 6, v * 6, 6)), W2 = suave(N, (u, v) => n2(u * 6 + 0.5, v * 6, 6)), Wv = suave(N, (u, v) => fbm(n1, u * 3, v * 3, 3, 3)), Zo = suave(N, (u, v) => ss(-0.12, 0.22, fbm(n2, u * 2 + 0.3, v * 2, 2, 3)));
  const A = caras(N, 5, 5, 101, [0.1, 1.45, 3.25, 4.65], 0.35, 1, W1, W2, 0.02, 2), B = caras(N, 9, 11, 202, [0.7, 2.6, 4.7], 0.7, -1, W1, W2, 0.02, 2), C = caras(N, 21, 23, 303, [0, 1.6, 3.1, 4.7], 0.5, 1, W1, W2, 0.02), D = caras(N, 47, 43, 404, [0.9, 2.9, 5.1], 0.9, -1, W1, W2, 0.004);
  const r = rng(5), cap = []; for (let s = 0; s < 0.98; ) { const g = 0.022 + 0.09 * r() * r(); cap.push([s, g, r() - 0.5, r() - 0.5]); s += g; } cap[cap.length - 1][1] = 1 - cap[cap.length - 1][0];
  const Q = 4096, idx = new Uint8Array(Q); cap.forEach(([a, g], k) => { for (let i = Math.floor(a * Q); i < Math.min(Q, (a + g) * Q); i++) idx[i] = k; });
  const n = N * N, H = new Float32Array(n), V = new Float32Array(n), X = new Float32Array(n); let mh = 0, vh = 0, mv = 0, va = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = y / N, i = y * N + x, g = fbm(n2, (x / N) * 32, v * 32, 32, 4, 0.66), z = Zo[i]; let l = v + Wv[i] * 0.05 + A.H[i] * 0.012 + C.H[i] * 0.004; l -= Math.floor(l);
    const c = cap[idx[(l * Q) | 0]], f = clamp01((l - c[0]) / c[1]), e = Math.min(f, 1 - f) * c[1], h = A.H[i] * 0.95 + B.H[i] * 0.42 + C.H[i] * 0.24 + D.H[i] * 0.10 + (c[2] * 1.6 + (0.5 - f) * 0.5 - (1 - ss(0, 0.012, e)) * 0.35) * 0.75 * z + g * 0.16;
    const fis = Math.max((1 - ss(0, 0.030, A.E[i])) * 0.8, (1 - ss(0, 0.045, B.E[i])) * 0.55, (1 - ss(0, 0.07, C.E[i])) * 0.45, (1 - ss(0, 0.10, D.E[i])) * 0.22, z * (1 - ss(0, 0.006, e)) * 0.75);
    const w = (A.T[i] * 0.20 + B.T[i] * 0.22 + C.T[i] * 0.20 + D.T[i] * 0.10 + c[3] * 0.30 * z + g * 0.42 + h * 0.07 + 1) * (1 - fis * 0.62); H[i] = h; V[i] = w; mh += h; vh += h * h; mv += w; va += w * w;
  }
  mh /= n; mv /= n; const sh = 1 / Math.sqrt(vh / n - mh * mh), sv = 0.149 / Math.sqrt(va / n - mv * mv); for (let i = 0; i < n; i++) { H[i] = (H[i] - mh) * sh; V[i] = clamp01(0.349 + (V[i] - mv) * sv); X[i] = clamp01(0.498 + H[i] * 0.182); } // media y contraste que espera el terreno
  return pack(N, H, V, X, 3.25);
}

/** Nieve trabajada por el viento (512²): lomos alargados y placas comidas por el borde (una cara tendida y la otra cortada), lisa entre medias.
 * RG = pendiente de esa forma; B = altura con grano (para oscurecer huecos); A = grano suelto. Y el ruido general (256²): fbm a tres escalas y grano. */
export function nieve() {
  const out = {}, n1 = periodicNoise(5), n2 = periodicNoise(17), r = rng(4);
  {
    const N = 512, m = N - 1, C = new Float32Array(N * N), H = new Float32Array(N * N), V = new Float32Array(N * N), X = new Float32Array(N * N), G = new Float32Array(N * N);
    const lomo = (k) => Math.pow(Math.max(0, 1 - Math.abs(k) * 1.5), 1.5);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, w = fbm(n1, u * 3, v * 3, 3, 3);
      C[y * N + x] = lomo(n2(u * 3 + w * 0.5, v * 10 + w * 1.2, 3, 10)) * 0.42 + lomo(n1(u * 6 + w * 0.7 + 0.4, v * 21 + w * 2.0, 6, 21)) * 0.17 + ss(0.04, 0.34, n1(u * 3 + 0.7 + w * 0.4, v * 11 + w * 1.0, 3, 11) + 0.22 * n2(u * 13, v * 37, 13, 37)) * 0.25;
    }
    const at = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = (j & m) * N, b = ((j + 1) & m) * N, k = i & m, l = (i + 1) & m; return (C[a + k] * (1 - f) + C[a + l] * f) * (1 - g) + (C[b + k] * (1 - f) + C[b + l] * f) * g; };
    let me = 0, va = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, i = y * N + x; let h = C[i]; for (let k = 0; k < 4; k++) h = at(x + h * 23, y + h * 10);
      const g = fbm(n2, u * 40, v * 40, 40, 3, 0.62); G[i] = g;
      H[i] = h * (0.18 + 0.82 * ss(-0.25, 0.35, n2(u * 3 + 0.7, v * 4, 3, 4) + 0.3 * n1(u * 11, v * 11, 11))) + fbm(n1, u * 5 + 0.3, v * 5, 5, 3, 0.42) * 0.50 + g * 0.045; me += H[i]; X[i] = r();
    }
    me /= N * N; for (let i = 0; i < V.length; i++) va += (H[i] - me) ** 2; const e = 0.115 / Math.sqrt(va / V.length);
    for (let i = 0; i < V.length; i++) V[i] = 0.45 + (H[i] - me) * e + G[i] * 0.26;
    out.nieve = pack(N, H, V, X, 6.0);
  }
  // Ruido general: 4 canales de fbm a distinta escala.
  {
    const N = 256, d = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, i = (y * N + x) * 4;
      d[i] = 127.5 + 127.5 * Math.max(-1, Math.min(1, fbm(n1, u * 4, v * 4, 4, 6) * 1.7));
      d[i + 1] = 127.5 + 127.5 * Math.max(-1, Math.min(1, fbm(n2, u * 8, v * 8, 8, 5) * 1.7));
      d[i + 2] = 127.5 + 127.5 * Math.max(-1, Math.min(1, fbm(n1, u * 16 + 3, v * 16, 16, 4) * 1.7));
      d[i + 3] = r() * 255;
    }
    out.ruido = d;
  }
  return out;
}
/** Roca (512²) y, aparte, su altura. */
export function piedra() {
  const d = roca(512, periodicNoise(5), periodicNoise(17)), a = new Uint8Array(512 * 512); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; return { roca: d, relieve: a };
}

/** Campo periódico de roca tallada: celdas de Voronoi con una cara inclinada cada una, en varias escalas. */
export function facets(N, octaves, seed, warp = 0.35) {
  const r = rng(seed), H = new Float32Array(N * N), C = new Float32Array(N * N).fill(1), T = new Float32Array(N * N);
  const ph = Array.from({ length: 6 }, () => r() * 6.283);
  for (const [G, amp] of octaves) {
    const M = G * G, px = new Float32Array(M), py = new Float32Array(M), sx = new Float32Array(M), sy = new Float32Array(M), o = new Float32Array(M);
    for (let i = 0; i < M; i++) { px[i] = 0.1 + 0.8 * r(); py[i] = 0.1 + 0.8 * r(); sx[i] = (r() - 0.5) * 1.5; sy[i] = (r() - 0.5) * 1.5; o[i] = r() - 0.5; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x / N) * 6.28318, v = (y / N) * 6.28318, i = y * N + x;
      const wx = (Math.sin(v * 3 + ph[0] + Math.sin(u * 2 + ph[1])) + 0.5 * Math.sin(v * 7 + u * 5 + ph[2])) * warp, wy = (Math.sin(u * 3 + ph[3] + Math.sin(v * 2 + ph[4])) + 0.5 * Math.sin(u * 7 - v * 5 + ph[5])) * warp;
      const gx = (x / N) * G + wx, gy = (y / N) * G + wy, cx = Math.floor(gx), cy = Math.floor(gy);
      let f1 = 9, f2 = 9, id = 0, ex = 0, ey = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const k = ((((cy + b) % G) + G) % G) * G + ((((cx + a) % G) + G) % G), dx = gx - cx - a - px[k], dy = gy - cy - b - py[k], d = Math.max(Math.abs(dx + dy * 0.35), Math.abs(dy * 1.25 - dx * 0.2));
        if (d < f1) { f2 = f1; f1 = d; id = k; ex = dx; ey = dy; } else if (d < f2) f2 = d;
      }
      const e = f2 - f1, cr = Math.min(1, e * 6.5);
      H[i] += amp * (o[id] * 1.15 + ex * sx[id] + ey * sy[id] - (1 - cr) * 0.34); C[i] *= 1 - (1 - cr) * (0.35 + 0.5 * amp); T[i] += amp * o[id];
    }
  }
  let m = 0, a = 0; for (const h of H) a += h; a /= H.length; for (let i = 0; i < H.length; i++) { H[i] -= a; m = Math.max(m, Math.abs(H[i])); }
  for (let i = 0; i < H.length; i++) H[i] /= m;
  return { H, C, T };
}

/** Microrrelieve periódico: ondas de 3 a 12 m, amplitud ~±1 (se escala según el tipo de nieve), y relieve quebrado de la roca, −1..1. */
export function micro(DN) {
  const r = rng(99), d = new Float32Array(DN * DN);
  const waves = [];
  for (let i = 0; i < 46; i++) {
    const fx = Math.round((r() * 2 - 1) * 17), fy = Math.round((r() * 2 - 1) * 17), f = Math.hypot(fx, fy);
    if (f < 4 || f > 19) { i--; continue; }
    waves.push([fx, fy, r() * 6.283, Math.pow(4 / f, 1.15)]);
  }
  let mx = 0;
  for (let y = 0; y < DN; y++) for (let x = 0; x < DN; x++) {
    let s = 0;
    for (const w of waves) s += w[3] * Math.sin(((w[0] * x + w[1] * y) / DN) * 6.28318 + w[2]);
    d[y * DN + x] = s;
    if (Math.abs(s) > mx) mx = Math.abs(s);
  }
  for (let i = 0; i < d.length; i++) d[i] /= mx * 0.62;
  return { detail: d, crag: facets(DN, [[6, 1], [13, 0.52], [27, 0.26]], 41, 0.5).H };
}

/** Ruido celular periódico en 3D: da el aspecto de coliflor. */
export function billows(N = 64) {
  const d = new Uint8Array(N * N * N), oct = [[4, 0.62], [8, 0.27], [16, 0.11]].map(([c, w], i) => { const r = rng(31 + i), P = new Float32Array(c * c * c * 3); for (let k = 0; k < P.length; k++) P[k] = r(); return { c, w, P }; });
  const V = [0, -1, 1], sum = new Float64Array(N * N * N); // primero la casilla propia: con un punto ya cerca, las vecinas que no pueden mejorarlo se saltan enteras
  for (const { c, w, P } of oct) for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
    const px = (x / N) * c, py = (y / N) * c, pz = (z / N) * c, ix = px | 0, iy = py | 0, iz = pz | 0, fx = px - ix, fy = py - iy, fz = pz - iz; let m = 9;
    for (let a = 0; a < 3; a++) {
      const k = V[a], gz = k < 0 ? fz : k > 0 ? 1 - fz : 0, z2 = gz * gz; if (z2 >= m) continue; const qz = ((iz + k + c) % c) * c * c;
      for (let b = 0; b < 3; b++) {
        const j = V[b], gy = j < 0 ? fy : j > 0 ? 1 - fy : 0, y2 = z2 + gy * gy; if (y2 >= m) continue; const qy = qz + ((iy + j + c) % c) * c;
        for (let e = 0; e < 3; e++) { const i = V[e], gx = i < 0 ? fx : i > 0 ? 1 - fx : 0; if (y2 + gx * gx >= m) continue; const q = (qy + ((ix + i + c) % c)) * 3, dx = ix + i + P[q] - px, dy = iy + j + P[q + 1] - py, dz = iz + k + P[q + 2] - pz, l = dx * dx + dy * dy + dz * dz; if (l < m) m = l; }
      }
    }
    sum[o] += w * Math.max(0, 1 - Math.sqrt(m) * 0.92);
  }
  for (let o = 0; o < d.length; o++) d[o] = Math.min(255, sum[o] * 300);
  return d;
}

/** Sierra que rodea el mapa (tools/gen-sierra.mjs), 1024² en media precisión: altura (m), pendiente en los dos ejes y hueco o cresta a dos escalas. `sierra`: sus diferencias en 16 bits; `alto`: metros de lo más alto. */
export function cordillera(sierra, alto) {
  const N = 1024, L = 16384, M = N * N, H = new Float32Array(M), Q = new Uint16Array(M), q = new Float32Array(M * 4), m = N - 1, c = L / N;
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) { const z = sierra[k] | (sierra[M + k] << 8), d = z & 1 ? -((z + 1) >> 1) : z >> 1; Q[k] = (x && y ? Q[k - 1] + Q[k - N] - Q[k - N - 1] : x ? Q[k - 1] : y ? Q[k - N] : 0) + d; H[k] = (Q[k] / 2600) * alto; }
  const at = (x, y) => H[(y & m) * N + (x & m)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, h = at(x, y);
    q[i] = h; q[i + 1] = (at(x + 1, y) - at(x - 1, y)) / (2 * c); q[i + 2] = (at(x, y + 1) - at(x, y - 1)) / (2 * c);
    q[i + 3] = clamp(0.5 + (h * 4 - at(x + 3, y) - at(x - 3, y) - at(x, y + 3) - at(x, y - 3)) / 260 + (h * 4 - at(x + 11, y) - at(x - 11, y) - at(x, y + 11) - at(x, y - 11)) / 1500);
  }
  return medias(q);
}
