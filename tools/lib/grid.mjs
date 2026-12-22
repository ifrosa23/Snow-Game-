// Rejilla del mundo: muestreo, polilíneas y sellos sobre el terreno.
import { clamp } from './noise.mjs';
export const SIZE = 8192, N = 2048, CELL = SIZE / N, HALF = SIZE / 2;

export const toCell = (w) => (w + HALF) / CELL - 0.5;
export const toWorld = (c) => -HALF + (c + 0.5) * CELL;

export function sampler(h, n = N) {
  const cell = SIZE / n;
  return (x, z) => {
    const fx = clamp((x + HALF) / cell - 0.5, 0, n - 1.001), fz = clamp((z + HALF) / cell - 0.5, 0, n - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v;
  };
}

/** Curva Catmull-Rom centrípeta remuestreada cada `step` metros. Acepta puntos [x, z, ...extra]. */
export function curve(pts, step = 8) {
  const dim = pts[0].length, dense = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 4));
    for (let k = 0; k < n; k++) {
      const t = k / n, q = [];
      for (let d = 0; d < dim; d++) q.push(0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t * t * t));
      dense.push(q);
    }
  }
  dense.push(pts[pts.length - 1].slice());
  return resample(dense, step);
}
export function resample(pts, step) {
  const out = [pts[0].slice()];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    let L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (acc + L >= step) {
      const t = (step - acc) / L, q = a.map((v, d) => v + (b[d] - v) * t);
      out.push(q);
      a = q;
      L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      acc = 0;
    }
    acc += L;
  }
  const last = pts[pts.length - 1];
  if (acc > step * 0.4) out.push(last.slice()); else out[out.length - 1] = last.slice();
  return out;
}
export function smoothLine(pts, sigma, step) {
  const r = Math.ceil((sigma * 2.5) / step), out = [];
  for (let i = 0; i < pts.length; i++) {
    const rr = Math.min(r, i, pts.length - 1 - i);
    const acc = new Array(pts[0].length).fill(0);
    let W = 0;
    for (let k = -rr; k <= rr; k++) {
      const w = Math.exp(-0.5 * ((k * step) / sigma) ** 2);
      W += w;
      pts[i + k].forEach((v, d) => (acc[d] += v * w));
    }
    out.push(acc.map((v) => v / W));
  }
  return out;
}

/** Distancia a una polilínea dentro de un radio. Devuelve celdas tocadas con distancia, índice y lado. */
export function near(poly, radius) {
  const dist = new Map();
  const r = Math.ceil(radius / CELL);
  const cells = [], D = new Float32Array(N * N).fill(1e9), S = new Float32Array(N * N), side = new Int8Array(N * N);
  for (let p = 0; p + 1 < poly.length; p++) {
    const [x0, z0] = poly[p], [x1, z1] = poly[p + 1];
    const dx = x1 - x0, dz = z1 - z0, il = 1 / (dx * dx + dz * dz || 1);
    const ia = Math.floor(toCell(Math.min(x0, x1))) - r, ib = Math.ceil(toCell(Math.max(x0, x1))) + r;
    const ja = Math.floor(toCell(Math.min(z0, z1))) - r, jb = Math.ceil(toCell(Math.max(z0, z1))) + r;
    for (let j = Math.max(0, ja); j <= Math.min(N - 1, jb); j++) for (let i = Math.max(0, ia); i <= Math.min(N - 1, ib); i++) {
      const px = toWorld(i) - x0, pz = toWorld(j) - z0;
      const t = clamp((px * dx + pz * dz) * il, 0, 1);
      const d = Math.hypot(px - dx * t, pz - dz * t), k = j * N + i;
      if (d < radius && d < D[k]) {
        if (D[k] > 1e8) cells.push(k);
        D[k] = d; S[k] = p + t; side[k] = dx * pz - dz * px > 0 ? 1 : -1;
      }
    }
  }
  void dist;
  return { cells, D, S, side };
}

export const lerpAt = (arr, s) => {
  const i = Math.min(arr.length - 1, Math.max(0, Math.floor(s))), j = Math.min(arr.length - 1, i + 1);
  return arr[i] + (arr[j] - arr[i]) * (s - i);
};
