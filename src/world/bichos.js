// Cuerpos de los animales: un solo programa los hace andar. Las patas pisan donde toca (cinemática inversa en la tarjeta gráfica). Su forma, en bichos_forma.js.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { SHADOW_LAYER } from '../gfx/shadows.js';
import { geometria } from '../gfx/geo.js';
import { hecho } from '../core/taller.js';
import { FICHAS, figura, CUERNO, OJO, MADERA, CUERO, METAL, LENGUA } from './bichos_forma.js';

const VS = /* glsl */ `
in vec4 aH, aK, iG, iE; uniform vec2 uJ[8], uZ[7]; // articulaciones (z, y); cuello, cabeza, cola, oreja, zancada, alzada, salto y altura
uniform vec3 uE; // separación de las patas, trote, asiento
mat2 gira(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void posa(out vec3 p, out vec3 n){
  p = position; n = normal; float fase = iG.x, an = min(iG.y, 1.0), ga = clamp(iG.y - 1.0, 0.0, 1.0), si = iE.z, alt = uZ[6].y;
  // orejas y cola, cabeza y cuello: cada giro se reparte según el peso y la curva sale suave
  if (aK.z < 0.0) { mat2 R = gira(aK.z * (iE.w < 0.0 ? 0.0 : -0.9 * ga + 0.16 * sin(uTime * 2.1 + 6.2832 * iG.x))); p.zy = uZ[3] + R * (p.zy - uZ[3]); n.zy = R * n.zy; }
  if (aK.z > 0.0) { float w = aK.z * iE.w * sin(uTime * 11.0 - aK.z * 1.5), c = cos(w), s = sin(w); mat2 R = gira(-aK.z * (0.75 * ga + 0.35 * step(0.01, iE.w) + 0.55 * si) + 0.10 * sin(uTime * 1.7 + 6.2832 * iG.x) * aK.z); p.zy = uZ[2] + R * (p.zy - uZ[2]); n.zy = R * n.zy; p.xz = vec2(0.0, uZ[2].x) + mat2(c, -s, s, c) * (p.xz - vec2(0.0, uZ[2].x)); n.xz = mat2(c, -s, s, c) * n.xz; }
  if (aK.x > 0.0) {
    float yw = iG.w * aK.x * 0.55, yh = iG.w * aK.y * 0.45, c = cos(yh), s = sin(yh); mat2 H = gira((-0.36 * iG.z - si * uE.z * 0.42) * aK.y + 0.02 * sin(uTime * 1.3 + 6.2832 * iG.x)), Y = mat2(c, -s, s, c);
    p.zy = uZ[1] + H * (p.zy - uZ[1]); n.zy = H * n.zy; p.xz = vec2(0.0, uZ[1].x) + Y * (p.xz - vec2(0.0, uZ[1].x)); n.xz = Y * n.xz;
    c = cos(yw); s = sin(yw); Y = mat2(c, -s, s, c); H = gira((iG.z - si * uE.z * 0.5 - ga * 0.16 * sin(6.2832 * fase)) * aK.x); p.zy = uZ[0] + H * (p.zy - uZ[0]); n.zy = H * n.zy; p.xz = vec2(0.0, uZ[0].x) + Y * (p.xz - vec2(0.0, uZ[0].x)); n.xz = Y * n.xz;
  }
  // el tronco sube, baja y cabecea con el paso; sentado, la grupa va al suelo
  vec2 C = vec2(0.0, alt * 0.75), S = uJ[0]; mat2 Bs = gira(si * uE.z), Bp = gira(ga * 0.20 * sin(6.2832 * (fase - 0.05)) + an * (1.0 - ga) * 0.02 * sin(12.566 * fase + 1.0)), B = Bp * Bs; float bob = an * (1.0 - ga) * 0.014 * alt * sin(12.566 * fase) + ga * alt * uZ[6].x * (0.5 - 0.5 * cos(12.566 * (fase - 0.165)));
  #define TRONCO(q) (C + Bp * (S + Bs * ((q) - S) - C) + vec2(0.0, bob))
  vec2 q0 = TRONCO(p.zy), m0 = B * n.zy; int k = int(aH.x + 0.5); if (aH.x < -0.5) { p.zy = q0; n.zy = m0; return; }
  // pata: el pie manda. Apoyado va hacia atrás a la velocidad del suelo; en el aire se recoge y vuelve
  bool tr = k > 1; int j = tr ? 4 : 0; vec4 paso = mix(vec4(0.75, 0.25, 0.0, 0.5), vec4(0.5, 0.0, 0.0, 0.5), uE.y), gal = vec4(0.5, 0.42, 0.0, 0.92); float P = fract(fase + mix(paso[k], gal[k], ga)), be = mix(0.62, 0.27, ga), A = mix(uZ[4].x, uZ[4].y, ga) * be * 0.5, sw = clamp((P - be) / (1.0 - be), 0.0, 1.0), al = sin(3.14159 * pow(sw, 0.8)), dz = (P < be ? 1.0 - 2.0 * P / be : -1.0 + 2.0 * smoothstep(0.0, 1.0, sw)) * A * an;
  float l1 = distance(uJ[j], uJ[j + 1]), l2 = distance(uJ[j + 1], uJ[j + 2]), l3 = distance(uJ[j + 2], uJ[j + 3]), x = k == 0 || k == 2 ? uE.x : -uE.x; vec2 F = uJ[j + 3] + vec2(dz + (tr ? si * alt * 0.24 : si * 0.02), 0.0); F.y += F.x * iE.x + x * iE.y + al * an * mix(uZ[5].x, uZ[5].y, ga);
  vec2 d3 = uJ[j + 2] - uJ[j + 3]; float t3 = atan(d3.x, d3.y) - dz / alt * 0.9 + al * an * (tr ? 0.75 : 1.05) * (0.6 + 0.5 * ga) - (tr ? si * 1.05 : 0.0);
  vec2 H0 = TRONCO(uJ[j]), T = F + l3 * vec2(sin(t3), cos(t3)), D = T - H0; float d = length(D), e = clamp(d, abs(l1 - l2) + 0.01, (l1 + l2) * 0.995); D *= e / max(d, 1e-4); float ca = clamp((l1 * l1 + e * e - l2 * l2) / (2.0 * l1 * e), -1.0, 1.0), a = atan(D.y, D.x) + (tr ? acos(ca) : -acos(ca)); vec2 H1 = H0 + l1 * vec2(cos(a), sin(a)), H2 = H0 + D;
  #define ANG(v) atan((v).y, (v).x)
  mat2 R1 = gira(a - ANG(uJ[j + 1] - uJ[j])), R2 = gira(ANG(H2 - H1) - ANG(uJ[j + 2] - uJ[j + 1])), R3 = gira(atan(d3.x, d3.y) - t3); vec3 w = aH.yzw; float w0 = 1.0 - w.x - w.y - w.z; vec2 r = p.zy, m = n.zy;
  p.zy = w0 * q0 + w.x * (H0 + R1 * (r - uJ[j])) + w.y * (H1 + R2 * (r - uJ[j + 1])) + w.z * (H2 + R3 * (r - uJ[j + 2])); n.zy = w0 * m0 + w.x * (R1 * m) + w.y * (R2 * m) + w.z * (R3 * m);
}
`;

const FS = LIT + /* glsl */ `
in vec3 vN, vW, vO, vR; flat in float vK, vV; uniform float uEsp;
float man(vec3 o, float k){ return texture(uNoiseT, o.zy * k + o.x * 0.7).g; }
float elip(vec3 o, vec3 c, vec3 r){ return 1.0 - smoothstep(0.75, 1.15, length((o - c) / r)); }
void main(){
  vec3 o = vO, n = normalize(vN), r = normalize(vR), a; float ax = abs(o.x), ro = 0.92, sp = 0.05, ao = 0.72 + 0.28 * smoothstep(-0.9, 0.3, r.y), fu = 1.0; int k = int(vK + 0.5), e = int(uEsp + 0.5);
  if (e == 0) { // rebeco de invierno: casi negro, con la cara y la garganta claras y el antifaz
    a = mix(vec3(0.040, 0.026, 0.019), vec3(0.088, 0.058, 0.040), smoothstep(-0.2, 0.7, man(o, 1.9) - 0.25 + r.y * 0.2)); a = mix(a, vec3(0.022, 0.016, 0.013), smoothstep(0.40, 0.30, o.y)); a = mix(a, vec3(0.018, 0.013, 0.011), smoothstep(0.03, 0.012, ax) * step(0.55, r.y) * step(o.z, 0.42));
    vec3 cla = vec3(0.46, 0.36, 0.25); a = mix(a, cla, elip(o, vec3(0.0, 0.86, 0.52), vec3(0.058, 0.13, 0.075))); a = mix(a, cla, elip(o, vec3(0.0, 0.60, -0.52), vec3(0.075, 0.11, 0.075)));
    float car = smoothstep(0.470, 0.525, o.z - (o.y - 1.0) * 0.25) * smoothstep(0.885, 0.93, o.y + (o.z - 0.55) * 0.3); if (car > 0.0) { vec2 s = o.zy - vec2(0.585, 1.052), u = normalize(vec2(0.18, -0.10)); float t = clamp(dot(s, u), -0.07, 0.17), b = 1.0 - smoothstep(0.016, 0.026, distance(s, u * t)); a = mix(a, mix(cla * (0.9 + 0.2 * smoothstep(1.02, 0.98, o.y)), vec3(0.030, 0.020, 0.015), max(b * smoothstep(0.012, 0.022, ax), smoothstep(1.080, 1.105, o.y))), car); } }
  else if (e == 1) { a = mix(vec3(0.46, 0.155, 0.032), vec3(0.30, 0.085, 0.022), smoothstep(0.35, 0.75, man(o, 3.0)) * step(-0.25, o.z)); vec3 bl = vec3(0.62, 0.59, 0.55); a = mix(a, bl, smoothstep(-0.35, -0.75, r.y) * step(0.12, o.y)); a = mix(a, bl, max(elip(o, vec3(0.0, 0.34, 0.27), vec3(0.055, 0.075, 0.075)), smoothstep(0.450, 0.432, o.y + (o.z - 0.40) * 0.25) * smoothstep(0.285, 0.345, o.z + (o.y - 0.42) * 0.5) * smoothstep(0.36, 0.39, o.y))); a = mix(a, bl, smoothstep(-0.585, -0.625, o.z)); a = mix(a, vec3(0.018, 0.014, 0.013), max(smoothstep(0.185, 0.135, o.y) * step(-0.24, o.z), step(0.515, o.y) * step(r.z, 0.1))); }
  else if (e == 2) { fu = 0.45; a = vec3(0.70, 0.71, 0.73) * (0.92 + 0.16 * man(o, 5.0)); a = mix(a, vec3(0.32, 0.29, 0.26), 0.55 * elip(o, vec3(0.0, 0.275, 0.225), vec3(0.05, 0.03, 0.04))); a = mix(a, vec3(0.012), smoothstep(0.405, 0.415, o.y)); }
  else if (e == 3) { vec3 bl = vec3(0.60, 0.575, 0.535), ca = mix(vec3(0.30, 0.105, 0.030), vec3(0.17, 0.055, 0.020), smoothstep(0.3, 0.7, man(o, 2.3))); float w = (man(o, 2.0) - 0.5) * 0.22; a = mix(bl, ca, smoothstep(0.50, 0.58, o.y + w + 0.10 * r.y - 0.25 * smoothstep(0.12, 0.30, o.z)) * step(o.z, 0.40)); a = mix(a, bl, smoothstep(0.17, 0.25, o.z + w * 0.6) * step(o.z, 0.40)); a = mix(a, bl, smoothstep(-0.60, -0.68, o.z));
    float car = smoothstep(0.43, 0.47, o.z - (o.y - 0.85) * 0.35) * smoothstep(0.74, 0.79, o.y + (o.z - 0.55) * 0.15); if (car > 0.0) { float lis = smoothstep(0.036, 0.020, ax - 0.03 * smoothstep(0.90, 0.98, o.y)) * smoothstep(0.52, 0.56, o.z), mor = smoothstep(0.615, 0.655, o.z + w * 0.15); vec3 b = mix(ca, bl, max(lis, mor)); b = mix(b, vec3(0.022, 0.016, 0.014), 0.90 * max(elip(o, vec3(sign(o.x) * 0.076, 0.882, 0.598), vec3(0.036, 0.034, 0.050)), max(smoothstep(0.785, 0.765, o.y) * smoothstep(0.64, 0.67, o.z) * smoothstep(0.012, 0.03, ax) * 0.8, smoothstep(0.150, 0.165, ax) * 0.8))); a = mix(a, b, car); } }
  else { a = mix(vec3(0.016, 0.018, 0.024), vec3(0.66, 0.66, 0.66), smoothstep(0.10, 0.45, r.z) * smoothstep(0.135, 0.115, ax) * step(o.y, 0.60)); a = mix(a, vec3(0.80, 0.40, 0.03), elip(o, vec3(sign(o.x) * 0.060, 0.665, 0.020), vec3(0.030, 0.042, 0.036)) + 0.55 * elip(o, vec3(0.0, 0.565, 0.10), vec3(0.09, 0.04, 0.05))); ro = 0.8; sp = 0.08; fu = 0.25; }
  float h = texture(uNoiseT, vec2(o.x * 9.0 + o.y * 7.0, o.z * 2.2 - o.y * 1.4)).r + texture(uNoiseT, vec2(o.x * 17.0 + o.y * 15.0, o.z * 5.0)).g * 0.6; n = normalize(n + fu * 0.22 * (h - 0.8) * vec3(1.0, 0.6, -0.7)); a *= mix(1.0, 0.66 + 0.42 * h, fu); vec3 luz = vec3(0.0), V = normalize(uCam - vW);
  if (k == ${CUERNO}) { a = e == 4 ? (o.y > 0.6 ? vec3(0.42, 0.16, 0.03) : vec3(0.03, 0.028, 0.03)) : vec3(0.016, 0.014, 0.013); ro = 0.4; sp = 0.35; fu = 0.0; } else if (k == ${OJO}) { a = vec3(0.012, 0.008, 0.006); ro = 0.05; sp = 0.95; fu = 0.0; luz = uSunCol * 0.10 * smoothstep(0.90, 0.97, dot(n, normalize(V + vec3(0.25, 0.75, 0.0)))) + vec3(0.55, 1.0, 0.45) * uNight * uHead.w * pow(max(dot(normalize(uHead.xyz - vW), n), 0.0), 3.0) * (e == 4 ? 0.0 : 1.4); }
  else if (k == ${MADERA}) { float t = fract(atan(o.y - 0.462, o.z - 0.600) * 1.5915); a = mix(vec3(0.33, 0.165, 0.062), vec3(0.19, 0.085, 0.030), man(o.yxz * vec3(1.0, 3.0, 1.0), 2.0)) * (0.55 + 0.45 * smoothstep(0.0, 0.09, min(t, 1.0 - t))); float x = max(1.0 - smoothstep(0.005, 0.010, abs(o.x)), 1.0 - smoothstep(0.005, 0.010, abs(o.y - 0.468))) * step(abs(o.x), 0.024) * step(abs(o.y - 0.468), 0.024) * step(0.62, o.z); a = mix(a, vec3(0.70, 0.02, 0.02), x); ro = 0.5; sp = 0.2; fu = 0.0; } else if (k == ${LENGUA}) { a = vec3(0.62, 0.16, 0.15); ro = 0.35; sp = 0.3; fu = 0.0; } else if (k == ${CUERO}) { a = vec3(0.42, 0.030, 0.022); ro = 0.5; sp = 0.22; fu = 0.0; } else if (k == ${METAL}) { a = vec3(0.50, 0.36, 0.13); ro = 0.22; sp = 0.8; fu = 0.0; }
  vec3 c = lit(a * (0.92 + 0.16 * vV), n, vW, 1.0, ao, ro, sp, fu * 0.35) + luz; c += (uZen * 0.5 + uSunCol * 0.06) * fu * (a + 0.04) * pow(1.0 - max(dot(n, V), 0.0), 3.0) * ao; outColor = finish(applyFog(c, vW), 1.0);
}`;

/** Un lote por especie: con detalle de cerca, ligero de lejos y la sombra siempre ligera. Solo se dibujan los animales apuntados en el fotograma. */
export class Bicho {
  constructor(nombre) {
    const F = (this.f = FICHAS[nombre]), z = (a) => new THREE.Vector2(a[1], a[0]), [cerca, lejos] = hecho('figura', figura, nombre).map(geometria); this.nombre = nombre; this.group = new THREE.Group();
    const uniforms = { uEsp: { value: F.n }, uJ: { value: [...F.J, ...F.K].map(z) }, uZ: { value: [z(F.cu), z(F.ca), z(F.co), z(F.or), new THREE.Vector2(...F.zan), new THREE.Vector2(...F.alza), new THREE.Vector2(F.salto, F.alt)] }, uE: { value: new THREE.Vector3(F.x, F.trote, F.sienta) } };
    const m = mat({ uniforms, vs: VS + 'out vec3 vN, vW, vO, vR; flat out float vK, vV; void main(){ vec3 p, n; posa(p, n); vec4 w = instanceMatrix * vec4(p, 1.0); vW = w.xyz; vN = mat3(instanceMatrix) * n; vO = position; vR = normal; vK = aK.w; vV = fract(instanceMatrix[1][1] * 7.3); gl_Position = projectionMatrix * viewMatrix * w; }', fs: FS });
    const d = mat({ uniforms, side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, defines: { SHADOWS: 0 }, vs: VS + 'void main(){ vec3 p, n; posa(p, n); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p, 1.0); }', fs: 'void main(){ outColor = vec4(1.0); }' });
    this.lotes = [cerca, lejos].map((g) => { const A = [16, 4, 4].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(F.max * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; }), s = new THREE.BufferGeometry(); for (const k in lejos.attributes) s.setAttribute(k, lejos.attributes[k]); s.setIndex(lejos.index); const L = [[g, m], [s, d]].map(([ge, ma], i) => { ge.setAttribute('iG', A[1]); ge.setAttribute('iE', A[2]); const o = new THREE.InstancedMesh(ge, ma, F.max); o.instanceMatrix = A[0]; o.frustumCulled = false; o.visible = false; if (i) o.layers.set(SHADOW_LAYER); this.group.add(o); return o; }); return { A, L, n: 0 }; });
  }
  begin() { for (const l of this.lotes) l.n = 0; }
  /** m: matriz; fase; marcha 0 quieto, 1 al paso, 2 al galope; cuello (cabeceo) y giro de la cabeza; pendiente a lo largo y a lo ancho; sentado; cola. */
  pon(m, lejos, fase, marcha, cuello, giro, lar, anc, sentado, cola) { const l = this.lotes[lejos ? 1 : 0]; if (l.n >= this.f.max) return; const i = l.n++, [M, g, e] = l.A.map((a) => a.array), o = i * 4; m.toArray(M, i * 16); g[o] = fase; g[o + 1] = marcha; g[o + 2] = cuello; g[o + 3] = giro; e[o] = lar; e[o + 1] = anc; e[o + 2] = sentado; e[o + 3] = cola; }
  end() { for (const l of this.lotes) { for (const o of l.L) { o.visible = l.n > 0; o.count = l.n; } if (l.n) for (const a of l.A) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * a.itemSize); a.needsUpdate = true; } } }
}
