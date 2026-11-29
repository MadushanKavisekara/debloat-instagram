import { KEY, sanitize } from '../lib/settings';

// ⌥⇧I flips debloat on and off. The content script listens to storage, so every
// open instagram.com tab follows at once. The toolbar icon opens the settings popup.
export default defineBackground(() => {
  async function read() {
    const got = await browser.storage.local.get(KEY);
    return sanitize(got[KEY]);
  }

  async function badge(on: boolean) {
    await browser.action.setBadgeText({ text: on ? '' : 'off' });
    await browser.action.setBadgeBackgroundColor({ color: '#151514' });
  }

  browser.commands.onCommand.addListener(async (c) => {
    if (c !== 'toggle') return;
    const s = await read();
    s.enabled = !s.enabled;
    await browser.storage.local.set({ [KEY]: s });
  });

  // Local builds only (see wxt.config.ts); a store build has none of this.
  if (__DEV_RELOAD__) {
    // Unpacked installs only: when the content script asks, compare this build's
    // stamp with the build.txt now on disk, and reload onto the newer one. A
    // store install says "not a developer install" once and is never asked again.
    browser.runtime.onMessage.addListener((msg: unknown, sender) => {
      if ((msg as { type?: string })?.type !== 'dbl:fresh' || sender.id !== browser.runtime.id) return;
      return (async () => {
        const self = await browser.management.getSelf();
        if (self.installType !== 'development') return { dev: false };
        const disk = (await (await fetch(browser.runtime.getURL('/build.txt'), { cache: 'no-store' })).text()).trim();
        if (!disk || disk === __BUILD__) return { dev: true, reload: false };
        setTimeout(() => browser.runtime.reload(), 50);
        return { dev: true, reload: true };
      })().catch(() => ({ dev: false }));
    });
  }

  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY]) void badge(sanitize(changes[KEY].newValue).enabled);
  });
  browser.runtime.onInstalled.addListener(async () => badge((await read()).enabled));
  browser.runtime.onStartup.addListener(async () => badge((await read()).enabled));
});
