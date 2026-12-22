// Sombras en dos cascadas: una nítida alrededor del jugador y otra amplia para el bosque.
import { THREE, U, mat } from './shared.js';

// Capa 1: en ambas cascadas; 2: solo en la nítida; 3: solo en la amplia.
export const SHADOW_LAYER = 1, SHADOW_NEAR = 2, SHADOW_FAR = 3;

export class Shadows {
  constructor(size = 2048) {
    this.setSize(size);
    this.r = [30, 260];
    this.cam = [0, 1].map((i) => {
      const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1600);
      c.layers.set(SHADOW_LAYER);
      c.layers.enable(i ? SHADOW_FAR : SHADOW_NEAR);
      return c;
    });
    this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.t = new THREE.Vector3(); this.x = new THREE.Vector3(); this.y = new THREE.Vector3();
    this.frame = 0;
    this.enabled = 2;
  }
  setSize(size) {
    if (this.rt) this.rt.forEach((r) => { r.depthTexture.dispose(); r.dispose(); });
    this.size = size;
    this.rt = [0, 1].map(() => {
      const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
      d.compareFunction = THREE.LessEqualCompare;
      d.minFilter = d.magFilter = THREE.LinearFilter;
      return new THREE.WebGLRenderTarget(size, size, { depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    });
    U.uSM0.value = this.rt[0].depthTexture; U.uSM1.value = this.rt[1].depthTexture;
    U.uSMp.value.set(1 / size, 1 / size, 1, 1);
  }
  render(renderer, scene, focus, sun) {
    if (!this.enabled) return;
    this.frame++;
    for (let i = 0; i < this.enabled; i++) {
      if (i === 1 && this.frame % 2 && this.frame > 3) continue; // la amplia, en fotogramas alternos
      const r = this.r[i], c = this.cam[i], D = 800;
      c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = D * 2;
      c.updateProjectionMatrix();
      // Encaja el centro en la rejilla de texeles para que las sombras no tiemblen.
      this.x.crossVectors(new THREE.Vector3(0, 1, 0), sun).normalize();
      this.y.crossVectors(sun, this.x);
      const px = (2 * r) / this.size, fx = focus.dot(this.x), fy = focus.dot(this.y);
      this.t.copy(focus).addScaledVector(this.x, Math.round(fx / px) * px - fx).addScaledVector(this.y, Math.round(fy / px) * px - fy);
      c.position.copy(this.t).addScaledVector(sun, D);
      c.up.set(0, 1, 0);
      c.lookAt(this.t);
      c.updateMatrixWorld(true);
      renderer.setRenderTarget(this.rt[i]);
      renderer.clear(false, true, false);
      renderer.render(scene, c);
      (i ? U.uSV1 : U.uSV0).value.multiplyMatrices(this.bias, this.pm(c));
    }
    renderer.setRenderTarget(null);
  }
  pm(c) { return new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); }
}

let basic = null, skinned = null;
const depthFS = 'void main(){ outColor = vec4(1.0); }';
export const depthMaterial = () => (basic ||= mat({
  side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
  vs: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fs: depthFS,
}));
export const depthSkinned = () => (skinned ||= mat({
  side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
  vs: `#include <skinning_pars_vertex>
  void main(){
    #include <skinbase_vertex>
    vec3 transformed = position;
    #include <skinning_vertex>
    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
  }`, fs: depthFS,
}));

/** Añade un gemelo que solo ven las cámaras de sombra. */
export function castShadow(mesh, material) {
  let t;
  if (mesh.isSkinnedMesh) {
    t = new THREE.SkinnedMesh(mesh.geometry, material || depthSkinned());
    t.bind(mesh.skeleton, mesh.bindMatrix);
    t.bindMode = mesh.bindMode;
  } else t = new THREE.Mesh(mesh.geometry, material || depthMaterial());
  t.frustumCulled = mesh.frustumCulled;
  t.layers.set(SHADOW_LAYER);
  mesh.add(t);
  mesh.userData.shadow = t;
  return mesh;
}
