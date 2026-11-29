import { defineConfig } from 'wxt';
import { writeFileSync } from 'node:fs';

// Every build gets a stamp, baked into the code and written beside it as
// build.txt. An unpacked (developer) install compares the two and reloads
// itself when a newer build lands on disk (see background.ts), so testing a
// change doesn't need a trip to chrome://extensions.
const BUILD = Date.now().toString(36);
writeFileSync(new URL('./public/build.txt', import.meta.url), BUILD);

// debloat: a quiet theme for instagram.com. Content scripts on Instagram's own
// site, one permission (storage), and no requests to anyone but Instagram (the
// home feed's next batches, read ahead as Instagram itself would ask for them).
export default defineConfig({
  manifestVersion: 3,
  vite: () => ({ define: { __BUILD__: JSON.stringify(BUILD) } }),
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
