// Pisadas que ya estaban: de cada puerta a la calle, por las aceras, por la plaza y monte arriba detrás del pueblo.
import { Track } from '../core/util.js';
import { M } from '../motor/surcos.js';

/** Camina por una curva dejando botas alternas. hondo = metros que se hunde; k = talla. */
function camina(T, hf, P, r, { hondo = 0, k = 1, ida = 1 } = {}) {
  const t = new Track(P), q = {}, paso = 0.62 + r() * 0.14, ab = 0.085 + r() * 0.04, w0 = r() * 9; let pie = r() < 0.5 ? 1 : -1;
  for (let s = 0.3; s < t.length; s += paso * k * (0.93 + r() * 0.14)) {
    t.at(ida > 0 ? s : t.length - s, q); const dx = q.dx * ida, dz = q.dz * ida, o = pie * ab * k + Math.sin(s * 0.5 + w0) * 0.10, x = q.x + dz * o, z = q.z - dx * o, a = Math.atan2(dx, dz) + pie * (0.08 + r() * 0.10), S = Math.sin(a) * 0.155 * k, C = Math.cos(a) * 0.155 * k;
    if (hf.onLake(x, z)) return; const bl = 1 - Math.min(1, hf.mask(x, z, 1) * 1.15), d = (0.018 + r() * 0.01) * (1 - bl) + bl * (hondo || 0.07 + r() * 0.05); T._vieja(x - S, z - C, x + S, z + C, 0.114 * k, d, 0.006 + bl * 0.016, 0.114 * k, pie, 0, M.BOTA, 0); pie = -pie;
  }
}
const arco = (a, b, c, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; });

export function pasos(hf, puertas, T, r, terrones = []) {
  for (const [x, z, a, b] of terrones) T._vieja(x - a * 0.3, z - a * 0.2, x + a * 0.3, z + a * 0.2, a * 2, 0, b, a * 2, 0, 0, M.MONTON, 0); // migas al pie de los cordones de la quitanieves
  const calles = hf.ejes.map((P) => new Track(P)), q = {}, S = () => r() - 0.5, D = [];
  for (const [x, z, a] of puertas) {
    // De la puerta a la calle más cercana: una senda honda, porque siempre se pasa por el mismo sitio.
    let m = null; for (const c of calles) { c.nearest(x, z, -1, 0, q); if (!m || Math.abs(q.d) < Math.abs(m.d)) m = { c, s: q.s, d: q.d }; }
    if (Math.abs(m.d) > 60) continue; const n = Math.abs(m.d) < 30 ? 5 : 3;
    for (let i = 0; i < n; i++) { const o = {}; m.c.at(Math.max(0, Math.min(m.c.length, m.s + S() * 18)), o); const fin = [o.x + S() * 5, o.z + S() * 5], codo = [x + Math.sin(a) * (3 + Math.abs(m.d) * 0.3) + S() * 1.6, z + Math.cos(a) * (3 + Math.abs(m.d) * 0.3) + S() * 1.6]; camina(T, hf, arco([x + S() * 0.5, z + S() * 0.5], codo, fin), r, { k: r() < 0.2 ? 0.74 : 0.95 + r() * 0.12, ida: r() < 0.5 ? 1 : -1 }); }
    D.push([x + Math.sin(a) * 2, z + Math.cos(a) * 2]);
  }
  // De una casa a otra y alrededor: alguien sacó al perro.
  for (let i = 0; i < 26; i++) { const a = D[(r() * D.length) | 0], b = D[(r() * D.length) | 0]; if (!a || Math.hypot(a[0] - b[0], a[1] - b[1]) > 70 || a === b) continue; camina(T, hf, arco(a, [(a[0] + b[0]) / 2 + S() * 30, (a[1] + b[1]) / 2 + S() * 30], b, 24), r); }
  for (const [x, z, R] of hf.zonas.slice(2)) for (let i = 0; i < 14; i++) { const a = r() * 6.283, b = a + 1.5 + r() * 3, k = R * (0.7 + r() * 0.9); camina(T, hf, arco([x + Math.sin(a) * k, z + Math.cos(a) * k], [x + S() * 8, z + S() * 8], [x + Math.sin(b) * k, z + Math.cos(b) * k]), r, { hondo: 0.06 }); } // esperando el remonte
}
