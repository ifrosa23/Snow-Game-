// La hora y el tiempo que hace, en colores de cartel: por qué se multiplica un color al sol y a la sombra, cielo, niebla y sombra que echan las montañas.
import { Vector3 } from './mates.js';
import { textura, parche, pon } from './gl.js';
import { clamp, lerp, smooth, damp, DEG } from '../core/util.js';
import { N, HALF, SIZE } from '../world/mapa.js';

const h = (x) => [(x >> 16) / 255, ((x >> 8) & 255) / 255, (x & 255) / 255];
// Por altura del sol (grados): al sol, a la sombra, el color vivo del borde entre las dos, lo alto del cielo, su borde, niebla lejos del sol y hacia él. La mañana es rosa y lila; la tarde, naranja y granate.
const T = (e, luz, som, med, cen, hor, bru, brs) => ({ e, luz: h(luz), som: h(som), med: h(med), cen: h(cen), hor: h(hor), bru: h(bru), brs: h(brs) });
const NOCHE = T(-13, 0x7c86cc, 0x33316a, 0x0c0a28, 0x130f33, 0x2f2a63, 0x2a2760, 0x3a3470), DIA = [T(24, 0xfff4e4, 0x8f97d2, 0x2a1410, 0x5aa0e2, 0xe4e4f6, 0xa6b2e4, 0xeedfe8), T(38, 0xfffaf0, 0x98a6dc, 0x22130c, 0x4a9ae4, 0xdfe9f8, 0xa9bce9, 0xe9e8f0)];
const MANANA = [NOCHE, T(-6.5, 0x8a78bd, 0x4a417f, 0x241232, 0x332a72, 0x9b5f9b, 0x5a448c, 0xb06a9a), T(-1.5, 0xe293a8, 0x6a5aa6, 0x3a1430, 0x5a4a9e, 0xf2a0b4, 0x8a68ac, 0xf3a0ae), T(3, 0xffb7a6, 0x7a69b8, 0x46182c, 0x7a6cc0, 0xffbfc4, 0xa078bc, 0xffb8b4), T(11, 0xffdcc8, 0x8580c8, 0x3c1a20, 0x7b8fdc, 0xffd9d2, 0xa695d0, 0xffd6c8), ...DIA];
const TARDE = [NOCHE, T(-6.5, 0x9a6aae, 0x47336f, 0x2a0e2c, 0x33245f, 0xb0547c, 0x5c3674, 0xc0607c), T(-1.5, 0xf08a72, 0x5f4688, 0x4a141c, 0x83468a, 0xff8a62, 0x84467e, 0xff8a64), T(3, 0xffa672, 0x705a9c, 0x501c14, 0xb0608e, 0xffa070, 0x9a5c8c, 0xffa06a), T(11, 0xffd29c, 0x8276b4, 0x461e10, 0x8a8ad0, 0xffcf9e, 0xa884b4, 0xffcc94), ...DIA];
const GRIS = T(0, 0xe6e4f0, 0xa6a8cc, 0x000000, 0x9ea6c8, 0xd2d2e4, 0xb8bcd8, 0xd2d0e2), GRISN = T(0, 0x5c5f96, 0x33325f, 0x000000, 0x1c1b40, 0x363463, 0x2f2d5a, 0x363463), LLAVES = ['luz', 'som', 'med', 'cen', 'hor', 'bru', 'brs'];

export const WEATHERS = {
  despejado: { name: 'Despejado', cloud: 0.25, fog: 0.000125, fogK: 0.00035, fogY: 1080, white: 0, snow: 0, sun: 1, wind: 0.25, sea: 0 },
  mar: { name: 'Mar de nubes', cloud: 0.15, fog: 0.00011, fogK: 0.006, fogY: 1380, white: 0.1, snow: 0, sun: 1, wind: 0.2, sea: 1 },
  nubes: { name: 'Nubes y claros', cloud: 0.58, fog: 0.00016, fogK: 0.00045, fogY: 1080, white: 0.12, snow: 0, sun: 0.9, wind: 0.45, sea: 0 },
  nevada: { name: 'Nevando', cloud: 0.94, fog: 0.00055, fogK: 0.0005, fogY: 1200, white: 0.75, snow: 0.55, sun: 0.35, wind: 0.5, sea: 0 },
  ventisca: { name: 'Ventisca', cloud: 1, fog: 0.0024, fogK: 0.0004, fogY: 1500, white: 1, snow: 1, sun: 0.15, wind: 1, sea: 0 },
};

const G = 1024, GC = SIZE / G, STEP = 0.09, d3 = new Vector3(); // STEP: horas entre un mapa de sombras y el siguiente
const TI = Uint16Array.from({ length: G }, (_, i) => ((i >> 3) << 5) | (i & 7)), TJ = Uint32Array.from({ length: G }, (_, j) => ((j >> 2) << 12) | ((j & 3) << 3)); // las alturas van por teselas de 8 × 4: se barren igual de deprisa por filas que por columnas

/** Dirección de la luna: baja y de lado, para que cada loma tenga su cara clara y su sombra larga. */
export const LUNA = [0.60, 0.47, 0.65];

export class Light {
  constructor(hf) {
    this.hf = hf; this.hour = 9.4; this.rate = 0; // horas de juego por segundo
    this.sun = new Vector3(0, 1, 0); this.elev = 30; this.w = { ...WEATHERS.despejado }; this.target = WEATHERS.despejado; this.weather = 'despejado'; this.under = 0; this.night = 0; this.windX = this.windZ = 0; this.t = 0;
    this.som = new Uint8Array(G * G * 2); this.media = new Uint8Array(G * G); // dos mapas entre los que se funde, un canal para cada uno, y el que se está calculando
    const e = (this.e = new Uint16Array(G * G)), q = hf.q; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const k = (j * N + i) * 2; e[TJ[j] + TI[i]] = (q[k] + q[k + 1] + q[k + N] + q[k + N + 1]) >> 2; }
    this.can = 0; this.fila = G; this.dir = new Vector3(); textura('uSolar', G, G, 'RG8', 'RG', 'UNSIGNED_BYTE', null, { borde: 'MIRRORED_REPEAT' }); this.setHour(this.hour);
  }
  static sunAt(hour, out) {
    const t = (hour - 13) / 5.6, a = Math.abs(t), el = Math.max(a <= 1 ? 37 * Math.cos((Math.PI / 2) * t) : -(a - 1) * 46, -40), az = clamp(t, -1.3, 1.3) * 64 * DEG, c = Math.cos(el * DEG);
    out.set(-Math.sin(az) * c, Math.sin(el * DEG), Math.cos(az) * c); return el;
  }
  /** Dirección de la luz principal: el sol o, de noche cerrada, la luna. */
  static lightDir(hour, out) { const el = Light.sunAt(hour, out); if (el < -5.5) out.fromArray(LUNA).normalize(); else if (el < 1.2) { out.y = Math.sin(1.2 * DEG); out.normalize(); } return el; }

  // ----- Barrido de sombras de montaña
  _begin(hour, d) { return { hour, d: d.clone(), line: 0, prev: new Float32Array(G), cur: new Float32Array(G) }; }
  /** Barre `count` líneas: cuánto sol llega a cada punto (255, todo). */
  _lines(job, count) {
    const { d } = job, { media: out, e } = this, u = this.hf.esc, ax = Math.abs(d.x) >= Math.abs(d.z), T = ax ? TJ : TI, major = ax ? d.x : d.z, minor = ax ? d.z : d.x;
    const off = minor / Math.abs(major), len = GC * Math.sqrt(1 + off * off), hl = Math.hypot(d.x, d.z), drop = ((d.y / hl) * len) / u, oi = Math.floor(off), of = off - oi, k1 = 255 / 11; let { prev, cur } = job; const end = Math.min(G, job.line + count);
    for (let l = job.line; l < end; l++) {
      const m = major > 0 ? G - 1 - l : l, o = ax ? TI[m] : TJ[m];
      for (let q = 0; q < G; q++) {
        const k = o + T[q], y = e[k]; let s = -1e7; if (l > 0) { const a = q + oi, a0 = a < 0 ? 0 : a >= G ? G - 1 : a, a1 = a + 1 < 0 ? 0 : a + 1 >= G ? G - 1 : a + 1; s = prev[a0] * (1 - of) + prev[a1] * of - drop; }
        const v = (7 - (s - y) * u) * k1; out[k] = v < 0 ? 0 : v > 255 ? 255 : v; cur[q] = s > y ? s : y;
      }
      const t = prev; prev = cur; cur = t;
    }
    job.prev = prev; job.cur = cur; job.line = end; return end === G;
  }
  setHour(x) {
    this.hour = this.h0 = this.h1 = ((x % 24) + 24) % 24; this.job = this.next = null; Light.lightDir(this.hour, d3);
    if (!d3.equals(this.dir) || this.fila < G) { this._lines(this._begin(this.hour, d3), G); this.dir.copy(d3); this.fila = G; for (let j = 0, q = 0, H = this.som, M = this.media; j < G; j++) for (let i = 0; i < G; i++, q += 2) H[q] = H[q + 1] = M[TJ[j] + TI[i]]; this._sube(0, G); }
    this._mezcla(); this.apply();
  }
  /** Las sombras de la etapa que viene se calculan y se mandan poco a poco: de golpe, cada pocos segundos daría un tirón. */
  _sombras(dt) {
    const p = (this.rate * dt) / STEP;
    if (this.fila < G) { const n = Math.min(G - this.fila, Math.ceil((G * p) / 0.12)), H = this.som, M = this.media; for (let j = this.fila, q = j * G * 2 + 1 - this.can; j < this.fila + n; j++) for (let i = 0, o = TJ[j]; i < G; i++, q += 2) H[q] = M[o + TI[i]]; this._sube(this.fila, n); this.fila += n; this.h0 = this.hour; } else if (this.job) { if (this._lines(this.job, Math.ceil((G * p) / (this.hour < this.h1 ? 0.7 : 0.2)))) { this.next = this.job; this.job = null; } }
    else if (!this.next) { const h = Math.max(this.h1, this.hour) + STEP; Light.lightDir(h, d3); if (!d3.equals(this.dir)) this.job = this._begin(h, d3); } // la luna no se mueve: de noche vale el que hay
    if (this.next && this.hour >= this.h1) { this.can ^= 1; this.fila = 0; this.h1 = this.next.hour; this.dir.copy(this.next.d); this.next = null; } this._mezcla();
  }
  _mezcla() { this.k = this.fila < G ? 0 : this.h1 > this.h0 ? clamp((this.hour - this.h0) / (this.h1 - this.h0)) : 1; this.mez = this.can ? 1 - this.k : this.k; }
  _sube(j, n) { parche('uSolar', 0, j, G, n, 'RG', 'UNSIGNED_BYTE', this.som.subarray(j * G * 2, (j + n) * G * 2)); }
  setWeather(id, instant = false) { this.weather = id; this.target = WEATHERS[id]; if (instant) { Object.assign(this.w, this.target); this.apply(); } }
  /** Cuánto sol directo llega a un punto (0..1). */
  sunAtPoint(x, z) { const i = clamp(((x + HALF) / GC) | 0, 0, G - 1), j = clamp(((z + HALF) / GC) | 0, 0, G - 1), q = (j * G + i) * 2, H = this.som; return lerp(H[q], H[q + 1], this.mez) / 255; }
  update(dt) {
    const w = this.w, t = this.target; this.t += dt; for (const k in t) if (typeof t[k] === 'number') w[k] = damp(w[k], t[k], 0.35, dt);
    if (this.rate > 0 && dt > 0) { this.hour += this.rate * dt; if (this.hour >= 24) { this.setHour(this.hour); return; } this._sombras(dt); } this.apply();
  }
  /** Colores de ahora al bloque común. */
  apply() {
    const w = this.w, el = (this.elev = Light.lightDir(this.hour, this.sun)), TONOS = this.hour > 13 || this.hour < 1 ? TARDE : MANANA; let i = 0; while (i < TONOS.length - 2 && el > TONOS[i + 1].e) i++;
    const a = TONOS[i], b = TONOS[i + 1], t = clamp((el - a.e) / (b.e - a.e)), un = this.under * w.sea, dia = smooth(-9, 4, el), g = Math.max(clamp((w.cloud - 0.6) / 0.34) * 0.94, un * 0.85), C = {};
    for (const k of LLAVES) C[k] = [0, 1, 2].map((c) => lerp(lerp(a[k][c], b[k][c], t), lerp(GRISN[k][c], GRIS[k][c], dia), g));
    const gate = Math.abs(el + 5.5) < 1.6 ? Math.abs(el + 5.5) / 1.6 : 1; this.night = 1 - smooth(-6.5, 2.5, el); this.luces = Math.max(1 - smooth(-3, 8, el), g * 0.6 * (1 - smooth(6, 20, el))); this.tono = C;
    const s = this.sun; pon('uSol', s.x, s.y, s.z, gate * lerp(1, 0.55, g)); pon('uLuz', ...C.luz, this.luces); pon('uSom', ...C.som, this.mez); pon('uBru', ...C.bru, w.fog); pon('uBrs', ...C.brs, w.fogK); pon('uCen', ...C.cen, this.night); pon('uHor', ...C.hor, w.cloud); pon('uMed', ...C.med, 0);
    pon('uMun', this.hf.min, this.hf.esc, w.fogY, w.sea > 0.02 ? lerp(190, 60, w.sea) : 190);
    const wa = this.hour * 0.35 + 0.8; this.windX = Math.cos(wa) * w.wind * 14; this.windZ = Math.sin(wa) * w.wind * 14; pon('uT', this.t % 3600, this.windX, this.windZ, w.snow);
  }
}
