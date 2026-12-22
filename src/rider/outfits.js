// Vestuario: paletas por zona, estampado y disfraz. El orden de colores sigue ZONE en body.js:
// chaqueta, pantalón, botas, guantes, casco, montura, lente, piel, mochila, braga, detalle, disfraz A, B, C.
import { rgb } from '../gfx/geo.js';

// `braga: 1` la lleva subida hasta la nariz; si no, arrugada dentro del cuello.
const O = (name, cols, x = {}) => ({ name, cols, pattern: 0, quilt: 0, straps: 1, need: 1, ...x });
// Estampados: 0 canesú, 1 franjas retro, 2 camuflaje, 3 manchas, 4 degradado, 5 damero, 6 cebra, 9 liso
export const OUTFITS = {
  valle: O('Rojo valle', [0xa8412f, 0x2b3340, 0x1c1d21, 0x23252a, 0xe9e5da, 0x17181b, 0xe08a1e, 0xc98e68, 0x39424c, 0x2b3340, 0xd9d3c5], { gear: [0xe9e4d8, 0xd9402b] }),
  bosque: O('Guarda del bosque', [0x5a6342, 0x3b342c, 0x2a2521, 0x6f5238, 0xcfc3a4, 0x1a1a1a, 0x58a878, 0xb97f5a, 0x5b4b38, 0xc9b98f, 0xc2a368], { gear: [0x3d6b4b, 0xd8c9a3] }),
  monitora: O('Escuela de esquí', [0xa3202c, 0x1c1e23, 0xd9d7d2, 0x1c1e23, 0xa3202c, 0xe8e6e1, 0x7fb3d8, 0xd9a07c, 0x1c1e23, 0x8e1c28, 0xe4e1da], { need: 2, gear: [0xf5f5f5, 0xc3162b] }),
  plumas: O('Plumas butano', [0xc96a2a, 0x2f3237, 0x1b1b1e, 0x33353a, 0x2f3237, 0x111214, 0x3fc0d6, 0xb27850, 0x22252a, 0x2f3237, 0xc96a2a], { pattern: 9, quilt: 1, straps: 0, need: 3, gear: [0xf07a16, 0x1b1b1e] }),
  retro: O('Verano del 86', [0xe9e4d8, 0x5d4590, 0xe9e4d8, 0xdb4a86, 0x2c9c98, 0xf0c445, 0xff3f8e, 0xd09470, 0x2c9c98, 0xf0c445, 0xdb4a86], { pattern: 1, straps: 0, need: 4, gear: [0xff3f8e, 0x19b6b0] }),
  camuflaje: O('Camuflaje nival', [0xe8ebee, 0xdfe3e7, 0x3a3f46, 0x3a3f46, 0xe8ebee, 0x202327, 0x9aa7b3, 0xc58c66, 0x565d66, 0x8d97a1, 0x8d97a1], { pattern: 2, need: 6, braga: 1, gear: [0xe8ebee, 0x565d66] }),
  aurora: O('Aurora', [0x16243f, 0x101a30, 0x0d1220, 0x35e0a1, 0x101a30, 0x35e0a1, 0x7a4df0, 0x9a6a4a, 0x0d1220, 0x35e0a1, 0x35e0a1], { pattern: 4, need: 8, braga: 1, gear: [0x16243f, 0x35e0a1] }),
  damero: O('Bandera a cuadros', [0xf2f2f2, 0x15161a, 0x15161a, 0xe2212f, 0x15161a, 0xf2f2f2, 0xe2212f, 0xc58c66, 0x15161a, 0xe2212f, 0x15161a], { pattern: 5, straps: 0, need: 10, gear: [0x15161a, 0xf2f2f2] }),
  cebra: O('Cebra suelta', [0xf4f4f1, 0xf4f4f1, 0x17181b, 0xe64a9b, 0x17181b, 0xe64a9b, 0xf6c945, 0xa9724c, 0x17181b, 0xe64a9b, 0x17181b], { pattern: 6, straps: 0, need: 12, gear: [0xe64a9b, 0xf4f4f1] }),
  oro: O('Leyenda del Alud', [0xd8a93a, 0x1a1713, 0x1a1713, 0xd8a93a, 0x1a1713, 0xd8a93a, 0xffd98a, 0xc08760, 0x1a1713, 0x1a1713, 0x1a1713], { pattern: 9, quilt: 1, straps: 0, need: 20, gear: [0xd8a93a, 0x1a1713] }),
  // Disfraces
  jirafa: O('Jirafa Paqui', [0xefc25a, 0xefc25a, 0x5b3416, 0x5b3416, 0xefc25a, 0x3a2412, 0xf39a2e, 0xc58c66, 0x8a5a2a, 0xefc25a, 0x8a4a1c, 0xefc25a, 0x8a4a1c, 0x2a1a0e], { pattern: 3, straps: 0, costume: 'jirafa', stars: 6, gear: [0xefc25a, 0x8a4a1c] }),
  pinguino: O('Pingüino Nicanor', [0x1b2230, 0x1b2230, 0xf39a1e, 0x1b2230, 0x1b2230, 0xf5f6f8, 0x7fc4e8, 0xc58c66, 0x1b2230, 0xf5f6f8, 0x1b2230, 0x1b2230, 0xf5f6f8, 0xf39a1e], { pattern: 9, straps: 0, costume: 'pinguino', stars: 12, gear: [0xf39a1e, 0x1b2230] }),
  platano: O('Don Plátano', [0xf7f2dc, 0xf7f2dc, 0x4a3a1a, 0xf4cf2c, 0xf4cf2c, 0x2a2a2a, 0x46c08a, 0xb97f5a, 0xf4cf2c, 0xf4cf2c, 0xf4cf2c, 0xf4cf2c, 0x4a3a1a, 0x4a3a1a], { pattern: 9, straps: 0, costume: 'platano', stars: 20, gear: [0xf4cf2c, 0x4a3a1a] }),
  dino: O('Dinosaurio Cosme', [0x5bb04a, 0x5bb04a, 0x3c7a36, 0x5bb04a, 0x5bb04a, 0x1f3a1a, 0xffc72e, 0xc58c66, 0x3c7a36, 0x5bb04a, 0xf08a24, 0x5bb04a, 0xf08a24, 0xffffff], { pattern: 9, straps: 0, costume: 'dino', stars: 30, gear: [0x5bb04a, 0xf08a24] }),
  muneco: O('Muñeco de nieve', [0xf3f6fa, 0xf3f6fa, 0x23262c, 0xc3162b, 0xf3f6fa, 0x23262c, 0x23262c, 0xe0ad8a, 0xf3f6fa, 0xc3162b, 0xc3162b, 0xf3f6fa, 0x23262c, 0xf07a16], { pattern: 9, straps: 0, costume: 'muneco', stars: 42, gear: [0xc3162b, 0xf3f6fa] }),
  yeti: O('Yeti de la Umbría', [0xdfe8f2, 0xdfe8f2, 0x6f8296, 0x6f8296, 0xdfe8f2, 0x2a3440, 0x62d0ff, 0x7f93a8, 0xdfe8f2, 0xdfe8f2, 0xdfe8f2, 0xe6eef6, 0x8a97a6, 0x8a97a6], { pattern: 9, straps: 0, costume: 'yeti', stars: 60, gear: [0x8a97a6, 0xdfe8f2] }),
};
for (const id in OUTFITS) { const o = OUTFITS[id]; o.id = id; o.g1 = rgb(o.gear[0]); o.g2 = rgb(o.gear[1]); }

/** Las ocho personas adultas que se pueden llevar; el orden es el de tools/gente/gente.mjs (8 y 9 son niños). */
export const NOMBRES = ['Nil', 'Aina', 'Koffi', 'Hana', 'Bastian', 'Amara', 'Ren', 'Greta'];
export const NINOS = [8, 9];
/** La misma ropa con otra cosa en la cabeza: 0 casco, 1 gorro de lana, 2 nada. Los disfraces no se tocan. */
export const tocado = (o, k) => (!k || o.costume ? o : (o.toca ||= {})[k] || (o.toca[k] = { ...o, helmet: false, add: k === 1 ? ['gorro'] : [], cols: Object.assign([...o.cols], { 11: o.cols[o.cols[4] === 0xf1ede4 ? 0 : 4], 12: o.cols[10], 13: o.cols[10] }) }));

const SKIN = [0xe0ad8a, 0xc98e68, 0xb0764f, 0x8c5a3a, 0x6b432b, 0xd9a07c];
const POOL = [0xd9402b, 0x2f6fb3, 0xf0b429, 0x2f9e6e, 0x8246af, 0xe8e4da, 0xe85d9a, 0x1f9bb0, 0xf07a16, 0x3a3f4a, 0x9fb7c8, 0x7a1f2b];
/** Ropa al azar para rivales y paseantes; `r` es un generador 0..1. */
export function randomOutfit(r, silly = 0.12) {
  if (r() < silly) { const c = Object.values(OUTFITS).filter((o) => o.costume); return c[(r() * c.length) | 0]; }
  const p = () => POOL[(r() * POOL.length) | 0], a = p(), b = p(), c = p(), d = p();
  const o = O('', [a, r() < 0.55 ? [0x22262e, 0x2a3140, 0x3a332c, 0x4a4f57][(r() * 4) | 0] : b, 0x1c1d21, r() < 0.5 ? 0x1d1f24 : c, r() < 0.6 ? b : 0x22252b, r() < 0.5 ? 0x15161a : 0xf0f0f0, [0xe08a1e, 0x3fa8d6, 0x6fd08a, 0xe85d9a, 0xb0b8c0][(r() * 5) | 0], SKIN[(r() * SKIN.length) | 0], c, d, b === a ? 0xf1ede4 : b], { pattern: [0, 0, 9, 9, 1, 2, 4, 5, 6][(r() * 9) | 0], quilt: r() < 0.25 ? 1 : 0, straps: r() < 0.4 ? 1 : 0, gear: [c, d] });
  // Mochila, gorro de lana y ocurrencias sobre el casco
  const k = r(), h = r(), add = (o.add = []); o.pack = r() < 0.45; if (!o.pack) o.straps = 0;
  o.cols[11] = p(); o.cols[12] = p(); o.cols[13] = p(); o.cara = (r() * NOMBRES.length) | 0; o.braga = (h * 7) % 1 < 0.18;
  if (k < 0.24) { o.helmet = false; o.gafas = h < 0.6; add.push('gorro'); } else if (k < 0.30) add.push('cresta'); else if (k < 0.33) { add.push('vikingo'); o.cols[13] = 0xe8dcc0; } else if (k < 0.37) { add.push('astas'); o.cols[13] = 0x7a5230; }
  o.g1 = rgb(o.gear[0]); o.g2 = rgb(o.gear[1]);
  return o;
}
