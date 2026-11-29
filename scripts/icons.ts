// Draws the toolbar icons (public/icon/*.png) without any image library: the
// mark from brand/mark.svg (scripts/brand.ts), a near-black tile with a hairline
// edge and one white bar across it, in the fine cut at 48px and up and the
// heavy cut below. Run with `bun run icons`.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { BAR } from './mark';

const TILE = [11, 11, 11];
const GLYPH = [255, 255, 255];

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
  const u = size / 64; // the mark is drawn on a 64-unit tile
  const r = 7 * u; // corner radius
  const bar = size >= 48 ? BAR.fine : BAR.heavy;
  const inRounded = (fx: number, fy: number, inset: number) => {
    const rr = Math.max(r - inset, 0);
    const dx = Math.max(inset + rr - fx, 0, fx - (size - inset - rr));
    const dy = Math.max(inset + rr - fy, 0, fy - (size - inset - rr));
    return dx * dx + dy * dy <= rr * rr && fx >= inset && fy >= inset && fx <= size - inset && fy <= size - inset;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let inside = 0;
      let glyph = 0;
      let edge = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const fx = x + (sx + 0.5) / SS;
          const fy = y + (sy + 0.5) / SS;
          if (!inRounded(fx, fy, 0)) continue;
          inside++;
          if (fx >= bar.x * u && fx <= (bar.x + bar.w) * u && fy >= bar.y * u && fy <= (bar.y + bar.h) * u) glyph++;
          else if (!inRounded(fx, fy, Math.max(u, 1))) edge++; // the hairline: one unit in from the edge
        }
      const a = inside / (SS * SS);
      const g = inside ? glyph / inside : 0;
      const e = inside ? (edge / inside) * 0.14 : 0;
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) px[i + c] = Math.round(TILE[c]! * (1 - g - e) + GLYPH[c]! * (g + e));
      px[i + 3] = Math.round(a * 255);
    }
  return png(size, px);
}

mkdirSync('public/icon', { recursive: true });
for (const size of [16, 32, 48, 128]) writeFileSync(`public/icon/${size}.png`, draw(size));
console.log('wrote public/icon/{16,32,48,128}.png');
