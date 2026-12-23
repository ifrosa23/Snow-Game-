// Bóveda celeste: degradado, sol, nubes y, de noche, luna, estrellas, Vía Láctea, aurora y alguna fugaz. Se dibuja al fondo, tras lo opaco.
import { THREE, mat } from '../gfx/shared.js';
import { LUNA } from './light.js';
import { EVENTS } from '../game/events.js';

const v3 = (a) => `vec3(${a.map((v) => v.toFixed(5)).join(', ')})`, uni = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// La Vía Láctea arranca del horizonte por donde caen casi todas las bajadas (el sur) y sube recostada hacia el oeste, lejos de la luna. VP = punto del horizonte, VT = por dónde sube, VN = el lado de arriba.
const AZ = -3 * Math.PI / 180, IN = 61 * Math.PI / 180, VP = [Math.sin(AZ), 0, Math.cos(AZ)], VT = [-Math.cos(AZ) * Math.cos(IN), Math.sin(IN), Math.sin(AZ) * Math.cos(IN)], VN = cruz(VT, VP);
// La luna: hacia dónde está y qué tiene a la derecha y arriba quien la mira, girada como cuando sale por el sureste.
const MD = uni(LUNA), mr = uni(cruz(MD, [0, 1, 0])), mu = cruz(mr, MD), GI = 0.55, MR = mr.map((v, i) => v * Math.cos(GI) + mu[i] * Math.sin(GI)), MU = mr.map((v, i) => -v * Math.sin(GI) + mu[i] * Math.cos(GI));
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const NOCTURNAS = EVENTS.filter((e) => e.hour > 19.8 || e.hour < 5).map((e) => e.hour);

export class Sky {
  constructor(light, clouds) {
    this.light = light; this.clouds = clouds;
    this.uInv = { value: new THREE.Matrix4() };
    this.uCloud = { value: 0.3 };
    this.uSunReal = { value: new THREE.Vector3() };
    this.uAurora = { value: 0 }; this.fuerza = null; this.noche = (Math.random() * 97) | 0; this.antes = 12; // aurora: cuánta hay ahora; la de cada noche sale de su número
    this.uFugA = { value: new THREE.Vector4(0, 1, 0, 0) }; this.uFugB = { value: new THREE.Vector4(0, 1, 0, 0) }; this.fug = { t: 9, dur: 1, falta: 12 }; // estrella fugaz: de dónde a dónde, por dónde va y cuánto brilla
    this.uOca = { value: new THREE.Vector4(0, 1, 0, 0) }; // arco del crepúsculo: rumbo del sol ya puesto, cuánto ha bajado (0..1) y fuerza
    this.uVia = { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) }; this.uVia.value.needsUpdate = true;
    this.uCirros = { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }; this.uCirros.value.needsUpdate = true; // sin nubes altas hasta que llegue su dibujo
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.material = mat({
      uniforms: { uInv: this.uInv, uCloud: this.uCloud, uSunReal: this.uSunReal, uAurora: this.uAurora, uCirros: this.uCirros, uVia: this.uVia, uFugA: this.uFugA, uFugB: this.uFugB, uOca: this.uOca, uDome0: clouds.uDome0, uDome1: clouds.uDome1, uDomeK: clouds.uDomeK, uCielo: clouds.uWind },
      depthWrite: false,
      vs: /* glsl */ `
      uniform mat4 uInv;
      out vec3 vD;
      void main(){
        vec4 a = uInv * vec4(position.xy, 1.0, 1.0);
        vD = a.xyz / a.w - uCam;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
      fs: /* glsl */ `
      uniform float uCloud, uAurora, uDomeK; uniform sampler2D uDome0, uDome1, uCirros, uVia; uniform vec4 uFugA, uFugB, uOca;
      uniform vec3 uSunReal;
      uniform vec2 uCielo;
      in vec3 vD;
      vec4 dome(sampler2D t, vec2 uv){
      #if HQ
        vec2 r = vec2(textureSize(t, 0)), p = uv * r - 0.5, f = fract(p), a = floor(p) + 0.5; // B-spline con cuatro lecturas: se lleva el punteado de la marcha
        vec2 f2 = f * f, f3 = f2 * f, w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, h0 = (a - 1.0 + w1 / g0) / r, h1 = (a + 1.0 + w3 / g1) / r;
        return (textureLod(t, h0, 0.0) * g0.x + textureLod(t, vec2(h1.x, h0.y), 0.0) * g1.x) * g0.y + (textureLod(t, vec2(h0.x, h1.y), 0.0) * g0.x + textureLod(t, h1, 0.0) * g1.x) * g1.y;
      #else
        return textureLod(t, uv, 0.0);
      #endif
      }
      // Cirros: mechones que el viento estira a siete kilómetros sobre la estación. Vienen dibujados en una baldosa sin costura (tools/gen-cirros.py); aquí se tienden, se borran por zonas para que no se note que se repite y se leen con el tamaño real del píxel.
      vec2 cirroXZ(vec3 d, out float tc){ const float R = 6.371e6; float y = max(d.y, 0.004); tc = R * (-y + sqrt(y * y + 14000.0 / R)); return d.xz * tc / 65000.0 + uCielo * 0.56; }
      vec2 cirrus(vec2 q, vec2 gx, vec2 gy, float y, float tc){ // x = opacidad, y = lejanía
        float zona = textureLod(uNoiseT, q * 0.31 + 0.2, 3.0).g + 0.5 * textureLod(uNoiseT, q * 0.83 + 0.6, 3.0).r;
        return vec2(textureGrad(uCirros, q, gx, gy).r * (0.14 + 0.52 * smoothstep(0.62, 0.84, zona)) * smoothstep(0.0, 0.16, y), tc * 0.35 / 60000.0);
      }
      // Estrellas: como mucho una por casilla de una malla tendida sobre las caras de un cubo. Muchas flojas y pocas brillantes, como en el cielo. px = lo que abarca un píxel: el punto mide siempre lo mismo en pantalla, así no parpadea al girar la vista.
      vec3 cubo(vec3 d){ vec3 a = abs(d); return a.y > max(a.x, a.z) ? vec3(d.xz / a.y, 1.0) : a.x > a.z ? vec3(d.zy / a.x, d.x > 0.0 ? 2.0 : 3.0) : vec3(d.xy / a.z, d.z > 0.0 ? 4.0 : 5.0); }
      vec3 estrellas(vec3 u, float px, float N, float flojo, float dens, float tit){
        vec2 p = u.xy, a = abs(p), q = p * (1.3476 - 0.3476 * a) * N, k = floor(q); vec3 h = hash32(k + u.z * 131.7 + N); if (h.z > dens) return vec3(0.0); // casillas del mismo tamaño en el centro y en las esquinas
        h.z /= dens; float m = 0.10 + 0.20 * smoothstep(0.05, 0.0, h.z); vec2 e = (q - k - m - (1.0 - 2.0 * m) * h.xy) / (N * px * (1.3476 - 0.6952 * a)); float w = 1.0 / (1.0 + dot(p, p)), t = dot(p, e) * w, r2 = max(dot(e, e) * w - t * t, 0.0); // distancia en píxeles
        if (r2 > 90.0) return vec3(0.0);
        vec2 g = hash32(k * 1.7 + u.z * 57.3 + 9.0).xy; float f = flojo * min(pow(h.z, -0.88), 130.0) * (1.0 + tit * sin(uTime * (3.0 + 6.0 * g.x) + g.y * 40.0));
        vec3 c = mix(mix(vec3(1.0, 0.70, 0.46), vec3(1.0, 0.96, 0.92), smoothstep(0.0, 0.38, g.x)), vec3(0.66, 0.80, 1.0), smoothstep(0.50, 1.0, g.x));
        return c * f * (exp(-1.75 * r2) + 0.040 * smoothstep(0.2, 3.0, f) * exp(-sqrt(r2) * 0.42) * smoothstep(90.0, 30.0, r2));
      }
      // Cortinas de aurora: el borde de abajo ondea y se pliega, los rayos suben de él y el color pasa del verde al violeta con la altura.
      vec3 aurora(vec3 d){
        float az = atan(d.x, d.z); vec3 s = vec3(0.0);
        for (int i = 0; i < 2; i++) {
          float f = float(i), t = uTime * (0.0060 + 0.0025 * f), a = textureLod(uNoiseT, vec2(az * 0.085 + f * 0.41 + t * 0.20, 0.17 + f * 0.37 + t * 0.12), 0.0).r - 0.5, b = textureLod(uNoiseT, vec2(az * 0.33 - t * 0.55 + f * 0.53, 0.63 + f * 0.21 + t * 0.2), 0.0).g - 0.5, u = az + a * 0.5 + b * 0.30;
          float x = d.y - (mix(0.15, 0.27, f) + a * 0.26 + b * 0.075), ra = textureLod(uNoiseT, vec2(u * 1.1 + t * 0.9, 0.31 + f * 0.4 + t * 0.35), 0.0).b, fi = textureLod(uNoiseT, vec2(u * 2.7 - t * 1.4, 0.77 + f * 0.13), 0.7).b, r = smoothstep(0.28, 0.76, ra);
          float I = smoothstep(-0.014, 0.018, x) * exp(-max(x, 0.0) / (0.045 + 0.135 * r)) * (0.18 + 0.82 * r) * (0.55 + 0.9 * fi) * smoothstep(0.30, 0.62, textureLod(uNoiseT, vec2(az * 0.060 + f * 0.29 + t * 0.5, 0.45 + f * 0.31), 0.0).r);
          s += I * (1.0 - 0.45 * f) * mix(mix(vec3(0.10, 0.95, 0.42), vec3(0.09, 0.62, 0.55), smoothstep(0.02, 0.11, x)), vec3(0.42, 0.18, 0.80), smoothstep(0.07, 0.27, x));
        }
        return s * smoothstep(0.03, 0.12, d.y) * smoothstep(-0.55, 0.25, d.z);
      }
      // Cara de la luna. q = sitio en el disco (derecha, arriba); fino = cuánto detalle cabe en los píxeles que ocupa. Los mares y los cráteres con rayos van donde están de verdad.
      float mar(vec2 q, vec2 c, float r){ return smoothstep(1.18, 0.55, length(q - c) / r); }
      float luna(vec2 q, float fino){
        vec4 n = textureLod(uNoiseT, q * 0.13 + 0.4, 1.0), n2 = textureLod(uNoiseT, q * 0.50 + 0.1, 0.0); vec2 p = q + (n.rg - 0.5) * 0.26 + (n2.gb - 0.5) * 0.10 * fino;
        float m = mar(p, vec2(-0.28, 0.50), 0.36); m += mar(p, vec2(0.27, 0.45), 0.23); m += mar(p, vec2(0.44, 0.15), 0.28); m += 0.9 * mar(p, vec2(0.79, 0.29), 0.14); m += 0.9 * mar(p, vec2(0.71, -0.08), 0.20); m += 0.8 * mar(p, vec2(0.54, -0.27), 0.13);
        m += 0.8 * mar(p * vec2(1.3, 1.0), vec2(-0.82, 0.16), 0.46); m += 0.7 * mar(p, vec2(-0.57, -0.40), 0.15); m += 0.8 * mar(p, vec2(-0.22, -0.33), 0.27); m += 0.5 * mar(p * vec2(0.45, 1.0), vec2(-0.02, 0.81), 0.12); m = min(m, 1.0);
        vec2 y = q - vec2(-0.13, -0.70), k1 = q - vec2(-0.33, 0.17), k2 = q - vec2(-0.68, 0.40); float l = length(y), ra = smoothstep(0.50, 0.78, textureLod(uNoiseT, vec2(atan(y.y, y.x) * 0.80, 0.33), 0.0).b) * exp(-l * 2.2);
        return 0.88 - 0.46 * m * (0.9 + 0.5 * (n.g - 0.5)) + (0.20 * (n2.r - 0.5) + 0.30 * (n2.b - 0.5) * (1.0 - 0.7 * m)) * fino + 0.20 * ra + 0.16 * exp(-l * l * 120.0) + 0.26 * exp(-dot(k1, k1) * 130.0) + 0.24 * exp(-dot(k2, k2) * 260.0);
      }
      // Arco del crepúsculo: sobre el horizonte por donde se fue el sol, rojo abajo, luego amarillo y por último un verde azulado que se pierde en la noche. Baja y se estrecha según se hunde el sol.
      vec3 ocaso(vec3 d){
        float a = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), uOca.xy), t = max(d.y, 0.0) / mix(0.34, 0.105, uOca.z), az = pow(a, 2.0 + 5.0 * uOca.z);
        return uOca.w * az * (vec3(1.0, 0.34, 0.09) * exp(-t * 4.2) + vec3(0.62, 0.40, 0.15) * exp(-t * 1.9) + vec3(0.07, 0.14, 0.17) * exp(-t * 0.8));
      }
      // Lo que solo hay de noche. clr = lo que dejan ver las nubes; vuelve sumado al cielo.
      vec3 noche(vec3 c, vec3 d, float px, float clr){
        float up = max(d.y, 0.0), osc = uNight * smoothstep(0.075, 0.010, dot(c, vec3(0.27, 0.60, 0.13))), vis = 1.0 - smoothstep(0.5, 0.85, uCloud); // osc: hasta que el cielo no está oscuro no salen
        c *= 1.0 - osc * (0.14 + 0.44 * smoothstep(0.0, 0.42, up)); // la bóveda queda más oscura que la nieve a la que alumbra la luna
        // Lejos, las luces de los pueblos del llano; y el velo del propio aire.
        float ho = exp(-up * 8.5), ll = max(dot(normalize(d.xz + 1e-5), vec2(-0.50, 0.866)), 0.0); c += osc * (ho * vec3(0.0010, 0.0017, 0.0021) + exp(-up * 15.0) * vec3(0.0062, 0.0049, 0.0026) * ll * ll * ll * ll);
        if (clr > 0.02 && d.y > -0.02 && osc > 0.01) {
          vec3 ex = exp(-vec3(0.70, 0.82, 1.00) * 0.095 / (up + 0.045)) * osc * clr; // cerca del horizonte el aire se come la luz, la azul antes
          float la = dot(d, ${v3(VN)}); vec3 e = vec3(0.0); float br = 0.0;
          if (abs(la) < 0.42) { vec3 t = textureLod(uVia, vec2((atan(dot(d, ${v3(VT)}), dot(d, ${v3(VP)})) + 0.1745329) / 3.4906585, 0.5 - la / 0.8452365), max(log2(px * float(textureSize(uVia, 0).x) * 0.2865) - 0.4, 0.0)).rgb; t *= t; br = t.g; t = mix(vec3(dot(t, vec3(0.34, 0.46, 0.20))), t, 0.66); e = t * (0.030 + 0.044 * t) * (0.36 + 0.64 * smoothstep(0.04, 0.21, up)); }
          float ti = 0.55 * (1.0 - smoothstep(0.04, 0.30, up)); vec3 u = cubo(d); e += estrellas(u, px, 19.0, 0.021, 0.52, ti) + estrellas(u, px, 61.0, 0.0125, 0.20 + 0.60 * br, 0.0);
          if (uFugB.w > 0.0) { vec3 ab = uFugB.xyz - uFugA.xyz; float l2 = dot(ab, ab), x = dot(d - uFugA.xyz, ab) / l2, y = length(d - uFugA.xyz - ab * x) / px, k = uFugA.w - x; if (k > 0.0) e += vec3(0.82, 0.93, 1.0) * uFugB.w * exp(-y * y * 0.8) * exp(-k * 4.6) * smoothstep(0.0, 0.05, x) * smoothstep(-0.0, 0.012, k); }
          c += e * ex;
          if (uAurora > 0.01) c += aurora(d) * 0.055 * uAurora * osc * clr;
        }
        float cm = dot(d, ${v3(MD)});
        if (cm > 0.2 && uNight > 0.1) {
          const float R = 0.0170; float th = length(d - ${v3(MD)}), lu = uNight * uNight * vis;
          c += vec3(0.55, 0.66, 0.86) * lu * (0.0046 * exp(-th * 3.4) + 0.015 * exp(-th * 15.0) + 0.060 * exp(-max(th - R, 0.0) * 62.0)) * mix(0.35, 1.0, clr);
          if (th < R * 1.2 + px) {
            vec2 q = vec2(dot(d, ${v3(MR)}), dot(d, ${v3(MU)})) / R; float w = px / R, r = length(q), z = sqrt(max(0.0, 1.0 - r * r)), a = smoothstep(1.0 + 0.7 * w, 1.0 - 0.7 * w, r), li = dot(vec3(q, z), normalize(vec3(0.62, -0.30, 0.72)));
            c = mix(c, vec3(0.345, 0.335, 0.315) * (luna(q, smoothstep(0.16, 0.03, w)) * pow(smoothstep(-0.03, 0.50, li), 0.8) + 0.010), a * lu * mix(clr, 1.0, 0.12));
          }
        }
        return c;
      }
      void main(){
        vec3 d = normalize(vD), px_ = dFdx(d), py_ = dFdy(d); float tc; vec2 cq = cirroXZ(d, tc), cx = dFdx(cq), cy = dFdy(cq);
        vec3 c = skyBase(d);
        float up = max(d.y, 0.0);
        // Nubes con volumen, ya calculadas en la cúpula: r = sol, g = luz del cielo, b = lejanía, a = opacidad
        vec4 k = vec4(0.0); float fade = smoothstep(0.0005, 0.035, d.y), fina = 0.0;
        if (d.y > 0.0005) {
          vec2 q = d.xz / (d.y + 0.22), uv = vec2(atan(d.x, d.z) / 6.2831853 + 0.5, sqrt(d.y));
          // Borde con bultos por debajo de la resolución de la cúpula
          vec4 n1 = texture(uNoiseT, q * 0.83 + uTime * 0.0002), n2 = texture(uNoiseT, q * 2.6 - uTime * 0.0003); vec2 f = n1.ba - 0.5, g = n2.gb - 0.5; f.x = f.y * 0.6 + g.x * 0.4;
          uv += (f * 0.0016 + g * 0.0009) * vec2(1.0 / max(0.35, sqrt(1.0 - d.y * d.y)), 1.8);
          k = mix(dome(uDome0, uv), dome(uDome1, uv), uDomeK);
          if (k.a > 0.001) { fina = smoothstep(1.0, 0.35, k.a); float er = 0.06 + 0.60 * abs(n1.g - 0.5) + 0.50 * abs(n2.r - 0.5), a = smoothstep(er * (1.0 - 0.7 * uNight), er + 0.62 + 0.25 * uNight, k.a); k.rg *= a / k.a; k.a = a; }
          vec2 ci = cirrus(cq, cx, cy, d.y, tc) * vec2((1.0 - k.a) * (1.0 - uNight * (1.0 - 0.5 * smoothstep(0.12, 0.40, d.y))), 1.0); float A = k.a + ci.x; k.b = (k.b * k.a + ci.y * ci.x) / max(A, 1e-3); k.r += ci.x * 0.80; k.g += ci.x * 0.55; k.a = A; k *= fade;
        }
        float clr = (1.0 - k.a) * (1.0 - k.a);
        vec3 oc = uOca.w > 0.0 ? ocaso(d) : vec3(0.0); c += oc;
        if (uNight > 0.02) c = noche(c, d, max(length(px_), length(py_)), clr);
        // Sol
        float cs = dot(d, uSunReal);
        float vis = 1.0 - smoothstep(0.5, 0.85, uCloud);
        if (uSunReal.y > -0.12) {
          float disc = smoothstep(0.99986, 0.99993, cs);
          c += uGlow * vis * clr * (disc * 26.0 + pow(max(cs, 0.0), 900.0) * 2.2 + pow(max(cs, 0.0), 90.0) * 0.22) * smoothstep(-0.10, 0.02, uSunReal.y);
        }
        if (k.a > 0.0) {
          float s = max(dot(d, uSunDir), 0.0), hg = 0.55 + 0.75 * pow(s, 5.0) + 2.6 * pow(s, 60.0) * (1.0 - k.a * 0.85), grey = smoothstep(0.45, 0.95, uCloud);
          if (uNight > 0.02) { float l = min(k.r / max(k.a, 1e-3), 1.0); hg = mix(hg, 0.12 + 0.30 * pow(s, 4.0) + l * l * (0.30 + 1.3 * pow(s, 7.0)) + fina * 0.8 * pow(s, 9.0) + 5.0 * pow(s, 200.0) * (1.0 - k.a * 0.80), uNight); } // con luna, el cuerpo de la nube queda en silueta y se enciende el lado que le da la cara; cerca de ella, también lo que es fino
          vec3 amb = mix(mix(uHor, uZen, 0.25) * 0.92 + uBounce * 0.25, vec3(dot(uHor, vec3(0.33))) * vec3(1.50, 1.54, 1.60), grey * 0.9);
          vec3 cc = uSunCol * k.r * hg * mix(0.66, 0.50, grey) + uGlow * k.r * pow(s, 9.0) * 0.8 + amb * k.g * mix(1.18, 0.95, grey);
          cc += oc * k.a * (0.10 + 1.05 * fina); // a contraluz del ocaso, encendidas por donde son finas
          float z = k.b / max(fade, 1e-3), hz = 1.0 - exp(-z * 1.9 - z * z * 3.0); c = c * (1.0 - k.a) + mix(cc, skyBase(d) * k.a, hz * 0.85);
        }
        c = mix(c, fogColor(d), uWhite * 0.85 * smoothstep(0.9, 0.0, up));
        if (uLzN > 0.5 && uLuces > 0.01) c += haces(d, 4000.0);
        outColor = finish(c, k.a > 0.01 ? 1.0 : 1.0 + uNight); // de noche, el alfa del cielo limpio va marcado (> 1,5) para que al alisar bordes se puedan dejar en paz las estrellas
      }`,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 900;
    this.m = new THREE.Matrix4();
  }
  /** Baja los dibujos de los cirros y de la Vía Láctea; a la mitad en los aparatos justos de memoria. */
  async carga(base = '', mitad = false) {
    const trae = async (f, w, h) => {
      const b = await (await fetch(base + 'assets/cielo/' + f)).blob(); let i = null; if (typeof createImageBitmap === 'function') try { i = await createImageBitmap(b, mitad ? { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' } : {}); } catch { /* sin reescalado: va entera por el camino de siempre */ }
      if (!i) { const u = URL.createObjectURL(b); i = new Image(); i.src = u; await i.decode(); URL.revokeObjectURL(u); }
      const t = new THREE.Texture(i); t.minFilter = THREE.LinearMipmapLinearFilter; t.flipY = false; t.needsUpdate = true; return t;
    };
    await Promise.all([trae('cirros.jpg', 1024, 1024).then((t) => { t.format = THREE.RedFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.unpackAlignment = 1; this.uCirros.value = t; }), trae('vialactea.jpg', 1024, 256).then((t) => { this.uVia.value = t; })]);
  }
  update(camera) {
    this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.uInv.value.copy(this.m).invert();
    this.uCloud.value = this.light.w.cloud;
    const S = this.uSunReal.value, el = this.light.constructor.sunAt(this.light.hour, S), h = Math.hypot(S.x, S.z) || 1; this.uOca.value.set(S.x / h, S.z / h, sm(-3, -15, el), 0.42 * sm(1, -5, el) * Math.exp((Math.min(el, -4.5) + 4.5) / 3.5) * sm(-17.5, -14, el) * (1 - sm(0.45, 0.9, this.light.w.cloud))); this._noche(camera);
  }
  /** Aurora y fugaces. Una de cada tres noches hay aurora, y siempre en las pruebas nocturnas. */
  _noche(camera) {
    const L = this.light, h = L.hour, t = performance.now() / 1000, dt = Math.min(0.1, Math.max(0, t - (this.reloj ?? t))), F = this.fug, A = this.uFugA.value, B = this.uFugB.value; this.reloj = t; if (h >= 12 && this.antes < 12) this.noche++; this.antes = h;
    const r = Math.abs(Math.sin(this.noche * 127.1 + 3.7) * 43758.5453) % 1, hay = this.fuerza ?? (L.rate === 0 && NOCTURNAS.includes(h) ? 0.9 : r < 0.34 ? 0.55 + r * 1.3 : 0);
    this.uAurora.value = hay * Math.min(1, Math.max(0, (-9 - L.elev) / 5)) * Math.min(1, Math.max(0, (0.7 - L.w.cloud) / 0.3));
    F.t += dt; if (F.t < F.dur) { A.w = (F.t / F.dur) * 1.35; B.w = 1.7 * Math.min(1, F.t * 12) * Math.min(1, (F.dur - F.t) * 5); return; } B.w = 0;
    if (L.night < 0.98 || L.w.cloud > 0.6 || (F.falta -= dt) > 0) return;
    // Sale dentro de lo que se está mirando, cayendo de lado.
    const R = Math.random, e = camera.matrixWorld.elements, az = Math.atan2(-e[8], -e[10]) + (R() - 0.5) * 1.1, el = 0.20 + R() * 0.40, g = (0.12 + R() * 0.16) * (R() < 0.5 ? -1 : 1), b = el - 0.05 - R() * 0.09;
    A.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el), 0); B.set(Math.sin(az + g) * Math.cos(b), Math.sin(b), Math.cos(az + g) * Math.cos(b), 0); F.t = 0; F.dur = 0.45 + R() * 0.5; F.falta = 18 + R() * 45;
  }
}
