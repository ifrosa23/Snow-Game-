// Chaqueta y pantalón simulados fuera de línea (tools/gen-ropa.mjs): cuatro niveles de malla y un atlas de normales y oclusión en dos posturas, suelta y flexionada. Aquí se leen, se visten sobre el cuerpo y se mide cuánto dobla cada articulación.
import { THREE } from '../gfx/shared.js';
import { clamp } from '../core/util.js';
import { decodePNG } from '../core/png.js';
import { J, oclusionAjena } from './body.js';

export const ROPA = { ok: false, niv: [], flex: null, atlas: null };

/** Lee `ropa.png` (los bytes de las mallas, en grises) y `ropa.jpg` (atlas). Si falta algo, los personajes salen con la ropa esculpida de siempre. */
export async function cargaRopa(base = '') {
  if (ROPA.ok) return ROPA;
  try {
    const lee = async (f) => { const r = await fetch(base + 'assets/gente/' + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r; };
    const img = async () => { const b = await (await lee('ropa.jpg')).blob(); if (typeof createImageBitmap === 'function') try { return await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch { /* sin opciones: por el camino de siempre */ } const i = new Image(), u = URL.createObjectURL(b); i.src = u; await i.decode(); URL.revokeObjectURL(u); return i; };
    const [bin, im] = await Promise.all([lee('ropa.png').then((r) => r.arrayBuffer()).then(decodePNG).then((p) => p.data.buffer), img()]), n = new DataView(bin).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))), o = 4 + n;
    ROPA.niv = H.niveles.map((m) => ({ n: m.n, pos: new Int16Array(bin, o + m.pos, m.n * 3), del: new Int16Array(bin, o + m.del, m.n * 3), tela: new Int16Array(bin, o + m.tela, m.n * 3), nor: new Int8Array(bin, o + m.nor, m.n * 3), uv: new Int16Array(bin, o + m.uv, m.n * 2), hue: new Uint8Array(bin, o + m.hue, m.n * 4), pes: new Uint8Array(bin, o + m.pes, m.n * 4), fle: new Uint8Array(bin, o + m.fle, m.n * 4), zon: new Uint8Array(bin, o + m.zon, m.n * 4), ind: new Uint16Array(bin, o + m.ind, m.i) }));
    // Las dos posturas van una sobre otra en la misma imagen: un solo muestreador
    const t = (ROPA.atlas = new THREE.Texture(im)); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true;
    ROPA.pos = H.posiciones; ROPA.del = H.delta; ROPA.flex = H.flex; ROPA.ok = true;
  } catch (e) { console.warn('Sin ropa simulada:', e.message); }
  return ROPA;
}

/** Añade chaqueta y pantalón a la geometría del resto del cuerpo. Atributos: aD paso a la postura flexionada, aB punto de la tela en reposo (estampados), aT atlas, pieza y 1 si no es ropa simulada, aF reparto entre articulaciones. */
export function viste(g, nivel) {
  if (!ROPA.ok) return g;
  const m = ROPA.niv[nivel], A = g.attributes, n0 = A.position.count, n = n0 + m.n, f = (k, w) => { const a = new Float32Array(n * w); if (A[k]) a.set(A[k].array); return a; };
  const P = f('position', 3), N = f('normal', 3), W = f('aW', 4), Z = f('aZ', 3), D = new Float32Array(n * 3), B = f('position', 3), T = f('aT', 4), F = new Uint8Array(n * 4), K = new Uint8Array(n * 4), I = new Uint32Array(g.index.count + m.ind.length); K.set(A.aK.array);
  for (let i = 0; i < m.n; i++) { const o = n0 + i; for (let e = 0; e < 3; e++) { P[o * 3 + e] = m.pos[i * 3 + e] * ROPA.pos; D[o * 3 + e] = m.del[i * 3 + e] * ROPA.del; B[o * 3 + e] = m.tela[i * 3 + e] * ROPA.pos; N[o * 3 + e] = m.nor[i * 3 + e] / 127; } for (let e = 0; e < 4; e++) { K[o * 4 + e] = m.hue[i * 4 + e]; W[o * 4 + e] = m.pes[i * 4 + e] / 255; F[o * 4 + e] = m.fle[i * 4 + e]; } T[o * 4] = m.uv[i * 2] / 32767; T[o * 4 + 1] = m.uv[i * 2 + 1] / 32767; T[o * 4 + 2] = m.zon[i * 4 + 1]; Z[o * 3] = m.zon[i * 4]; }
  oclusionAjena(B, N, n0, Z);
  I.set(g.index.array); for (let i = 0; i < m.ind.length; i++) I[g.index.count + i] = m.ind[i] + n0;
  const o = new THREE.BufferGeometry(), pon = (k, a, w, q) => o.setAttribute(k, new THREE.BufferAttribute(a, w, q)); pon('position', P, 3); pon('normal', N, 3); pon('aK', K, 4); pon('aW', W, 4); pon('aZ', Z, 3); pon('aD', D, 3); pon('aB', B, 3); pon('aT', T, 4); pon('aF', F, 4, true); o.setIndex(new THREE.BufferAttribute(n > 65535 ? I : Uint16Array.from(I), 1)); return o;
}

const dir = (a) => { const v = J[a + 1].map((x, i) => x - J[a][i]), l = Math.hypot(...v); return v.map((x) => x / l); }, E = [], a = [0, 0, 0], b = [0, 0, 0];
for (const k of [4, 5, 7, 8, 10, 11, 13, 14]) E[k] = dir(k);
/** Eje del hueso h en el mundo, sin su escala. */
const eje = (B, o, h, r) => { const v = E[h], q = o + h * 12; let l = 0; for (let i = 0; i < 3; i++) { r[i] = B[q + i * 4] * v[0] + B[q + i * 4 + 1] * v[1] + B[q + i * 4 + 2] * v[2]; l += r[i] * r[i]; } l = Math.sqrt(l) || 1; for (let i = 0; i < 3; i++) r[i] /= l; };
/** Cuánto va de una postura a otra un hueso que cuelga de `p`: proyección sobre el camino entre sus dos direcciones. */
const gira = (B, o, p, r, [u, v]) => { const q = o + p * 12, c = Math.hypot(B[q], B[q + 4], B[q + 8]) || 1; let s = 0, t = 0; for (let i = 0; i < 3; i++) { const e = (B[q + i] * r[0] + B[q + 4 + i] * r[1] + B[q + 8 + i] * r[2]) / c, d = v[i] - u[i]; s += (e - u[i]) * d; t += d * d; } return clamp(s / t, 0, 1.1); };
/** Escribe en `s` los ocho dobleces del personaje cuyos huesos empiezan en `o`: codo, hombro, rodilla y cadera, izquierda y derecha. */
export function dobleces(B, o, s) {
  if (!ROPA.ok) return;
  for (let d = 0; d < 2; d++) { const f = ROPA.flex[d], h = d ? 7 : 4, k = d ? 13 : 10, q = s + d * 4, pl = (c, [u, v]) => clamp((u - c) / (u - v), 0, 1.15);
    eje(B, o, h, a); eje(B, o, h + 1, b); B[q] = pl(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], f.codo); B[q + 1] = gira(B, o, 2, a, f.hombro);
    eje(B, o, k, a); eje(B, o, k + 1, b); B[q + 2] = pl(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], f.rodilla); B[q + 3] = gira(B, o, 0, a, f.cadera); }
}
