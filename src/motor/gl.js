// El motor gráfico. Una sola pasada, directa a la pantalla: ni imágenes intermedias ni efectos encima, que es lo que ahoga a un móvil.
// Lo que comparten todos los programas (cámara, luz, niebla) va en un bloque que se manda una vez por imagen; cada textura tiene su sitio fijo y no se vuelve a enganchar.

/** Contexto y ventajas del aparato. */
export const M = { gl: null, multi: null, w: 1, h: 1, dibujos: 0, tris: 0, vert: 0 };

/** Sitio de cada textura. */
const SITIO = { uMapa: 0, uAlt: 1, uCrudo: 2, uArb: 3, uRuido: 4, uSolar: 5, uPista: 6, uHueso: 7, uLetras: 8, uPincel: 9, uNieve: 10, uRoca: 11 };

// ----- Lo que comparten los programas: 4 números por renglón
const RENGLON = ['uVP', 'uVP1', 'uVP2', 'uVP3', 'uCam', 'uSol', 'uLuz', 'uSom', 'uBru', 'uBrs', 'uCen', 'uHor', 'uFoc', 'uFod', 'uT', 'uMun', 'uCal', 'uVer', 'uDer', 'uArr', 'uMed'], sitio = Object.fromEntries(RENGLON.map((k, i) => [k, i * 4]));
export const marco = new Float32Array(RENGLON.length * 4);
export function pon(k, x, y, z, w) { const o = sitio[k]; marco[o] = x; marco[o + 1] = y; marco[o + 2] = z; marco[o + 3] = w; }
export const lee = (k, i) => marco[sitio[k] + i];
const BLOQUE = `layout(std140) uniform Marco { highp mat4 uVP; ${RENGLON.slice(4).map((k) => `highp vec4 ${k};`).join(' ')} };\n`;
// uCam: ojo y radianes que abarca un píxel · uSol: hacia la luz y cuánta llega · uLuz, uSom: por lo que se multiplica un color al sol y a la sombra (w: noche; w: —)
// uBru, uBrs: niebla lejos del sol y hacia él (w: espesor; w: espesor abajo) · uCen, uHor: cielo · uFoc, uFod: frontal (sitio y fuerza; dirección) · uT: segundos, viento x y z, nubes · uMun: cota mínima y paso del mapa, cota de la niebla baja, altura en que se deshace
// uCal: hasta dónde llegan los árboles de cerca, los medianos, los de lejos y las sombras · uVer: a quién se mira (x, y, z) y altura del ojo sobre el suelo · uDer, uArr: derecha y arriba de la cámara · uMed: el color vivo que sale justo donde la luz pasa a sombra

/** Luz y niebla. `dia`: de 0, sombra, a 1, sol de lleno, sin escalón; con el sol bajo el ojo se acostumbra y lo que apenas se ladea hacia él ya se enciende (uMed.w). `diap`, lo mismo con algo de relieve (b, de −0,5 a 0,5). */
export const LUZ = /* glsl */ `
float diap(vec3 n, float b){ return 1.0 - exp(-max(0.0, dot(n, uSol.xyz) + b * 0.12 + 0.03) * uMed.w); }
float dia(vec3 n){ return diap(n, 0.0); }
vec3 tinta(vec3 a, float k, float ny){ return a * (uSom.rgb * (0.74 + 0.26 * ny) * (1.0 - 0.55 * k) + uLuz.rgb * k + uMed.rgb * (k * (1.0 - k) * 4.0)); }
// Lo muy claro se aprieta en vez de cortarse: la nieve al sol conserva su forma.
vec3 tono(vec3 c){ vec3 x = max(c - 0.62, 0.0); return min(c, 0.62) + 0.38 * (1.0 - exp(-x / 0.38)); }
vec3 bruma(vec3 c, vec3 p){
  vec3 v = p - uCam.xyz; float d = length(v), b = exp(-max(0.0, (min(p.y, uCam.y) * 0.65 + max(p.y, uCam.y) * 0.35) - uMun.z) / uMun.w), s = max(0.0, dot(v, uSol.xyz) / max(d, 0.01)); s *= s; s *= s;
  return mix(tono(c), mix(uBru.rgb, uBrs.rgb, s), 1.0 - exp(-d * (uBru.w * (1.0 + 1.3 * s) + uBrs.w * b)));
}
/** Color de las copas. z: azar de cada árbol; o: cuánto otoño hay por aquí; y: de abajo (0) a la punta (1). */
vec3 hoja(float z, float o, float y){ vec3 v = mix(vec3(0.105, 0.190, 0.170), vec3(0.20, 0.300, 0.215), z), t = mix(vec3(0.34, 0.23, 0.15), vec3(0.52, 0.37, 0.20), z); return mix(vec3(0.060, 0.095, 0.105), mix(v, t, o * 0.8), smoothstep(-0.12, 0.78, y)); }
`;
/** El color de la nieve: casi blanca, con rodales más y menos compactos. La usan el suelo, las sombras y todo lo que lleva nieve encima. b: los anchos; c: los de cerca. */
export const NIEVE = /* glsl */ `
uniform sampler2D uPincel, uNieve;
vec2 brocha(vec2 p){ return vec2(texture(uNieve, vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6) / 61.0).b, texture(uNieve, p / 8.5).b); }
vec3 nieve(vec2 b){ return mix(vec3(0.865, 0.895, 0.945), vec3(0.965, 0.975, 0.985), smoothstep(0.15, 0.85, b.x * 0.6 + b.y * 0.4)); }
`;
/** Altura del suelo en la tarjeta: `alto` entre los cuatro puntos que lo rodean; `liso`, la misma curva que pisa la física. */
export const SUELO = /* glsl */ `
uniform highp usampler2D uAlt, uCrudo; uniform highp sampler2D uMapa, uSolar;
const float OX = -4094.0;
const ivec2 HUECO[6] = ivec2[6](ivec2(0, 0), ivec2(2049, 0), ivec2(2049, 1025), ivec2(2562, 1025), ivec2(2819, 1025), ivec2(2948, 1025));
int doble(int i, int n){ i = abs(i); return i > n ? 2 * n - i : i; }
float nudo(ivec2 q, int k){ int n = 2048 >> k; return uMun.x + uMun.y * float(texelFetch(uAlt, HUECO[k] + ivec2(doble(q.x, n), doble(q.y, n)), 0).r); }
float alto(vec2 p){ vec2 g = (p - OX) / 4.0, i = floor(g), f = g - i; ivec2 q = ivec2(i); return mix(mix(nudo(q, 0), nudo(q + ivec2(1, 0), 0), f.x), mix(nudo(q + ivec2(0, 1), 0), nudo(q + ivec2(1, 1), 0), f.x), f.y); }
int mir(int i){ i &= 4095; return i < 2048 ? i : 4095 - i; }
float liso(vec2 p){
  vec2 g = (p + 4096.0) / 4.0 - 0.5, i = floor(g), f = g - i, f2 = f * f, f3 = f2 * f; ivec2 q = ivec2(i);
  vec4 a = vec4(1.0 - 3.0 * f.x + 3.0 * f2.x - f3.x, 4.0 - 6.0 * f2.x + 3.0 * f3.x, 1.0 + 3.0 * f.x + 3.0 * f2.x - 3.0 * f3.x, f3.x) / 6.0, b = vec4(1.0 - 3.0 * f.y + 3.0 * f2.y - f3.y, 4.0 - 6.0 * f2.y + 3.0 * f3.y, 1.0 + 3.0 * f.y + 3.0 * f2.y - 3.0 * f3.y, f3.y) / 6.0;
  float s = 0.0; for (int j = 0; j < 4; j++) { int z = mir(q.y + j - 1); s += b[j] * dot(a, vec4(texelFetch(uCrudo, ivec2(mir(q.x - 1), z), 0).r, texelFetch(uCrudo, ivec2(mir(q.x), z), 0).r, texelFetch(uCrudo, ivec2(mir(q.x + 1), z), 0).r, texelFetch(uCrudo, ivec2(mir(q.x + 2), z), 0).r)); } return uMun.x + uMun.y * s;
}
vec2 cuesta(vec2 e){ e = e * 2.0 - 1.0; return 4.0 * e * abs(e); }
/** Pendientes (dh/dx, dh/dz) y tipo de suelo: positivo, roca; negativo, bosque. */
vec3 terreno(vec2 p){ vec3 m = textureLod(uMapa, p / 8192.0 + 0.5, 0.0).rgb; return vec3(cuesta(m.rg) * (1.0 - 2.0 * step(4096.0, abs(p))), m.b * 2.0 - 1.0); }
float solar(vec3 p){ vec2 s = textureLod(uSolar, p.xz / 8192.0 + 0.5, 0.0).rg; return mix(s.r, s.g, uSom.w); }
`;

const cabeza = (fs) => `#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;${fs ? '' : ''}\n${BLOQUE}`;
const lista = [], hechos = new Map();
/** Un programa. Se compila en segundo plano; `listos()` espera a que estén todos. */
export function programa(nombre, vs, fs, def = {}) {
  if (hechos.has(nombre)) return hechos.get(nombre); const { gl } = M, D = Object.entries(def).map(([k, v]) => `#define ${k} ${v}\n`).join(''), p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s], i) => { const o = gl.createShader(t); gl.shaderSource(o, cabeza(i) + D + (i ? 'layout(location=0) out highp vec4 sale;\n' : '') + s); gl.compileShader(o); gl.attachShader(p, o); return o; });
  gl.linkProgram(p); const P = { nombre, p, sh, u: {}, ok: false }; lista.push(P); hechos.set(nombre, P); return P;
}
function remata(P) {
  const { gl } = M; if (P.ok) return P; const { p } = P;
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${P.nombre}: ${gl.getProgramInfoLog(p)}\n${P.sh.map((s) => gl.getShaderInfoLog(s)).join('\n')}`);
  for (const s of P.sh) gl.deleteShader(s); P.sh = null; gl.useProgram(p); const b = gl.getUniformBlockIndex(p, 'Marco'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0);
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''), l = gl.getUniformLocation(p, a.name); if (!l) continue; if (k in SITIO) gl.uniform1i(l, SITIO[k]); else P.u[k] = l; }
  P.ok = true; return P;
}
/** Espera a que la tarjeta tenga todos los programas, sin parar la página; avanza(k) cuenta cómo va. */
export async function listos(avanza = null) {
  const { gl } = M, e = gl.getExtension('KHR_parallel_shader_compile'); let van = 0;
  for (;;) {
    let n = 0; for (const P of lista) if (P.ok) n++; else if (!e || gl.getProgramParameter(P.p, e.COMPLETION_STATUS_KHR)) { remata(P); n++; }
    if (n > van) { van = n; await avanza?.(n / lista.length); } if (n === lista.length) return; await new Promise((r) => setTimeout(r, 8));
  }
}
export function usa(P) { if (!P.ok) remata(P); M.gl.useProgram(P.p); return P.u; }

// ----- Texturas y mallas
/** `t`: sitio (uMapa…). datos: vista de un búfer. */
export function textura(t, w, h, inte, formato, tipo, datos, { filtro = 'LINEAR', mips = false, borde = 'REPEAT', ani = 0 } = {}) {
  const { gl } = M, x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + SITIO[t]); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl[inte], w, h); if (datos) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl[formato], gl[tipo], datos); if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl[filtro]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl[filtro]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl[borde]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl[borde]);
  if (ani) { const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameteri(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, ani); } return x;
}
/** Cambia un trozo de la textura que vive en el sitio t. */
export function parche(t, x, y, w, h, formato, tipo, datos) { const { gl } = M; gl.activeTexture(gl.TEXTURE0 + SITIO[t]); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl[formato], gl[tipo], datos); }
export function bufer(datos, uso = 'STATIC_DRAW', donde = 'ARRAY_BUFFER') { const { gl } = M, b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl[donde], b); gl.bufferData(gl[donde], datos, gl[uso]); return b; }
/** Malla: atributos [sitio, búfer, cuántos, tipo, normalizado, paso, desde, por copia, entero]. */
export function malla(A, indices = null) {
  const { gl } = M, v = gl.createVertexArray(); gl.bindVertexArray(v);
  for (const [l, b, n, tipo = 'FLOAT', norm = false, paso = 0, desde = 0, cada = 0, entero = false] of A) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); if (entero) gl.vertexAttribIPointer(l, n, gl[tipo], paso, desde); else gl.vertexAttribPointer(l, n, gl[tipo], norm, paso, desde); if (cada) gl.vertexAttribDivisor(l, cada); }
  if (indices) { const i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW); v.ix = i; } v.bs = [...new Set(A.map((a) => a[1]))]; gl.bindVertexArray(null); return v;
}
/** Suelta una malla con sus búferes. */
export function tira(v) { const { gl } = M; for (const b of v.bs) gl.deleteBuffer(b); if (v.ix) gl.deleteBuffer(v.ix); gl.deleteVertexArray(v); }
/** Muchos tramos seguidos de una misma malla sin índices, en una sola orden si la tarjeta sabe. */
export function tramos(modo, desde, cuantos, n) {
  if (!n) return; const { gl } = M; for (let i = 0; i < n; i++) { M.tris += cuantos[i] / 3; M.vert += cuantos[i]; }
  if (M.multi) { M.multi.multiDrawArraysWEBGL(gl[modo], desde, 0, cuantos, 0, n); M.dibujos++; } else for (let i = 0; i < n; i++) { gl.drawArrays(gl[modo], desde[i], cuantos[i]); M.dibujos++; }
}
export function pinta(n, copias = 0, tipo = 'UNSIGNED_SHORT', desde = 0) { const { gl } = M; M.dibujos++; M.tris += (n / 3) * (copias || 1); if (copias) gl.drawElementsInstanced(gl.TRIANGLES, n, gl[tipo], desde, copias); else gl.drawElements(gl.TRIANGLES, n, gl[tipo], desde); }
export function puntos(n, copias = 0, modo = 'TRIANGLES', desde = 0) { const { gl } = M; M.dibujos++; M.vert += n * (copias || 1); M.tris += (modo === 'TRIANGLES' ? n / 3 : n - 2) * (copias || 1); if (copias) gl.drawArraysInstanced(gl[modo], desde, n, copias); else gl.drawArrays(gl[modo], desde, n); }

/** Mezcla con lo que ya hay pintado. '': tapa; 'velo': transparencia; 'sombra': se queda el más oscuro (dos sombras encimadas no oscurecen el doble); 'surco': aclara u oscurece (0,5 = nada); 'luz': suma. */
let mez = null; export function mezcla(k = '') {
  if (k === mez) return; mez = k; const { gl } = M; if (!k) { gl.disable(gl.BLEND); gl.depthMask(true); return; } gl.enable(gl.BLEND); gl.depthMask(false); gl.blendEquation(k === 'sombra' ? gl.MIN : gl.FUNC_ADD);
  if (k === 'velo') gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); else if (k === 'surco') gl.blendFuncSeparate(gl.DST_COLOR, gl.SRC_COLOR, gl.ZERO, gl.ONE); else gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
}
/** Lo pegado al suelo se dibuja un pelo más cerca para que no parpadee con él. */
export function pegado(on) { const { gl } = M; if (on) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -on); } else gl.disable(gl.POLYGON_OFFSET_FILL); }

let ubo = null;
/** Abre la tarjeta. Devuelve false si el navegador no sabe. */
export function abre(canvas, msaa = true) {
  const o = { alpha: false, antialias: msaa, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }, gl = (M.gl = canvas.getContext('webgl2', o)); if (!gl) return false;
  M.canvas = canvas; M.multi = gl.getExtension('WEBGL_multi_draw'); ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferData(gl.UNIFORM_BUFFER, marco.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE); mez = null; mezcla(''); return true;
}
export function tamano(w, h) { if (M.w !== w || M.h !== h || M.canvas.width !== w) { M.canvas.width = M.w = w; M.canvas.height = M.h = h; } }
/** Empieza una imagen: manda el bloque común y limpia. */
export function empieza() { const { gl } = M; M.dibujos = M.tris = M.vert = 0; gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, marco); gl.viewport(0, 0, M.w, M.h); mezcla(''); gl.clearColor(lee('uHor', 0), lee('uHor', 1), lee('uHor', 2), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }

/** Las texturas dibujadas de antemano: pinceladas para madera y piedra, y el relieve de la nieve y de la roca. */
export async function pincel(base = 'assets/') {
  const { gl } = M, e = gl.getExtension('EXT_texture_filter_anisotropic'); await Promise.all(['pincel', 'nieve', 'roca'].map(async (n) => {
    const b = await (await fetch(`${base}${n}.png`)).blob(), im = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + SITIO['u' + n[0].toUpperCase() + n.slice(1)]); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texStorage2D(gl.TEXTURE_2D, 10, gl.RGB8, 512, 512); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGB, gl.UNSIGNED_BYTE, im); im.close(); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (e) gl.texParameteri(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }));
}
