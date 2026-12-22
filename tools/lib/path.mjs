// Búsqueda de líneas de descenso: Dijkstra con 32 direcciones que prefiere una pendiente objetivo.
import { SIZE, HALF, sampler, resample, smoothLine } from './grid.mjs';

const G = 512, C = SIZE / G;
const DIRS = [];
for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
  if (!a && !b) continue;
  let x = Math.abs(a), y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  if (x === 1) DIRS.push([a, b, Math.hypot(a, b) * C]);
}

export class Pather {
  constructor(H, rockAt) {
    this.e = new Float32Array(G * G);
    this.rock = new Float32Array(G * G);
    this.avoid = new Float32Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = -HALF + (i + 0.5) * C, z = -HALF + (j + 0.5) * C;
      this.e[j * G + i] = H(x, z);
      this.rock[j * G + i] = Math.max(rockAt(x, z), rockAt(x + 5, z), rockAt(x - 5, z), rockAt(x, z + 5), rockAt(x, z - 5));
    }
    this.H = H;
  }
  idx(x, z) { return Math.round((z + HALF) / C - 0.5) * G + Math.round((x + HALF) / C - 0.5); }
  penalize(line, radius, amount) {
    const r = Math.ceil(radius / C);
    for (const [x, z] of line) {
      const c = this.idx(x, z), ci = c % G, cj = (c / G) | 0;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const X = ci + i, Y = cj + j;
        if (X < 0 || Y < 0 || X >= G || Y >= G) continue;
        const d = Math.hypot(i, j) * C;
        if (d < radius) this.avoid[Y * G + X] = Math.max(this.avoid[Y * G + X], amount * (1 - d / radius));
      }
    }
  }
  find(from, to, { grade = 0.35, wGrade = 1, wRock = 14, wUp = 30, max = 0.85, avoid = 1, margin = 900 }) {
    const s = this.idx(...from), t = this.idx(...to);
    const cost = new Float32Array(G * G).fill(Infinity), prev = new Int32Array(G * G).fill(-1), done = new Uint8Array(G * G);
    const x0 = Math.max(0, (Math.min(from[0], to[0]) - margin + HALF) / C | 0), x1 = Math.min(G - 1, (Math.max(from[0], to[0]) + margin + HALF) / C | 0);
    const z0 = Math.max(0, (Math.min(from[1], to[1]) - margin + HALF) / C | 0), z1 = Math.min(G - 1, (Math.max(from[1], to[1]) + margin + HALF) / C | 0);
    const hk = [], hv = [];
    const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
    const pop = () => { const r = hv[0], k = hk.pop(), v = hv.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; } return r; };
    cost[s] = 0; push(0, s);
    while (hk.length) {
      const c = pop();
      if (done[c]) continue;
      done[c] = 1;
      if (c === t) break;
      const i = c % G, j = (c / G) | 0;
      for (const [a, b, L] of DIRS) {
        const X = i + a, Y = j + b;
        if (X < x0 || Y < z0 || X > x1 || Y > z1) continue;
        const n = Y * G + X;
        if (done[n]) continue;
        const g = (this.e[c] - this.e[n]) / L;
        let w = 1 + wGrade * ((g - grade) / 0.15) ** 2 + wRock * Math.max(this.rock[n], this.rock[c]) + avoid * this.avoid[n];
        if (g < 0.02) w += wUp * (0.05 - g) * 10;
        if (g > max) w += 40 * (g - max);
        const v = cost[c] + w * L;
        if (v < cost[n]) { cost[n] = v; prev[n] = c; push(v, n); }
      }
    }
    const pts = [];
    for (let c = t; c >= 0; c = prev[c]) pts.push([-HALF + ((c % G) + 0.5) * C, -HALF + (((c / G) | 0) + 0.5) * C]);
    pts.reverse();
    pts[0] = from.slice(0, 2); pts[pts.length - 1] = to.slice(0, 2);
    return pts;
  }
  /** Encadena puntos de paso y suaviza el trazado. */
  route(points, opts = {}) {
    let all = [];
    for (let i = 0; i + 1 < points.length; i++) {
      const seg = this.find(points[i], points[i + 1], opts);
      all = all.concat(i ? seg.slice(1) : seg);
    }
    const step = opts.step || 10;
    let line = resample(all, step);
    line = smoothLine(line, opts.sigma || 45, step);
    return resample(line, step);
  }
}
void sampler;
