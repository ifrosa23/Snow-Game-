// Texturas procedurales (sin ningún archivo de imagen): nieve, roca, ruido, microrrelieve.
import { THREE } from './shared.js';
import { rng } from '../core/util.js';
import { DN, CRAG } from '../world/height.js';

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

function tex(data, w, h, fmt, type, { filter = THREE.LinearMipmapLinearFilter, wrap = THREE.RepeatWrapping, mips = true, aniso = 4 } = {}) {
  const t = new THREE.DataTexture(data, w, h, fmt, type);
  t.wrapS = t.wrapT = wrap;
  t.minFilter = filter;
  t.magFilter = filter === THREE.NearestFilter ? THREE.NearestFilter : THREE.LinearFilter;
  t.generateMipmaps = mips;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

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

export function makeTextures(detail, crag, sierra = null) {
  const out = {};
  const n1 = periodicNoise(5), n2 = periodicNoise(17), r = rng(4);
  // Nieve trabajada por el viento: lomos alargados y placas comidas por el borde (una cara tendida y la otra cortada), lisa entre medias.
  // RG = pendiente de esa forma; B = altura con grano (para oscurecer huecos); A = grano suelto.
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
    out.snow = tex(pack(N, H, V, X, 6.0), N, N, THREE.RGBAFormat, THREE.UnsignedByteType, { aniso: 8 });
  }
  { const d = roca(512, n1, n2), a = (out.relieve = new Uint8Array(512 * 512)); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; out.rock = tex(d, 512, 512, THREE.RGBAFormat, THREE.UnsignedByteType, { aniso: 8 }); }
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
    out.noise = tex(d, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  }
  // Microrrelieve: altura (para la malla) y pendiente (para la luz).
  {
    const q = new Float32Array(DN * DN * 2); for (let i = 0; i < DN * DN; i++) { q[i * 2] = detail[i]; q[i * 2 + 1] = crag[i]; }
    out.detail = tex(q, DN, DN, THREE.RGFormat, THREE.FloatType, { filter: THREE.NearestFilter, mips: false, aniso: 1 });
    const d = new Uint8Array(DN * DN * 4), m = DN - 1, k = 2; // pendiente por metro: Δ/(2·0.25 m)
    const enc = (v) => Math.max(0, Math.min(255, 127.5 + v * 127.5));
    for (let y = 0; y < DN; y++) for (let x = 0; x < DN; x++) {
      const i = y * DN + x, l = y * DN + ((x - 1) & m), rr = y * DN + ((x + 1) & m), t = ((y - 1) & m) * DN + x, b = ((y + 1) & m) * DN + x;
      d[i * 4] = enc(((detail[rr] - detail[l]) * k) / 3); d[i * 4 + 1] = enc(((detail[b] - detail[t]) * k) / 3);
      d[i * 4 + 2] = enc(((crag[rr] - crag[l]) * k * CRAG) / 4); d[i * 4 + 3] = enc(((crag[b] - crag[t]) * k * CRAG) / 4);
    }
    out.detSlope = tex(d, DN, DN, THREE.RGBAFormat, THREE.UnsignedByteType, { aniso: 8 });
  }
  // Sierra que rodea el mapa (tools/gen-sierra.mjs). R = altura (m), GB = pendiente, A = hueco/cresta a dos escalas.
  {
    const N = 1024, L = 16384, M = N * N, H = new Float32Array(M), Q = new Uint16Array(M), q = new Uint16Array(M * 4), f = THREE.DataUtils.toHalfFloat, m = N - 1, c = L / N;
    if (sierra) for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) { const z = sierra[k] | (sierra[M + k] << 8), d = z & 1 ? -((z + 1) >> 1) : z >> 1; Q[k] = (x && y ? Q[k - 1] + Q[k - N] - Q[k - N - 1] : x ? Q[k - 1] : y ? Q[k - N] : 0) + d; H[k] = (Q[k] / 2600) * FAR_H; }
    const at = (x, y) => H[(y & m) * N + (x & m)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4, h = at(x, y);
      q[i] = f(h); q[i + 1] = f((at(x + 1, y) - at(x - 1, y)) / (2 * c)); q[i + 2] = f((at(x, y + 1) - at(x, y - 1)) / (2 * c));
      q[i + 3] = f(clamp01(0.5 + (h * 4 - at(x + 3, y) - at(x - 3, y) - at(x, y + 3) - at(x, y - 3)) / 260 + (h * 4 - at(x + 11, y) - at(x - 11, y) - at(x, y + 11) - at(x, y - 11)) / 1500));
    }
    out.sierra = tex(q, N, N, THREE.RGBAFormat, THREE.HalfFloatType, { aniso: 8 });
  }
  return out;
}
export const FAR_H = 1050; // altura máxima que añade la sierra exterior
export { tex };
