// Decodificador PNG propio: evita que el navegador altere los datos (gestión de color, anti-fingerprinting).
export async function decodePNG(buffer) {
  const u8 = new Uint8Array(buffer), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let o = 8, width = 0, height = 0, type = 0;
  const parts = [];
  while (o < u8.length) {
    const len = dv.getUint32(o), name = String.fromCharCode(u8[o + 4], u8[o + 5], u8[o + 6], u8[o + 7]);
    if (name === 'IHDR') { width = dv.getUint32(o + 8); height = dv.getUint32(o + 12); type = u8[o + 17]; }
    else if (name === 'IDAT') parts.push(u8.subarray(o + 8, o + 8 + len));
    else if (name === 'IEND') break;
    o += 12 + len;
  }
  const channels = { 0: 1, 2: 3, 6: 4 }[type];
  const stream = new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'));
  const raw = new Uint8Array(await new Response(stream).arrayBuffer());
  const stride = width * channels, data = new Uint8Array(stride * height), bpp = channels;
  // Cada canal va por su cuenta, con el vecino de la izquierda y los de arriba ya en la mano: es lo que más se repite de toda la carga.
  const cero = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const s = y * (stride + 1) + 1, f = raw[s - 1], d = y * stride, U = y ? data : cero, u = y ? d - stride : 0; if (!f) { data.set(raw.subarray(s, s + stride), d); continue; }
    for (let k = 0; k < bpp; k++) {
      let a = 0, c = 0;
      if (f === 1) for (let x = k; x < stride; x += bpp) data[d + x] = a = (raw[s + x] + a) & 255;
      else if (f === 2) for (let x = k; x < stride; x += bpp) data[d + x] = raw[s + x] + U[u + x];
      else if (f === 3) for (let x = k; x < stride; x += bpp) data[d + x] = a = (raw[s + x] + ((a + U[u + x]) >> 1)) & 255;
      else for (let x = k; x < stride; x += bpp) {
        const b = U[u + x], p = b - c, q = a - c, pa = p < 0 ? -p : p, pb = q < 0 ? -q : q, r = p + q, pc = r < 0 ? -r : r;
        data[d + x] = a = (raw[s + x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; c = b;
      }
    }
  }
  return { width, height, channels, data };
}
