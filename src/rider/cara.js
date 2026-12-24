// Cabezas: diez personas con ojos, dientes, pestañas y gestos. Las posiciones de todas viajan en una textura, así cada nivel de detalle se dibuja de una vez aunque las caras sean distintas.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { decodePNG } from '../core/png.js';
import { tex } from '../gfx/textures.js';
import { clamp, damp, smooth } from '../core/util.js';

const AN = 1024; // vértices por fila
export const CARAS = { ok: false, gente: [], geo: {}, pos: null, piel: null, pest: null, alto: 1, n: 0 };

/** Lee `cabezas.png` (datos) y `caras.jpg` (pieles). `mitad`: pieles a media resolución para equipos justos. */
export async function cargaCaras(base = '', mitad = false) {
  if (CARAS.ok) return CARAS;
  const img = (async () => { const b = await (await fetch(base + 'assets/gente/caras.jpg')).blob(); if (typeof createImageBitmap === 'function') try { return await createImageBitmap(b, mitad ? { resizeWidth: 768, resizeHeight: 1440, resizeQuality: 'high' } : {}); } catch { /* sin reescalado: va entera por el camino de siempre */ } const i = new Image(), u = URL.createObjectURL(b); i.src = u; await i.decode(); URL.revokeObjectURL(u); return i; })();
  const { data } = await decodePNG(await (await fetch(base + 'assets/gente/cabezas.png')).arrayBuffer()), dv = new DataView(data.buffer, data.byteOffset), ini = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(data.subarray(8, ini)));
  const lee = (C, k) => { const [o, n] = H[k]; return new C(data.slice(ini + o, ini + o + n * C.BYTES_PER_ELEMENT).buffer); }, n = H.n, G = H.gente.length, alto = Math.ceil(n / AN), blo = G * 2 + H.gestos * 2, F = new Float32Array(AN * alto * blo * 4);
  const pos = lee(Int16Array, 'pos'), nor = lee(Int8Array, 'nor'), ao = lee(Uint8Array, 'ao'), fino = lee(Uint8Array, 'fino'), mp = lee(Int16Array, 'mpos'), mn = lee(Int8Array, 'mnor'), ma = lee(Int8Array, 'mao');
  const pon = (b, i, x, y, z, w) => { const o = (b * alto * AN + i) * 4; F[o] = x; F[o + 1] = y; F[o + 2] = z; F[o + 3] = w; };
  for (let g = 0; g < G; g++) for (let i = 0; i < n; i++) { const j = (g * n + i) * 3; pon(g * 2, i, pos[j] / 1e5, pos[j + 1] / 1e5, pos[j + 2] / 1e5, ao[g * n + i] / 255); pon(g * 2 + 1, i, nor[j] / 127, nor[j + 1] / 127, nor[j + 2] / 127, fino[i] / 255); }
  for (let g = 0; g < H.gestos; g++) for (let i = 0; i < n; i++) { const j = (g * n + i) * 3; pon(G * 2 + g * 2, i, mp[j] / 1e5, mp[j + 1] / 1e5, mp[j + 2] / 1e5, ma[g * n + i] / 127); pon(G * 2 + g * 2 + 1, i, mn[j] / 63.5, mn[j + 1] / 63.5, mn[j + 2] / 63.5, 0); }
  CARAS.pos = new THREE.DataTexture(F, AN, alto * blo, THREE.RGBAFormat, THREE.FloatType); CARAS.pos.needsUpdate = true;
  // Atributos comunes; la posición de reserva (sombras) es la de la primera persona.
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Uint8Array(n * 4), W = new Float32Array(n * 4), Z = new Float32Array(n * 3), w = lee(Uint8Array, 'w'), z = lee(Uint8Array, 'z');
  for (let i = 0; i < n; i++) { for (let e = 0; e < 3; e++) { P[i * 3 + e] = pos[i * 3 + e] / 1e5 + (e === 1 ? 1.65 : 0); N[i * 3 + e] = nor[i * 3 + e] / 127; } const a = w[i] / 255, m = a >= 0.5; K[i * 4] = m ? 3 : 2; K[i * 4 + 1] = m ? 2 : 3; W[i * 4] = m ? a : 1 - a; W[i * 4 + 1] = m ? 1 - a : a; Z[i * 3] = z[i]; Z[i * 3 + 1] = Z[i * 3 + 2] = 1; }
  const at = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3), aK: new THREE.BufferAttribute(K, 4), aW: new THREE.BufferAttribute(W, 4), aZ: new THREE.BufferAttribute(Z, 3), aU: new THREE.BufferAttribute(lee(Uint16Array, 'uv'), 2, true) }, I = lee(Uint16Array, 'idx');
  for (const k in H.partes) { const [o, c] = H.partes[k]; if (!c) continue; const g = (CARAS.geo[k] = new THREE.BufferGeometry()); for (const a in at) g.setAttribute(a, at[a]); g.setIndex(new THREE.BufferAttribute(I.slice(o, o + c), 1)); }
  const pe = lee(Uint8Array, 'pest'), px = new Uint8Array(256 * 128 * 4); for (let i = 0; i < 256 * 128; i++) px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = px[i * 4 + 3] = pe[i]; CARAS.pest = tex(px, 256, 128, THREE.RGBAFormat, THREE.UnsignedByteType, { aniso: 2 }); CARAS.pest.wrapS = CARAS.pest.wrapT = THREE.ClampToEdgeWrapping;
  const im = await img, t = (CARAS.piel = new THREE.Texture(im)); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  // Por dónde cierra la boca de cada uno: lo más bajo del labio de arriba, que no se mueve con la mandíbula.
  CARAS.boca = H.gente.map((_, g) => { let y = 9; for (let i = 0; i < n; i++) { const j = (g * n + i) * 3; if (z[i] === 7 && Math.abs(pos[j]) < 450 && pos[j + 2] > 9000 && mp[(2 * n + i) * 3 + 1] > -400) y = Math.min(y, pos[j + 1] / 1e5); } return y; });
  CARAS.gente = H.gente; CARAS.alto = alto; CARAS.n = n; CARAS.gestos = H.gestos; CARAS.ok = true; return CARAS;
}

const lin = (h) => [16, 8, 0].map((s) => Math.pow(((h >> s) & 255) / 255, 2.2).toFixed(4)).join(', ');
/** Material de piel, ojos y boca. `SKIN_VS` trae la mezcla de huesos; `dat` es la columna de datos de cada personaje. */
export function materialCara(SKIN_VS, SILUETA, CERCA, uniforms, dat) {
  const G = CARAS.gente, n = G.length;
  return mat({
    uniforms: { ...uniforms, uCaras: { value: CARAS.pos }, uCaraT: { value: CARAS.piel }, uPestT: { value: CARAS.pest } }, side: THREE.DoubleSide, alphaToCoverage: true,
    vs: SKIN_VS + /* glsl */ `
    in vec2 aU; uniform highp sampler2D uCaras; const float BOCA[${n}] = float[](${CARAS.boca.map((y) => y.toFixed(5)).join(', ')}); out vec3 vW, vN, vB, vG; out vec4 vX, vE; out vec2 vU, vA; flat out ivec4 vI;
    vec4 dato(int b){ return texelFetch(uCaras, ivec2(gl_VertexID & ${AN - 1}, b * ${CARAS.alto} + (gl_VertexID >> 10)), 0); }
    void main(){
      int id = int(aId + 0.5); vec4 e0 = texelFetch(uBones, ivec2(${dat + 1}, id), 0), e1 = texelFetch(uBones, ivec2(${dat + 2}, id), 0); int p = int(e1.w + 0.5);
      vec4 P = dato(p * 2), N = dato(p * 2 + 1), k = vec4(e0.zw, e1.xy); vec3 J = dato(${n * 2 + 4}).xyz; int z = int(aZ.x + 0.5);
      // Boca: su fondo no asoma por el cuello; los dientes de arriba no se mueven con la mandíbula y son los que enseña la sonrisa, que levanta el labio.
      if (z == 20) P.y = max(P.y, -0.080);
      if (z == 23) { if (J.y > -0.010) P.xyz -= k.z * J + vec3(0.0, 0.0022, 0.0); else P.y -= 0.0004 + 0.0028 * k.y; }
      else if (z == 7 || z == 20) { float y = P.y - BOCA[p]; P.y += (0.0045 * k.y + 0.0032 * k.z) * smoothstep(-0.007, -0.002, J.y) * exp(-P.x * P.x / 0.00036) * smoothstep(-0.004, -0.001, y) * smoothstep(0.019, 0.005, y) * smoothstep(0.070, 0.085, P.z); }
      for (int i = 0; i < ${CARAS.gestos}; i++) if (k[i] > 0.004) { P += k[i] * dato(${n * 2} + i * 2); N.xyz += k[i] * dato(${n * 2 + 1} + i * 2).xyz; }
      // La nuca y el trapecio se recogen hasta caber dentro del cuello de la chaqueta
      vec3 q = P.xyz + vec3(0.0, 1.65, 0.0), nn = normalize(N.xyz); { vec2 h = q.xz + vec2(0.0, 0.012); q.xz = h * min(1.0, (0.057 + 0.10 * max(smoothstep(1.555, 1.66, q.y), smoothstep(-0.005, 0.07, q.z))) / length(h)) - vec2(0.0, 0.012); } q = prieta(q, id, 0.0006); skin(id); vW = put(q); vN = vec3(dot(R0.xyz, nn), dot(R1.xyz, nn), dot(R2.xyz, nn));
      vB = q; vG = nn; vU = z == 23 || z == 20 ? vec2(z == 23 ? smoothstep(0.068, 0.091, dato(p * 2).z) : 0.0, 0.0) : aU; /* en los dientes, cuánta luz les entra */ vA = vec2(P.w, N.w); vX = texelFetch(uBones, ivec2(${dat}, id), 0); vE = vec4(e0.xy, e1.z, e0.z); vI = ivec4(int(aZ.x + 0.5), id, p, int(texelFetch(uPal, ivec2(14, id), 0).g * 255.0 + 0.5));
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); ${CERCA}
    }`,
    fs: LIT + /* glsl */ `
    uniform sampler2D uPal, uCaraT, uPestT; in vec3 vW, vN, vB, vG; in vec4 vX, vE; in vec2 vU, vA; flat in ivec4 vI;
    const vec3 IRIS[${n}] = vec3[](${G.map((g) => `vec3(${lin(g.ojos)})`).join(', ')});
    ${SILUETA}
    void main(){
      if (vX.w > 1.5) { luz(vX.w); return; } float dc = distance(vW, uCam), al = roza(vX.w);
      int z = vI.x; vec3 n = normalize(vN), V = normalize(uCam - vW), A; float AO = clamp(vA.x, 0.0, 1.0), spec = 0.065, p2 = 20.0, piel = 0.0, bri = 1.0;
      if (!gl_FrontFacing && z != 25) n = -n;
      float sm = mountainSun(vW.xz, vX.x + 1.0), s1 = castShadow(vW + uSunDir * 0.30, vec3(0.0)), ndl = dot(n, uSunDir);
      if (z == 25) { float a = texture(uPestT, vU).r; al *= smoothstep(0.08, 0.6, a * (1.0 + 1.2 * smoothstep(1.0, 4.0, dc))); if (al < 0.02) discard; A = vec3(0.012, 0.009, 0.008); spec = 0.02; }
      else if (z == 7) {
        vec2 t = (vU + vec2(vI.z % 2, vI.z / 2)) / vec2(2.0, ${((n + 1) >> 1).toFixed(1)}); A = texture(uCaraT, t).rgb; piel = 1.0;
        // Zonas con más grasa: frente, nariz y labios brillan algo más.
        bri = 0.75 + 0.7 * exp(-dot(vB.xy - vec2(0.0, 1.66), (vB.xy - vec2(0.0, 1.66)) * vec2(1800.0, 260.0)));
        float ed = length((vB - vec3(0.0, 1.6, 0.1)) / vec3(0.094, 0.125, 0.086));
        if ((vI.w & 2) == 0) AO *= mix(1.0, 0.45, smoothstep(0.84, 1.10, ed) * smoothstep(1.60, 1.64, vB.y)); // el casco y las gafas también hacen sombra
        if (vE.z < 0.5 && (vI.w & 8) == 0) { vec2 g = (vB.xy - vec2(0.0, 1.667)) / vec2(0.088, 0.047); AO *= mix(0.45, 1.0, smoothstep(0.9, 1.5, length(g)) ); }
        AO *= mix(0.45, 1.0, smoothstep(1.475, 1.56, vB.y + 0.25 * max(vB.z - 0.04, 0.0)));
      } else if (z == 21 || z == 22) {
        // Ojo: blanco con venillas, iris de fibras con su aro oscuro y pupila cerrada por la luz de la nieve.
        vec3 d = vec3(vU * 2.0 - 1.0, 0.0); d.z = sqrt(max(0.0, 1.0 - dot(d.xy, d.xy))); vec3 g = normalize(vec3(vE.x, vE.y, 1.0)), e = d - g; float r = length(e) * (dot(d, g) > 0.0 ? 1.0 : 9.0), an = atan(e.y, e.x), aa = max(fwidth(r), 0.004);
        float fib = texture(uNoiseT, vec2(an * 0.80, r * 0.35 + float(vI.z) * 0.13)).a * 0.5 + texture(uNoiseT, vec2(an * 0.32, r * 0.9)).b; vec3 ir = IRIS[vI.z] * (0.30 + 0.80 * fib) * (1.2 - 0.95 * smoothstep(0.28, 0.42, r)); ir = mix(ir * vec3(1.35, 1.1, 0.75), ir, smoothstep(0.14, 0.24, r));
        vec3 es = mix(vec3(0.60, 0.555, 0.515), vec3(0.56, 0.30, 0.25), 0.55 * smoothstep(0.55, 1.15, length(d.xy * vec2(1.0, 0.6)))); es *= 0.94 + 0.1 * texture(uNoiseT, d.xy * 0.4).g;
        A = mix(ir, es, smoothstep(0.405 - aa, 0.435 + aa, r)); A = mix(vec3(0.004), A, smoothstep(0.145 - aa, 0.165 + aa, r)); AO = AO * AO * 0.75 + AO * 0.45; spec = 0.25; p2 = 420.0; n = normalize(n);
      }
      else if (z == 23) { A = vec3(0.74, 0.62, 0.47) * (0.45 + 0.55 * vU.x); AO = (0.55 + 0.45 * AO) * (0.18 + 0.82 * vU.x); spec = 0.07 * vU.x; p2 = 90.0; }
      else if (z == 24) { A = vec3(0.36, 0.085, 0.075); spec = 0.16; p2 = 60.0; }
      else { A = vec3(0.16, 0.030, 0.026); AO *= AO; spec = 0.10; }
      // Nieve en la cara tras un revolcón
      float sn = piel * smoothstep(0.45, 0.62, texture(uNoiseT, vB.xy * 6.0 + vB.zz * 4.0).g * 0.7 + texture(uNoiseT, vB.xy * 1.9).g * 0.3 + 0.2 * vX.y) * smoothstep(0.35, 0.9, vX.y); A = mix(A, vec3(0.66, 0.68, 0.72), sn); piel *= 1.0 - sn;
      // Luz: bajo la piel el rojo llega más lejos que el azul, y suaviza el paso a la sombra.
      vec3 w = mix(vec3(0.05), mix(vec3(0.085, 0.055, 0.045), vec3(0.19, 0.115, 0.085), exp(-dot(vB.xy - vec2(0.0, 1.632), (vB.xy - vec2(0.0, 1.632)) * vec2(5200.0, 2600.0))) * smoothstep(0.095, 0.112, vB.z)), piel); float s0 = castShadow(vW, n), sh = mix(s1, min(s0, s1), smoothstep(-0.05, 0.28, ndl)) * sm * (z == 23 || z == 20 ? 0.08 + 0.92 * vU.x * vU.x : 1.0); vec3 dif = clamp((ndl + w) / (1.0 + w), 0.0, 1.0), pen = mix(vec3(sh), pow(vec3(max(sh, 1e-4)), vec3(0.90, 1.0, 1.04)), piel);
      vec3 oc = mix(vec3(AO), max(vec3(AO), ((AO * (2.0404 * A - 0.3324) - 4.7951 * A + 0.6417) * AO + 2.7552 * A + 0.6903) * AO), piel), // lo que rebota entre pliegues también ilumina
        c = A * (uSunCol * dif * pen * (0.55 + 0.45 * oc) + ambient(n, 1.0) * oc * (1.0 + 0.35 * piel) + headlamp(vW, n)); // la nieve de alrededor le devuelve luz a la cara
      c += A * uSunCol * sm * s1 * vA.y * piel * max(0.0, 0.10 - ndl) * smoothstep(0.066, 0.076, abs(vB.x)) * vec3(0.34, 0.12, 0.07); // orejas a contraluz
      vec3 H = normalize(V + uSunDir); float nh = max(dot(n, H), 0.0), nv = max(dot(n, V), 0.0), fr = pow(1.0 - nv, 4.0); spec *= bri;
      c += uSunCol * sh * sat(ndl * 4.0) * spec * (pow(nh, p2) * (p2 + 8.0) * 0.028 + pow(nh, p2 * 3.2) * (p2 * 3.2 + 8.0) * 0.010);
      vec3 R = reflect(-V, n), sk = R.y > 0.0 ? skyBase(R) : mix(uHor, uBounce, sat(-R.y * 3.0)) * 0.9; bool ojo = z == 21 || z == 22; c += sk * AO * (ojo ? 0.035 + 0.6 * fr : spec * (0.25 + 1.6 * fr));
      outColor = finish(applyFog(c, vW), al);
    }`,
  });
}

/** Lo que hace la cara de cada uno: parpadea, mira, se ríe, aprieta los ojos con el viento y grita al caer. */
export class Gesto {
  constructor(sem = Math.random()) { this.sem = sem; this.pa = 0; this.tp = 1 + sem * 3; this.mx = this.my = this.gx = this.gy = 0; this.tm = sem * 2; this.so = this.bo = this.ce = 0; this.gaf = 0; this.risa = 0; this.susto = 0; this.arriba = false; }
  /** r: física; dt: segundos; quieto: parado y a pie. */
  mueve(r, dt, quieto) {
    if ((this.tp -= dt) < 0) { this.tp = Math.random() < 0.18 ? 0.22 : 1.8 + Math.random() * 3.8; this.pp = 0.17; } this.pp = Math.max(0, (this.pp || 0) - dt); const x = this.pp / 0.17; this.pa = x > 0 ? smooth(0, 0.35, x) * smooth(1, 0.62, x) : 0;
    if ((this.tm -= dt) < 0) { this.tm = 0.5 + Math.random() * 2.4; this.mx = Math.random() < 0.35 ? 0 : (Math.random() - 0.5) * 0.5; this.my = (Math.random() - 0.6) * 0.18; } this.gx = damp(this.gx, this.mx, 26, dt); this.gy = damp(this.gy, this.my, 26, dt);
    const v = r.speed || 0, cae = r.mode === 'crash', aire = r.mode === 'air' && r.airT > 0.35; this.risa = Math.max(0, this.risa - dt); this.susto = Math.max(0, this.susto - dt);
    this.so = damp(this.so, cae ? 0 : this.risa > 0 ? 0.95 : 0.16 + 0.16 * Math.sin(this.sem * 40) + (quieto ? 0.10 : 0), 6, dt); this.bo = damp(this.bo, cae ? 0.62 : this.susto > 0 ? 0.55 : aire ? 0.2 : this.risa > 0 ? 0.16 : clamp((v - 10) / 60) * 0.12, cae ? 14 : 7, dt); this.ce = damp(this.ce, cae ? 0.8 : quieto ? 0.05 : clamp((v - 4) / 22) * 0.55, 6, dt);
    this.gaf = damp(this.gaf, this.arriba ? 1 : 0, 7, dt);
  }
  escribe(B, o, persona) { B[o] = this.gx; B[o + 1] = this.gy; B[o + 2] = this.pa; B[o + 3] = this.so; B[o + 4] = this.bo; B[o + 5] = this.ce; B[o + 6] = this.gaf < 0.004 ? 0 : this.gaf; B[o + 7] = persona; }
}
