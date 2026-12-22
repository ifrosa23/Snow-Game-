// Texturas procedurales (sin ningún archivo de imagen): nieve, roca, ruido, microrrelieve.
import { THREE } from './shared.js';
import { rng } from '../core/util.js';
import { DN } from '../world/height.js';

/** Ruido de gradiente periódico. */
function periodicNoise(seed) {
  const r = rng(seed), P = 256, gx = new Float32Array(P * P), gy = new Float32Array(P * P);
  for (let i = 0; i < P * P; i++) { const a = r() * 6.28318; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  return (x, y, per, perY = per) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const X = ((xi % per) + per) % per, Y = ((yi % perY) + perY) % perY, X1 = (X + 1) % per, Y1 = (Y + 1) % perY;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = Y * P + X, b = Y * P + X1, c = Y1 * P + X, d = Y1 * P + X1;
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

export function makeTextures(detail) {
  const out = {};
  const n1 = periodicNoise(5), n2 = periodicNoise(17), r = rng(4);
  // Nieve: ondas de viento cortas, grano y manchas.
  {
    const N = 512, H = new Float32Array(N * N), V = new Float32Array(N * N), X = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, i = y * N + x;
      const w = fbm(n1, u * 4, v * 4, 4, 3) * 0.55;
      const rip = 1 - Math.abs(n2(u * 6 + w * 0.8, v * 22 + w * 3.2, 6, 22) * 1.6);
      const g = fbm(n2, u * 32, v * 32, 32, 3, 0.6);
      H[i] = rip * 0.55 + g * 0.35 + fbm(n1, u * 8, v * 8, 8, 3) * 0.7;
      V[i] = 0.5 + 0.5 * fbm(n1, u * 5 + 0.5, v * 5, 5, 5);
      X[i] = r();
    }
    out.snow = tex(pack(N, H, V, X, 3.2), N, N, THREE.RGBAFormat, THREE.UnsignedByteType, { aniso: 8 });
  }
  // Roca: estratos quebrados y fracturas.
  {
    const N = 512, H = new Float32Array(N * N), V = new Float32Array(N * N), X = new Float32Array(N * N);
    const G = 9, px = new Float32Array(G * G), py = new Float32Array(G * G);
    for (let i = 0; i < G * G; i++) { px[i] = r(); py[i] = r(); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, i = y * N + x;
      const wx = fbm(n1, u * 4, v * 4, 4, 4) * 0.16, wy = fbm(n2, u * 4, v * 4, 4, 4) * 0.16;
      let f1 = 9, f2 = 9, id = 0;
      const gx = (u + wx) * G, gy = (v + wy) * G * 0.999, cx = Math.floor(gx), cy = Math.floor(gy);
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const X0 = (((cx + a) % G) + G) % G, Y0 = (((cy + b) % G) + G) % G, k = Y0 * G + X0;
        const dx = cx + a + px[k] - gx, dy = (cy + b + py[k] - gy) * 1.7, d = dx * dx + dy * dy;
        if (d < f1) { f2 = f1; f1 = d; id = k; } else if (d < f2) f2 = d;
      }
      const crack = Math.min(1, (Math.sqrt(f2) - Math.sqrt(f1)) * 3.4);
      let rid = 0, a = 1, t = 0, fx = u * 6, fy = v * 6, per = 6;
      for (let o = 0; o < 5; o++) { const q = 1 - Math.abs(n2(fx, fy, per)) * 1.4; rid += a * q * q; t += a; a *= 0.55; fx *= 2; fy *= 2; per *= 2; }
      rid /= t;
      H[i] = rid * 1.5 + crack * 0.9 + (px[id] - 0.5) * 0.7;
      V[i] = 0.32 + 0.3 * rid + 0.22 * crack + 0.2 * (py[id] - 0.5) + 0.16 * fbm(n1, u * 12, v * 12, 12, 3);
      X[i] = H[i] / 2.8;
    }
    out.rock = tex(pack(N, H, V, X, 2.1), N, N, THREE.RGBAFormat, THREE.UnsignedByteType, { aniso: 8 });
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
    out.detail = tex(Float32Array.from(detail), DN, DN, THREE.RedFormat, THREE.FloatType, { filter: THREE.NearestFilter, mips: false, aniso: 1 });
    const d = new Uint8Array(DN * DN * 4), m = DN - 1, k = 2; // pendiente por metro: Δ/(2·0.25 m)
    for (let y = 0; y < DN; y++) for (let x = 0; x < DN; x++) {
      const i = y * DN + x;
      const sx = (detail[y * DN + ((x + 1) & m)] - detail[y * DN + ((x - 1) & m)]) * k, sy = (detail[((y + 1) & m) * DN + x] - detail[((y - 1) & m) * DN + x]) * k;
      d[i * 4] = Math.max(0, Math.min(255, 127.5 + (sx / 3) * 127.5));
      d[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 + (sy / 3) * 127.5));
      d[i * 4 + 2] = 127.5 + detail[i] * 90; d[i * 4 + 3] = 255;
    }
    out.detSlope = tex(d, DN, DN, THREE.RGBAFormat, THREE.UnsignedByteType, { aniso: 8 });
  }
  return out;
}
export { tex };
