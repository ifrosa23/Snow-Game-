// Texturas procedurales (sin ningún archivo de imagen): nieve, roca, ruido, microrrelieve.
import { THREE } from './shared.js';
import { rng } from '../core/util.js';
import { DN, CRAG, facets } from '../world/height.js';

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

export function makeTextures(detail, crag, sierra = null) {
  const out = {};
  const n1 = periodicNoise(5), n2 = periodicNoise(17), r = rng(4);
  // Nieve trabajada por el viento: lomos alargados y placas comidas por el borde (una cara tendida y la otra cortada), lisa entre medias.
  // RG = pendiente de esa forma; B = altura con grano (para oscurecer huecos); A = grano suelto.
  {
    const N = 512, m = N - 1, C = new Float32Array(N * N), H = new Float32Array(N * N), V = new Float32Array(N * N), X = new Float32Array(N * N), G = new Float32Array(N * N);
    const ss = (a, b, x) => { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); }, lomo = (k) => Math.pow(Math.max(0, 1 - Math.abs(k) * 1.5), 1.5);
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
  // Roca: caras talladas en cuatro escalas, fisuras oscuras y vetas.
  {
    const N = 512, F = facets(N, [[4, 1], [9, 0.55], [19, 0.3], [41, 0.17]], 77, 0.22), H = F.H, V = new Float32Array(N * N), X = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, i = y * N + x, g = fbm(n2, u * 24, v * 24, 24, 4, 0.62), w = fbm(n1, u * 3, v * 3, 3, 4), st = Math.sin((v * 9 + w * 1.5) * 6.28318) * (0.5 + w);
      V[i] = clamp01(0.47 + 0.17 * F.T[i] + 0.30 * H[i] + 0.20 * g + 0.055 * st) * (0.30 + 0.70 * F.C[i]);
      H[i] = H[i] * 1.55 + g * 0.17 + st * 0.03; X[i] = clamp01(0.5 + H[i] * 0.42);
    }
    out.rock = tex(pack(N, H, V, X, 4.2), N, N, THREE.RGBAFormat, THREE.UnsignedByteType, { aniso: 8 });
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
