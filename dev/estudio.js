// Estudio de personajes: suelo de nieve llano y luz fija, sin montaña. Arranca en un par de segundos y sirve para mirar cuerpos, ropa y posturas de cerca.
import * as THREE from '../vendor/three/three.module.min.js';
import { makeTextures } from '../src/gfx/textures.js';
import { Shadows } from '../src/gfx/shadows.js';
import { Post } from '../src/gfx/post.js';
import { U, mat, LIT } from '../src/gfx/shared.js';
import { vista } from '../src/gfx/vista.js';
import { Riders } from '../src/rider/riders.js';
import { OUTFITS, randomOutfit } from '../src/rider/outfits.js';
import { World } from '../src/game/world.js';
import { Rider } from '../src/game/physics.js';
import { cargaCaras, CARAS } from '../src/rider/cara.js';
import { cargaPelo } from '../src/rider/pelo.js';
import { cargaRopa } from '../src/rider/ropa.js';

const Q = new URLSearchParams(location.search), calidad = +(Q.get('hq') ?? 2);
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; document.body.appendChild(renderer.domElement);
const cero = new Float32Array(1024 * 1024), tx = makeTextures(cero, cero);
const una = (d, f, t) => { const x = new THREE.DataTexture(d, 1, 1, f, t); x.needsUpdate = true; return x; };
U.uNoiseT.value = tx.noise; U.uSnowT.value = tx.snow; U.uShadT.value = una(new Float32Array([-1e4, -1e4]), THREE.RGFormat, THREE.FloatType);
for (const k of ['uSlopeT', 'uMaskT', 'uDetSlopeT', 'uRockT', 'uTrail0', 'uTrail1', 'uLampT']) U[k].value = una(new Uint8Array([0, 0, 0, 255]), THREE.RGBAFormat, THREE.UnsignedByteType);
// Luces medidas en el juego.
const LUZ = {
  dia: { uSunDir: [0.512, 0.4172, 0.7509], uSunCol: [3.36, 2.98, 2.52], uZen: [0.0665, 0.2353, 0.6647], uSkyK: [1.12, 1.46, 1.74], uHor: [0.6416, 0.871, 1.1534], uGlow: [1.05, 0.90, 0.67], uBounce: [0.4247, 0.4593, 0.5316], uExposure: 0.39 },
  nubes: { uSunDir: [0.1612, 0.5815, 0.7974], uSunCol: [2.78, 2.55, 2.25], uZen: [0.1591, 0.3131, 0.714], uSkyK: [1.13, 1.42, 1.65], uHor: [0.6776, 0.914, 1.1985], uGlow: [0.77, 0.71, 0.58], uBounce: [0.4766, 0.522, 0.5981], uExposure: 0.38 },
  noche: { uSunDir: [0.452, 0.6673, 0.5919], uSunCol: [0.1, 0.15, 0.27], uZen: [0.006, 0.012, 0.035], uSkyK: [1.2, 1.2, 1.2], uHor: [0.024, 0.042, 0.099], uGlow: [0.02, 0.03, 0.06], uBounce: [0.012, 0.018, 0.034], uExposure: 2.1 },
};
LUZ.contra = { ...LUZ.dia, uSunDir: [-0.45, 0.32, -0.83] }; LUZ.sombra = { ...LUZ.dia, uSunCol: [0.02, 0.02, 0.02], uExposure: 0.62 };
U.uFog.value.set(1e-6, 0.0016, 1050, 1e-6); U.uCloudS.value.set(0, 0, 2, 0);

await Promise.all([cargaCaras('../'), cargaPelo('../'), Q.get('ropa') === '0' ? 0 : cargaRopa('../')]);
const plano = { ride: () => 0, at: () => 0, base: () => 0, deck: () => -1e9, mask: () => 0, onLake: () => false, isIce: () => false, featureAt: () => null, features: [], onDeck: { s: 0, sa: 0, ca: 1 }, normal: (x, z, e, o) => o.set(0, 1, 0), world: {} };
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 0.1, 2000), shadows = new Shadows(2048), post = new Post(renderer), W = new World(plano, null, null), t0 = performance.now(), R = new Riders(48); console.warn('personajes', (performance.now() - t0) | 0, 'ms');
const suelo = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), mat({ vs: 'out vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fs: LIT + 'in vec3 vW; void main(){ vec4 s = texture(uSnowT, vW.xz * 0.22); vec3 n = normalize(vec3(-(s.r - 0.5) * 0.5, 1.0, -(s.g - 0.5) * 0.5)); outColor = finish(applyFog(lit(vec3(0.80, 0.83, 0.88), n, vW, 0.0, 0.9 + 0.1 * s.b, 0.9, 0.03, 0.2), vW), 1.0); }' }));
const cielo = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat({ side: THREE.BackSide, depthWrite: false, vs: 'out vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + uCam, 1.0); }', fs: LIT + 'in vec3 vW; void main(){ outColor = finish(skyBase(normalize(vW)), 1.0); }' }));
suelo.frustumCulled = cielo.frustumCulled = false; suelo.renderOrder = 3; cielo.renderOrder = 4; scene.add(cielo, suelo, R.group);

const V = (window.V = { THREE, U, R, W, OUTFITS, randomOutfit, CARAS, scene, cam, renderer, post, shadows, t: 3, f: new THREE.Vector3(0, 1, 0) });
/** Congela a alguien en una postura. set: campos de Rider; set.in: mandos; set.v0: velocidad; set.t0: instante (sin él, la animación avanza segundo y medio); set.gesto: función. */
V.pose = (sport, x, z, yaw, set = {}, outfit = 'valle', up = 0) => {
  const r = new Rider(W, { sport }), { in: I, v0, t0, T, ...f } = set; r.place(x, z, yaw, v0 ?? 9, up > 1.5 ? up : null); r.p.set(x, up, z); Object.assign(r, f); Object.assign(r.in, I || {});
  if (r.mode === 'air') { r.F0.copy(r.q); r.predict(); r._airQ(); r.pred.T = T ?? 0.9; }
  const s = R.add(r, typeof outfit === 'string' ? OUTFITS[outfit] : outfit); for (let i = 0; i < 90; i++) s.av.update(r, 1 / 60, (t0 ?? 3) + (t0 === undefined ? i / 60 : 0)); s.can = r.canopy; if (V.cara) V.cara(s); return s;
};
V.clear = () => { for (const s of [...R.slots]) R.remove(s); };
V.luz = (n) => { const L = LUZ[n] || LUZ.dia; for (const k in L) { const u = U[k]; if (typeof L[k] === 'number') u.value = L[k]; else u.value.set(...L[k]); } };
V.orbit = (x, z, up, dist, ang, el, fov = 35) => { const a = (ang * Math.PI) / 180, e = (el * Math.PI) / 180; cam.position.set(x + Math.sin(a) * Math.cos(e) * dist, up + Math.sin(e) * dist, z + Math.cos(a) * Math.cos(e) * dist); cam.fov = fov; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); V.f.set(x, up, z); cam.lookAt(V.f); cam.updateMatrixWorld(true); };
V.frame = () => {
  U.uTime.value += 0.016; U.uCam.value.copy(cam.position); U.uFocus.value.copy(V.f); const sol = U.uSunDir.value;
  vista.mira(cam); shadows.nueva = true; shadows.apunta(V.f, sol, 6); R.update(1e-5, V.t, cam, innerHeight); scene.updateMatrixWorld(); shadows.render(renderer, scene);
  post.resize(innerWidth, innerHeight); renderer.setRenderTarget(post.rt); renderer.render(scene, cam); post.render(); return renderer.info.render.triangles;
};
V.luz('dia'); V.ready = true;
