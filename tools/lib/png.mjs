// Codificador PNG mínimo (8 bits, gris / RGB / RGBA) con filtros adaptativos.
import zlib from 'node:zlib';

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  Buffer.from(data.buffer, data.byteOffset, data.length).copy(out, 8);
  out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
export function encodePNG(width, height, channels, data, { filter = 'auto' } = {}) {
  const colorType = { 1: 0, 3: 2, 4: 6 }[channels];
  const bpp = channels, stride = width * channels;
  const raw = new Uint8Array((stride + 1) * height);
  const cand = [0, 1, 2, 3, 4].map(() => new Uint8Array(stride));
  for (let y = 0; y < height; y++) {
    const o = y * stride, up = o - stride;
    let best = 0;
    if (filter === 'none') cand[0].set(data.subarray(o, o + stride));
    else {
      let bestSum = Infinity;
      for (let f = 0; f < 5; f++) {
        let sum = 0;
        const c = cand[f];
        for (let x = 0; x < stride; x++) {
          const v = data[o + x];
          const a = x >= bpp ? data[o + x - bpp] : 0;
          const b = y > 0 ? data[up + x] : 0;
          const d = x >= bpp && y > 0 ? data[up + x - bpp] : 0;
          let r;
          if (f === 0) r = v;
          else if (f === 1) r = v - a;
          else if (f === 2) r = v - b;
          else if (f === 3) r = v - ((a + b) >> 1);
          else {
            const p = a + b - d, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - d);
            r = v - (pa <= pb && pa <= pc ? a : pb <= pc ? b : d);
          }
          r &= 255;
          c[x] = r;
          sum += r < 128 ? r : 256 - r;
        }
        if (sum < bestSum) { bestSum = sum; best = f; }
      }
    }
    raw[y * (stride + 1)] = best;
    raw.set(cand[best], y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = colorType;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9, memLevel: 9 })),
    chunk('IEND', new Uint8Array(0)),
  ]);
}
