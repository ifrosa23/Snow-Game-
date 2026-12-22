// Nube del alud: polvo con volumen de verdad. La CPU dibuja en un mapa pequeño dónde está el frente (suelo, distancia al borde y altura) y el sombreador
// marcha dentro: bultos de coliflor que hierven y avanzan con el alud, sombra propia, sombra sobre la nieve y blanco total si te traga.
import { THREE, U, mat, LIT, ALUD_LU as LU, ALUD_LV as LV } from '../gfx/shared.js';
import { clamp, lerp, smooth } from '../core/util.js';

const NU = 84, NV = 60, NL = 128, NS = 16, half16 = THREE.DataUtils.toHalfFloat;

export class Nube {
  constructor(A, vol) {
    this.A = A; this.d = new Uint16Array(NU * NV * 4); this.fl = new Float32Array(NL); this.fd = new Float32Array(NL); this.gs = new Float32Array(NU * NV); this.ts = new Float32Array(NU * NV); this.pi = new Int32Array(NS); this.pj = new Int32Array(NS); this.ph = new Float32Array(NS);
    const t = (this.tex = new THREE.DataTexture(this.d, NU, NV, THREE.RGBAFormat, THREE.HalfFloatType)); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    this.uB = { value: new THREE.Vector3() }; this.uFl = { value: new THREE.Vector3() }; this.f = new THREE.Vector3(); this.ls = null;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat({
      uniforms: { uMapa: { value: t }, uVol: { value: vol }, uC: U.uAludC, uB: this.uB, uFl: this.uFl }, transparent: true, depthWrite: false, side: THREE.BackSide,
      vs: /* glsl */ `
      uniform vec4 uC; uniform vec3 uB; out vec3 vW; flat out vec2 vP;
      void main(){ vP = vec2(projectionMatrix[2][2], projectionMatrix[3][2]); vec2 a = uC.xy + uC.zw * position.x * ${LU.toFixed(1)} + vec2(-uC.w, uC.z) * position.z * ${LV.toFixed(1)}; vW = vec3(a.x, mix(uB.x, uB.y, position.y + 0.5), a.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
      fs: LIT + /* glsl */ `
      precision highp sampler3D;
      uniform highp sampler2D uMapa; uniform sampler3D uVol; uniform vec4 uC; uniform vec3 uB, uFl; in vec3 vW; flat in vec2 vP;
      #if HQ > 1
        #define PASOS 96
        #define PASO 1.0
        #define LUZ 5
        #define AFINA 4
      #elif HQ == 1
        #define PASOS 72
        #define PASO 1.3
        #define LUZ 4
        #define AFINA 3
      #else
        #define PASOS 54
        #define PASO 1.7
        #define LUZ 3
        #define AFINA 3
      #endif
      const vec2 LL = vec2(${LU.toFixed(1)}, ${LV.toFixed(1)});
      vec3 mapa(vec2 xz){ vec2 r = xz - uC.xy; return textureLod(uMapa, vec2(dot(r, uC.zw), dot(r, vec2(-uC.w, uC.z))) / LL + 0.5, 0.0).rgb; }
      // Envolvente lisa: positiva dentro, negativa fuera, más o menos en metros. El morro es una cúpula empinada.
      float env(vec3 p, out vec3 m, out float h){ m = mapa(p.xz); h = p.y - m.x - uB.z; float D = m.y + 3.0, top = m.z * (1.0 - exp(-max(D, 0.0) / (3.0 + m.z * 0.20))); return min(D * 0.8, (top - h) * 0.62); }
      float bulto(vec3 q, float H){ return (textureLod(uVol, vec3(q.x, q.y - uTime * 2.6, q.z) / 47.0, 0.0).r - 0.62) * H * 0.52; }
      float medio(vec3 q, float H, float lod){ return (textureLod(uVol, vec3(q.z, q.y - uTime * 4.2, q.x) / 15.5 + 0.37, lod).r - 0.60) * (2.6 + H * 0.15); }
      float bultos(vec3 q, float H, float t){
        float n = bulto(q, H) + medio(q, H, max(0.0, log2(t * 0.005)));
        if (t < 150.0) n += (textureLod(uVol, vec3(q.x, q.y - uTime * 5.5, q.z) / 5.3 + 0.71, max(0.0, log2(t * 0.014))).r - 0.58) * 3.4 * (1.0 - smoothstep(70.0, 150.0, t));
        return n;
      }
      float sombra(vec3 p, float l){ float od = 0.0; for (int n = 0; n < LUZ; n++) { vec3 x = p + uSunDir * l, m; float h, e = env(x, m, h); if (e > -8.0) e += bulto(x - uFl, m.z) + (l < 7.0 ? medio(x - uFl, m.z, 0.6) : 0.0); od += sat(e / 2.0) * l; l *= 2.15; } return od; }
      void main(){
        gAlud = 1.0; vec3 v = vW - uCam, d = normalize(v), o = vec3(dot(uCam.xz - uC.xy, uC.zw), uCam.y, dot(uCam.xz - uC.xy, vec2(-uC.w, uC.z))), e = vec3(dot(d.xz, uC.zw), d.y, dot(d.xz, vec2(-uC.w, uC.z)));
        vec3 iv = 1.0 / mix(vec3(1e-4), e, step(1e-4, abs(e))), a = (vec3(-LL.x * 0.5, uB.x, -LL.y * 0.5) - o) * iv, b = (vec3(LL.x * 0.5, uB.y, LL.y * 0.5) - o) * iv, lo = min(a, b), hi = max(a, b);
        float t0 = max(2.6, max(lo.x, max(lo.y, lo.z))), t1 = min(hi.x, min(hi.y, hi.z)); if (t1 <= t0) discard;
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), t = t0 + 0.2, T = 1.0, W = 0.0, tm = 0.0, th = -1.0, sh = -1.0, gr = 0.0, ta = 0.0, fs = max(dot(d, uSunDir), 0.0); vec3 C = vec3(0.0), sol = uSunCol * vec3(0.93, 0.985, 1.07), azul = ambient(vec3(0.0, 1.0, 0.0), 1.0), lado = ambient(normalize(vec3(-d.x, 0.15, -d.z)), 1.0);
        for (int i = 0; i < PASOS; i++) {
          if (t > t1) break; vec3 p = uCam + d * t, m; float h, q = env(p, m, h); if (h < 0.0) { gr = 1.0; if (h < -0.5 - t * 0.006) break; } // el corte fino con la ladera lo hace la profundidad
          float R = m.z * 0.20 + 3.2, ab = smoothstep(3.0, 20.0, t), s = (0.42 + t * 0.0075) * PASO * (2.2 - 1.2 * ab) * (1.0 + 1.5 * (1.0 - T)); // ab: la nube se abre cerca de la cámara
          if (q < -R) { ta = t; t += max(s, (-q - R) * 0.5); continue; }
          float q0 = q; q += bultos(p - uFl, m.z, t); if (q < 0.0) { ta = t; t += max(s * 0.8, -q * 0.36); continue; }
          if (ta > 0.0) { // primera piel del bulto: se afina el punto de entrada para que no quede punteado
            float x0 = ta, x1 = t; for (int n = 0; n < AFINA; n++) { float x = (x0 + x1) * 0.5, y; vec3 w = uCam + d * x, mm; float qq = env(w, mm, y); if (qq + bultos(w - uFl, mm.z, x) > 0.0) x1 = x; else x0 = x; }
            t = x1 + 0.04 + j * s * 0.18; ta = 0.0; p = uCam + d * t; q0 = env(p, m, h); q = max(0.05, q0 + bultos(p - uFl, m.z, t));
          }
          if (sh < 0.0) sh = mountainSun(p.xz, max(h, 0.0) + 1.0);
          float k = sat(q / 2.6), al = 1.0 - exp(-k * 0.95 * s * ab * smoothstep(-0.3, 2.2, h)), Ta = T, od = sombra(p, 1.0), up = sat(h / (m.z * 0.8 + 1.0)), w = T * al, oc = smoothstep(m.z * 0.13 + 1.8, -m.z * 0.10 - 1.5, q0); // oc: crestas a la luz, grietas a oscuras
          float L = (exp(-od * 0.42) * 0.62 + exp(-od * 0.085) * 0.25 + exp(-od * 0.008) * 0.17) * mix(0.36, 1.0, oc);
          C += w * 0.76 * (sol * sh * L * (0.64 + 1.3 * pow(fs, 8.0) * (1.0 - k)) + (mix(lado, azul, 0.45 + 0.40 * up) * vec3(0.98, 1.08, 1.22) * (0.80 + 0.28 * up) + sol * sh * 0.10 * (1.0 - up)) * mix(0.46, 1.12, oc) + headlamp(p, -d) * 0.8);
          W += w; tm += w * t; T *= 1.0 - al; if (th < 0.0 && T < 0.6) th = t + s * (Ta - 0.6) / max(Ta - T, 1e-3) - smoothstep(2.5, 0.0, h) * (0.4 + t * 0.05); if (T < 0.025) { T = 0.0; break; } t += s;
        }
        if (T < 0.999 && gr < 0.5) { float q = 1.0 - T, r = mix(T, T * smoothstep(0.45, 0.97, T), smoothstep(0.0, 25.0, t1 - t)); C *= (1.0 - r) / max(q, 1e-3); T = r; } // sin pasos de sobra: lo que quede detrás también es nube
        float A = 1.0 - T; vec3 c = C;
        if (A < 0.004) discard; c /= A; tm /= max(W, 1e-4); if (th < 0.0) th = tm;
        float vz = (viewMatrix * vec4(uCam + d * max(th, 0.3), 1.0)).z; gl_FragDepth = clamp((vP.x * vz + vP.y) / -vz * 0.5 + 0.5, 0.0, 1.0);
        outColor = finish(sinQuemar(applyFog(c, uCam + d * tm)), A);
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.mesh.visible = false;
  }
  reset() { this.ls = null; this.f.set(0, 0, 0); }
  /** Rehace el mapa alrededor del frente. */
  update() {
    const { A, d, fl, fd } = this, hf = A.W.hf, q = A.q, on = (this.mesh.visible = A.on && A.rise > 0.01), { gs, ts } = this; U.uAludK.value.x = 0; if (!on) return;
    // Los bultos viajan con el alud, un poco más despacio que el frente: nacen delante y se van quedando atrás.
    if (this.ls !== null) { A._pt(A.s, q); const ds = A.s - this.ls; if (Math.abs(ds) < 30) { const y = hf.base(q.x, q.z); this.f.x += q.dx * ds * 0.9; this.f.z += q.dz * ds * 0.9; this.f.y += (y - this.ly) * 0.9; this.ly = y; } } else { A._pt(A.s, q); this.ly = hf.base(q.x, q.z); } this.ls = A.s; this.uFl.value.copy(this.f);
    const H = A.half, LM = H * 1.75, sc = A.s + A.F * 0.5 - 34; A._pt(sc, q); const cx = q.x, cz = q.z, sx = q.dx, sz = q.dz; U.uAludC.value.set(cx, cz, sx, sz);
    for (let i = 0; i < NL; i++) fl[i] = A.flank(((i / (NL - 1)) * 2 - 1) * LM); for (let i = 0; i < NL; i++) { const a = Math.max(0, i - 2), b = Math.min(NL - 1, i + 2), g = (fl[b] - fl[a]) / (((b - a) / (NL - 1)) * 2 * LM); fd[i] = 1 / Math.hypot(1, g); }
    const g0 = hf.base(cx, cz); let lo = 1e9, hi = -1e9; const K = A.rise * clamp(0.62 + A.v / 40, 0.5, 1.12), t = A.t;
    for (let j = 0, o = 0; j < NV; j++) for (let i = 0; i < NU; i++, o += 4) {
      const a = ((i + 0.5) / NU - 0.5) * LU, b = ((j + 0.5) / NV - 0.5) * LV, x = cx + sx * a - sz * b, z = cz + sz * a + sx * b; let s = sc + a; for (let n = 0; n < 2; n++) { A._pt(s, q); s += (x - q.x) * q.dx + (z - q.z) * q.dz; } A._pt(s, q);
      const l = (z - q.z) * q.dx - (x - q.x) * q.dz, f = clamp((l / LM) * 0.5 + 0.5) * (NL - 1), e = Math.min(NL - 2, f | 0), r = f - e, D = Math.min((A.s + lerp(fl[e], fl[e + 1], r) - s) * lerp(fd[e], fd[e + 1], r), (LM - Math.abs(l)) * 0.7), g = hf.base(x, z);
      // Alta en el fondo del frente y más baja hacia la punta de los brazos, con jorobas que van cambiando.
      const back = smooth(A.F * 0.9, -4, s - A.s), T = lerp(9.5, 31, back) * K * (0.86 + 0.16 * Math.sin(l * 0.09 + t * 0.32) + 0.10 * Math.sin(s * 0.13 - t * 0.5 + l * 0.05)) * smooth(-LU * 0.5, -LU * 0.5 + 26, a);
      d[o] = half16(g - g0); d[o + 1] = half16(D); d[o + 2] = half16(T); gs[o >> 2] = g; ts[o >> 2] = D > -3 ? g + T * (1 - Math.exp(-(D + 3) / (3 + T * 0.2))) : -1e4; if (D > -8) { if (g < lo) lo = g; if (g + T > hi) hi = g + T; }
    }
    this.uB.value.set(lo - 6, hi + 9, g0); this._sombra(sx, sz); this.tex.needsUpdate = true;
  }
  /** Hasta qué altura tapa el sol la nube en cada casilla: barrido hacia el sol por el propio mapa. */
  _sombra(sx, sz) {
    const { d, gs, ts, pi, pj, ph } = this, L = U.uSunDir.value, h = Math.hypot(L.x, L.z) || 1e-3, tan = Math.max(0.12, L.y / h), ux = (L.x * sx + L.z * sz) / h, uz = (L.z * sx - L.x * sz) / h, far = Math.min(95, 38 / tan);
    for (let k = 0; k < NS; k++) { const r = far * Math.pow(k / (NS - 1), 1.15); pi[k] = Math.round((ux * r * NU) / LU); pj[k] = Math.round((uz * r * NV) / LV); ph[k] = r * tan; }
    for (let j = 0, n = 0; j < NV; j++) for (let i = 0; i < NU; i++, n++) {
      let m = -1e4; for (let k = 0; k < NS; k++) { const a = i + pi[k], b = j + pj[k]; if (a < 0 || b < 0 || a >= NU || b >= NV) break; const y = ts[b * NU + a] - ph[k]; if (y > m) m = y; }
      d[n * 4 + 3] = half16(clamp(m - gs[n], -20, 60));
    }
    // El deportista (y lo que lleva encima) toma la sombra del sitio donde está.
    const P = U.uHero.value, C = U.uAludC.value, x = P.x - C.x, z = P.z - C.y, a = ((x * sx + z * sz) / LU + 0.5) * NU - 0.5, b = ((z * sx - x * sz) / LV + 0.5) * NV - 0.5, i = Math.floor(a), j = Math.floor(b), K = U.uAludK.value, F = THREE.DataUtils.fromHalfFloat; U.uAludT.value = this.tex; K.set(0.82 * this.A.rise * smooth(0.02, 0.2, L.y), 1, P.x, P.z);
    if (i >= 0 && j >= 0 && i < NU - 1 && j < NV - 1) { const s = (p, q) => F(d[(q * NU + p) * 4 + 3]), v = lerp(lerp(s(i, j), s(i + 1, j), a - i), lerp(s(i, j + 1), s(i + 1, j + 1), a - i), b - j); K.y = 1 - K.x * smooth(-2.5, 3.5, v - 1); }
  }
  dispose() { U.uAludK.value.x = 0; if (U.uAludT.value === this.tex) U.uAludT.value = null; this.tex.dispose(); this.mesh.geometry.dispose(); }
}
