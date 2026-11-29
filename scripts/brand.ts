// Writes debloat's brand files (brand/*.svg) from one set of numbers.
//   bun scripts/brand.ts        (then `bun run icons` for the toolbar PNGs)
//
// The mark: a small dark tile with a hairline edge and one white bar across
// it, a minus, for what debloat takes away. The logo: the mark and the name
// on their own near-black card, so a single image reads the same on GitHub's
// light and dark themes (a <picture> switch follows the viewer's system, not
// the theme GitHub shows). The name is drawn as outlines from Inter (SIL Open
// Font License, scripts/fonts/OFL.txt), so it looks the same where no font is
// loaded, as in a README image.
import opentype from 'opentype.js';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BAR } from './mark';

const root = resolve(import.meta.dir, '..');

const INK = { tile: '#0b0b0b', glyph: '#ffffff', edge: 'rgba(255,255,255,.14)' };
const PAPER = { tile: '#ffffff', glyph: '#0b0b0b', edge: 'rgba(0,0,0,.16)' };
type Tile = typeof INK;

const glyph = (t: Tile, fine: boolean) => {
  const b = fine ? BAR.fine : BAR.heavy;
  return `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${t.glyph}"/>`;
};

const markBody = (t: Tile, fine: boolean) =>
  `<rect width="64" height="64" rx="7" fill="${t.tile}"/>${glyph(t, fine)}<rect x=".5" y=".5" width="63" height="63" rx="6.5" fill="none" stroke="${t.edge}"/>`;

const mark = (t: Tile, fine: boolean, size = 64) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><title>debloat</title>${markBody(t, fine)}</svg>`;

// "DEBLOAT" as outlines: Inter at 68px, tight tracking, baseline at (x, y).
// This copy of Inter is the variable font, and opentype.js reads its default
// (Regular) outlines, so they are thickened with a stroke of the same color
// to the weight of a semibold.
function wordmark(x: number, y: number, fill: string): { d: string; width: number } {
  const font = opentype.loadSync(resolve(root, 'scripts/fonts/Inter.ttf'));
  const size = 68;
  const scale = size / font.unitsPerEm;
  const tracking = 0.5; // tight, like display type; the stroke already widens each letter a little
  let cursor = x;
  let d = '';
  const glyphs = font.stringToGlyphs('DEBLOAT');
  glyphs.forEach((g, i) => {
    d += g.getPath(cursor, y, size).toPathData(2);
    const kern = i < glyphs.length - 1 ? font.getKerningValue(g, glyphs[i + 1]!) * scale : 0;
    cursor += (g.advanceWidth ?? 0) * scale + kern + tracking;
  });
  return { d: `<path fill="${fill}" stroke="${fill}" stroke-width="3" stroke-linejoin="miter" stroke-miterlimit="2" d="${d}"/>`, width: cursor - x };
}

const out = (name: string, svg: string) => writeFileSync(resolve(root, 'brand', name), svg + '\n');

out('mark.svg', mark(INK, true));
out('mark-small.svg', mark(INK, false));
out('mark-paper.svg', mark(PAPER, true));

// The logo: card, tile (64 units at 1.5x, so 96px) and name, laid out like a
// button: 40px in, the name's cap height centred on the tile.
const pad = 40;
const tileSize = 96;
const gap = 28;
const name = wordmark(pad + tileSize + gap, 101, '#f1f1ee');
const width = Math.ceil(pad + tileSize + gap + name.width + pad);
const height = 152;
out(
  'logo.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><title>debloat: a quiet theme for Instagram</title><rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="16" fill="#0b0b0b" stroke="rgba(255,255,255,.14)"/><g transform="translate(${pad} ${(height - tileSize) / 2}) scale(1.5)">${markBody(INK, true)}</g>${name.d}</svg>`,
);

console.log(`brand/mark.svg, mark-small.svg, mark-paper.svg, logo.svg (${width}×${height})`);
