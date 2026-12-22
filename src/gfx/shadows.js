// Sombras en dos cascadas: una nítida alrededor del jugador y otra amplia para el bosque.
import { THREE, U, mat } from './shared.js';
import { vista } from './vista.js';

// Capa 1: en ambas cascadas; 2: solo en la nítida; 3: solo en la amplia.
export const SHADOW_LAYER = 1, SHADOW_NEAR = 2, SHADOW_FAR = 3;
const ARRIBA = new THREE.Vector3(0, 1, 0), PM = new THREE.Matrix4();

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
    this.frame = 0; this.toca1 = false;
    this.enabled = 2;
  }
  setSize(size) {
    if (this.rt) this.rt.forEach((r) => { r.depthTexture.dispose(); r.dispose(); });
    this.size = size; this.hecha1 = false;
    this.rt = [0, 1].map(() => {
      const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
      d.compareFunction = THREE.LessEqualCompare;
      d.minFilter = d.magFilter = THREE.LinearFilter;
      return new THREE.WebGLRenderTarget(size, size, { depthTexture: d, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); // el color no se usa: un canal basta
    });
    U.uSM0.value = this.rt[0].depthTexture; U.uSM1.value = this.rt[1].depthTexture;
    U.uSMp.value.set(1 / size, 1 / size, 1, 1);
  }
  /** Encara las dos cascadas a lo que se mira; `cerca` es el medio lado de la nítida. Va antes de decidir qué se dibuja. */
  apunta(focus, sun, cerca) {
    this.r[0] = cerca; this.frame++;
    this.x.crossVectors(ARRIBA, sun).normalize(); this.y.crossVectors(sun, this.x);
    for (let i = 0; i < 2; i++) {
      const v = vista.sombra[i]; v.on = false; if (i >= this.enabled) continue;
      if (i === 1 && this.frame % 2 && this.frame > 3) { this.toca1 = false; continue; } // la amplia, en fotogramas alternos
      if (i) this.toca1 = true;
      const r = this.r[i], c = this.cam[i], D = 800;
      c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = D * 2; c.updateProjectionMatrix();
      // Encaja el centro en la rejilla de texeles para que las sombras no tiemblen.
      const px = (2 * r) / this.size, fx = focus.dot(this.x), fy = focus.dot(this.y);
      this.t.copy(focus).addScaledVector(this.x, Math.round(fx / px) * px - fx).addScaledVector(this.y, Math.round(fy / px) * px - fy);
      vista.caja(i, this.t, this.x, this.y, r);
      c.position.copy(this.t).addScaledVector(sun, D); c.lookAt(this.t); c.updateMatrixWorld(true);
    }
  }
  render(renderer, scene) {
    for (let i = 0; i < this.enabled; i++) {
      if (i === 1 && !this.toca1 && this.hecha1) continue; if (i) this.hecha1 = true; // recién creada no puede quedarse sin dibujar
      const c = this.cam[i]; renderer.setRenderTarget(this.rt[i]); renderer.render(scene, c);
      (i ? U.uSV1 : U.uSV0).value.multiplyMatrices(this.bias, PM.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    }
    renderer.setRenderTarget(null);
  }
}

let basic = null, skinned = null, copias = null;
const depthFS = 'void main(){ outColor = vec4(1.0); }';
export const depthMaterial = () => (basic ||= mat({
  side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
  vs: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fs: depthFS,
}));
/** Lo mismo para mallas con copias. */
export const depthInst = () => (copias ||= mat({ side: THREE.DoubleSide, colorWrite: false, defines: { SHADOWS: 0 }, vs: 'void main(){ gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }', fs: depthFS }));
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
