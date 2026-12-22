// Reducción de mallas quitando vértices (nunca los mueve): así todos los niveles y todas las personas comparten la misma lista de vértices.
// Cada esquina de triángulo es un vértice partido `s` (posición + textura); `de[s]` dice qué posición usa.
class Monton { // cola de prioridad mínima
  constructor() { this.k = []; this.v = []; }
  mete(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  saca() { const K = this.k, V = this.v, r = V[0], k = K.pop(), v = V.pop(), n = K.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; } return r; }
  get length() { return this.k.length; }
}
/** P: posiciones; de: vértice partido → posición; T: triángulos de vértices partidos; metas: números de triángulos (de mayor a menor); peso(v): cuánto importa cada punto; fijo(v): no se toca. */
export function reduce(P, de, T, metas, { peso = () => 1, fijo = () => false } = {}) {
  const n = P.length / 3, Q = Array.from({ length: n }, () => new Float64Array(10)), tri = [], de3 = Array.from({ length: n }, () => new Set()), vivo = [], sol = [];
  const nor = (a, b, c) => { const ax = P[b * 3] - P[a * 3], ay = P[b * 3 + 1] - P[a * 3 + 1], az = P[b * 3 + 2] - P[a * 3 + 2], bx = P[c * 3] - P[a * 3], by = P[c * 3 + 1] - P[a * 3 + 1], bz = P[c * 3 + 2] - P[a * 3 + 2]; return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]; };
  const plano = (q, x, y, z, d, w) => { q[0] += w * x * x; q[1] += w * x * y; q[2] += w * x * z; q[3] += w * x * d; q[4] += w * y * y; q[5] += w * y * z; q[6] += w * y * d; q[7] += w * z * z; q[8] += w * z * d; q[9] += w * d * d; };
  for (let i = 0; i < T.length; i += 3) { const t = [T[i], T[i + 1], T[i + 2]], k = tri.length; tri.push(t); vivo.push(true); for (const s of t) de3[de[s]].add(k); }
  let N = tri.length; const arista = new Map(), ka = (a, b) => (a < b ? a * n + b : b * n + a);
  for (const t of tri) { const [a, b, c] = t.map((s) => de[s]), m = nor(a, b, c), l = Math.hypot(...m) || 1e-12, x = m[0] / l, y = m[1] / l, z = m[2] / l, d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]); for (const v of [a, b, c]) plano(Q[v], x, y, z, d, l * 0.5 * peso(v)); for (let e = 0; e < 3; e++) { const k = ka(de[t[e]], de[t[(e + 1) % 3]]); (arista.get(k) || arista.set(k, []).get(k)).push([t, e, x, y, z, l]); } }
  // Bordes y costuras de textura: un plano perpendicular que los sujeta.
  for (const L of arista.values()) { const [t, e, x, y, z] = L[0], a = de[t[e]], b = de[t[(e + 1) % 3]], borde = L.length < 2, cost = !borde && !(L[1][0].includes(t[e]) && L[1][0].includes(t[(e + 1) % 3])); if (!borde && !cost) continue; const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2], l2 = ex * ex + ey * ey + ez * ez || 1e-12, px = ey * z - ez * y, py = ez * x - ex * z, pz = ex * y - ey * x, l = Math.hypot(px, py, pz) || 1e-12; for (const v of [a, b]) plano(Q[v], px / l, py / l, pz / l, -(px * P[a * 3] + py * P[a * 3 + 1] + pz * P[a * 3 + 2]) / l, l2 * (borde ? 6 : 2) * peso(v)); if (borde) sol[a] = sol[b] = true; }
  const err = (q, v) => { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; return q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9]; };
  const ver = new Uint32Array(n), H = new Monton(), vec = (a) => { const s = new Set(); for (const k of de3[a]) for (const c of tri[k]) if (de[c] !== a) s.add(de[c]); return s; };
  const mira = (a) => { if (fijo(a) || !de3[a].size) return; let mb = -1, mc = 1e30; for (const b of vec(a)) { const q = Q[a].map((v, i) => v + Q[b][i]), dx = P[a * 3] - P[b * 3], dy = P[a * 3 + 1] - P[b * 3 + 1], dz = P[a * 3 + 2] - P[b * 3 + 2], c = Math.max(0, err(q, b)) + 3e-10 * (dx * dx + dy * dy + dz * dz) * peso(a); if (c < mc && vale(a, b)) { mc = c; mb = b; } } if (mb >= 0) H.mete(mc, [a, mb, ver[a]]); };
  /** ¿Se puede llevar a hasta b sin romper costuras, bordes ni dar la vuelta a ninguna cara? Devuelve qué vértice partido sustituye a cada uno. */
  const vale = (a, b) => {
    const mapa = new Map(); let com = 0; for (const k of de3[a]) { const t = tri[k], j = t.findIndex((s) => de[s] === b); if (j >= 0) { com++; const i = t.findIndex((s) => de[s] === a); mapa.set(t[i], t[j]); } }
    if (!com || com > 2) return null; if (sol[a] && !(sol[b] && com === 1)) return null;
    const va = vec(a), vb = vec(b); let c = 0; for (const v of va) if (vb.has(v)) c++; if (c > com) return null;
    for (const k of de3[a]) { const t = tri[k]; if (t.some((s) => de[s] === b)) continue; const i = t.findIndex((s) => de[s] === a), s = mapa.get(t[i]); if (s === undefined) return null; const p = de[t[(i + 1) % 3]], q = de[t[(i + 2) % 3]], n0 = nor(a, p, q), n1 = nor(b, p, q), l0 = Math.hypot(...n0), l1 = Math.hypot(...n1); if (l1 < 1e-12 || (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]) < 0.35 * l0 * l1) return null; }
    return mapa;
  };
  for (let v = 0; v < n; v++) mira(v);
  const R = []; metas = [...metas];
  const guarda = () => R.push(Uint32Array.from(tri.filter((_, k) => vivo[k]).flat()));
  while (metas.length && N <= metas[0]) { guarda(); metas.shift(); }
  while (metas.length && H.length) {
    const [a, b, w] = H.saca(); if (w !== ver[a] || !de3[a].size) continue; const mapa = vale(a, b); if (!mapa) { ver[a]++; mira(a); continue; }
    const ved = vec(a); for (const k of [...de3[a]]) { const t = tri[k]; if (t.some((s) => de[s] === b)) { vivo[k] = false; N--; for (const s of t) de3[de[s]].delete(k); } else { const i = t.findIndex((s) => de[s] === a); t[i] = mapa.get(t[i]); de3[b].add(k); } }
    de3[a].clear(); for (let i = 0; i < 10; i++) Q[b][i] += Q[a][i]; ver[a]++; for (const v of ved) { ver[v]++; mira(v); }
    while (metas.length && N <= metas[0]) { guarda(); metas.shift(); }
  }
  while (metas.length) { guarda(); metas.shift(); }
  return R;
}
