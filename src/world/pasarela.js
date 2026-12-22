// Pasarela de salto del Muro de la Bruja: tablero en voladizo sobre el vacío, con pórtico, tirantes de acero, puntales clavados en la roca,
// barandillas, manga de viento y grapas para bajar hasta ella desde la arista.
import { THREE } from '../gfx/shared.js';
import { GeoB, rgb, ACABADO as K } from '../gfx/geo.js';
import { label, signMat } from './course.js';
import { lerp, rng } from '../core/util.js';

const WOOD = [rgb(0x87705a), rgb(0x7d6650), rgb(0x8e7861), rgb(0x82705f)], POST = rgb(0x5c4029), STEEL = rgb(0x9aa3ab), CABLE = rgb(0x5d656d), DARK = rgb(0x17191d), YEL = rgb(0xffcc00), RED = rgb(0xd8232a), WHITE = rgb(0xeef0f2), SNOW = [0.60, 0.62, 0.66];

export function pasarela(P, d) {
  const { hf } = P, b = new GeoB(), r = rng(41), { L, w, s } = d, c = Math.hypot(1, s), H = w / 2, DOM = typeof document !== 'undefined';
  /** De la pasarela al mundo: u = avance, v = hacia la izquierda de quien camina, h = altura sobre el tablero. */
  const pt = (u, v, h = 0) => [d.x + d.sa * u + d.ca * v, d.y - s * u + h, d.z + d.ca * u - d.sa * v], ground = (u, v) => { const q = pt(u, v); q[1] = hf.at(q[0], q[2]); return q; }, up = (p, h) => [p[0], p[1] + h, p[2]];

  // Tablero: tablas de través, cada una con su tono y su holgura; las últimas, pintadas de aviso
  b.push(d.x, d.y, d.z, d.a, Math.atan(s)); const T = 0.236, n = Math.floor((L * c) / T);
  for (let i = -3; i < n; i++) { const z = (i + 0.5) * T, k = n - 1 - i, f = lerp(0.80, 1.14, r()), col = k < 6 ? (k % 2 ? DARK : YEL) : WOOD[(r() * 4) | 0].map((q) => q * f); b.mat(k < 6 ? 0 : K.TABLA); b.box(w + (r() - 0.5) * 0.09, 0.055, T - 0.016 - r() * 0.008, (r() - 0.5) * 0.03, -0.03 + (r() - 0.5) * 0.008, z, col, { sn: k < 6 ? 0.05 : 0.16, ry: (r() - 0.5) * 0.008 }); }
  // Vigas de acero, traviesas y remate de la punta
  b.mat(0); for (const e of [-1, 1]) { const x = e * (H - 0.34); b.box(0.16, 0.03, L * c, x, -0.075, (L * c) / 2, STEEL); b.box(0.045, 0.30, L * c, x, -0.22, (L * c) / 2, STEEL); b.box(0.16, 0.03, L * c, x, -0.37, (L * c) / 2, STEEL); }
  for (let z = 1; z < L * c; z += 2.05) b.box(w - 0.3, 0.12, 0.08, 0, -0.16, z, STEEL); b.box(w + 0.06, 0.16, 0.05, 0, -0.07, L * c + 0.02, DARK); for (const e of [-1, 1]) { b.box(0.12, 0.09, 0.12, e * (H - 0.09), 0.045, L * c - 0.1, DARK); b.ball(0.045, e * (H - 0.09), 0.11, L * c - 0.1, [1, 0.06, 0.03], { em: 3 }); }
  b.pop();

  // Puntales a la roca, con placa de anclaje, y cruces entre los dos lados
  const V = H - 0.34; for (const [u1, u0] of [[17, 11.2], [9.2, 6.2]]) {
    const A = [], B = []; for (const e of [-1, 1]) { const top = pt(u1, V * e, -0.38), foot = ground(u0, V * e * 1.25); foot[1] -= 0.12; A.push(top); B.push(foot); b.bar(foot, top, 0.085, STEEL, 8); b.ball(0.13, ...top, DARK, { seg: 8 }); const m = hf.normal(foot[0], foot[2], 1.2, {}); b.bar([foot[0] - m.x * 0.25, foot[1] - m.y * 0.25, foot[2] - m.z * 0.25], [foot[0] + m.x * 0.16, foot[1] + m.y * 0.16, foot[2] + m.z * 0.16], 0.30, DARK, 8); }
    const at = (i, t) => A[i].map((q, k) => lerp(B[i][k], q, t)); for (const [t0, t1] of [[0.12, 0.42], [0.42, 0.72], [0.72, 0.97]]) { b.bar(at(0, t0), at(1, t1), 0.022, STEEL, 5, { cap: false }); b.bar(at(1, t0), at(0, t1), 0.022, STEEL, 5, { cap: false }); b.bar(at(0, t1), at(1, t1), 0.036, STEEL, 6, { cap: false }); }
  }

  // Pórtico de troncos con el rótulo, y tirantes hasta la punta y hasta la pared de atrás
  const PU = 1.7, PH = 4.1, PV = H + 0.24; b.mat(K.PIE); for (const e of [-1, 1]) { const f = ground(PU, PV * e), t = pt(PU, PV * e, PH); b.cyl(0.15, 0.125, t[1] - f[1] + 0.8, 10, f[0], f[1] - 0.8, f[2], POST, { sn: 0.2 }); P._block(f[0], f[2], d.a, 0.34, 0.34, f[1] - 1, t[1]); }
  b.mat(K.TABLA); { const y = PH - 0.28; b.push(...pt(PU, 0, y), d.a); b.box(w + 1.3, 0.22, 0.2, 0, 0, 0, POST, { sn: 1 }); b.pop(); } b.mat(0);
  for (const e of [-1, 1]) {
    const t = pt(PU, PV * e, PH - 0.06); b.ball(0.19, t[0], t[1] + 0.1, t[2], SNOW, { sy: 0.55, seg: 10 }); b.cyl(0.17, 0.17, 0.12, 10, t[0], t[1] - 0.34, t[2], DARK);
    for (const u of [9, 14.5, L - 0.5]) { const q = pt(u, H * e, 0.02); b.bar(t, q, 0.009, CABLE, 5, { cap: false }); const k = up(q, 0); b.bar(k, [lerp(q[0], t[0], 0.045), lerp(q[1], t[1], 0.045), lerp(q[2], t[2], 0.045)], 0.034, STEEL, 6); }
    const a = ground(-4.6, PV * e * 1.6); b.bar(t, a, 0.009, CABLE, 5, { cap: false }); b.cyl(0.09, 0.07, 0.35, 8, a[0], a[1] - 0.12, a[2], STEEL);
  }
  if (DOM) { const g = new THREE.PlaneGeometry(2.9, 0.52), t = signMat(label('EL MURO DE LA BRUJA', { w: 1024, h: 184, bg: '#0d1420', fg: '#ffffff', k: 0.66 })), t2 = signMat(label('330 m DE AIRE', { w: 1024, h: 184, bg: '#ffcc00', fg: '#0d1420', k: 0.70 })); for (const [q, e] of [[t, 1], [t2, -1]]) { const m = P._add(g, q, e > 0), p = pt(PU, 0, PH - 0.80); m.position.set(p[0] - d.sa * 0.03 * e, p[1], p[2] - d.ca * 0.03 * e); m.rotation.y = d.a + (e > 0 ? Math.PI : 0); } }
  b.push(...pt(PU, 0, PH - 0.80), d.a); b.box(2.98, 0.60, 0.04, 0, 0, 0, DARK, { sn: 1 }); for (const e of [-1, 1]) b.box(0.03, 0.3, 0.03, e * 1.2, 0.4, 0, STEEL); b.box(0.5, 0.09, 0.16, 0, 0.66, -0.16, DARK); b.box(0.42, 0.02, 0.11, 0, 0.61, -0.16, [1, 0.86, 0.62], { em: 2.4 }); b.pop();

  // Barandillas: montantes a plomo, pasamanos y dos cables; se acaban antes de la línea de salto
  const U0 = 2.5, U1 = L - 4.3, N = 6; for (const e of [-1, 1]) {
    for (let i = 0; i <= N; i++) { const u = lerp(U0, U1, i / N), q = pt(u, (H - 0.02) * e, -0.1); b.cyl(0.026, 0.026, 1.16, 7, ...q, STEEL); b.cyl(0.034, 0.034, 0.14, 7, q[0], q[1] + 1.05, q[2], YEL, { sn: 0.6 }); b.box(0.12, 0.02, 0.12, q[0], q[1] + 0.105, q[2], DARK, { ry: d.a }); }
    b.bar(pt(U0, (H - 0.02) * e, 1.0), pt(U1, (H - 0.02) * e, 1.0), 0.024, STEEL, 7); for (const h of [0.36, 0.68]) b.bar(pt(U0, (H - 0.02) * e, h), pt(U1, (H - 0.02) * e, h), 0.007, DARK, 4, { cap: false });
    for (let k = 0; k < 3; k++) { const u = lerp(U0, U1, (k + 0.5) / 3), q = pt(u, H * e); P._block(q[0], q[2], d.a, 0.1, (U1 - U0) / 3, q[1] - 0.8, q[1] + 1.3); }
    // Banderines del pórtico al final de la barandilla
    const A = pt(PU, PV * e, PH - 0.5), Z = pt(U1, (H - 0.02) * e, 1.02), M = 15; let o = A; for (let k = 1; k <= M; k++) {
      const t = k / M, p = [lerp(A[0], Z[0], t), lerp(A[1], Z[1], t) - Math.sin(t * Math.PI) * 0.55, lerp(A[2], Z[2], t)]; b.bar(o, p, 0.006, DARK, 3, { cap: false });
      if (k < M) { const C = [YEL, RED, WHITE, rgb(0x1f6fd6)][k & 3], g = 0.17, x = [d.sa * g, d.ca * g], lo = [p[0] + 0.05 * e * d.ca, p[1] - 0.36, p[2] - 0.05 * e * d.sa]; b.tri([p[0] - x[0], p[1], p[2] - x[1]], lo, [p[0] + x[0], p[1], p[2] + x[1]], C); b.tri([p[0] + x[0], p[1], p[2] + x[1]], lo, [p[0] - x[0], p[1], p[2] - x[1]], C); } o = p; }
  }

  // Manga de viento, siempre tirante hacia la izquierda
  { const f = pt(U1 + 0.05, H + 0.1, -0.35), h = 3.9; b.cyl(0.035, 0.026, h, 8, ...f, STEEL); const D = [d.ca * 0.93 + d.sa * 0.3, -0.16, -d.sa * 0.93 + d.ca * 0.3], o = [f[0], f[1] + h - 0.12, f[2]], q = (t) => [o[0] + D[0] * t, o[1] + D[1] * t - t * t * 0.05, o[2] + D[2] * t]; const RR = [0.21, 0.195, 0.175, 0.155, 0.135, 0.115];
    for (let k = 0; k < 5; k++) { const A = q(0.12 + k * 0.36), B = q(0.12 + (k + 1) * 0.36), v = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]), l = v.length(), y = Math.atan2(v.x, v.z), p = Math.acos(v.y / l); b.push(...A, y, p); b.cyl(RR[k], RR[k + 1], l + 0.004, 14, 0, 0, 0, k & 1 ? WHITE : RED, { cap: k === 4 }); b.cyl(RR[k] - 0.012, RR[k + 1] - 0.012, l, 14, 0, 0, 0, DARK, { cap: k === 4 }); b.pop(); }
    b.ball(0.05, o[0], o[1] + 0.14, o[2], YEL, { seg: 8 }); }

  // Grapas de acero y cable de vida por la pared de arriba: así se llega hasta aquí
  { let pr = null; for (let i = 0; i < 26; i++) { const u = -0.9 - i * 0.34, p = ground(u, 0.15 + Math.sin(i * 0.5) * 0.25), m = hf.normal(p[0], p[2], 0.8, {}), o = [m.x * 0.16, m.y * 0.16, m.z * 0.16], a = [p[0] - d.ca * 0.2, p[1], p[2] + d.sa * 0.2], z = [p[0] + d.ca * 0.2, p[1], p[2] - d.sa * 0.2]; b.bar([a[0] - o[0], a[1] - o[1], a[2] - o[2]], [a[0] + o[0], a[1] + o[1], a[2] + o[2]], 0.014, STEEL, 5); b.bar([z[0] - o[0], z[1] - o[1], z[2] - o[2]], [z[0] + o[0], z[1] + o[1], z[2] + o[2]], 0.014, STEEL, 5); b.bar([a[0] + o[0], a[1] + o[1], a[2] + o[2]], [z[0] + o[0], z[1] + o[1], z[2] + o[2]], 0.016, STEEL, 5);
      if (i % 5 === 0) { const g = ground(u, 0.85), k = [g[0] + m.x * 0.14, g[1] + m.y * 0.14, g[2] + m.z * 0.14]; b.bar(g, k, 0.02, STEEL, 5); if (pr) b.bar(pr, k, 0.008, DARK, 4, { cap: false }); pr = k; } } }

  // Nieve que se queda en los rincones
  b.mat(K.NIEVE); for (const e of [-1, 1]) { // cordón irregular al pie de las barandillas, con calvas
    const f = (u, k) => Math.sin(u * 1.9 * k + e * 2) * 0.5 + Math.sin(u * 4.3 * k + e) * 0.3 + Math.sin(u * 9.7 * k + e * 5) * 0.2, z1 = U1 + 0.8;
    b.grid(150, 7, (a, q) => { const u = a * z1, m = Math.min(1, a * 9, (1 - a) * 12), wd = 0.13 + 0.20 * (0.55 + 0.45 * f(u, 1)), y = (0.035 + 0.075 * f(u + 7, 1.3)) * m, t = Math.sin(Math.PI * q); return pt(u, (H - 0.015 - wd * (1 - Math.cos(Math.PI * q)) * 0.5) * e, y * Math.pow(t, 0.7) - 0.012); }, SNOW);
  }
 for (const [u, v, k] of [[-0.5, 0.7, 1], [-0.4, -0.6, 1.2], [-0.7, 0, 1.3]]) { const q = pt(u, v, -0.05); b.ball(0.62 * k, q[0], q[1], q[2], SNOW, { sy: 0.4, seg: 18 }); } b.mat(0);

  P.lamps.push([d.x + d.sa * PU, d.z + d.ca * PU, 0.7, 9]); P._fija(b.build(), P.solid);
}
