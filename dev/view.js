// Banco de pruebas visual: monta el mundo sin juego y expone window.V para sacar capturas.
import * as THREE from '../vendor/three/three.module.min.js';
import { HeightField } from '../src/world/height.js';
import { makeTextures } from '../src/gfx/textures.js';
import { Terrain } from '../src/world/terrain.js';
import { Sky } from '../src/world/sky.js';
import { Light } from '../src/world/light.js';
import { Clouds } from '../src/world/clouds.js';
import { Shadows } from '../src/gfx/shadows.js';
import { Post } from '../src/gfx/post.js';
import { U } from '../src/gfx/shared.js';
import { vista } from '../src/gfx/vista.js';

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.autoClear = true;
document.body.appendChild(renderer.domElement);
const hf = await HeightField.load('../assets/world/');
const tx = makeTextures(hf.detail, hf.crag, hf.sierra); hf.roca = tx.relieve;
const scene = new THREE.Scene();
const terrain = new Terrain(hf, tx, renderer.capabilities.getMaxAnisotropy());
const light = new Light(hf), clouds = new Clouds(renderer, 1536, 384), sky = new Sky(light, clouds), shadows = new Shadows(2048), post = new Post(renderer);
scene.add(terrain.mesh, sky.mesh);
const cam = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 30000);
const V = (window.V = { THREE, U, hf, tx, scene, terrain, light, sky, clouds, shadows, post, cam, renderer, hooks: [], luego: [] }); // hooks: antes de encuadrar (pueden mover el foco); luego: ya con el encuadre hecho
V.shot = (x, z, up, yaw, pitch, hour = 9.5, fov = 62, weather = 'despejado') => {
  const y = hf.at(x, z) + up;
  light.setWeather(weather, true); light.setHour(hour);
  cam.position.set(x, y, z); cam.fov = fov; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
  cam.rotation.order = 'YXZ'; cam.rotation.set((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0); cam.updateMatrixWorld(true);
  V.frame();
};
V.frame = () => {
  U.uTime.value += 0.016; U.uCam.value.copy(cam.position);
  U.uFocus.value.set(110, 1500, 2300);
  const f = new THREE.Vector3(0, 0, -40).applyQuaternion(cam.quaternion).add(cam.position); f.y = hf.at(f.x, f.z);
  V.hooks.forEach((h) => h(cam, f));
  if (V.cl !== light.hour + light.weather) { V.cl = light.hour + light.weather; clouds.cut(); clouds.update(light, 0); }
  vista.mira(cam); shadows.nueva = true; shadows.apunta(f, light.sun, 27); V.luego.forEach((h) => h(cam));
  terrain.update(cam); sky.update(cam);
  scene.updateMatrixWorld(); shadows.render(renderer, scene);
  post.resize(innerWidth, innerHeight);
  const p = light.sun.clone().multiplyScalar(1e4).add(cam.position).project(cam), on = p.z < 1 && Math.abs(p.x) < 1.4 && Math.abs(p.y) < 1.4 && light.elev > -3;
  post.uSun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, on ? 0.07 : 0);
  renderer.setRenderTarget(post.rt); renderer.render(scene, cam);
  post.render();
};
if (window.extend) await window.extend(V);
V.ready = true;
