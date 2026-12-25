// Redes rojas y vallas de madera a los lados de las pistas: donde hay caída, en el lado de abajo. Salen por tramos que serpentean con la pista.
import { Forma, veta } from '../motor/forma.js';
import { NIEVE } from './casas.js';
import { rng, Track } from '../core/util.js';

const PASO = 3, RED = [0xe8483a, 0xd93a34], PALO = 0x4a3a44, MAD = [veta(0x6d4a42), veta(0x7d5648)];
/** La red entre dos postes: cinco cuerdas que cuelgan y las que las cruzan. */
function red(f, a, b, y0, y1, r) {
  const H = 1.25, n = 7, tira = (p, q, w, c) => f.lamina([[p[0], p[1] - w, p[2]], [q[0], q[1] - w, q[2]], [q[0], q[1] + w, q[2]], [p[0], p[1] + w, p[2]]], c), en = (t, h) => [a[0] + (b[0] - a[0]) * t, y0 + (y1 - y0) * t + 0.10 + h * H - 0.10 * Math.sin(Math.PI * t) * (0.4 + h), a[1] + (b[1] - a[1]) * t];
  for (let i = 0; i < 6; i++) { const h = i / 5; tira(en(0, h), en(0.5, h), i === 5 ? 0.035 : 0.016, RED[0]); tira(en(0.5, h), en(1, h), i === 5 ? 0.035 : 0.016, RED[0]); }
  const dx = (b[0] - a[0]) / PASO * 0.016, dz = (b[1] - a[1]) / PASO * 0.016; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = en(t, 0), q = en(t, 1); f.lamina([[p[0] - dx, p[1], p[2] - dz], [p[0] + dx, p[1], p[2] + dz], [q[0] + dx, q[1], q[2] + dz], [q[0] - dx, q[1], q[2] - dz]], RED[1]); }
  f.barra([a[0], y0 - 0.4, a[1]], [a[0] + (r() - 0.5) * 0.12, y0 + 1.62, a[1] + (r() - 0.5) * 0.12], 0.035, PALO, 4);
}
/** Valla de dos travesaños, con nieve encima. */
function valla(f, a, b, y0, y1, r) {
  const t = 0.09; f.barra([a[0], y0 - 0.5, a[1]], [a[0] + (r() - 0.5) * 0.16, y0 + 1.18, a[1] + (r() - 0.5) * 0.16], t, MAD[0], 5, { r1: t * 0.85 }).bola(0.13, a[0], y0 + 1.2, a[1], NIEVE, 5, 3, { sy: 0.7 });
  for (const h of [0.45, 0.92]) { const j = (r() - 0.5) * 0.14; f.barra([a[0], y0 + h + j, a[1]], [b[0], y1 + h - j, b[1]], 0.06, MAD[1], 4); if (h > 0.6) f.barra([a[0], y0 + h + j + 0.07, a[1]], [b[0], y1 + h - j + 0.07, b[1]], 0.055, NIEVE, 4); }
}
export function vallas(P) {
  const { hf } = P, o = {}, q = {}, T = hf.world.pistes.map((p) => new Track(p.pts)), rutas = new Set(); for (const l of Object.values(hf.world.routes)) for (const [a, b] of l) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) rutas.add((Math.floor(a / 8) + i) * 4096 + Math.floor(b / 8) + j);
  hf.world.pistes.forEach((p, ip) => {
    const t = T[ip], r = rng(41 + ip * 13); let s = 60 + r() * 60; while (s < t.length - 80) {
      const largo = 45 + r() * 75; t.at(s + largo / 2, o); const w = p.w / 2 + 4.5, h = (sd) => hf.at(o.x + o.dz * sd * (w + 14), o.z - o.dx * sd * (w + 14)) - hf.at(o.x, o.z), sd = h(1) < h(-1) ? 1 : -1, cae = h(sd), tipo = cae < -4.5 || r() < 0.25 ? red : valla; if (cae > -1.5) { s += largo * 0.7; continue; }
      const L = []; for (let u = s; u < Math.min(s + largo, t.length - 40); u += PASO) { t.at(u, o); const e = w + 1.2 * Math.sin(u * 0.045 + ip), x = o.x + o.dz * sd * e, z = o.z - o.dx * sd * e; let mal = rutas.has(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) || hf.featureAt(x, z) || P.ocupado(x, z) || P.trees.hit(x, hf.at(x, z) + 0.6, z, 1.0) || Math.hypot(x + 112, z - 2104) < 95; for (let k = 0; k < T.length && !mal; k++) if (k !== ip) { T[k].nearest(x, z, -1, 0, q); if (Math.abs(q.d) < hf.world.pistes[k].w / 2 + 6) mal = true; } L.push(mal ? null : [x, z]); }
      let f = new Forma(), n = 0; const da = () => { if (n > 3) P.obra.mete(f, { lejos: tipo === red ? 190 : 260 }); f = new Forma(); n = 0; }; for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1]; if (a && b) { tipo(f, a, b, hf.at(...a), hf.at(...b), r); P._block((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), 0.12, PASO, Math.min(hf.at(...a), hf.at(...b)) - 1, Math.max(hf.at(...a), hf.at(...b)) + 1.3); if (++n > 14) da(); } else da(); } da(); s += largo + 25 + r() * 120;
    }
  });
}
