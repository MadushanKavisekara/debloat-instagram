// Draws the toolbar icons (public/icon/*.png) without any image library: an ink
// rounded square with one short bar across it, a minus, for what debloat takes
// away (the same mark as brand/mark.svg). Run with `bun run icons`.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const INK = [21, 21, 20];
const PAPER = [236, 235, 232];

function crc32(buf: Uint8Array) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function png(size: number, rgba: Uint8Array) {
  const raw = new Uint8Array(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) raw.set(rgba.subarray(y * size * 4, (y + 1) * size * 4), y * (size * 4 + 1) + 1);
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, size);
  v.setUint32(4, size);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array())];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) (out.set(p, o), (o += p.length));
  return out;
}

function draw(size: number) {
  const SS = 4; // supersampling per axis
  const px = new Uint8Array(size * size * 4);
  const r = size * 0.22; // corner radius
  // The mark: one short bar across the square, a minus (see brand/mark.svg).
  const barW = size * 0.4375;
  const barH = Math.max(1.5, size * 0.086);
  const bx0 = (size - barW) / 2;
  const by0 = (size - barH) / 2;
  const br = barH / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let inside = 0;
      let onBar = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const fx = x + (sx + 0.5) / SS;
          const fy = y + (sy + 0.5) / SS;
          const dx = Math.max(r - fx, 0, fx - (size - r));
          const dy = Math.max(r - fy, 0, fy - (size - r));
          if (dx * dx + dy * dy > r * r) continue;
          inside++;
          // A rounded bar: a rectangle with half-circle ends.
          const cx = Math.min(Math.max(fx, bx0 + br), bx0 + barW - br);
          const cy = by0 + br;
          if ((fx - cx) ** 2 + (fy - cy) ** 2 <= br * br) onBar++;
        }
      const a = inside / (SS * SS);
      const t = inside ? onBar / inside : 0;
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) px[i + c] = Math.round(INK[c] * (1 - t) + PAPER[c] * t);
      px[i + 3] = Math.round(a * 255);
    }
  return png(size, px);
}

mkdirSync('public/icon', { recursive: true });
for (const size of [16, 32, 48, 128]) writeFileSync(`public/icon/${size}.png`, draw(size));
console.log('wrote public/icon/{16,32,48,128}.png');
