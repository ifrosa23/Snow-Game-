// Señales de montaña: cartel de cada lugar, portillo de fuera de pista con aviso de aludes y arco del snowpark.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { GeoB, rgb, ACABADO as K } from '../gfx/geo.js';
import { castShadow } from '../gfx/shadows.js';
import { label, signMat } from './course.js';
import { pisapistas } from './pueblo.js';
import { lerp, clamp } from '../core/util.js';
import { VIENTO_GLSL } from './viento.js';

const YEL = rgb(0xffcc00), WOOD = rgb(0x6d4527), STEEL = rgb(0xa7b0b8), DARK = rgb(0x17191d), SNOW = [0.60, 0.62, 0.66], BLUE = rgb(0x1f6fd6);
const DIF = { verde: '#1f9d4d', azul: '#1c6fd0', roja: '#d8232a', negra: '#0b0d11' };
// Qué se encuentra delante de cada salida: pista (color) o monte sin pisar (riesgo de aludes de 1 a 5).
const QUE = { alta: 'roja', media: 'azul', loma: 'verde', umbria: 'negra', cima: 4, aguja: 4, queb: 3, hermanas: 3, reina: 2, collado: 3, circo: 3, lobo: 3, bruja: 5, garganta: 3, roya: 3, urogallo: 2, norte: 5 };
const ROW = 96, W = 1024, H = 2048;

/** Lienzo único con todos los carteles: una sola textura y una sola malla. */
function atlas(list) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), F = (px, w = 'italic 800') => `${w} ${px}px "Barlow Condensed", sans-serif`;
  list.forEach((s, i) => {
    const y = i * ROW, off = typeof s.que === 'number', m = y + ROW / 2; g.fillStyle = '#0d1420'; g.fillRect(0, y, W, ROW); g.strokeStyle = '#f2f4f5'; g.lineWidth = 5; g.strokeRect(7, y + 7, W + 40, ROW - 14);
    g.fillStyle = '#ffcc00'; for (const o of [62, 96]) { g.beginPath(); g.moveTo(o + 26, y + 24); g.lineTo(o + 6, m); g.lineTo(o + 26, y + ROW - 24); g.lineTo(o + 12, y + ROW - 24); g.lineTo(o - 8, m); g.lineTo(o + 12, y + 24); g.fill(); } // flechas hacia el camino
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#ffffff'; let px = 66; const t = s.name.toUpperCase(); do g.font = F(px); while (g.measureText(t).width > 640 && --px > 30); g.fillText(t, 146, m + 3);
    g.fillStyle = off ? '#ffcc00' : DIF[s.que]; g.beginPath(); if (off) { g.moveTo(W - 96, y + 14); g.lineTo(W - 62, m); g.lineTo(W - 96, y + ROW - 14); g.lineTo(W - 130, m); } else g.arc(W - 96, m, 30, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = '#ffffff'; if (!off) g.stroke();
    if (off) { g.fillStyle = '#0d1420'; g.textAlign = 'center'; g.font = F(40); g.fillText('!', W - 97, m + 2); }
  });
  // Rombos de aviso, uno por nivel de riesgo, y chapas con la altitud
  for (let n = 1; n <= 5; n++) {
    const x = (n - 1) * 200, y = 1760, m = x + 100; g.fillStyle = '#ffcc00'; g.fillRect(x, y, 200, 200); g.strokeStyle = '#0d1420'; g.lineWidth = 7; g.strokeRect(x + 9, y + 9, 182, 182); g.save(); g.translate(m, y + 100); g.rotate(-Math.PI / 4);
    g.fillStyle = '#0d1420'; g.beginPath(); g.moveTo(-66, 6); g.lineTo(-20, -50); g.lineTo(66, 6); g.fill(); g.fillStyle = '#ffcc00'; for (const [a, b, r] of [[-14, -22, 7], [2, -6, 9], [-34, -4, 6], [22, -2, 6]]) { g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); }
    g.fillStyle = '#0d1420'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = F(25, '700'); g.fillText('ALUDES', 0, 26); g.font = F(29, '800'); g.fillText(`${n} DE 5`, 0, 54); g.restore();
  }
  list.forEach((s, i) => { const x = (i % 6) * 170, y = 1968 + ((i / 6) | 0) * 26; g.fillStyle = '#f2f4f5'; g.fillRect(x, y, 170, 26); g.fillStyle = '#0d1420'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = F(23, '700'); g.fillText(`${Math.round(s.y).toString().replace(/\B(?=(\d{3})+$)/, '.')} m`, x + 85, y + 14); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

/** Tela de banderola que ondea con el viento; el dibujo se lee por las dos caras y el sol la atraviesa un poco. aF = lejos del mástil (0..1) y compás; con el compás negativo es un gallardete colgado, que la racha levanta. */
const flagMat = (tex) => mat({
  side: THREE.DoubleSide, uniforms: { uTex: { value: tex } },
  vs: VIENTO_GLSL + 'in vec2 aF; out vec2 vUv; out vec3 vW, vN; void main(){ vec3 p = position; float so = min(18.0, soplo(p.xz) * length(uWind)), w = 0.35 + so * 0.09, q = uTime * 5.2 + aF.y * 6.0 - aF.x * 7.0; p += normal * (sin(q) * 0.12 * w + sin(uTime * 12.7 + aF.y * 9.0 - aF.x * 12.0) * 0.05 * smoothstep(4.0, 13.0, so)) * aF.x; if (aF.y < 0.0) { p.xz += uWind / max(length(uWind), 0.01) * so * 0.015 * aF.x; p.y += so * so * 0.0008 * aF.x; } vUv = uv; vW = p; vN = normalize(normal + cross(normal, vec3(0.0, 1.0, 0.0)) * cos(q) * 0.5 * aF.x * w); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
  fs: LIT + 'uniform sampler2D uTex; in vec2 vUv; in vec3 vW, vN; void main(){ vec3 n = normalize(vN); vec2 u = vUv; if (!gl_FrontFacing) { n = -n; float k = floor(u.x * 5.0); u.x = (2.0 * k + 1.0) / 5.0 - u.x; } vec3 a = pow(texture(uTex, u).rgb, vec3(2.2)) * 0.92; vec3 c = lit(a, n, vW, 3.0, 1.0, 0.85, 0.04, 0.35) + a * uSunCol * 0.22 * max(0.0, -dot(n, uSunDir)) * mountainSun(vW.xz, 3.0) + a * uNight * 0.12; outColor = finish(applyFog(c, vW), 1.0); }',
});
const TELAS = [['VALDENIEVE', '#ffcc00', '#0d1420'], ['QUESOS ROYA', '#d8232a', '#ffffff'], ['SNOWPARK', '#0d1420', '#ffcc00'], ['ESQUÍS LOBATO', '#f2f4f5', '#c3162b'], ['RADIO 97.3', '#1c6fd0', '#ffffff']];
function telas() {
  const c = document.createElement('canvas'); c.width = 960; c.height = 960; const g = c.getContext('2d');
  TELAS.forEach(([t, bg, fg], i) => { const x = i * 192; g.fillStyle = bg; g.fillRect(x, 0, 192, 960); g.save(); g.beginPath(); g.rect(x, 0, 192, 960); g.clip(); g.fillStyle = fg; g.beginPath(); g.moveTo(x, 960); g.lineTo(x, 850); g.lineTo(x + 52, 800); g.lineTo(x + 78, 826); g.lineTo(x + 122, 772); g.lineTo(x + 192, 846); g.lineTo(x + 192, 960); g.fill();
    g.translate(x + 100, 470); g.rotate(-Math.PI / 2); let px = 150; do g.font = `italic 800 ${px}px "Barlow Condensed", sans-serif`; while (g.measureText(t).width > 560 && --px > 40); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 6); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

/** libre(x, z): si ahí no estorba a nadie que tome la salida de una prueba. */
export function carteles(P, spots, libre = () => true) {
  const { hf } = P, b = new GeoB(), DOM = typeof document !== 'undefined', at = (x, z) => hf.at(x, z), list = [];
  const T = { p: [], n: [], u: [], i: [] }; // caras con dibujo
  const face = (o, ry, pts, uv) => { const k = T.p.length / 3, S = Math.sin(ry), C = Math.cos(ry); pts.forEach(([x, y], j) => { T.p.push(o[0] + x * C, o[1] + y, o[2] - x * S); T.n.push(S, 0, C); T.u.push(uv[j][0], 1 - uv[j][1]); }); for (let j = 1; j + 1 < pts.length; j++) T.i.push(k, k + j, k + j + 1); };
  const F = { p: [], n: [], u: [], f: [], i: [] }, FW = 0.8, FC = 0.95, FN = 7, FM = 9; // telas: borde de arriba en arco, como el mástil
  const cloth = (o, dir, k, h) => { // o = pie del arco junto al mástil; dir = hacia dónde vuela
    const b0 = F.p.length / 3; for (let i = 0; i <= FN; i++) for (let j = 0; j <= FM; j++) { const u = i / FN, w = j / FM, top = o[1] + FC * Math.sqrt(1 - (1 - u) * (1 - u)), y = lerp(top, o[1] - h + u * 0.3, w); F.p.push(o[0] + dir[0] * FW * u, y, o[2] + dir[1] * FW * u); F.n.push(dir[1], 0, -dir[0]); F.u.push((k + 0.01 + u * 0.98) / 5, clamp((y - o[1] + h) / (h + FC))); F.f.push(u, o[0] * 0.7 + w * 0.16); }
    for (let i = 0; i < FN; i++) for (let j = 0; j < FM; j++) { const a = b0 + i * (FM + 1) + j, c = a + FM + 1; F.i.push(a, a + 1, c, c, a + 1, c + 1); }
  };

  const vara = (x, y, z, fal, ex = 0, ez = 0) => (P.varas ||= { L: [], at: [] }).L.push({ x, y, z, ra: 1.0, fal, ex, ez }); // lo que se dobla al rozarlo (varas.js)
  for (const id in QUE) { const s = spots[id]; if (s) list.push({ id, name: s.name, que: QUE[id], x: s.x, z: s.z, yaw: s.yaw, y: at(s.x, s.z) }); }
  list.forEach((s, i) => {
    const f = [Math.sin(s.yaw), Math.cos(s.yaw)], r = [-f[1], f[0]], put = (a, l) => [s.x + f[0] * a + r[0] * l, s.z + f[1] * a + r[1] * l], off = typeof s.que === 'number'; if (s.id === 'bruja') return;
    // Poste con cartel en flecha, chapa de altitud y rombo de aviso
    let l = 4.6, av = 8.5, mejor = 1e9; const y0 = at(...put(8.5, 0)); // el sitio libre más a mano y más a la altura de la salida
    for (const u of [8.5, 5, 12, 1.5, 16]) for (const k of [4.6, 6, 7.5, 9, 10.5, 12]) { const o = put(u, k), c = k + Math.abs(u - 8.5) * 0.7 + Math.abs(at(...o) - y0) * 3 + (libre(...o) ? 0 : 100); if (c < mejor) { mejor = c; l = k; av = u; } }
    const [x, z] = put(av, l), y = at(x, z), ry = s.yaw + Math.PI + 0.32 + (l - 4.6) * 0.03, c = Math.cos(ry), q = Math.sin(ry), fw = 0.085;
    b.mat(K.TABLA); for (const e of [-0.62, 0.62]) b.cyl(0.07, 0.06, 3.3, 8, x + e * c, y - 0.6, z - e * q, WOOD, { sn: 0.2 }), P.trees.add(x + e * c, y, z - e * q, 0.07, 2.7); b.mat(0); for (const e of [-0.62, 0.62]) b.ball(0.11, x + e * c, y + 2.73, z - e * q, SNOW, { sy: 0.6, seg: 8 });
    const pl = [[-1.12, 0], [-0.94, -0.205], [1.06, -0.205], [1.06, 0.205], [-0.94, 0.205]].map(([a, d]) => [a * 1.28, d * 1.28]), v0 = (i * ROW + 3) / H, v1 = ((i + 1) * ROW - 3) / H, uv = pl.map(([a, d]) => [(a / 1.28 + 1.12) / 2.18 * 0.985, lerp(v1, v0, (d / 1.28 + 0.205) / 0.41)]);
    face([x + q * fw, y + 2.32, z + c * fw], ry, pl, uv); b.push(x + q * (fw - 0.03), y + 2.32, z + c * (fw - 0.03), ry); b.box(2.54, 0.51, 0.03, 0.08, 0, -0.005, DARK, { sn: 0 }); b.box(2.56, 0.07, 0.13, 0.08, 0.285, 0, SNOW); b.pop();
    const gx = (i % 6) * 170, gy = 1968 + ((i / 6) | 0) * 26; face([x + q * fw, y + 1.94, z + c * fw], ry, [[-0.46, -0.075], [0.46, -0.075], [0.46, 0.075], [-0.46, 0.075]], [[gx / W, (gy + 26) / H], [(gx + 170) / W, (gy + 26) / H], [(gx + 170) / W, gy / H], [gx / W, gy / H]]); b.push(x + q * (fw - 0.02), y + 1.94, z + c * (fw - 0.02), ry).box(0.95, 0.17, 0.02, 0, 0, 0, DARK).pop();
    if (!off) return;
    const n = s.que - 1, h = 0.40, D = [[0, -h], [h, 0], [0, h], [-h, 0]], u0 = n * 200, w0 = 1760; face([x + q * fw, y + 1.36, z + c * fw], ry, D, [[u0 / W, (w0 + 200) / H], [(u0 + 200) / W, (w0 + 200) / H], [(u0 + 200) / W, w0 / H], [u0 / W, w0 / H]]); b.push(x + q * (fw - 0.02), y + 1.36, z + c * (fw - 0.02), ry, 0, Math.PI / 4).box(0.58, 0.58, 0.02, 0, 0, 0, DARK).pop();
    // Portillo: cuerda con gallardetes a los dos lados del paso
    for (const sd of [1, -1]) {
      let prev = null; for (const l of [6.6, 10.4, 14.2]) {
        const [px, pz] = put(9.5 + (l - 6.6) * 0.12, l * sd), py = at(px, pz); if (hf.mask(px, pz, 0) > 0.8) { prev = null; continue; } b.cyl(0.04, 0.032, 1.75, 6, px, py - 0.35, pz, YEL); b.cyl(0.042, 0.04, 0.22, 6, px, py + 0.95, pz, DARK); vara(px, py, pz, 3.6, (r[0] * sd + f[0] * 0.12) / 1.0072, (r[1] * sd + f[1] * 0.12) / 1.0072);
        const top = [px, py + 1.28, pz]; if (prev) { let o = prev; const N = 9; for (let k = 1; k <= N; k++) { const t = k / N, p = [lerp(prev[0], top[0], t), lerp(prev[1], top[1], t) - Math.sin(t * Math.PI) * 0.16, lerp(prev[2], top[2], t)]; b.bar(o, p, 0.011, DARK, 4, { cap: false }); if (k < N) { const e = 0.13, dx = r[0], dz = r[1], col = k & 1 ? YEL : DARK, A = [p[0] - dx * e, p[1], p[2] - dz * e], B = [p[0] + dx * e, p[1], p[2] + dz * e], G = [p[0], p[1] - 0.32, p[2]], n0 = F.p.length / 3; for (const [q, u] of [[A, 0], [G, 1], [B, 0]]) { F.p.push(...q); F.n.push(f[0], 0, f[1]); F.u.push(col === YEL ? 0.1 : 0.5, 0.95); F.f.push(u, -0.1 - (i * 1.7 + k * 0.37) % 6); } F.i.push(n0, n0 + 1, n0 + 2); } o = p; } } prev = top;
      }
    }
  });

  // Arco del snowpark: dos torres de celosía, viga con rótulo, altavoces, colchonetas y banderolas
  const pk = hf.world.park, L = Math.hypot(pk.to[0] - pk.from[0], pk.to[1] - pk.from[1]), d = [(pk.to[0] - pk.from[0]) / L, (pk.to[1] - pk.from[1]) / L], rr = [-d[1], d[0]], pt = (s, l) => [pk.from[0] + d[0] * s + rr[0] * l, pk.from[1] + d[1] * s + rr[1] * l], a = Math.atan2(d[0], d[1]);
  const truss = (p, e, w, n) => { // celosía de cuatro tubos entre dos puntos
    const v = new THREE.Vector3(e[0] - p[0], e[1] - p[1], e[2] - p[2]), up = Math.abs(v.y) > v.length() * 0.7 ? new THREE.Vector3(d[0], 0, d[1]) : new THREE.Vector3(0, 1, 0), x = new THREE.Vector3().crossVectors(up, v).normalize().multiplyScalar(w / 2), y = new THREE.Vector3().crossVectors(v, x).normalize().multiplyScalar(w / 2), C = [[1, 1], [1, -1], [-1, -1], [-1, 1]], g = (t, k) => [0, 1, 2].map((i) => [p[0] + v.x * t, p[1] + v.y * t, p[2] + v.z * t][i] + x.getComponent(i) * C[k][0] + y.getComponent(i) * C[k][1]);
    for (let k = 0; k < 4; k++) { b.bar(g(0, k), g(1, k), 0.045, STEEL, 6); for (let i = 0; i < n; i++) b.bar(g(i / n, i & 1 ? k : (k + 1) % 4), g((i + 1) / n, i & 1 ? (k + 1) % 4 : k), 0.02, STEEL, 4, { cap: false }); }
  };
  { const [lx, lz] = pt(20, -11.5), [qx, qz] = pt(20, 11.5), y0 = Math.max(at(lx, lz), at(qx, qz)) + 7.2;
    for (const [x, z] of [[lx, lz], [qx, qz]]) { const y = at(x, z); truss([x, y - 0.5, z], [x, y0 + 0.4, z], 0.6, 11); b.push(x, y, z, a); b.box(1.7, 0.5, 1.7, 0, 0.05, 0, DARK, { sn: 1 }); b.hull(1.35, 1.8, 1.35, 0, 1.1, 0, BLUE, { e: 0.3, sn: 0.2, rows: 8, seg: 16 }); b.pop(); P._block(x, z, a, 1.4, 1.4, y - 1, y + 7); }
    truss([lx, y0, lz], [qx, y0, qz], 0.7, 26); for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9, x = lerp(lx, qx, t), z = lerp(lz, qz, t); b.push(x, y0 - 0.5, z, a); b.box(0.34, 0.26, 0.34, 0, 0, 0, DARK); b.box(0.26, 0.03, 0.26, 0, -0.14, 0, [1, 0.9, 0.7], { em: 2.2 }); b.pop(); }
    P.lamps.push([(lx + qx) / 2, (lz + qz) / 2, 0.85, 20]); for (let i = 0; i < 26; i++) { const t = (i + 0.5) / 26; b.ball(0.24, lerp(lx, qx, t), y0 + 0.42, lerp(lz, qz, t), SNOW, { sx: 1.9, sy: 0.55, sz: 1.5, seg: 8 }); }
    if (DOM) { const t = signMat(label('SNOWPARK COTA 2000', { w: 1024, h: 112, bg: '#0d1420', fg: '#ffffff', stripe: '#ffcc00' })); for (const s of [1, -1]) { const m = P._add(new THREE.PlaneGeometry(17.5, 1.9), t, s > 0); m.position.set((lx + qx) / 2 - d[0] * 0.42 * s, y0, (lz + qz) / 2 - d[1] * 0.42 * s); m.rotation.y = a + (s > 0 ? Math.PI : 0); } }
    for (const sd of [1, -1]) { const [x, z] = pt(20.5, sd * 14), y = at(x, z); b.push(x, y, z, a + Math.PI + sd * 0.35); for (const [yy, h] of [[0.7, 1.5], [2.1, 1.3]]) { b.box(1.25, h, 0.95, 0, yy, 0, DARK, { sn: yy > 1 ? 1 : 0 }); for (const [cy, cr] of [[-0.2, 0.42], [0.42, 0.17]]) { b.cyl(cr, cr * 0.94, 0.03, 18, 0, yy + cy * h * 0.72, 0.47, rgb(0x3a3f46), { rx: Math.PI / 2 }); b.cyl(cr * 0.4, cr * 0.2, 0.05, 12, 0, yy + cy * h * 0.72, 0.48, STEEL, { rx: Math.PI / 2 }); } } b.pop(); P._block(x, z, a, 1.4, 1.2, y - 1, y + 2.8); } }
  { let k = 0; for (const [s, l] of [[-1, 8.5], [10, 10], [32, 19], [46, 19], [60, 19]]) for (const sd of [1, -1]) { const [x, z] = pt(s, sd * l), y = at(x, z), h = 3.1, y1 = y + h + 0.75, D = [rr[0] * sd, rr[1] * sd]; b.tube([[x, y - 0.4, z], [x, y1 - 1.2, z], ...Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * Math.PI / 2; return [x + D[0] * FW * (1 - Math.cos(t)), y1 + FC * Math.sin(t), z + D[1] * FW * (1 - Math.cos(t))]; })], 0.026, 5, DARK); b.cyl(0.26, 0.22, 0.1, 10, x, y - 0.02, z, DARK, { sn: 0.4 }); cloth([x + D[0] * 0.02, y1, z + D[1] * 0.02], D, k++ % 5, h); vara(x, y, z, 0); } }
  { const [x, z] = pt(8, -17.5), y = at(x, z), w = a + 0.5, n = hf.normal(x, z, 3, {}), S = Math.sin(w), C = Math.cos(w); b.push(x, y - 0.1, z, w, -Math.atan2(-(n.x * S + n.z * C), n.y), -Math.atan2(n.x * C - n.z * S, n.y)); pisapistas(b, b); b.pop(); P._block(x, z, w, 4.6, 8, y - 1, y + 3.2); }

  { const g = b.build(); P._fija(g, P.solid, { lado: 480 }); P.varas?.at.push(g.attributes.position); }
  if (DOM && list.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(T.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T.u, 2)); g.setIndex(T.i); P._add(g, signMat(atlas(list)), false); }
  if (DOM) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(F.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(F.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(F.u, 2)); g.setAttribute('aF', new THREE.Float32BufferAttribute(F.f, 2)); g.setIndex(F.i); P.varas?.at.push(g.attributes.position); const m = new THREE.Mesh(g, flagMat(telas())); castShadow(m); P.group.add(m); }
}
