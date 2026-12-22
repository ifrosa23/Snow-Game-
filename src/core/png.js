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
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], s = y * (stride + 1) + 1, d = y * stride, u = d - stride;
    if (f === 0) data.set(raw.subarray(s, s + stride), d);
    else if (f === 1) for (let x = 0; x < stride; x++) data[d + x] = raw[s + x] + (x >= bpp ? data[d + x - bpp] : 0);
    else if (f === 2) for (let x = 0; x < stride; x++) data[d + x] = raw[s + x] + (y ? data[u + x] : 0);
    else if (f === 3) for (let x = 0; x < stride; x++) data[d + x] = raw[s + x] + (((x >= bpp ? data[d + x - bpp] : 0) + (y ? data[u + x] : 0)) >> 1);
    else for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? data[d + x - bpp] : 0, b = y ? data[u + x] : 0, c = x >= bpp && y ? data[u + x - bpp] : 0;
      const p = a + b - c, pa = p > a ? p - a : a - p, pb = p > b ? p - b : b - p, pc = p > c ? p - c : c - p;
      data[d + x] = raw[s + x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
    }
  }
  return { width, height, channels, data };
}
