// Peinados: mallas CC0 de MakeHuman puestas sobre la cabeza de cada persona de gente.mjs, con sus niveles de detalle, y un atlas de mechones (R: luz del mechón, G: recorte).
// uso: node tools/gente/pelo.mjs <carpeta assets de ara3d-data> <carpeta de trabajo> — después de cabezas.mjs
import fs from 'fs'; import { lee, Moldes, ajusta } from './pack.mjs'; import { GENTE, receta } from './gente.mjs'; import { reduce } from './reduce.mjs'; import { Rayos, ABANICO } from './rayos.mjs'; import { decodePNG } from '../../src/core/png.js'; import { encodePNG } from '../lib/png.mjs';
const [D, OUT] = process.argv.slice(2), B = lee(D + '/base.pack'), M = new Moldes(D + '/targets.pack'), PEI = (process.env.PELOS || '').split(',').filter(Boolean), pei = (g, k) => PEI[k] ?? g.peinado;
const cabez = await decodePNG(fs.readFileSync(`${OUT}/cabezas.png`)), dv = new DataView(cabez.data.buffer, cabez.data.byteOffset), ini = dv.getUint32(4, true), H0 = JSON.parse(new TextDecoder().decode(cabez.data.subarray(8, ini)));
const toma = (C, k) => { const [o, n] = H0[k]; return new C(cabez.data.slice(ini + o, ini + o + n * C.BYTES_PER_ELEMENT).buffer); }, cpos = toma(Int16Array, 'pos'), cidx = toma(Uint16Array, 'idx'), Tcab = ['cara0', 'sien0', 'craneo0'].flatMap((k) => [...cidx.subarray(H0.partes[k][0], H0.partes[k][0] + H0.partes[k][1])]);
const ESTILOS = [...new Set(GENTE.map(pei).filter(Boolean))], T = 512, COL = 2, FIL = Math.ceil(ESTILOS.length / COL), hoja = [], info = {};
const sua = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Arreglos de peinado: melena más corta para que descanse en la espalda y flequillo apartado del ojo. */
const RETOQUE = {
  long01(X) { for (let i = 0; i < X.length; i += 3) if (X[i + 1] < 1.52) X[i + 1] = 1.52 - (1.52 - X[i + 1]) * 0.56; },
  short03(X) { for (let i = 0; i < X.length; i += 3) { const w = sua(1.725, 1.675, X[i + 1]) * sua(0.05, 0.09, X[i + 2]); X[i + 1] += w * 0.014; X[i + 2] += w * 0.010; } },
  bob02(X) { for (let i = 0; i < X.length; i += 3) { const w = sua(1.735, 1.665, X[i + 1]) * sua(0.035, 0.085, X[i + 2]), l = X[i] < 0.018 ? -1 : 1; X[i] += l * w * 0.040 * (l < 0 ? sua(-0.095, -0.02, X[i]) : 0.3); X[i + 2] -= w * 0.022; } },
};
const METAS = { afro01: [2600, 700, 180, 60], short02: [2600, 700, 170, 50], default: [3600, 950, 230, 60] };
for (const [e, est] of ESTILOS.entries()) {
  const px = lee(`${D}/proxies/hair_${est}.pack`), { faceVerts: FV, faceUVs: FU, uvs: UV, faceSizes: FS } = px.A, V = [], clave = new Map(), Tq = []; let b = [9, 9, -9, -9];
  for (const i of FU) { b[0] = Math.min(b[0], UV[i * 2]); b[1] = Math.min(b[1], 1 - UV[i * 2 + 1]); b[2] = Math.max(b[2], UV[i * 2]); b[3] = Math.max(b[3], 1 - UV[i * 2 + 1]); } b = b.map((v) => Math.min(1, Math.max(0, v)));
  const pon = (v, t) => { const c = v + '/' + t; let i = clave.get(c); if (i === undefined) { clave.set(c, (i = V.length)); V.push({ v, u: [(UV[t * 2] - b[0]) / (b[2] - b[0]), (1 - UV[t * 2 + 1] - b[1]) / (b[3] - b[1])] }); } return i; };
  let o = 0; for (const s of FS) { const q = Array.from({ length: s }, (_, j) => pon(FV[o + j], FU[o + j])); for (let j = 1; j + 1 < s; j++) if (FV[o] !== FV[o + j] && FV[o + j] !== FV[o + j + 1] && FV[o] !== FV[o + j + 1]) Tq.push(q[0], q[j], q[j + 1]); o += s; }
  info[est] = { px, V, T: Tq, de: V.map((q) => q.v), e };
  hoja.push([px.meta.material.diffuse.split('/').pop(), e % COL, (e / COL) | 0, ...b]); console.log(est, 'tri', Tq.length / 3, 'vért', V.length, 'recorte', b.map((v) => v.toFixed(2)).join(' '));
}
fs.writeFileSync(`${OUT}/pelo.hoja.json`, JSON.stringify({ T, COL, FIL, hoja })); // la textura la compone pelo.py
fs.writeFileSync(`${OUT}/pelo.uvt`, Buffer.from(Float32Array.from(ESTILOS.flatMap((n) => { const { V, T: Tq, e } = info[n]; return Array.from(Tq).flatMap((s) => [((e % COL) + V[s].u[0]) / COL, (((e / COL) | 0) + V[s].u[1]) / FIL]); })).buffer));
const blo = [], cab = { gente: [], estilos: ESTILOS, filas: FIL }; let largo = 0; const ap = (a) => { const r = [largo, a.length], u = Buffer.from(a.buffer, a.byteOffset, a.byteLength), f = (4 - (u.length % 4)) % 4; blo.push(u, Buffer.alloc(f)); largo += u.length + f; return r; };
GENTE.forEach((g, k) => {
  const est = pei(g, k); if (!est) { cab.gente.push(null); return; } const { px, V, T: Tq, de, e } = info[est], P = B.A.positions.slice(); for (const [n, w] of receta(g)) M.suma(P, n, w); const R = ajusta(px, P), n = R.length / 3, { y0, z0 } = H0.gente[k], X = new Float32Array(n * 3); for (let i = 0; i < n; i++) { X[i * 3] = R[i * 3] * 0.1; X[i * 3 + 1] = R[i * 3 + 1] * 0.1 + y0; X[i * 3 + 2] = R[i * 3 + 2] * 0.1 + z0; } RETOQUE[est]?.(X);
  // Niveles de detalle: se simplifican los de una persona y valen para todas las del mismo peinado.
  const I = (info[est].lod ||= reduce(X, de, Tq, (METAS[est] || METAS.default).filter((m) => m < Tq.length / 3))); while (I.length < 4) I.unshift(Uint32Array.from(Tq));
  const nc = H0.n, PC = new Float32Array((nc + V.length) * 3); for (let i = 0; i < nc * 3; i++) PC[i] = cpos[k * nc * 3 + i] / 1e5 + (i % 3 === 1 ? 1.65 : 0); V.forEach((q, i) => { for (let a = 0; a < 3; a++) PC[(nc + i) * 3 + a] = X[q.v * 3 + a]; }); const ray = new Rayos(PC, Uint32Array.from([...Tcab, ...Array.from(Tq, (v) => v + nc)]));
  // Normales de la superficie, suavizadas y giradas hacia fuera de la cabeza.
  const N = new Float64Array(n * 3); for (let i = 0; i < Tq.length; i += 3) { const [a, b, c] = [0, 1, 2].map((j) => de[Tq[i + j]] * 3), u = [0, 1, 2].map((q) => X[b + q] - X[a + q]), w = [0, 1, 2].map((q) => X[c + q] - X[a + q]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const v of [a, b, c]) for (let q = 0; q < 3; q++) N[v + q] += m[q]; }
  const usa = new Int32Array(V.length).fill(-1), ord = []; for (const L of I) for (const s of L) if (usa[s] < 0) { usa[s] = ord.length; ord.push(s); }
  const pos = new Int16Array(ord.length * 3), nor = new Int8Array(ord.length * 4), uv = new Uint16Array(ord.length * 2); let y1 = 9;
  ord.forEach((s, i) => {
    const v = de[s] * 3, p = [X[v], X[v + 1], X[v + 2]], ra = [p[0] / 0.08, (p[1] - 1.67) / (p[1] > 1.67 ? 0.105 : 0.28), (p[2] - 0.0) / 0.10], l1 = Math.hypot(...ra) || 1; let m = [N[v], N[v + 1], N[v + 2]]; const l = Math.hypot(...m) || 1; m = m.map((q) => q / l); const sg = m[0] * ra[0] + m[1] * ra[1] + m[2] * ra[2] < 0 ? -1 : 1; m = m.map((q, a) => q * sg * 0.6 + (ra[a] / l1) * 0.6); const l2 = Math.hypot(...m) || 1; m = m.map((q) => q / l2); y1 = Math.min(y1, p[1]);
    const ta = Math.abs(m[1]) < 0.9 ? [m[2], 0, -m[0]] : [0, -m[2], m[1]], tl = Math.hypot(...ta), t = ta.map((q) => q / tl), u = [m[1] * t[2] - m[2] * t[1], m[2] * t[0] - m[0] * t[2], m[0] * t[1] - m[1] * t[0]]; let o = 0, c = 0; for (const [a, b, r] of ABANICO) { if (c++ % 3) continue; const dx = t[0] * a + u[0] * b + m[0] * r, dy = t[1] * a + u[1] * b + m[1] * r, dz = t[2] * a + u[2] * b + m[2] * r, h = ray.tira(p[0] + m[0] * 0.003, p[1] + m[1] * 0.003, p[2] + m[2] * 0.003, dx, dy, dz, 0.06); if (h < 0.06) o += 1 - h / 0.06; }
    for (let a = 0; a < 3; a++) { pos[i * 3 + a] = Math.round((p[a] - (a === 1 ? 1.5 : 0)) * 6e4); nor[i * 4 + a] = Math.round(m[a] * 127); } nor[i * 4 + 3] = Math.round(127 * Math.max(0, 1 - (1.1 * o * 3) / ABANICO.length));
    const U2 = V[s].u; uv[i * 2] = Math.round((((e % COL) + 0.004 + 0.992 * U2[0]) / COL) * 65535); uv[i * 2 + 1] = Math.round(((((e / COL) | 0) + 0.004 + 0.992 * U2[1]) / FIL) * 65535);
  });
  cab.gente.push({ e, pos: ap(pos), nor: ap(nor), uv: ap(uv), idx: I.map((L) => ap(Uint16Array.from(L, (s) => usa[s]))) }); console.log(g.id.padEnd(8), est.padEnd(11), 'vért', ord.length, 'tri', I.map((L) => L.length / 3).join('/'), 'llega a', y1.toFixed(2));
});
const Hj = Buffer.from(JSON.stringify(cab)), pre = Buffer.alloc(8 + Hj.length + ((4 - (Hj.length % 4)) % 4), 32); pre.writeUInt32LE(0x4f4c4550, 0); pre.writeUInt32LE(pre.length, 4); Hj.copy(pre, 8); const todo = Buffer.concat([pre, ...blo]), W = 4096, alto = Math.ceil(todo.length / W), im = Buffer.alloc(W * alto); todo.copy(im); const png = encodePNG(W, alto, 1, im, { filter: 'none' }); fs.writeFileSync(`${OUT}/pelo.png`, png); console.log('pelo.png', (png.length / 1024) | 0, 'KB');
