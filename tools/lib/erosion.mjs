// Erosión fluvial implícita (FastScape, Braun & Willett 2013), taludes y depósito de nieve.

class Heap {
  constructor(cap) {
    this.k = new Float32Array(cap + 1);
    this.v = new Int32Array(cap + 1);
    this.n = 0;
  }
  push(key, val) {
    const { k, v } = this;
    let i = ++this.n;
    while (i > 1) {
      const p = i >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p];
      i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const { k, v } = this;
    const top = v[1], key = k[this.n], val = v[this.n--];
    let i = 1;
    const n = this.n;
    for (;;) {
      let c = i << 1;
      if (c > n) break;
      if (c < n && k[c + 1] < k[c]) c++;
      if (k[c] >= key) break;
      k[i] = k[c]; v[i] = v[c];
      i = c;
    }
    k[i] = key; v[i] = val;
    return top;
  }
}

const DX = [1, 1, 0, -1, -1, -1, 0, 1];
const DY = [0, 1, 1, 1, 0, -1, -1, -1];
const DD = [1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2];

/**
 * h: alturas NxN; cell: metros por celda; outlet(i): 1 si la celda es salida fija.
 * talus: Float32Array con la pendiente máxima (tan) por celda.
 */
export function fluvial(h, N, cell, { iters, K, m = 0.5, dt = 1, outlet, talus, uplift = null, diffuse = 0, rnd, critA = 0, Kmap = null, wrap = false }) {
  const M = N * N;
  const heap = new Heap(M);
  const order = new Int32Array(M);
  const rec = new Int32Array(M);
  const dist = new Float32Array(M);
  const fill = new Float32Array(M);
  const area = new Float32Array(M);
  const done = new Uint8Array(M);
  for (let it = 0; it < iters; it++) {
    done.fill(0);
    heap.n = 0;
    for (let i = 0; i < M; i++) if (outlet[i]) { heap.push(h[i], i); fill[i] = h[i]; done[i] = 1; }
    let cnt = 0;
    while (heap.n) {
      const c = heap.pop();
      order[cnt++] = c;
      const x = c % N, y = (c / N) | 0, fc = fill[c];
      for (let d = 0; d < 8; d++) {
        let nx = x + DX[d], ny = y + DY[d];
        if (wrap) { nx = (nx + N) % N; ny = (ny + N) % N; } else if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const n = ny * N + nx;
        if (done[n]) continue;
        done[n] = 1;
        fill[n] = h[n] > fc ? h[n] : fc + 1e-3;
        heap.push(fill[n], n);
      }
    }
    // Receptor: máxima pendiente (con algo de azar para romper la rejilla).
    for (let i = 0; i < M; i++) {
      rec[i] = i;
      area[i] = cell * cell;
      if (outlet[i]) continue;
      const x = i % N, y = (i / N) | 0;
      let best = 0;
      for (let d = 0; d < 8; d++) {
        let nx = x + DX[d], ny = y + DY[d];
        if (wrap) { nx = (nx + N) % N; ny = (ny + N) % N; } else if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const n = ny * N + nx;
        let s = (fill[i] - fill[n]) / DD[d];
        if (s <= 0) continue;
        s *= 0.6 + 0.8 * rnd();
        if (s > best) { best = s; rec[i] = n; dist[i] = DD[d] * cell; }
      }
    }
    for (let k = cnt - 1; k >= 0; k--) {
      const i = order[k];
      if (rec[i] !== i) area[rec[i]] += area[i];
    }
    for (let k = 0; k < cnt; k++) {
      const i = order[k], r = rec[i];
      if (r === i) continue;
      const A = area[i] > critA ? area[i] - critA : 0;
      const F = (K * (Kmap ? Kmap[i] : 1) * dt * Math.pow(A, m)) / dist[i];
      const base = Math.max(h[r], 0);
      let v = (h[i] + (uplift ? uplift[i] * dt : 0) + F * base) / (1 + F);
      const max = base + talus[i] * dist[i];
      if (v > max) v = max;
      h[i] = v;
    }
    if (diffuse > 0) {
      const t = fill;
      t.set(h);
      for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
        const i = y * N + x;
        if (outlet[i]) continue;
        h[i] = t[i] + diffuse * (t[i - 1] + t[i + 1] + t[i - N] + t[i + N] - 4 * t[i]);
      }
    }
  }
  return { area, rec, order };
}

/** Erosión térmica isótropa hacia una pendiente máxima (tan) por celda. */
export function thermal(h, N, cell, iters, talus, rate = 0.22) {
  const d = new Float32Array(N * N);
  const off = [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1];
  const len = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];
  const ex = new Float32Array(8);
  for (let it = 0; it < iters; it++) {
    d.fill(0);
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = y * N + x, hi = h[i], T = talus[i] * cell;
      let tot = 0, mx = 0;
      for (let k = 0; k < 8; k++) {
        const e = hi - h[i + off[k]] - T * len[k];
        ex[k] = e > 0 ? e : 0;
        if (e > 0) { tot += e; if (e > mx) mx = e; }
      }
      if (tot <= 0) continue;
      const mv = mx * rate, s = mv / tot;
      d[i] -= mv;
      for (let k = 0; k < 8; k++) if (ex[k] > 0) d[i + off[k]] += ex[k] * s;
    }
    for (let i = 0; i < d.length; i++) h[i] += d[i];
  }
}

/** Aludes de la capa de nieve: mueve nieve s sobre la roca b hasta su ángulo de reposo. */
export function settleSnow(b, s, N, cell, { iters, talus, rate = 0.3 }) {
  const M = N * N;
  const ds = new Float32Array(M);
  for (let it = 0; it < iters; it++) {
    ds.fill(0);
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = y * N + x;
      const si = s[i];
      if (si <= 0.001) continue;
      const Hi = b[i] + si;
      let tot = 0;
      let e0 = 0, e1 = 0, e2 = 0, e3 = 0, e4 = 0, e5 = 0, e6 = 0, e7 = 0;
      const T = talus * cell, TD = T * Math.SQRT2;
      let n;
      n = i + 1; e0 = Hi - b[n] - s[n] - T; if (e0 > 0) tot += e0; else e0 = 0;
      n = i - 1; e1 = Hi - b[n] - s[n] - T; if (e1 > 0) tot += e1; else e1 = 0;
      n = i + N; e2 = Hi - b[n] - s[n] - T; if (e2 > 0) tot += e2; else e2 = 0;
      n = i - N; e3 = Hi - b[n] - s[n] - T; if (e3 > 0) tot += e3; else e3 = 0;
      n = i + N + 1; e4 = Hi - b[n] - s[n] - TD; if (e4 > 0) tot += e4; else e4 = 0;
      n = i + N - 1; e5 = Hi - b[n] - s[n] - TD; if (e5 > 0) tot += e5; else e5 = 0;
      n = i - N + 1; e6 = Hi - b[n] - s[n] - TD; if (e6 > 0) tot += e6; else e6 = 0;
      n = i - N - 1; e7 = Hi - b[n] - s[n] - TD; if (e7 > 0) tot += e7; else e7 = 0;
      if (tot <= 0) continue;
      const mv = Math.min(si, Math.max(e0, e1, e2, e3, e4, e5, e6, e7) * rate), k = mv / tot;
      ds[i] -= mv;
      ds[i + 1] += e0 * k; ds[i - 1] += e1 * k; ds[i + N] += e2 * k; ds[i - N] += e3 * k;
      ds[i + N + 1] += e4 * k; ds[i + N - 1] += e5 * k; ds[i - N + 1] += e6 * k; ds[i - N - 1] += e7 * k;
    }
    for (let i = 0; i < M; i++) s[i] += ds[i];
  }
}

/** Desenfoque gaussiano separable (aprox. por 3 cajas). */
export function blur(src, N, sigma) {
  let a = Float32Array.from(src), b = new Float32Array(N * N);
  const w = Math.max(1, Math.round(Math.sqrt((12 * sigma * sigma) / 3 + 1)));
  const r = Math.max(1, (w - 1) >> 1), k = 1 / (2 * r + 1);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < N; y++) {
      const o = y * N;
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += a[o + Math.min(N - 1, Math.max(0, x))];
      for (let x = 0; x < N; x++) {
        b[o + x] = sum * k;
        sum += a[o + Math.min(N - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < N; x++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += b[Math.min(N - 1, Math.max(0, y)) * N + x];
      for (let y = 0; y < N; y++) {
        a[y * N + x] = sum * k;
        sum += b[Math.min(N - 1, y + r + 1) * N + x] - b[Math.max(0, y - r) * N + x];
      }
    }
  }
  return a;
}

/** Reescala por B-spline cúbica al doble de resolución (centros de texel desplazados). */
export function upsample2(src, N) {
  const D = N * 2, out = new Float32Array(D * D);
  const at = (x, y) => src[(y < 0 ? -y - 1 : y >= N ? 2 * N - 1 - y : y) * N + (x < 0 ? -x - 1 : x >= N ? 2 * N - 1 - x : x)];
  // Catmull-Rom en t = 0.25 / 0.75
  const w = (t) => [
    -0.5 * t + t * t - 0.5 * t * t * t,
    1 - 2.5 * t * t + 1.5 * t * t * t,
    0.5 * t + 2 * t * t - 1.5 * t * t * t,
    -0.5 * t * t + 0.5 * t * t * t,
  ];
  const wa = [w(0.75), w(0.25)];
  for (let y = 0; y < D; y++) {
    const sy = (y >> 1) - (y & 1 ? 0 : 1), wy = wa[y & 1];
    for (let x = 0; x < D; x++) {
      const sx = (x >> 1) - (x & 1 ? 0 : 1), wx = wa[x & 1];
      let s = 0;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += at(sx - 1 + i, sy - 1 + j) * wx[i] * wy[j];
      out[y * D + x] = s;
    }
  }
  return out;
}
