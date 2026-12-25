// Texturas procedurales (sin ningún archivo de imagen): nieve, roca, ruido, microrrelieve.
import { THREE } from './shared.js';
import { hecho, luego, encarga } from '../core/taller.js';
import { nieve, piedra, cordillera } from './cuentas.js';
import { DN, CRAG } from '../world/height.js';

function tex(data, w, h, fmt, type, { filter = THREE.LinearMipmapLinearFilter, wrap = THREE.RepeatWrapping, mips = true, aniso = 4 } = {}) {
  const t = new THREE.DataTexture(data, w, h, fmt, type);
  t.wrapS = t.wrapT = wrap;
  t.minFilter = filter;
  t.magFilter = filter === THREE.NearestFilter ? THREE.NearestFilter : THREE.LinearFilter;
  t.generateMipmaps = mips;
  t.anisotropy = aniso;
  if (data) t.needsUpdate = true;
  return t;
}
/** Textura que ya tiene sitio, para cuando lleguen sus datos. */
const llena = (t, d) => { t.image.data = d; t.needsUpdate = true; };

export function makeTextures(detail, crag, sierra = null) {
  const out = {};
  const B = THREE.UnsignedByteType, C = THREE.RGBAFormat, piel = tex(null, 512, 512, C, B, { aniso: 8 }), gris = tex(null, 256, 256, C, B), b = hecho('piedra', piedra);
  out.snow = piel; out.noise = gris; out.rock = tex(b.roca, 512, 512, C, B, { aniso: 8 }); out.relieve = b.relieve; luego((r) => { llena(piel, r.nieve); llena(gris, r.ruido); }, 'nieve', nieve);
  // Microrrelieve: altura (para la malla) y pendiente (para la luz).
  {
    const q = new Float32Array(DN * DN * 2); for (let i = 0; i < DN * DN; i++) { q[i * 2] = detail[i]; q[i * 2 + 1] = crag[i]; }
    out.detail = tex(q, DN, DN, THREE.RGFormat, THREE.FloatType, { filter: THREE.NearestFilter, mips: false, aniso: 1 });
    const d = new Uint8Array(DN * DN * 4), m = DN - 1, k = 2; // pendiente por metro: Δ/(2·0.25 m)
    const enc = (v) => Math.max(0, Math.min(255, 127.5 + v * 127.5));
    for (let y = 0; y < DN; y++) for (let x = 0; x < DN; x++) {
      const i = y * DN + x, l = y * DN + ((x - 1) & m), rr = y * DN + ((x + 1) & m), t = ((y - 1) & m) * DN + x, b = ((y + 1) & m) * DN + x;
      d[i * 4] = enc(((detail[rr] - detail[l]) * k) / 3); d[i * 4 + 1] = enc(((detail[b] - detail[t]) * k) / 3);
      d[i * 4 + 2] = enc(((crag[rr] - crag[l]) * k * CRAG) / 4); d[i * 4 + 3] = enc(((crag[b] - crag[t]) * k * CRAG) / 4);
    }
    out.detSlope = tex(d, DN, DN, THREE.RGBAFormat, THREE.UnsignedByteType, { aniso: 8 });
  }
  // Sierra que rodea el mapa. R = altura (m), GB = pendiente, A = hueco/cresta a dos escalas.
  const s = (out.sierra = tex(null, 1024, 1024, C, THREE.HalfFloatType, { aniso: 8 })); if (sierra) encarga(20, (d) => llena(s, d), 'cordillera', cordillera, sierra, FAR_H);
  return out;
}
export const FAR_H = 1050; // altura máxima que añade la sierra exterior
export { tex };
