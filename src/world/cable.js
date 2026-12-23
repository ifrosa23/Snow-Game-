// Trazado de un remonte. Como en los de verdad, los postes se plantan en los cambios de pendiente y con la altura justa para que las sillas salven el terreno,
// y sobre las vaguadas quedan vanos largos. Se elige la combinación más barata: pocos postes, bajos, y fuera de las pistas.
import { lerp } from '../core/util.js';

const PASO = 4, SITIO = 3; // metros entre medidas del suelo; un poste puede ir cada SITIO medidas

/** suelo(s), eje(s): cota más alta bajo las sillas y cota donde se planta un poste, a s metros de la salida. y0, y1: cable en las estaciones. libre: altura libre bajo el cable;
 *  vano: separación habitual; comba: lo que cuelga el cable por metro de vano; altos: alturas de poste; caro(s): sobreprecio de plantar uno ahí.
 *  Devuelve los postes, [{ s, alto }], y la curva del cable. */
export function trazaCable(suelo, eje, L, y0, y1, { libre, vano, comba, altos, caro }) {
  const n = Math.ceil(L / PASO), ds = L / n, r = new Float64Array(n + 1), P = [{ i: 0, y: [y0], c: [0], de: [null] }];
  for (let i = 0; i <= n; i++) { const s = i * ds, e = Math.min(s, L - s); r[i] = e < 14 ? -1e9 : suelo(s) + lerp(4.6, libre, Math.min(1, (e - 14) / 28)); }
  for (let i = SITIO; i < n - 2; i += SITIO) if (Math.min(i, n - i) * ds > 16) { const y = eje(i * ds); P.push({ i, y: altos.map((h) => y + h), c: [], de: [], k: caro(i * ds) }); }
  P.push({ i: n, y: [y1], c: [], de: [], k: -1 });
  for (let b = 1; b < P.length; b++) {
    const B = P[b]; B.y.forEach((yb, v) => { B.c[v] = 1e18; const alt = B.k < 0 ? 0 : 1 + B.k + 0.9 * (altos[v] / altos[0] - 1);
      for (let a = b - 1; a >= 0; a--) {
        const A = P[a], m = B.i - A.i, l = m * ds; if (l > vano * 2.4 && a < b - 1) break; const c0 = alt + 0.8 * (l / vano) ** 2;
        A.y.forEach((ya, u) => {
          let c = A.c[u] + c0; if (c >= B.c[v]) return; // el cable cuelga en parábola: lo que se meta en el gálibo se paga caro
          for (let i = 1; i < m; i++) { const t = i / m, f = r[A.i + i] - (ya + (yb - ya) * t - l * comba * 4 * t * (1 - t)); if (f > 0) { c += 4 * f + 6 * f * f; if (c >= B.c[v]) return; } }
          B.c[v] = c; B.de[v] = [a, u];
        });
      }
    });
  }
  const pts = [], postes = []; for (let b = P.length - 1, v = 0; ;) { const Q = P[b]; pts.unshift([Q.i * ds, Q.y[v]]); if (b > 0 && b < P.length - 1) postes.unshift({ s: Q.i * ds, alto: altos[v] }); const d = Q.de[v]; if (!d) break; [b, v] = d; }
  const cable = (s) => { let i = 0; while (i < pts.length - 2 && s > pts[i + 1][0]) i++; const [s0, ya] = pts[i], [s1, yb] = pts[i + 1], t = Math.min(1, Math.max(0, (s - s0) / (s1 - s0))); return lerp(ya, yb, t) - (s1 - s0) * comba * 4 * t * (1 - t); };
  return { pts, postes, cable };
}
