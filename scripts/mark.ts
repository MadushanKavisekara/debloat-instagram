// The mark's one set of numbers, shared by scripts/brand.ts (the SVGs) and
// scripts/icons.ts (the toolbar PNGs): a bar on a 64-unit tile with 7-unit
// corners. Two cuts, like type: fine for 48px and up, heavy for the 16 and
// 32px icons, where a fine bar would blur.
export const BAR = {
  fine: { x: 15, y: 29.4, w: 34, h: 5.2 },
  heavy: { x: 12, y: 28, w: 40, h: 8 },
};
