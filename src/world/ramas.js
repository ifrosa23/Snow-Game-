// Ramas de árbol: agujas o ramillas y nieve posada se dibujan punto a punto en memoria, con su relieve, y salen en dos texturas.
// Fila de arriba: rama cargada de nieve. Fila de abajo: rama casi limpia.
import { THREE } from '../gfx/shared.js';
import { rng, clamp, lerp } from '../core/util.js';

const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Cómo es cada rama. filas: semilla y carga de nieve de cada una; nieve: grosor del cordón según el orden del brote; corto: los brotes de menos van limpios; tinte: color según el tono que apunta `brota`. */
export const ABETO = {
  W: 1024, H: 512, filas: [[8, 0.63], [21, 0.36]], nieve: [27, 16.5, 9], corto: 46, cubre: 1.15, fondo: [[112, 128, 130], [30, 54, 42]], tinte: (k) => (k < 0 ? [50, 38, 28] : [k * 1.02 + 11, k * 1.20 + 24, k * 0.80 + 18]),
  brota({ r, splat, shoots, W, H }) {
    const needle = (x, y, a, L, k, z) => { const m = Math.ceil(L / 0.75), cx = Math.cos(a) * 0.75, cy = Math.sin(a) * 0.75; for (let i = 0; i < m; i++) splat(x + cx * i, y + cy * i, 1.75 - 0.9 * (i / m), k + 10 * (i / m), z * (0.6 + 0.4 * (i / m))); };
    const shoot = (x, y, a, L, lvl) => {
      const bend = (r() - 0.5) * (lvl ? 0.0030 : 0.00022), P = []; let b = a;
      for (let d = 0; d < L; d += 1.6) {
        const t = d / L; b += bend * 1.6; x += Math.cos(b) * 1.6; y += Math.sin(b) * 1.6; P.push([x, y, b]);
        splat(x, y, 1.6, -1, 0.35); if (lvl === 0) { splat(x, y + 1, 1.6, -1, 0.35); splat(x, y - 1, 1.4, -1, 0.35); }
        const nl = (lvl === 0 ? 15 : 12.5) * (1 - 0.35 * t) * (0.72 + 0.5 * r()), k0 = 9 + r() * 26 + 12 * t;
        for (const s of [-1, 1]) needle(x, y, b + s * (0.5 + r() * 0.62), nl, k0 + r() * 8, 0.45 + r() * 0.5);
        if (r() < 0.7) needle(x, y, b + (r() - 0.5) * 0.5, nl * 0.9, k0 + 6, 0.8 + r() * 0.2);
      }
      shoots.push({ P, L, lvl });
      if (lvl < 2) { const st = lvl === 0 ? 27 : 31; let sd = r() < 0.5 ? 1 : -1; for (let d = lvl === 0 ? 10 : L * 0.22; d < L * 0.95; d += st * (lvl === 0 ? 0.5 : 1) * (0.75 + 0.5 * r())) { const p = P[Math.min(P.length - 1, (d / 1.6) | 0)], t = d / L; sd = -sd; shoot(p[0], p[1], p[2] + sd * (lvl === 0 ? 0.98 - 0.36 * t + (r() - 0.5) * 0.26 : 0.62 + r() * 0.24), lvl === 0 ? (292 * Math.pow(1 - t, 0.62) * (0.45 + 0.55 * sm(0, 0.16, t)) + 34) * (0.68 + 0.36 * r()) : (0.44 * (L - d) + 20) * (0.7 + 0.4 * r()), lvl + 1); } }
    };
    shoot(2, H / 2, 0, W - 22, 0);
  },
};
/** Alerce en invierno: ramillas finas que se arquean hacia la punta, con un nudo cada pocos dedos y ni una aguja; entre ellas se ve el otro lado. */
export const ALERCE = {
  W: 512, H: 256, filas: [[5, 0.52], [13, 0.16]], nieve: [5.0, 3.0, 2.0], corto: 20, cubre: 1.45, fondo: [[128, 119, 108], [104, 91, 76]], tinte: (k) => [lerp(56, 150, k), lerp(48, 133, k), lerp(43, 111, k)],
  brota({ r, splat, shoots, W, H }) {
    const brote = (x, y, a, L, lvl, sd0) => {
      const g = [1.9, 0.95, 0.62][lvl], P = [], q = [0.030, 0.060, 0.11][lvl], m = lvl ? -sd0 * (0.35 + 0.9 * r()) / Math.max(L, 30) : 0, hue = (r() - 0.5) * 0.22; let b = a, nudo = 3 + r() * 5;
      for (let d = 0; d < L; d++) {
        const t = d / L, w = g * (1 - 0.60 * t), k = [0.12, 0.42, 0.66][lvl] + 0.20 * t + hue + (r() - 0.5) * 0.12; b += m + (r() - 0.5) * q; if (!lvl) b *= 0.985; const c = Math.cos(b), s = Math.sin(b); x += c; y += s; P.push([x, y, b]);
        for (let o = -w; o <= w + 0.01; o += Math.max(0.5, w)) splat(x - s * o, y + c * o, 1.4, clamp(k + 0.14 * o / w), 0.65 - 0.3 * Math.abs(o) / (w + 0.5));
        if (lvl && (nudo -= 1) < 0) { nudo = 4 + r() * 5; const e = r() < 0.5 ? 1 : -1; splat(x - s * e * (w + 0.9), y + c * e * (w + 0.9), 1.5, clamp(k - 0.24), 0.6); splat(x - s * e * (w + 0.2), y + c * e * (w + 0.2), 1.5, clamp(k - 0.24), 0.6); }
      }
      shoots.push({ P, L, lvl });
      if (lvl > 1) return; let sd = r() < 0.5 ? 1 : -1;
      for (let d = lvl ? L * 0.14 : 12; d < L * 0.97; d += (lvl ? 11 : 9.5) * (0.5 + r())) {
        const p = P[Math.min(P.length - 1, d | 0)], t = d / L; if (r() < 0.8) sd = -sd;
        brote(p[0], p[1], p[2] + sd * (lvl ? 0.42 + 0.5 * r() : 1.18 - 0.55 * t + (r() - 0.5) * 0.5), lvl ? (0.46 * (L - d) + 6) * (0.4 + 0.7 * r()) : (132 * Math.pow(1 - t, 0.60) * (0.45 + 0.55 * sm(0, 0.18, t)) + 12) * (0.30 + 0.75 * r()), lvl + 1, sd);
      }
    };
    brote(1, H / 2, 0, W - 12, 0, 1);
  },
};

function row(seed, load, { W, H, brota, nieve, corto }) {
  const r = rng(seed), n = W * H, e = W / 1024, A = new Float32Array(n), K = new Float32Array(n), Z = new Float32Array(n), S = new Float32Array(n), shoots = [];
  const splat = (x, y, w, k, z) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; if (i < 1 || j < 2 || i > W - 3 || j > H - 4) return;
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const q = (j + b) * W + i + a, c = Math.min(1, (a ? u : 1 - u) * (b ? v : 1 - v) * w); if (c < 0.06) continue; if (z >= Z[q] * 0.7) K[q] = lerp(K[q], k, A[q] > 0.02 ? c : 1); A[q] = Math.max(A[q], c); Z[q] = Math.max(Z[q], z * c); }
  };
  brota({ r, splat, shoots, W, H });
  // Nieve: cordones alargados que siguen cada brote, se afinan en los extremos y se funden entre sí; asoman las puntas de las agujas.
  const g = new Float32Array(130 * 66); for (let i = 0; i < g.length; i++) g[i] = r();
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (j % 65) * 130 + (i % 129); return lerp(lerp(g[q], g[q + 1], a), lerp(g[q + 130], g[q + 131], a), b); };
  for (const { P, L, lvl } of shoots) {
    const base = nieve[lvl], ph = r() * 60, F = P.length, gord = 0.75 + 0.5 * r(); // cojines gruesos junto al eje y cordones hacia las puntas
    if (lvl > 1 && L < corto) continue; // los brotes más cortos asoman limpios
    for (let i = 2; i < F * 0.94; i += 2) {
      const t = i / F, w = 0.62 * vn(ph + i * 0.052 / e, ph) + 0.38 * vn(ph + i * 0.17 / e, ph + 7) + 0.12 * (1 - lvl) - 0.20 * t, ex = clamp((w - (1 - load)) / 0.20); if (ex <= 0) continue;
      const [x0, y0, b] = P[i], R = base * gord * (0.34 + 0.76 * Math.sqrt(ex)) * (1 - 0.45 * t) * (0.86 + 0.28 * r()), o = (vn(ph + i * 0.11 / e, 3) - 0.5) * base * 1.1, x = x0 - Math.sin(b) * o, y = y0 + Math.cos(b) * o, E = R * 1.5, cb = Math.cos(b), sb = Math.sin(b);
      const i0 = Math.max(1, Math.floor(x - E)), i1 = Math.min(W - 2, Math.ceil(x + E)), j0 = Math.max(2, Math.floor(y - E)), j1 = Math.min(H - 3, Math.ceil(y + E));
      for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const dx = k - x, dy = j - y, al = (dx * cb + dy * sb) / 1.45, ac = -dx * sb + dy * cb, d = (al * al + ac * ac) / (R * R) + (vn(k * 0.13 / e + 9, j * 0.13 / e) - 0.5) * 0.70 + (vn(k * 0.05 / e + 3, j * 0.05 / e + 5) - 0.5) * 0.50; if (d < 1) { const h = R * 0.72 * Math.sqrt(1 - Math.max(0, d)), q = j * W + k; if (h > S[q]) S[q] = lerp(h, S[q], 0.25); } }
    }
  }
  const soft = (src, m) => { let a = src; for (let p = 0; p < m; p++) { const b = new Float32Array(n); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const q = j * W + i; b[q] = (a[q] * 4 + (a[q - 1] + a[q + 1] + a[q - W] + a[q + W]) * 2 + a[q - W - 1] + a[q - W + 1] + a[q + W - 1] + a[q + W + 1]) / 16; } a = b; } return a; };
  return { A, K, Z, S: soft(S, e < 1 ? 1 : 2), r, soft };
}

/** col: color y recorte. nor: pendientes (rg), nieve (b) y hueco (a). */
export function branchTextures(q0 = ABETO) {
  const { W, H, filas, tinte, fondo, cubre } = q0, e = W / 1024, col = new Uint8Array(W * H * 2 * 4), nor = new Uint8Array(W * H * 2 * 4);
  filas.forEach(([seed, load], R) => {
    const { A, K, Z, S, r, soft } = row(seed, load, q0), wide = soft(S, 7), hh = new Float32Array(W * H), sn = new Float32Array(W * H);
    for (let q = 0; q < W * H; q++) { sn[q] = sm(1.6 * e, 3.6 * e, S[q]); hh[q] = S[q] + (1 - sn[q]) * Z[q] * 2.6 * A[q]; }
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const q = j * W + i, o = (R * H * W + q) * 4, s = sn[q], al = Math.max(A[q] * cubre, s); let c = tinte(K[q]);
      const v = 204 + 40 * sm(1.5 * e, 9 * e, S[q]) + (r() - 0.5) * 9; c = [lerp(c[0], v - 9, s), lerp(c[1], v - 2, s), lerp(c[2], Math.min(255, v + 8), s)];
      col[o] = clamp(c[0], 0, 255); col[o + 1] = clamp(c[1], 0, 255); col[o + 2] = clamp(c[2], 0, 255); col[o + 3] = clamp(al, 0, 1) * 255;
      nor[o] = clamp(0.5 + (hh[q + 1] - hh[q - 1]) * 0.16, 0, 1) * 255; nor[o + 1] = clamp(0.5 + (hh[q + W] - hh[q - W]) * 0.16, 0, 1) * 255; nor[o + 2] = s * 255; nor[o + 3] = clamp(1 - 0.10 * Math.max(0, wide[q] - S[q]) - (1 - s) * 0.12 * (1 - Z[q]), 0.35, 1) * 255;
    }
  });
  // Color bajo lo transparente: sin él los mipmaps ensucian los bordes.
  for (let q = 0; q < W * H * 2; q++) if (col[q * 4 + 3] < 10) { const f = fondo[q < W * H ? 0 : 1]; col[q * 4] = f[0]; col[q * 4 + 1] = f[1]; col[q * 4 + 2] = f[2]; nor[q * 4] = nor[q * 4 + 1] = 128; nor[q * 4 + 3] = 220; }
  return [col, nor].map((d) => { const t = new THREE.DataTexture(d, W, H * 2, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; });
}
