import { defineConfig } from 'wxt';
import { writeFileSync } from 'node:fs';

// Every build gets a stamp, baked into the code and written beside it as
// build.txt. An unpacked (developer) install compares the two and reloads
// itself when a newer build lands on disk (see background.ts), so testing a
// change doesn't need a trip to chrome://extensions.
const BUILD = Date.now().toString(36);
writeFileSync(new URL('./public/build.txt', import.meta.url), BUILD);

// debloat: instagram.com with the feed machinery taken out. Content scripts on
// Instagram's own site, one permission (storage), and no requests to anyone.
export default defineConfig({
  manifestVersion: 3,
  vite: () => ({ define: { __BUILD__: JSON.stringify(BUILD) } }),
  manifest: () => ({
    name: 'debloat: a quiet instagram',
    short_name: 'debloat',
    description: 'instagram.com without reels, explore, ads or suggested posts, in one quiet column. it collects no data.',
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
