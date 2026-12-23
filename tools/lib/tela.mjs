// Tela por dinámica de posiciones con pasos pequeños (XPBD): estiramiento, cizalla, flexión, presión, choque con el cuerpo y entre capas.
// Una «pieza» es una rejilla de nu columnas cerradas en anillo (o abiertas) por nv filas; todas las de una prenda comparten partículas.

/** Mezcla de matrices 3×4 de los huesos con los pesos de un punto. M: 12 números por hueso, por filas. */
export function mezcla(M, K, W, i, o) {
  for (let e = 0; e < 12; e++) o[e] = 0;
  for (let j = 0; j < 4; j++) { const w = W[i * 4 + j]; if (!w) continue; const b = K[i * 4 + j] * 12; for (let e = 0; e < 12; e++) o[e] += w * M[b + e]; }
  return o;
}
/** Inversa de la parte 3×3 de una 3×4 por filas. */
export function inversa(m, o) {
  const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10], A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C);
  o[0] = A * k; o[1] = (c * h - b * i) * k; o[2] = (b * f - c * e) * k; o[3] = B * k; o[4] = (a * i - c * g) * k; o[5] = (c * d - a * f) * k; o[6] = C * k; o[7] = (b * g - a * h) * k; o[8] = (a * e - b * d) * k; return o;
}

export class Tela {
  /**
   * piezas: [{ nu, nv, abierta, R: reposo (3n), K, W: huesos y pesos (4n), eu, ev: factor de largo por vértice, B: rigidez a la flexión (N·m), rho: masa por m², suave: 1 = membrana de relleno, pin: rigidez del anclaje (N/m; <0 = fijo), sosten: lo que aguanta su propio peso (la guata y las costuras reparten el sobrante a lo largo en vez de dejarlo caer), aire: cuánta presión recibe, choca: máscara de cuerpos, margen(i): holgura extra }]
   * cuerpos: [{ t: 0 cápsula | 1 elipsoide, b: hueso, … }]
   */
  constructor(piezas, cuerpos, cosidos, { g = 9.8, presion = 0, amort = 4, mu = 0.35, grosor = 0.006 } = {}) {
    Object.assign(this, { piezas, cuerpos, cosidos, g, presion, amort, mu, grosor });
  }
  /** Prepara las partículas y restricciones con una de cada f filas y columnas. x: posiciones de partida (o null = reposo). */
  nivel(f, x = null) {
    this.f = f; const P = this.piezas; let n = 0; this.off = P.map((p) => { const o = n; p.nuf = p.nu / f; p.nvf = (p.nv - 1) / f + 1; n += p.nuf * p.nvf; return o; }); this.n = n;
    const R = (this.R = new Float64Array(n * 3)), K = (this.K = new Uint8Array(n * 4)), W = (this.W = new Float64Array(n * 4)), im = (this.im = new Float64Array(n)), B = new Float64Array(n), rho = new Float64Array(n), eu = new Float64Array(n), ev = new Float64Array(n), sv = new Float64Array(n), pin = new Float64Array(n);
    this.mar = new Float64Array(n); this.cho = new Uint32Array(n); this.pieza = new Uint8Array(n); this.pk = new Float64Array(n); this.so = new Float64Array(n); this.ai = new Float64Array(n);
    P.forEach((p, q) => { for (let j = 0; j < p.nvf; j++) for (let i = 0; i < p.nuf; i++) { const s = j * f * p.nu + i * f, d = this.off[q] + j * p.nuf + i; for (let e = 0; e < 3; e++) R[d * 3 + e] = p.R[s * 3 + e]; for (let e = 0; e < 4; e++) { K[d * 4 + e] = p.K[s * 4 + e]; W[d * 4 + e] = p.W[s * 4 + e]; } B[d] = p.B[s]; rho[d] = p.rho[s]; eu[d] = p.eu[s]; ev[d] = p.ev[s]; sv[d] = p.suave[s]; pin[d] = p.pin[s]; this.so[d] = p.sosten[s]; this.ai[d] = p.aire[s]; this.mar[d] = p.margen[s]; this.cho[d] = p.choca[s]; this.pieza[d] = q; } });
    this.sv = sv; const D = (a, b) => Math.hypot(R[a * 3] - R[b * 3], R[a * 3 + 1] - R[b * 3 + 1], R[a * 3 + 2] - R[b * 3 + 2]);
    // Masas: el área de cada celda
    const area = (this.area = new Float64Array(n)), hu = new Float64Array(n), hv = new Float64Array(n);
    const each = (fn) => P.forEach((p, q) => { const o = this.off[q], U = p.nuf, V = p.nvf; for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) fn(p, o + j * U + i, i, j, U, V, (di, dj) => { let a = i + di; const b = j + dj; if (b < 0 || b >= V) return -1; if (p.abierta) { if (a < 0 || a >= U) return -1; } else a = (a + U) % U; return o + b * U + a; }); });
    each((p, k, i, j, U, V, at) => { const r = at(1, 0), l = at(-1, 0), u = at(0, 1), d = at(0, -1); hu[k] = r >= 0 && l >= 0 ? (D(k, r) + D(k, l)) / 2 : D(k, r >= 0 ? r : l); hv[k] = u >= 0 && d >= 0 ? (D(k, u) + D(k, d)) / 2 : D(k, u >= 0 ? u : d); area[k] = Math.max(1e-7, hu[k] * hv[k] * eu[k] * ev[k] * (j === 0 || j === V - 1 ? 0.5 : 1)); im[k] = pin[k] < 0 ? 0 : 1 / (area[k] * rho[k]); this.pk[k] = pin[k]; });
    // Restricciones por filas, de arriba abajo de cada pieza, para que el tirón se propague en una pasada
    const a = [], b = [], L = [], al = [], ta = [], tb = [], tc = [], tl = [];
    const dist = (p, q, len, k) => { if (q < 0) return; if (sv[p] > 0.5 || sv[q] > 0.5) k *= 0.004; a.push(p); b.push(q); L.push(len); al.push(1 / k); };
    each((p, k, i, j, U, V, at) => { const u = at(0, 1), r = at(1, 0), d1 = at(1, 1), d2 = at(-1, 1), Ev = u >= 0 ? (ev[k] + ev[u]) / 2 : 1, Eu = r >= 0 ? (eu[k] + eu[r]) / 2 : 1;
      if (u >= 0) dist(k, u, D(k, u) * Ev, 2500); if (r >= 0) dist(k, r, D(k, r) * Eu, 2500);
      for (const q of [d1, d2]) if (q >= 0) { const du = hu[k] * Eu, dv = hv[k] * Ev; dist(k, q, Math.hypot(du, dv), p.G ?? 900); }
      const l = at(-1, 0), d = at(0, -1), blando = (q) => sv[q] > 0.5;
      if (l >= 0 && r >= 0 && !blando(k)) { ta.push(l); tb.push(k); tc.push(r); tl.push((hu[k] * eu[k]) ** 3 / (4 * B[k] * hv[k])); }
      if (d >= 0 && u >= 0 && !blando(k)) { ta.push(d); tb.push(k); tc.push(u); tl.push((hv[k] * ev[k]) ** 3 / (4 * B[k] * hu[k])); }
    });
    // Riendas: la tela no da de sí, así que dos puntos de una misma fila o columna nunca se separan más que el largo de tela que hay entre ellos. Con ellas basta una pasada para que cuelgue sin estirarse.
    const ra = [], rb = [], rl = []; P.forEach((p, q) => { const o = this.off[q], U = p.nuf, V = p.nvf, rie = (k0, paso, N, cir, F, salto) => { const c = [0], id = (t) => k0 + (cir ? t % N : t) * paso, M = cir ? N * 1.5 : N; for (let t = 1; t < M; t++) { const A = id(t - 1), Bq = id(t); c.push(c[t - 1] + (sv[A] > 0.5 || sv[Bq] > 0.5 ? 1e3 : (D(A, Bq) * (F[A] + F[Bq])) / 2)); } for (let t = 0; t < N && t + salto < c.length; t++) { const l = c[t + salto] - c[t]; if (l < 900) { ra.push(id(t)); rb.push(id(t + salto)); rl.push(l * l); } } };
      for (const s of [96, 48, 24, 12, 6, 3]) { if (s / f < 2) continue; for (let i = 0; i < U; i++) rie(o + i, U, V, false, ev, Math.round(s / f)); if (s < p.nu / 2) for (let j = 0; j < V; j++) rie(o + j * U, 1, U, !p.abierta, eu, Math.round(s / f)); } });
    this.ra = Int32Array.from(ra); this.rb = Int32Array.from(rb); this.rl = Float64Array.from(rl);
    this.a = Int32Array.from(a); this.b = Int32Array.from(b); this.L = Float64Array.from(L); this.al = Float64Array.from(al); this.ta = Int32Array.from(ta); this.tb = Int32Array.from(tb); this.tc = Int32Array.from(tc); this.tl = Float64Array.from(tl); this.t0 = new Float64Array(tl.length); // t0: arruga que la tela recuerda, medida por su normal
    // Cosidos: un punto de una pieza sobre un triángulo de otra (o sobre otro punto)
    this.co = []; for (const c of this.cosidos) c.nivel(this, f, D);
    this.x = new Float64Array(n * 3); this.p = new Float64Array(n * 3); this.v = new Float64Array(n * 3); this.nor = new Float64Array(n * 3); this.x.set(x || R); this.T = new Float64Array(n * 3); this.m = 0;
    this.each = each; return this;
  }
  /** Arrugas de fábrica: h da la altura, en metros, que tendría cada punto si la tela pudiera arrugarse a su gusto. */
  arruga(h) { const { ta, tb, tc, t0, n } = this, H = new Float64Array(n); this.piezas.forEach((p, q) => { for (let j = 0; j < p.nvf; j++) for (let i = 0; i < p.nuf; i++) H[this.off[q] + j * p.nuf + i] = h(q, i * this.f, j * this.f, p); }); for (let c = 0; c < ta.length; c++) t0[c] = (H[ta[c]] + H[tc[c]]) * 0.5 - H[tb[c]]; return this; }
  /** La tela se queda con parte de los dobleces que tiene ahora, como la que lleva horas puesta. */
  memoria(k, tope = 0.18) {
    const { ta, tb, tc, t0, x, nor } = this; this.normales(); for (let c = 0; c < ta.length; c++) { const A = ta[c] * 3, B = tb[c] * 3, C = tc[c] * 3; let s = 0, l = 0; for (let e = 0; e < 3; e++) { s += ((x[A + e] + x[C + e]) * 0.5 - x[B + e]) * nor[B + e]; l += (x[A + e] - x[C + e]) ** 2; } const m = Math.sqrt(l) * tope; t0[c] += (Math.max(-m, Math.min(m, s)) - t0[c]) * k; }
    return this;
  }
  /** Coloca el cuerpo (matrices de hueso) y arrastra la tela con él, como si fuera pegada; luego la dinámica la acomoda. */
  cuerpo(M, arrastra = true) {
    const { n, K, W, x, R, T } = this, A = new Float64Array(12), Bm = new Float64Array(12), I = new Float64Array(9);
    for (let i = 0; i < n; i++) {
      const o = i * 3, X = R[o], Y = R[o + 1], Z = R[o + 2]; mezcla(M, K, W, i, A);
      if (arrastra && this.M) { mezcla(this.M, K, W, i, Bm); inversa(Bm, I); const a = x[o] - Bm[3], b = x[o + 1] - Bm[7], c = x[o + 2] - Bm[11], q = I[0] * a + I[1] * b + I[2] * c, r = I[3] * a + I[4] * b + I[5] * c, s = I[6] * a + I[7] * b + I[8] * c; x[o] = A[0] * q + A[1] * r + A[2] * s + A[3]; x[o + 1] = A[4] * q + A[5] * r + A[6] * s + A[7]; x[o + 2] = A[8] * q + A[9] * r + A[10] * s + A[11]; }
      T[o] = A[0] * X + A[1] * Y + A[2] * Z + A[3]; T[o + 1] = A[4] * X + A[5] * Y + A[6] * Z + A[7]; T[o + 2] = A[8] * X + A[9] * Y + A[10] * Z + A[11];
    }
    this.M = Float64Array.from(M);
  }
  normales() {
    const { x, nor } = this; nor.fill(0);
    this.piezas.forEach((p, q) => { const o = this.off[q], U = p.nuf, V = p.nvf, s = p.lado || 1; for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
      const k = o + j * U + i, l = (p.abierta ? (i ? k - 1 : k) : o + j * U + ((i + U - 1) % U)) * 3, r = (p.abierta ? (i < U - 1 ? k + 1 : k) : o + j * U + ((i + 1) % U)) * 3, d = (j ? k - U : k) * 3, u = (j < V - 1 ? k + U : k) * 3;
      const ax = x[r] - x[l], ay = x[r + 1] - x[l + 1], az = x[r + 2] - x[l + 2], bx = x[u] - x[d], by = x[u + 1] - x[d + 1], bz = x[u + 2] - x[d + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, L = s / (Math.hypot(nx, ny, nz) || 1); nor[k * 3] = nx * L; nor[k * 3 + 1] = ny * L; nor[k * 3 + 2] = nz * L;
    } });
  }
  /** Avanza `pasos` pasos de dt segundos. */
  avanza(pasos, dt, { capas = 5, freno = this.amort, g = this.g, pres = this.presion } = {}) {
    const { n, x, p, v, im, ra, rb, rl, a, b, L, al, ta, tb, tc, tl, t0, nor, T, pk, so, sv, piezas, pieza } = this, i2 = 1 / (dt * dt), nd = a.length, nt = ta.length, nr = ra.length;
    for (let s = 0; s < pasos; s++) {
      if (this.m % 5 === 0) this.normales(); const k0 = Math.max(0, 1 - freno * dt), vm = 2.5 * dt;
      for (let i = 0, o = 0; i < n; i++, o += 3) {
        if (!im[i]) { p[o] = T[o]; p[o + 1] = T[o + 1]; p[o + 2] = T[o + 2]; continue; }
        const bl = sv[i] > 0.5 ? 0 : 1, P = pres * (piezas[pieza[i]].pres ?? 1) * this.ai[i] * bl * this.area[i] * im[i] * dt; let dx = (v[o] * k0 + nor[o] * P) * dt, dy = (v[o + 1] * k0 + nor[o + 1] * P - g * dt * bl) * dt, dz = (v[o + 2] * k0 + nor[o + 2] * P) * dt; const l = Math.hypot(dx, dy, dz); if (l > vm) { const q = vm / l; dx *= q; dy *= q; dz *= q; }
        p[o] = x[o] + dx; p[o + 1] = x[o + 1] + dy; p[o + 2] = x[o + 2] + dz;
        const k = pk[i]; if (k > 0) { const q = im[i] / (im[i] + i2 / k); p[o] += (T[o] - p[o]) * q; p[o + 1] += (T[o + 1] - p[o + 1]) * q; p[o + 2] += (T[o + 2] - p[o + 2]) * q; }
        if (so[i] > 0) p[o + 1] += (T[o + 1] - p[o + 1]) * (im[i] / (im[i] + i2 / so[i]));
      }
      const par = this.m & 1;
      for (let c = 0; c < nr; c++) { const A = ra[c] * 3, Bq = rb[c] * 3, dx = p[A] - p[Bq], dy = p[A + 1] - p[Bq + 1], dz = p[A + 2] - p[Bq + 2], d2 = dx * dx + dy * dy + dz * dz; if (d2 <= rl[c]) continue; const wi = im[ra[c]], wj = im[rb[c]], w = wi + wj; if (!w) continue; const l = (Math.sqrt(rl[c] / d2) - 1) / w, ki = l * wi, kj = l * wj; p[A] += dx * ki; p[A + 1] += dy * ki; p[A + 2] += dz * ki; p[Bq] -= dx * kj; p[Bq + 1] -= dy * kj; p[Bq + 2] -= dz * kj; }
      for (let z = 0; z < nd; z++) {
        const c = par ? nd - 1 - z : z, i = a[c], j = b[c], wi = im[i], wj = im[j], w = wi + wj; if (!w) continue; const A = i * 3, Bq = j * 3, dx = p[A] - p[Bq], dy = p[A + 1] - p[Bq + 1], dz = p[A + 2] - p[Bq + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, l = (L[c] - d) / (d * (w + al[c] * i2)), ki = l * wi, kj = l * wj;
        p[A] += dx * ki; p[A + 1] += dy * ki; p[A + 2] += dz * ki; p[Bq] -= dx * kj; p[Bq + 1] -= dy * kj; p[Bq + 2] -= dz * kj;
      }
      for (let z = 0; z < nt; z++) {
        const c = par ? nt - 1 - z : z, i = ta[c], j = tb[c], k = tc[c], wi = im[i], wj = im[j], wk = im[k], A = i * 3, Bq = j * 3, C = k * 3, l = -1 / (wi * 0.25 + wk * 0.25 + wj + tl[c] * i2), m = t0[c], cx = ((p[A] + p[C]) * 0.5 - p[Bq] - nor[Bq] * m) * l, cy = ((p[A + 1] + p[C + 1]) * 0.5 - p[Bq + 1] - nor[Bq + 1] * m) * l, cz = ((p[A + 2] + p[C + 2]) * 0.5 - p[Bq + 2] - nor[Bq + 2] * m) * l, hi = wi * 0.5, hk = wk * 0.5;
        p[A] += cx * hi; p[A + 1] += cy * hi; p[A + 2] += cz * hi; p[C] += cx * hk; p[C + 1] += cy * hk; p[C + 2] += cz * hk; p[Bq] -= cx * wj; p[Bq + 1] -= cy * wj; p[Bq + 2] -= cz * wj;
      }
      for (const c of this.co) { // p[i] = Σ w·p[j]
        const wi = im[c.i]; let w = wi, X = p[c.i * 3], Y = p[c.i * 3 + 1], Z = p[c.i * 3 + 2]; for (let e = 0; e < c.j.length; e++) { const o = c.j[e] * 3, q = c.w[e]; w += q * q * im[c.j[e]]; X -= q * p[o]; Y -= q * p[o + 1]; Z -= q * p[o + 2]; } if (!w) continue; w = 1 / w;
        const o = c.i * 3; p[o] -= X * w * wi; p[o + 1] -= Y * w * wi; p[o + 2] -= Z * w * wi; for (let e = 0; e < c.j.length; e++) { const j = c.j[e] * 3, q = c.w[e] * w * im[c.j[e]]; p[j] += X * q; p[j + 1] += Y * q; p[j + 2] += Z * q; }
      }
      if (capas && this.m % capas === 0) this._capas();
      this._choca(); const id = 1 / dt;
      for (let o = 0; o < n * 3; o++) { v[o] = (p[o] - x[o]) * id; x[o] = p[o]; }
      this.m++;
    }
    return this;
  }
  /** Choque con el cuerpo: saca los puntos por la normal y los frena según lo que aprieten. */
  _choca() {
    const { n, p, x, cuerpos, cho, mar, im, mu, M, sv } = this, C = cuerpos.length;
    for (let c = 0; c < C; c++) {
      const q = cuerpos[c], bit = 1 << c, o = q.b * 12, m0 = M[o], m1 = M[o + 1], m2 = M[o + 2], tx = M[o + 3], m4 = M[o + 4], m5 = M[o + 5], m6 = M[o + 6], ty = M[o + 7], m8 = M[o + 8], m9 = M[o + 9], m10 = M[o + 10], tz = M[o + 11], [cx, cy, cz] = q.c, ex = q.e[0], ey = q.e[1], ez = q.e[2], cap = q.t === 0, L2 = cap ? ex * ex + ey * ey + ez * ez : 0, rm = q.rm, mg = q.margen || 0;
      const wx = m0 * q.m[0] + m1 * q.m[1] + m2 * q.m[2] + tx, wy = m4 * q.m[0] + m5 * q.m[1] + m6 * q.m[2] + ty, wz = m8 * q.m[0] + m9 * q.m[1] + m10 * q.m[2] + tz;
      for (let i = 0, k = 0; i < n; i++, k += 3) {
        if (!(cho[i] & bit) || !im[i] || sv[i] > 0.5) continue; const h = mar[i] + mg, X = p[k], Y = p[k + 1], Z = p[k + 2], ax = X - wx, ay = Y - wy, az = Z - wz, R = rm + h; if (ax * ax + ay * ay + az * az > R * R) continue;
        const dx = X - tx, dy = Y - ty, dz = Z - tz; let rx = m0 * dx + m4 * dy + m8 * dz - cx, ry = m1 * dx + m5 * dy + m9 * dz - cy, rz = m2 * dx + m6 * dy + m10 * dz - cz, nx, ny, nz, pen;
        if (cap) { let t = (rx * ex + ry * ey + rz * ez) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; rx -= ex * t; ry -= ey * t; rz -= ez * t; const d = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1e-9; pen = q.r + q.dr * t + h - d; if (pen <= 0) continue; nx = rx / d; ny = ry / d; nz = rz / d; }
        else { const a = rx / ex, b = ry / ey, c2 = rz / ez, k0 = Math.sqrt(a * a + b * b + c2 * c2), ga = a / ex, gb = b / ey, gc = c2 / ez, k1 = Math.sqrt(ga * ga + gb * gb + gc * gc) || 1e-9; pen = h - (k0 * (k0 - 1)) / k1; if (pen <= 0) continue; nx = ga / k1; ny = gb / k1; nz = gc / k1; }
        const Nx = m0 * nx + m1 * ny + m2 * nz, Ny = m4 * nx + m5 * ny + m6 * nz, Nz = m8 * nx + m9 * ny + m10 * nz; let X1 = X + Nx * pen, Y1 = Y + Ny * pen, Z1 = Z + Nz * pen;
        let ux = X1 - x[k], uy = Y1 - x[k + 1], uz = Z1 - x[k + 2]; const un = ux * Nx + uy * Ny + uz * Nz; ux -= Nx * un; uy -= Ny * un; uz -= Nz * un; const ut = Math.sqrt(ux * ux + uy * uy + uz * uz); if (ut > 1e-9) { const f = Math.min(1, (mu * pen) / ut); X1 -= ux * f; Y1 -= uy * f; Z1 -= uz * f; }
        p[k] = X1; p[k + 1] = Y1; p[k + 2] = Z1;
      }
    }
  }
  /** Separación entre capas de tela: los puntos que en reposo estaban lejos no pueden juntarse a menos del grosor. */
  _capas() {
    const { n, p, R, im, sv } = this, D = this.grosor * (this.f > 1 ? 1.45 : 1), D2 = D * D, lejos = (D * 2.2) ** 2; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let o = 0; o < n * 3; o += 3) { const a = p[o], b = p[o + 1], c = p[o + 2]; if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; if (c < z0) z0 = c; if (c > z1) z1 = c; }
    const q = 1 / D, nx = Math.ceil((x1 - x0) * q) + 1, ny = Math.ceil((y1 - y0) * q) + 1, nz = Math.ceil((z1 - z0) * q) + 1, N = nx * ny * nz; if (!isFinite(N) || N > 4e7) throw new Error('la tela se ha descosido ' + N);
    if (!this.cab || this.cab.length < N + 1) this.cab = new Int32Array(Math.ceil(N * 1.2) + 1); const cab = this.cab; cab.fill(0, 0, N + 1); this.ord ||= new Int32Array(n); this.cel ||= new Int32Array(n); if (this.ord.length !== n) { this.ord = new Int32Array(n); this.cel = new Int32Array(n); } const { ord, cel } = this;
    for (let i = 0, o = 0; i < n; i++, o += 3) { const c = ((((p[o + 2] - z0) * q) | 0) * ny + (((p[o + 1] - y0) * q) | 0)) * nx + (((p[o] - x0) * q) | 0); cel[i] = c; cab[c + 1]++; } for (let c = 0; c < N; c++) cab[c + 1] += cab[c]; for (let i = n - 1; i >= 0; i--) ord[--cab[cel[i] + 1]] = i; // cab[c+1] pasa a ser el principio de la celda c
    for (let i = 0; i < n; i++) {
      if (sv[i] > 0.5) continue; const c = cel[i], o = i * 3;
      for (let e = 0; e < 14; e++) { const k = e < 13 ? c + DZ[e] * nx * ny + DY[e] * nx + DX[e] : c; if (k < 0 || k >= N) continue; const fin = k + 2 <= N ? cab[k + 2] : n;
        for (let z = cab[k + 1]; z < fin; z++) { const j = ord[z]; if (k === c && j <= i) continue; if (sv[j] > 0.5) continue; const w = im[i] + im[j]; if (!w) continue; const u = j * 3, dx = p[o] - p[u], dy = p[o + 1] - p[u + 1], dz = p[o + 2] - p[u + 2], d2 = dx * dx + dy * dy + dz * dz; if (d2 >= D2 || d2 < 1e-14) continue;
          const a = R[o] - R[u], b = R[o + 1] - R[u + 1], g = R[o + 2] - R[u + 2]; if (a * a + b * b + g * g < lejos) continue; const d = Math.sqrt(d2), l = ((D - d) / d / w) * 0.8, A = l * im[i], Bq = l * im[j]; p[o] += dx * A; p[o + 1] += dy * A; p[o + 2] += dz * A; p[u] -= dx * Bq; p[u + 1] -= dy * Bq; p[u + 2] -= dz * Bq; } }
    }
  }
  /** Pasa a la rejilla el doble de fina interpolando con una cúbica. */
  afina() {
    const { x, piezas, off } = this, X = []; piezas.forEach((p, q) => X.push(doble(x, off[q], p.nuf, p.nvf, p.abierta))); const M = this.M; this.nivel(this.f / 2); let o = 0; for (const y of X) { this.x.set(y, o); o += y.length; } this.M = null; this.cuerpo(M); return this;
  }
}
const DX = [], DY = [], DZ = []; for (let z = 0; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (z > 0 || y > 0 || (y === 0 && x > 0)) { DX.push(x); DY.push(y); DZ.push(z); }

function doble(x, o, U, V, abierta) {
  const U2 = U * 2, V2 = (V - 1) * 2 + 1, a = new Float64Array(U2 * V * 3), b = new Float64Array(U2 * V2 * 3), g = (j, i, e) => { if (abierta) { if (i < 0) return 2 * x[(o + j * U) * 3 + e] - x[(o + j * U - i) * 3 + e]; if (i >= U) return 2 * x[(o + j * U + U - 1) * 3 + e] - x[(o + j * U + 2 * U - 2 - i) * 3 + e]; } else i = (i + U) % U; return x[(o + j * U + i) * 3 + e]; };
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) for (let e = 0; e < 3; e++) { a[(j * U2 + i * 2) * 3 + e] = g(j, i, e); a[(j * U2 + i * 2 + 1) * 3 + e] = (9 * (g(j, i, e) + g(j, i + 1, e)) - g(j, i - 1, e) - g(j, i + 2, e)) / 16; }
  const h = (j, i, e) => (j < 0 ? 2 * a[i * 3 + e] - a[(-j * U2 + i) * 3 + e] : j >= V ? 2 * a[((V - 1) * U2 + i) * 3 + e] - a[((2 * V - 2 - j) * U2 + i) * 3 + e] : a[(j * U2 + i) * 3 + e]);
  for (let i = 0; i < U2; i++) for (let j = 0; j < V; j++) for (let e = 0; e < 3; e++) { b[(2 * j * U2 + i) * 3 + e] = h(j, i, e); if (j < V - 1) b[((2 * j + 1) * U2 + i) * 3 + e] = (9 * (h(j, i, e) + h(j + 1, i, e)) - h(j - 1, i, e) - h(j + 2, i, e)) / 16; }
  return b;
}
