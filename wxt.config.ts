import { defineConfig } from 'wxt';
import { rmSync, writeFileSync } from 'node:fs';

// Local builds (`bun run build:local`, DEBLOAT_DEV=1) get a stamp, baked into
// the code and written beside it as build.txt. Such an unpacked install
// compares the two and reloads itself when a newer build lands on disk (see
// background.ts), so testing a change doesn't need a trip to
// chrome://extensions. Store builds (`bun run build`, `bun run zip`) leave all
// of that out: no stamp, no build.txt, no code.
const DEV = process.env.DEBLOAT_DEV === '1';
const BUILD = DEV ? Date.now().toString(36) : '';
const stamp = new URL('./public/build.txt', import.meta.url);
if (DEV) writeFileSync(stamp, BUILD);
else rmSync(stamp, { force: true });

// debloat: a quiet theme for instagram.com. Content scripts on Instagram's own
// site, one permission (storage), and no requests to anyone but Instagram (the
// home feed's next batches, read ahead as Instagram itself would ask for them).
export default defineConfig({
  manifestVersion: 3,
  vite: () => ({ define: { __BUILD__: JSON.stringify(BUILD), __DEV_RELOAD__: JSON.stringify(DEV) } }),
  manifest: () => ({
    name: 'debloat: a quiet theme for instagram',
    short_name: 'debloat',
    description: 'restyles instagram as one quiet column in dark or light, with words in place of icons and less to scroll past. it collects no data.',
    permissions: ['storage'],
    action: { default_title: 'debloat settings' },
    commands: {
      toggle: {
        suggested_key: { default: 'Alt+Shift+I', mac: 'Alt+Shift+I' },
        description: 'turn debloat on or off',
      },
    },
  }),
});
