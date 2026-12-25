// Hora del día, paleta del cielo, tiempo atmosférico y sombras que proyectan las montañas.
import { U, THREE } from '../gfx/shared.js';
import { clamp, lerp, smooth, damp, DEG } from '../core/util.js';
import { N, HALF, SIZE } from './height.js';

// Paleta por elevación solar (grados): sol, cénit, horizonte, resplandor, rebote de la nieve, exposición.
const KEYS = [
  { e: -14, sun: [0.100, 0.118, 0.138], zen: [0.0036, 0.0076, 0.0222], hor: [0.0110, 0.0205, 0.0445], glow: [0.004, 0.006, 0.011], bnc: [0.0055, 0.0084, 0.0150], ex: 2.1 },
  { e: -7, sun: [0.05, 0.08, 0.15], zen: [0.013, 0.036, 0.115], hor: [0.072, 0.108, 0.215], glow: [0.42, 0.17, 0.09], bnc: [0.024, 0.036, 0.070], ex: 1.7 },
  { e: -2, sun: [0.12, 0.05, 0.03], zen: [0.050, 0.125, 0.33], hor: [0.60, 0.43, 0.47], glow: [1.45, 0.50, 0.20], bnc: [0.13, 0.15, 0.21], ex: 1.0 },
  { e: 2.5, sun: [2.3, 0.90, 0.34], zen: [0.078, 0.20, 0.48], hor: [0.85, 0.68, 0.62], glow: [2.1, 0.88, 0.34], bnc: [0.27, 0.27, 0.33], ex: 0.60 },
  { e: 9, sun: [3.0, 1.98, 1.22], zen: [0.09, 0.25, 0.60], hor: [0.792, 0.845, 0.977], glow: [1.5, 0.95, 0.52], bnc: [0.38, 0.38, 0.43], ex: 0.45 },
  { e: 20, sun: [3.35, 2.92, 2.42], zen: [0.07, 0.24, 0.66], hor: [0.66, 0.871, 1.135], glow: [1.1, 0.92, 0.66], bnc: [0.42, 0.45, 0.52], ex: 0.395 },
  { e: 40, sun: [3.4, 3.16, 2.84], zen: [0.055, 0.22, 0.68], hor: [0.581, 0.871, 1.214], glow: [0.9, 0.85, 0.72], bnc: [0.44, 0.49, 0.57], ex: 0.375 },
];

export const WEATHERS = {
  despejado: { name: 'Despejado', cloud: 0.22, fog: 0.00002, fogK: 0.0016, fogY: 1050, haze: 0.000028, white: 0, snow: 0, sun: 1, wind: 0.25, sea: 0 },
  mar: { name: 'Mar de nubes', cloud: 0.15, fog: 0.0042, fogK: 0.0135, fogY: 1400, haze: 0.00003, white: 0.1, snow: 0, sun: 1, wind: 0.2, sea: 1 },
  nubes: { name: 'Nubes y claros', cloud: 0.54, fog: 0.00005, fogK: 0.0013, fogY: 1050, haze: 0.00004, white: 0.12, snow: 0, sun: 0.82, wind: 0.45, sea: 0 },
  nevada: { name: 'Nevando', cloud: 0.94, fog: 0.00034, fogK: 0.0005, fogY: 1200, haze: 0.00016, white: 0.75, snow: 0.55, sun: 0.26, wind: 0.5, sea: 0 },
  ventisca: { name: 'Ventisca', cloud: 1, fog: 0.0014, fogK: 0.0003, fogY: 1500, haze: 0.0009, white: 1, snow: 1, sun: 0.12, wind: 1, sea: 0 },
};

const G = 1024, GC = SIZE / G, STEP = 0.09, d3 = new THREE.Vector3(); // STEP: horas entre un mapa de sombras y el siguiente
const TI = Uint16Array.from({ length: G }, (_, i) => ((i >> 3) << 5) | (i & 7)), TJ = Uint32Array.from({ length: G }, (_, j) => ((j >> 2) << 12) | ((j & 3) << 3)); // alturas y sombras van por teselas de 8 × 4: se barren igual de deprisa por filas que por columnas

/** Dirección de la luna: baja y de lado, para que cada loma tenga su cara clara y su sombra larga. */
export const LUNA = [0.60, 0.47, 0.65];

export class Light {
  constructor(hf, renderer) {
    this.hf = hf; this.R = renderer;
    this.hour = 9.4;
    this.rate = 0; // horas de juego por segundo
    this.sun = new THREE.Vector3(0, 1, 0);
    this.elev = 30;
    this.w = { ...WEATHERS.despejado };
    this.target = WEATHERS.despejado;
    this.weather = 'despejado';
    this.under = 0; // bajo el mar de nubes
    this.eye = 1; this.eyeT = 1; // exposición adaptada a lo que se ve
    this.half = new Uint16Array(G * G * 2); this.media = new Uint16Array(G * G); // dos mapas entre los que se funde, un canal para cada uno, y el que se está calculando
    const e = (this.e = new Uint16Array(G * G)), h = hf.q; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const k = (j * N + i) * 2; e[TJ[j] + TI[i]] = (h[k] + h[k + 1] + h[k + N] + h[k + N + 1]) >> 2; }
    const t = (this.tex = new THREE.DataTexture(this.half, G, G, THREE.RGFormat, THREE.HalfFloatType));
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    U.uShadT.value = t;
    this.can = 0; this.fila = G; this.dir = new THREE.Vector3(); // canal del mapa que se va; filas ya cambiadas en el que viene; y hacia dónde estaba el sol en este
    Light.lightDir(this.hour, this.dir); this.setHour(this.hour); // sin barrer aún las sombras: la primera imagen tiene su hora
  }

  static sunAt(hour, out) {
    const t = (hour - 13) / 5.6, a = Math.abs(t);
    let el = a <= 1 ? 37 * Math.cos((Math.PI / 2) * t) : -(a - 1) * 46;
    el = Math.max(el, -40);
    const az = clamp(t, -1.3, 1.3) * 64 * DEG, c = Math.cos(el * DEG);
    out.set(-Math.sin(az) * c, Math.sin(el * DEG), Math.cos(az) * c);
    return el;
  }
  /** Dirección de la luz principal: el sol o, de noche cerrada, la luna. */
  static lightDir(hour, out) {
    const el = Light.sunAt(hour, out);
    if (el < -5.5) out.fromArray(LUNA).normalize();
    else if (el < 1.2) { out.y = Math.sin(1.2 * DEG); out.normalize(); }
    return el;
  }

  // ----- Barrido de sombras de montaña
  _begin(hour, d) { return { hour, d: d.clone(), line: 0, prev: new Float32Array(G), cur: new Float32Array(G) }; }
  /** Barre `count` líneas y deja en `media`, en media precisión, los metros de sombra que hay sobre cada punto. */
  _lines(job, count) {
    const { d } = job, { media: out, e } = this, u = this.hf.esc, F = THREE.DataUtils.toHalfFloat, ax = Math.abs(d.x) >= Math.abs(d.z), T = ax ? TJ : TI;
    const major = ax ? d.x : d.z, minor = ax ? d.z : d.x;
    const off = minor / Math.abs(major), len = GC * Math.sqrt(1 + off * off), hl = Math.hypot(d.x, d.z), drop = ((d.y / hl) * len) / u;
    const oi = Math.floor(off), of = off - oi;
    let { prev, cur } = job;
    const end = Math.min(G, job.line + count);
    for (let l = job.line; l < end; l++) {
      const m = major > 0 ? G - 1 - l : l, o = ax ? TI[m] : TJ[m];
      for (let q = 0; q < G; q++) {
        const k = o + T[q], h = e[k];
        let s = -1e7;
        if (l > 0) {
          const a = q + oi, a0 = a < 0 ? 0 : a >= G ? G - 1 : a, a1 = a + 1 < 0 ? 0 : a + 1 >= G ? G - 1 : a + 1;
          s = prev[a0] * (1 - of) + prev[a1] * of - drop;
        }
        const v = (s - h) * u; out[k] = F(v < -60 ? -60 : v > 900 ? 900 : v);
        cur[q] = s > h ? s : h;
      }
      const t = prev; prev = cur; cur = t;
    }
    job.prev = prev; job.cur = cur; job.line = end;
    return end === G;
  }
  setHour(h) {
    this.jump = true; // avisa a las nubes de que el cambio es brusco
    this.hour = this.h0 = this.h1 = ((h % 24) + 24) % 24; this.job = this.next = null; Light.lightDir(this.hour, d3);
    if (!d3.equals(this.dir) || this.fila < G) {
      this._lines(this._begin(this.hour, d3), G); this.dir.copy(d3); this.fila = G; this.tex.needsUpdate = true;
      for (let j = 0, q = 0, H = this.half, M = this.media; j < G; j++) for (let i = 0; i < G; i++, q += 2) H[q] = H[q + 1] = M[TJ[j] + TI[i]];
    }
    this._mezcla(); this.apply();
  }
  /** Las sombras de la etapa que viene se calculan y se mandan a la tarjeta poco a poco: de golpe, cada pocos segundos daría un tirón. */
  _sombras(dt) {
    const p = (this.rate * dt) / STEP; // parte de una etapa que pasa en este fotograma
    if (this.fila < G) { // lo recién calculado entra por franjas en el canal que no se ve
      const n = Math.min(G - this.fila, Math.ceil((G * p) / 0.12)), H = this.half, M = this.media; for (let j = this.fila, q = j * G * 2 + 1 - this.can; j < this.fila + n; j++) for (let i = 0, o = TJ[j]; i < G; i++, q += 2) H[q] = M[o + TI[i]];
      this._sube(this.fila, n); this.fila += n; this.h0 = this.hour;
    } else if (this.job) { if (this._lines(this.job, Math.ceil((G * p) / (this.hour < this.h1 ? 0.7 : 0.2)))) { this.next = this.job; this.job = null; } }
    else if (!this.next) { const h = Math.max(this.h1, this.hour) + STEP; Light.lightDir(h, d3); if (!d3.equals(this.dir)) this.job = this._begin(h, d3); } // la luna no se mueve: de noche vale el que hay
    if (this.next && this.hour >= this.h1) { this.can ^= 1; this.fila = 0; this.h1 = this.next.hour; this.dir.copy(this.next.d); this.next = null; }
    this._mezcla();
  }
  _mezcla() { this.k = this.fila < G ? 0 : this.h1 > this.h0 ? clamp((this.hour - this.h0) / (this.h1 - this.h0)) : 1; U.uShadMix.value = this.can ? 1 - this.k : this.k; }
  /** Manda a la tarjeta `n` filas de la textura desde la `j`. */
  _sube(j, n) {
    const R = this.R, p = R.properties.get(this.tex), gl = R.getContext(); if (p.__version !== this.tex.version) return; // aún no ha subido entera: irá con lo demás
    R.state.bindTexture(gl.TEXTURE_2D, p.__webglTexture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, j, G, n, gl.RG, gl.HALF_FLOAT, this.half, j * G * 2);
  }
  setWeather(id, instant = false) {
    this.weather = id;
    this.target = WEATHERS[id];
    if (instant) { this.jump = true; Object.assign(this.w, this.target); this.apply(); }
  }
  /** Cuánto sol directo llega a un punto (0..1). */
  sunAtPoint(x, z, above = 0) {
    const i = clamp(((x + HALF) / GC) | 0, 0, G - 1), j = clamp(((z + HALF) / GC) | 0, 0, G - 1), q = (j * G + i) * 2, F = THREE.DataUtils.fromHalfFloat, H = this.half;
    return 1 - smooth(-5, 7, lerp(F(H[q + this.can]), F(H[q + 1 - this.can]), this.k) - above);
  }

  /** Sol que deja pasar la sombra de las nubes en un punto: lo mismo que calcula `mountainSun` al dibujar. */
  nube(x, z) {
    const D = U.uNoiseT.value?.image?.data, C = U.uCloudS.value, W = 256; if (!D) return 1;
    const lee = (u, v, c) => { u = u * W - 0.5; v = v * W - 0.5; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = (m, n) => D[(((j + n) & 255) * W + ((i + m) & 255)) * 4 + c]; return lerp(lerp(p(0, 0), p(1, 0), a), lerp(p(0, 1), p(1, 1), a), b) / 255; };
    const u = x / 5200 + C.x, v = z / 5200 + C.y; return 1 - C.w * smooth(C.z, C.z + 0.17, lee(u, v, 0) * 0.7 + lee(u * 2.9 + 0.37, v * 2.9 + 0.37, 1) * 0.3);
  }

  /** Adapta la exposición según cuánta ladera al sol hay delante y cómo de frente le da. dt = 0 → al instante. */
  adapt(cam, dt) {
    const e = cam.matrixWorld.elements, fx = -e[8], fz = -e[10], l = Math.hypot(fx, fz) || 1, X = fx / l, Z = fz / l, p = cam.position, S = this.sun, hf = this.hf; let s = 0, n = 0, q = 0;
    for (const d of [4, 9, 18, 40, 90, 200]) for (const o of [-0.35, 0, 0.35]) {
      const k = d < 30 ? 2 : 1, x = p.x + (X - Z * o) * d, z = p.z + (Z + X * o) * d, on = k * this.sunAtPoint(x, z, 1) * this.nube(x, z), h = hf.base(x, z), a = (hf.base(x + 6, z) - h) / 6, b = (hf.base(x, z + 6) - h) / 6;
      s += on; n += k; q += on * Math.max(0, (S.y - a * S.x - b * S.z) / Math.sqrt(1 + a * a + b * b));
    }
    // Nieve de cara al sol: se cierra el diafragma para que conserve el relieve.
    const lit = smooth(0.02, 0.6, s / n) * clamp(this.w.sun), front = s > 0.01 ? q / s : 0;
    this.eyeT = lerp(1, lerp(1.78, lerp(1.06 + 0.24 * smooth(8, 20, this.elev) * (1 - smooth(0.12, 0.62, front)), 0.86, smooth(0.30, 0.92, front)), lit), smooth(-7, -0.5, this.elev));
    if (this.night > 0) { let b = 0; for (const d of [4, 9, 17, 34]) for (const o of [-0.4, 0, 0.4]) b += Math.min(0.8, this.focos?.en(p.x + (X - Z * o) * d, p.z + (Z + X * o) * d) || 0) * (d < 15 ? 0.122 : d < 20 ? 0.056 : 0.033); this.eyeT = lerp(this.eyeT, lerp(1.12, 0.56, smooth(0.02, 0.36, b)), smooth(0.35, 1, this.night)); // el ojo se abre a la luz de la luna y se cierra bajo los focos
      const v = (1 - smooth(360, 640, Math.hypot(p.x + 150, p.z - 2120))) * this.night; if (v > 0) { for (const k of ['uZen', 'uHor', 'uBounce']) U[k].value.multiplyScalar(1 + 1.4 * v); U.uSunCol.value.multiplyScalar(1 - 0.42 * v); } } // en el fondo del valle, entre casas encendidas, la luna cuenta menos y el azul del cielo más
    this.eye = dt > 0 ? damp(this.eye, this.eyeT, this.eyeT > this.eye ? 0.9 : 2.2, dt) : this.eyeT;
    U.uExposure.value = this.ex * this.eye;
    const b = smooth(1.12, 1.6, this.eye) * clamp(this.w.sun) * (1 - this.night); U.uBal.value.set(1 + 0.12 * b, 1 + 0.015 * b, 1 - 0.08 * b);
  }

  update(dt) {
    this.dt = dt;
    const w = this.w, t = this.target;
    for (const k in t) if (typeof t[k] === 'number') w[k] = damp(w[k], t[k], 0.35, dt);
    if (this.rate > 0 && dt > 0) {
      this.hour += this.rate * dt;
      if (this.hour >= 24) { this.setHour(this.hour); return; }
      this._sombras(dt);
    }
    this.apply();
  }

  apply() {
    const w = this.w, el = (this.elev = Light.lightDir(this.hour, this.sun));
    let i = 0;
    while (i < KEYS.length - 2 && el > KEYS[i + 1].e) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = clamp((el - a.e) / (b.e - a.e));
    const mix = (k, v, s = 1) => v.set(lerp(a[k][0], b[k][0], t) * s, lerp(a[k][1], b[k][1], t) * s, lerp(a[k][2], b[k][2], t) * s);
    U.uSunDir.value.copy(this.sun);
    const un = this.under * w.sea;
    // Al cambiar de sol a luna la luz directa pasa por cero para que no salte.
    const gate = Math.abs(el + 5.5) < 1.6 ? Math.abs(el + 5.5) / 1.6 : 1;
    mix('sun', U.uSunCol.value, w.sun * gate * (1 - 0.8 * un));
    mix('zen', U.uZen.value); mix('hor', U.uHor.value); mix('bnc', U.uBounce.value);
    if (el > -5.5) mix('glow', U.uGlow.value, w.sun * smooth(-5.5, -2, el)); else U.uGlow.value.set(...KEYS[0].glow).multiplyScalar(w.sun * smooth(-5.5, -9, el)); // el resplandor va detrás de la luz principal: se apaga antes de que esta salte a la luna (el del sol ya puesto lo pinta sky.js)
    // Cielo cubierto: gris luminoso, menos azul.
    const day = clamp((el + 8) / 20), g = Math.max(clamp((w.cloud - 0.45) / 0.5) * 0.88, un * 0.8);
    const L = lerp(0.034, 1.12, day * day) * (1 - 0.30 * smooth(0.6, 1, w.snow)), nb = 1 - day; // de noche, el nublado azulea
    U.uZen.value.lerp(new THREE.Vector3(L * lerp(0.62, 0.36, nb), L * lerp(0.70, 0.60, nb), L * lerp(0.82, 1.16, nb)), g);
    U.uHor.value.lerp(new THREE.Vector3(L * lerp(0.98, 0.66, nb), L * lerp(1.02, 0.90, nb), L * lerp(1.08, 1.50, nb)), g);
    U.uBounce.value.lerp(new THREE.Vector3(L * 0.62, L * 0.66, L * 0.72), g);
    const az = smooth(4, 18, el) * (1 - g); U.uSkyK.value.set(lerp(1.2, 1.12, az), lerp(1.2, 1.46, az), lerp(1.2, 1.74, az)); // azul limpio de alta montaña, sin teñir más las sombras
    this.ex = lerp(a.ex, b.ex, t); U.uExposure.value = this.ex * this.eye;
    U.uFog.value.set(w.fog, w.fogK, w.fogY, w.haze);
    U.uWhite.value = w.white; U.uBruma.value = 0.030 + 0.030 * Math.min(1, w.snow) + 0.030 * w.white;
    U.uNight.value = 1 - smooth(-6.5, 2.5, el);
    this.night = U.uNight.value;
    U.uLuces.value = Math.max(1 - smooth(-3, 11, el), g * 0.75 * (1 - smooth(6, 20, el)));
    const wa = this.hour * 0.35 + 0.8;
    this.windX = Math.cos(wa) * w.wind * 14; this.windZ = Math.sin(wa) * w.wind * 14;
    U.uWind.value.set(this.windX, this.windZ);
    // El rumbo de la nieve arrastrada va a saltos y entre uno y otro amaina: así el dibujo nunca gira sobre el suelo.
    const wk = wa / 0.35, wq = Math.round(wk), ws = w.wind * 14; this.drift = ((this.drift || 0) + (this.dt || 0) * ws * (0.9 + 0.35 * Math.sin((this.drift || 0) * 0.013))) % 4e4;
    U.uDrift.value.set(Math.cos(wq * 0.35), Math.sin(wq * 0.35), smooth(2.4, 11, ws) * (1 - smooth(0.36, 0.5, Math.abs(wk - wq))), this.drift);
    // Las sombras de nubes derivan con el viento y se corren según la altura del sol.
    this.cx = (this.cx || 0) + this.windX * 0.0000022; this.cz = (this.cz || 0) + this.windZ * 0.0000022;
    U.uCloudS.value.set(this.cx, this.cz, lerp(0.66, 0.30, w.cloud), (el > 0 ? 0.72 : 0.3) * (1 - clamp((w.cloud - 0.75) / 0.2)));
  }
}
