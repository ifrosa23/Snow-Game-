// Estelas en el aire: humo de los cohetes y de las bengalas, y vapor en la punta de las alas.
// Cada tramo es una mancha gaussiana alargada en 3D, proyectada en pantalla: vista de lado forma un cordón y vista
// de frente, una bocanada densa. Se ensancha, deriva con el viento y se deshace sola en la GPU.
import { THREE, mat, ALUD_GLSL } from './shared.js';

const N = 12;
export const E = { HUMO: 0, VAPOR: 1 };
//             vida (s), cuánto se ensancha, densidad, remolino
const KIND = [[4.5, 2.7, 0.85, 1.0], [1.4, 2.2, 0.95, 0.12]];

export class Estelas {
  constructor(max = 5200) {
    this.max = max; this.i = 0; this.t = 0; this.lo = max; this.hi = 0; this.last = -1e3;
    this.a = new Float32Array(max * N); for (let i = 0; i < max; i++) this.a[i * N + 3] = -1e3;
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, N); this.buf.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    ['aA', 'aB', 'aC'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = max; this.uNow = { value: 0 };
    this.mesh = new THREE.Mesh(g, mat({
      uniforms: { uNow: this.uNow }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vs: ALUD_GLSL + /* glsl */ `
      in vec4 aA, aB, aC; uniform float uNow; // centro y nacimiento; dirección por largo y opacidad; grosor, color, azar y tipo
      const vec4 KI[2] = vec4[2](${KIND.map((k) => `vec4(${k.map((v) => v.toFixed(2)).join(',')})`).join(',')});
      out vec3 vW, vQ; flat out vec3 vA1, vA2, vC; flat out vec4 vK; flat out float vAl; uniform highp sampler2D uHeightT;
      void main(){
        vec4 K = KI[int(aC.w + 0.5)]; float age = uNow - aA.w, o = age / K.x;
        if (o >= 1.0 || age < -0.01) { gl_Position = vec4(3.0); return; }
        age = max(age, 0.0); vec3 p = aA.xyz, q = p * 0.23; float k = min(age, 4.0) * K.w;
        // Viento, ascenso suave y remolinos que crecen con la edad
        p += vec3(uWind.x * 0.5, 0.22, uWind.y * 0.5) * age;
        p += vec3(sin(q.y * 2.1 + q.z * 1.3 + uTime * 0.5), sin(q.x * 1.7 - q.z * 2.3 + uTime * 0.4), sin(q.x * 2.0 + q.y * 1.6 - uTime * 0.45)) * 0.18 * k;
        p += (fract(aC.z * vec3(17.13, 31.7, 57.9)) - 0.5) * 0.16 * k;
        float w = aC.x * (1.0 + K.y * pow(age, 0.72)) * (0.8 + 0.4 * fract(aC.z * 91.7)), L = length(aB.xyz);
        vec3 T = L > 1e-3 ? aB.xyz / L : vec3(0.0, 0.0, 1.0), V = uCam - p; float d = length(V); V /= max(d, 1e-3);
        float ct = dot(T, V), st; vec3 a1 = T - V * ct; st = length(a1); a1 = st > 0.02 ? a1 / st : normalize(cross(V, vec3(0.13, 1.0, 0.07)));
        float sl = max(L * 0.5, w), s1 = sqrt(sl * sl * st * st + w * w * ct * ct); vA1 = a1; vA2 = cross(V, a1);
        // La misma cantidad de humo repartida en más sitio: al ensancharse se transparenta. Mirando a lo largo se aligera para no tapar a quien la suelta.
        float tau = aB.w * K.z * L / max(s1, L * 0.5) * aC.x / w * (0.2 + 0.8 * sqrt(st)) * pow(1.0 - o, 0.9) * smoothstep(0.0, 0.12, age + 0.03);
        vW = p + (a1 * position.x * s1 + vA2 * position.y * w) * 2.3; vQ = vec3(position.xy * 2.3, s1 / w);
        ivec2 g = ivec2(floor((p.xz + 4096.0) / 4.0)) & 4095; g = ivec2(g.x < 2048 ? g.x : 4095 - g.x, g.y < 2048 ? g.y : 4095 - g.y);
        vC = vec3(mod(aC.y, 256.0), mod(floor(aC.y / 256.0), 256.0), floor(aC.y / 65536.0)) / 255.0; vC *= vC;
        vK = vec4(tau * smoothstep(0.3, 5.0, d - w), aC.z, o, max(1.0, p.y - texelFetch(uHeightT, g, 0).r)); vAl = aludVer(p.xz, vK.w);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: /* glsl */ `
      in vec3 vW, vQ; flat in vec3 vA1, vA2, vC; flat in vec4 vK; flat in float vAl;
      void main(){
        gAlud = vAl;
        vec2 q = vQ.xy, u = vec2(q.x * vQ.z, q.y), s = vec2(vK.y * 13.7, vK.y * 7.3); float r2 = dot(q, q);
        float n1 = texture(uNoiseT, u * 0.085 + s).g, n2 = texture(uNoiseT, u * 0.21 + s.yx).r, nz = n1 * 0.6 + n2 * 0.4;
        float a = vK.x * exp(-0.5 * max(0.0, r2 + (nz - 0.46) * (2.0 + 9.0 * vK.z))) * smoothstep(5.29, 3.2, r2); a = 1.0 - exp(-a);
        if (a < 0.004) discard;
        vec3 V = normalize(uCam - vW), n = normalize((vA1 * (q.x + (n2 - 0.5) * 2.0) + vA2 * (q.y + (n1 - 0.5) * 2.0)) * 0.55 + V * sqrt(max(0.05, 1.0 - r2 * 0.25)));
        float wr = sat((dot(n, uSunDir) + 0.7) / 1.7), bk = pow(max(dot(-V, uSunDir), 0.0), 5.0);
        vec3 c = vC * (uSunCol * mountainSun(vW.xz, vK.w) * (0.34 + 0.68 * wr * wr + bk * 0.8 * (1.0 - a)) + ambient(normalize(n + vec3(0.0, 0.4, 0.0)), 0.7 + 0.45 * nz) + headlamp(vW, V) * 0.6);
        outColor = vec4(finish(sinQuemar(applyFog(c, vW)), 1.0).rgb * a, a);
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 925; this.mesh.visible = false;
  }
  /** Alarga la estela `o` hasta (x,y,z). El último tramo se reescribe hasta que mide `paso`, así nunca queda separado de quien lo suelta. */
  line(o, x, y, z, w, col, al, paso, kind = 0) {
    if (!o.on) { o.on = true; o.x = x; o.y = y; o.z = z; o.k = -1; o.n = 0; return; }
    const dx = x - o.x, dy = y - o.y, dz = z - o.z, L = Math.hypot(dx, dy, dz); if (L > 45) { o.on = false; return; } if (L < 0.02) return;
    if (o.k < 0) { o.k = this.i; this.i = (this.i + 1) % this.max; this.a[o.k * N + 10] = Math.random(); }
    const k = o.k, a = this.a, i = k * N; o.n = Math.min(12, o.n + (L >= paso ? L : 0)); // entra poco a poco: nunca empieza con un corte
    a[i] = o.x + dx / 2; a[i + 1] = o.y + dy / 2; a[i + 2] = o.z + dz / 2; a[i + 3] = this.t; a[i + 4] = dx; a[i + 5] = dy; a[i + 6] = dz; a[i + 7] = al * Math.min(1, o.n / 12 + 0.02); a[i + 8] = w; a[i + 9] = col; a[i + 11] = kind;
    if (k < this.lo) this.lo = k; if (k + 1 > this.hi) this.hi = k + 1; this.last = this.t;
    if (L >= paso) { o.x = x; o.y = y; o.z = z; o.k = -1; }
  }
  clear() { for (let i = 0; i < this.max; i++) this.a[i * N + 3] = -1e3; this.lo = 0; this.hi = this.max; }
  update(dt) {
    this.t += dt; this.uNow.value = this.t; this.mesh.visible = this.t - this.last < KIND[0][0];
    if (this.hi > this.lo) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(this.lo * N, (this.hi - this.lo) * N); this.buf.needsUpdate = true; this.lo = this.max; this.hi = 0; }
  }
}
/** Color de humo: blanco teñido. Se guarda en un solo número (raíz cuadrada de cada canal, 8 bits). */
export const humo = (c, k = 0.7) => { const q = (v) => Math.round(Math.sqrt(Math.min(1, 0.86 * (1 - k) + v * k)) * 255); return q(c[0]) + q(c[1]) * 256 + q(c[2]) * 65536; };
