// Niveles de calidad y resolución adaptable: el juego se ajusta solo hasta ir fluido.
import { setDefines, U } from '../gfx/shared.js';
import { clamp } from '../core/util.js';
import { VP } from '../core/pantalla.js';

export const TIERS = {
  baja: { name: 'Baja', dpr: 1, min: 0.55, msaa: 0, r0: 70, fine: 0, near: 42, far: 1250, matas: [26, 0.6], trees: 0.55, shadow: 1024, casc: 1, parts: 0.4, snow: 2200, trail: 1024, hq: 0, crowd: 0.4, amb: 5, rays: false, cloud: [1024, 256, 40] },
  media: { name: 'Media', dpr: 1.25, min: 0.6, msaa: 2, r0: 84, fine: 1, near: 60, far: 1750, matas: [38, 0.85], trees: 0.8, shadow: 1536, casc: 2, parts: 0.7, snow: 6000, trail: 1536, hq: 1, crowd: 0.7, amb: 8, rays: true, cloud: [1792, 448, 60] },
  alta: { name: 'Alta', dpr: 1.5, min: 0.7, msaa: 4, r0: 112, fine: 2, near: 85, far: 2300, matas: [48, 1], trees: 1, shadow: 2048, casc: 2, parts: 1, snow: 11000, trail: 2048, hq: 2, crowd: 1, amb: 11, rays: true, cloud: [2560, 640, 80] },
  ultra: { name: 'Ultra', dpr: 2, min: 0.8, msaa: 4, r0: 150, fine: 3, near: 120, far: 3000, matas: [62, 1], trees: 1, shadow: 3072, casc: 2, parts: 1.35, snow: 15000, trail: 2048, hq: 2, crowd: 1, amb: 14, rays: true, cloud: [3584, 896, 100] },
};
const ORDER = ['baja', 'media', 'alta', 'ultra'];

/** Elige un punto de partida según el aparato. */
export function guess(renderer) {
  let g = ''; try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); g = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).toLowerCase(); } catch { /* sin datos */ }
  const touch = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) return 'baja';
  if (touch) return /apple|adreno \(tm\) [78]|adreno 7|mali-g7[1-9]|immortalis/.test(g) ? 'media' : 'baja';
  if (/rtx|radeon rx [67]|radeon rx 9|apple m[2-9]|arc\(tm\) [ab]|gtx 1[06][678]0/.test(g)) return 'alta';
  if (/gtx|radeon|apple|iris|arc|nvidia|geforce/.test(g)) return 'media';
  return /intel|uhd|hd graphics/.test(g) ? 'baja' : 'media';
}

export class Quality {
  constructor(G) { this.G = G; this.auto = true; this.scale = 1; this.id = 'media'; this.acc = 0; this.n = 0; this.t = 0; this.slow = 0; this.fast = 0; this.warm = 4; this.ms = 16; this.cap = 0; }
  /** mode: 'auto' o un nivel concreto. */
  set(mode) { this.auto = mode === 'auto'; const id = this.auto ? guess(this.G.renderer) : mode; this.cap = this.auto ? ORDER.indexOf(id) + 1 : ORDER.indexOf(id); this.apply(TIERS[id] ? id : 'media'); this.scale = 1; }
  apply(id) {
    const q = (this.q = TIERS[id]), G = this.G; this.id = id; this.warm = 3; this.slow = this.fast = 0;
    G.post.samples = q.msaa; G.post.w = 0; G.post.rays2 = q.rays; G.terrain.setDetail(q.r0, q.fine); G.forest.setRange(q.near, q.far, q.trees); G.matas.setRange(...q.matas); G.props.rockNear = q.hq ? 420 : 0; G.shadows.enabled = q.casc; if (G.shadows.size !== q.shadow) G.shadows.setSize(q.shadow); G.parts.k = q.parts; G.snow.k = q.snow / G.snow.n; if (G.trails.size !== q.trail) G.trails.setSize(q.trail);
    G.clouds.setSize(...q.cloud); G.trails.dirty = 2; setDefines({ HQ: q.hq, SHADOWS: q.casc }); G.riders.near = q.hq ? 16 : 9; this.resize(); void U;
  }
  resize() {
    const G = this.G, w = VP.w, h = VP.h, d = clamp(Math.min(devicePixelRatio || 1, this.q.dpr), 0.5, 2) * this.scale; G.renderer.setPixelRatio(d); G.renderer.setSize(w, h); G.camera.aspect = w / h; G.camera.updateProjectionMatrix(); G.pw = Math.max(2, Math.floor(w * d)); G.ph = Math.max(2, Math.floor(h * d));
  }
  /** Mide el tiempo real entre fotogramas y ajusta primero la resolución y luego el nivel. */
  tick(ms) {
    if (ms > 250) return; // pestaña oculta o carga
    this.ms += (ms - this.ms) * 0.05; if (this.warm > 0) { this.warm -= ms / 1000; return; }
    this.acc += ms; this.n++; if (this.n < 40) return; const m = this.acc / this.n; this.acc = this.n = 0;
    if (!this.auto) return;
    if (m > 21) {
      this.fast = 0; if (this.scale > this.q.min + 0.01) { this.scale = Math.max(this.q.min, this.scale * clamp(17.5 / m, 0.72, 0.94)); this.resize(); } else if (++this.slow > 2) { const i = ORDER.indexOf(this.id); if (i > 0) { this.cap = i - 1; this.apply(ORDER[i - 1]); this.scale = 0.9; this.resize(); } }
    } else if (m < 17.4) {
      this.slow = 0; if (this.scale < 0.99) { if (++this.fast > 3) { this.fast = 0; this.scale = Math.min(1, this.scale * 1.07); this.resize(); } } else if (m < 11 && ++this.fast > 8) { const i = ORDER.indexOf(this.id); if (i < this.cap && i < 3) { this.apply(ORDER[i + 1]); } this.fast = 0; }
    }
  }
}
