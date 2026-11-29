import css from './style.css?inline';
import { CHOICES, KEY, sanitize, type Choice, type Settings } from '../../lib/settings';
import { SUGGESTED, addKinds, postKinds } from '../../lib/feed';

// debloat runs at document_start so the first frame is already debloated: the
// stylesheet and html[data-dbl-*] go in before Instagram paints, from a
// localStorage mirror of the settings, and chrome.storage confirms them.
//
// Instagram's class names are generated and change with every release, so
// nothing here leans on them. A scanner reads what is stable (link paths, ARIA
// labels, roles, a few words of text) and marks elements with
// data-dbl-kind="ad suggested …"; the stylesheet decides what each kind looks
// like under the current settings, so changing a setting never needs a rescan.
//
// Smoothness: the scanner runs inside the MutationObserver callback. That
// callback is a microtask, so it runs after Instagram's script has added
// something and before the browser paints it: a post, a nav item or an ad is
// marked in the same frame it first appears, and nothing is drawn one way and
// then swapped. To keep that cheap, each callback looks only at what was added,
// and nothing in it reads layout.

const MIRROR = KEY;
const TOKENS = 'dbl:tokens';
const REMAP = 'dbl:remap';

const CAUGHT_UP = ["You've completely caught up", "You're all caught up", 'You’ve completely caught up', 'You’re all caught up'];

// Post actions, by the label Instagram gives their icon: [word, pressed].
const ACTIONS: Record<string, [string, boolean]> = {
  Like: ['like', false],
  Unlike: ['liked', true],
  Comment: ['comment', false],
  Repost: ['repost', false],
  'Undo repost': ['reposted', true],
  'Remove repost': ['reposted', true],
  'Share Post': ['share', false],
  Share: ['share', false],
  Save: ['save', false],
  Remove: ['saved', true],
};

// The left navigation, by icon label.
const NAV: Record<string, string> = {
  Home: 'home',
  Search: 'search',
  Explore: 'explore',
  Reels: 'reels',
  Messenger: 'messages',
  Messages: 'messages',
  Direct: 'messages',
  Notifications: 'notifications',
  'New post': 'create',
  Create: 'create',
  Threads: 'threads',
  Settings: 'more',
  'Also from Meta': 'meta',
};

// The hover labels Instagram shows beside its nav icons.
const NAV_TIPS = new Set(['Home', 'Search', 'Explore', 'Reels', 'Messages', 'Notifications', 'Create', 'New post', 'Profile', 'More', 'Settings', 'Threads', 'Also from Meta']);

// Instagram's colors that debloat replaces, by "r, g, b": its blues (the app's
// 74, 93, 249 and Meta's 0, 149, 246, and the lighter link blue of dark mode)
// become ink, and the cool blue-grays of both its modes become the warm grays
// of the palette. (248, 249, 249 is left out: Instagram uses it for text in dark
// mode and for surfaces in light, so only its named tokens are mapped.)
const OURS: Record<string, string> = {
  '74,93,249': 'ink',
  '0,149,246': 'ink',
  '112,141,255': 'ink',
  '12,16,20': 'bg',
  '33,35,40': 'surface',
  '37,41,46': 'surface-2',
  '43,48,54': 'line',
  '54,60,68': 'line-2',
  '38,43,49': 'surface',
  '94,100,109': 'ink-3',
  '162,170,180': 'ink-3',
  '131,137,147': 'ink-3',
  '65,80,247': 'ink',
  '243,245,247': 'surface-2',
  '219,223,228': 'line-2',
  '220,224,229': 'line-2',
  '106,113,122': 'ink-2',
};

// One of Instagram's colors, as debloat's: a triplet stays a triplet (for
// rgb(var(--…))), rgb()/rgba() keeps its alpha, hex becomes the plain color.
// Your own messages' bubble is the exception: it carries white text, so it
// takes the button gray instead of ink.
function ourColor(v: string, prop: string): string | null {
  const t = v.trim();
  let key: string;
  let form: 'triplet' | 'rgb' | 'hex';
  let alpha = '1';
  const m = /^(?:rgba?\(\s*)?(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+%?)\s*)?(\))?$/.exec(t);
  if (m) {
    key = `${m[1]},${m[2]},${m[3]}`;
    form = t.startsWith('rgb') ? 'rgb' : 'triplet';
    if (m[4]) alpha = m[4];
    // A bare four-number list is a triplet with alpha, used as rgba(var(--…)).
    if (form === 'triplet' && m[4]) return null;
  } else {
    const h = /^#([0-9a-f]{6})$/i.exec(t);
    if (!h) return null;
    const n = parseInt(h[1]!, 16);
    key = `${n >> 16},${(n >> 8) & 255},${n & 255}`;
    form = 'hex';
  }
  let name = OURS[key];
  if (!name) return null;
  if (name === 'ink' && /bubble/i.test(prop)) name = 'button';
  if (form === 'triplet') return `var(--dbl-${name}-rgb)`;
  if (form === 'hex') return `var(--dbl-${name})`;
  return `rgba(var(--dbl-${name}-rgb), ${alpha})`;
}

export default defineContentScript({
  matches: ['https://www.instagram.com/*', 'https://instagram.com/*'],
  runAt: 'document_start',
  main() {
    const html = document.documentElement;
    let s: Settings = readMirror();
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

    const style = document.createElement('style');
    style.id = 'debloat';
    style.textContent = css;
    html.append(style);
    // Instagram's own colors, re-pointed wherever its stylesheets write them
    // (see recolor). Last visit's rules go in at once, so the first frame
    // already has them; this visit's sheets add any that are new.
    const blue = document.createElement('style');
    blue.id = 'debloat-blue';
    const remapped = new Set((safeGet(REMAP) ?? '').split('\n').filter(Boolean));
    blue.textContent = [...remapped].join('\n');
    html.append(blue);

    // Instagram's color tokens have been plain colors in some releases and
    // "r, g, b" triplets (used as rgb(var(--ig-…))) in others. The stylesheet
    // has a map for each; the page says which one it needs. Remembered for
    // the next first paint.
    let tokens = safeGet(TOKENS);
    if (tokens === 'rgb' || tokens === 'hex') html.setAttribute('data-dbl-tokens', tokens);
    function detectTokens() {
      if (tokens && html.hasAttribute('data-dbl-tokens')) return;
      if (!document.body) return;
      const v = getComputedStyle(document.body).getPropertyValue('--ig-primary-background').trim();
      if (!v) return;
      tokens = /^\d+\s*,/.test(v) ? 'rgb' : 'hex';
      html.setAttribute('data-dbl-tokens', tokens);
      safeSet(TOKENS, tokens);
    }

    // The home feed's ads, suggested posts and reels are taken out of
    // Instagram's data as it arrives (stamp.content.ts), so a change to one of
    // those settings needs the feed loaded again to show.
    let confirmed = false;
    function apply(next: Settings) {
      const turnedOn = next.enabled && !s.enabled;
      const feedChanged = confirmed && (next.enabled !== s.enabled || next.ads !== s.ads || next.suggested !== s.suggested || next.feedReels !== s.feedReels);
      s = next;
      html.toggleAttribute('data-dbl', s.enabled);
      for (const k of Object.keys(CHOICES) as Choice[]) html.setAttribute(`data-dbl-${kebab(k)}`, s[k]);
      applyTheme();
      safeSet(MIRROR, JSON.stringify(s));
      if (turnedOn && document.body) full();
      guardRoute();
      if (feedChanged && location.pathname === '/') location.reload();
    }
    function applyTheme() {
      const t = s.theme === 'instagram' ? 'off' : s.theme === 'auto' ? (systemDark.matches ? 'ink' : 'paper') : s.theme;
      html.setAttribute('data-dbl-theme', t);
      holdMode();
    }
    systemDark.addEventListener('change', applyTheme);

    // Instagram's own light or dark mode is held to debloat's ground: paper
    // over Instagram's dark mode left its dark-only parts (menus, overlays,
    // translucent panels) showing through. Instagram says which mode it's in
    // with a class on <html>; while debloat has a ground, that class is the
    // ground's, and what Instagram itself asked for comes back when debloat is
    // off or its theme is "instagram". (x–minimal does the same with X's
    // night_mode cookie.)
    let igMode: 'dark' | 'light' | null = null;
    let held: 'dark' | 'light' | null = null; // the mode debloat last set
    function modeOf(): 'dark' | 'light' | null {
      const c = html.classList;
      return c.contains('__fb-dark-mode') || c.contains('__ig-dark-mode') ? 'dark' : c.contains('__fb-light-mode') || c.contains('__ig-light-mode') ? 'light' : null;
    }
    function setMode(m: 'dark' | 'light') {
      const c = html.classList;
      const other = m === 'dark' ? 'light' : 'dark';
      held = m;
      for (const app of ['fb', 'ig']) {
        if (c.contains(`__${app}-${other}-mode`)) c.replace(`__${app}-${other}-mode`, `__${app}-${m}-mode`);
      }
      if (!modeOf()) c.add(`__fb-${m}-mode`);
    }
    function holdMode() {
      if (igMode === null) igMode = modeOf();
      const ground = html.getAttribute('data-dbl-theme');
      const hold = s.enabled && (ground === 'ink' || ground === 'paper');
      const want = hold ? (ground === 'ink' ? 'dark' : 'light') : igMode;
      if (want && modeOf() !== want) setMode(want);
      if (!hold) held = null;
    }
    new MutationObserver(() => {
      const m = modeOf();
      if (m === held) return;
      // Instagram changed its own mode (its "switch appearance", or a
      // re-render): remember what it asked for, then hold the ground again.
      if (m) igMode = m;
      holdMode();
    }).observe(html, { attributes: true, attributeFilter: ['class'] });
    apply(s);

    browser.storage.local.get(KEY).then((got) => {
      apply(sanitize(got[KEY]));
      confirmed = true;
    });
    browser.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[KEY]) apply(sanitize(changes[KEY].newValue));
    });

    // ── Pages that are hidden are also closed ────────────────────────────────
    // The endless /reels/ page sends you home. A single reel (/reel/…) that
    // someone sends you still opens. /explore/ is not closed: Instagram's
    // search lives on it now, so only its grid is hidden (scanExplore).
    function guardRoute() {
      if (s.enabled && s.reels === 'hide' && /^\/reels(\/|$)/.test(location.pathname)) location.replace('/');
    }
    // The words rail is the same on every page: a 168px column, with the whole
    // page moved over to make room (see rail). Only below 768px, where
    // Instagram swaps its side nav for a bar along the bottom, does it keep
    // Instagram's icons.
    function cramp() {
      html.toggleAttribute('data-dbl-cramped', innerWidth < 768);
      // Which page, for the few rules that only belong on one.
      const p = location.pathname;
      html.setAttribute('data-dbl-route', p === '/' ? 'home' : /^\/direct\//.test(p) ? 'direct' : /^\/your_activity\//.test(p) ? 'activity' : 'other');
    }
    cramp();
    addEventListener('resize', cramp, { passive: true });
    let lastPath = location.pathname;
    function routeChanged() {
      if (location.pathname === lastPath) return;
      lastPath = location.pathname;
      cramp();
      guardRoute();
      markCurrent();
      for (const el of document.querySelectorAll('[data-dbl-setnav]')) el.removeAttribute('data-dbl-setnav');
      if (s.enabled && document.body) page(true, true);
    }
    // Instagram changes pages with history.pushState, which an isolated content
    // script can't hook. The observer notices nearly every change (a new page
    // brings new elements); this slow beat catches the rest.
    setInterval(routeChanged, 400);
    addEventListener('popstate', routeChanged);

    // ── New builds (local builds only, see wxt.config.ts) ────────────────────
    // Every few seconds, ask the background whether a newer build is on disk;
    // if it reloaded onto one, reload this page to run it. A store install
    // answers "not a developer install" and the asking stops.
    if (__DEV_RELOAD__) {
      const fresh = window.setInterval(checkFresh, 2500);
      async function checkFresh() {
        try {
          const r = (await browser.runtime.sendMessage({ type: 'dbl:fresh' })) as { dev?: boolean; reload?: boolean } | undefined;
          if (!r?.dev) clearInterval(fresh);
          else if (r.reload) {
            clearInterval(fresh);
            setTimeout(() => location.reload(), 700);
          }
        } catch {
          clearInterval(fresh); // this copy of the script belongs to a build that's gone
        }
      }
    }

    // ── Keeping a short feed loading ─────────────────────────────────────────
    // Instagram asks for more of the feed from its scroll handler, when you're
    // near the end. With ads and suggestions taken out, a batch can leave only
    // a post or two: a page that can't scroll then never asks for more, and a
    // feed you've stopped scrolling waits for you to move. So on home, while
    // the end (Instagram's spinner) is within a screen and a half, the page is
    // told it scrolled, and Instagram fetches the next batch (which the
    // read-ahead in the page script usually has ready).
    setInterval(() => {
      if (!s.enabled || location.pathname !== '/' || document.hidden) return;
      const left = document.documentElement.scrollHeight - (scrollY + innerHeight);
      if (left < innerHeight * 1.5 && document.querySelector('main [role="progressbar"]')) {
        window.dispatchEvent(new Event('scroll'));
      }
    }, 1500);

    // ── Autoplay ─────────────────────────────────────────────────────────────
    // With autoplay off, a feed video may only start within a moment of you
    // pressing or typing something; Instagram's own play-on-scroll is undone.
    // Stories and single reels keep playing, since you opened those on purpose.
    let lastPress = 0;
    const pressed = () => (lastPress = Date.now());
    addEventListener('pointerdown', pressed, true);
    addEventListener('keydown', pressed, true);
    document.addEventListener(
      'play',
      (e) => {
        if (!s.enabled || s.autoplay !== 'off') return;
        const v = e.target;
        if (!(v instanceof HTMLVideoElement)) return;
        if (/^\/(stories|reels?)\//.test(location.pathname)) return;
        if (Date.now() - lastPress < 1200) return;
        v.pause();
      },
      true,
    );
    // Pressing a paused feed video plays it (Instagram's own click only toggles the sound).
    addEventListener(
      'click',
      (e) => {
        if (!s.enabled || s.autoplay !== 'off') return;
        const art = (e.target as Element | null)?.closest?.('article');
        if (!art) return;
        for (const v of art.querySelectorAll('video')) {
          const r = v.getBoundingClientRect();
          if (v.paused && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
            void v.play().catch(() => {});
            break;
          }
        }
      },
      true,
    );

    // ── The scanner ──────────────────────────────────────────────────────────
    const observer = new MutationObserver((records) => {
      if (!s.enabled) return;
      routeChanged();
      const arts = new Set<Element>();
      const dialogs = new Set<Element>();
      let pageWork = false;
      let text = '';
      for (const r of records) {
        if (r.type === 'attributes') {
          if (r.target instanceof SVGElement) icon(r.target);
          continue;
        }
        const parent = r.target as Element;
        // Something changed inside a post (its name line, its label, a new like state).
        const art = parent.closest?.('article');
        if (art) arts.add(art);
        for (const n of r.addedNodes) {
          if (n.nodeType === 3) {
            text += n.nodeValue ?? '';
            continue;
          }
          if (n.nodeType !== 1) continue;
          added(n as Element, arts);
          const d = (n as Element).closest('[role="dialog"]');
          if (d) dialogs.add(d);
          for (const inner of (n as Element).querySelectorAll('[role="dialog"]')) dialogs.add(inner);
          // Only what was just added is read for the two phrases page() looks for.
          if (!art) text += (n as Element).textContent ?? '';
          pageWork = true;
        }
      }
      for (const art of arts) post(art);
      for (const d of dialogs) menu(d);
      if (pageWork) page(text.includes(SUGGESTED), text.includes('caught up'));
      badges();
    });

    // Observed from the first byte the parser adds (this script runs at
    // document_start), so what Instagram draws while the page is still loading
    // is marked before it's painted, the same as what it adds later.
    observer.observe(html, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label'] });
    // One full pass once the document is parsed, for anything the parser put
    // in before an observer could see it.
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => s.enabled && full(), { once: true });
    else if (s.enabled) full();

    /** Everything on the page, from scratch (start, or debloat turned on). */
    function full() {
      if (!document.body) return;
      const arts = new Set<Element>();
      added(document.body, arts);
      for (const art of arts) post(art);
      page(true, true);
      markCurrent();
      badges();
    }

    /** One added subtree: its icons, its links, its posts. */
    function added(el: Element, arts: Set<Element>) {
      if (el.matches('svg[aria-label]')) icon(el as SVGElement);
      else for (const svg of el.querySelectorAll<SVGElement>('svg[aria-label]')) icon(svg);
      if (el.matches('a[href]')) link(el as HTMLAnchorElement);
      for (const a of el.querySelectorAll<HTMLAnchorElement>('a[href]')) link(a);
      if (el.matches('article')) arts.add(el);
      for (const a of el.querySelectorAll('article')) arts.add(a);
      // The feed's loading spinner: kept in a space of its own at the end of
      // the list, so that a batch debloat hides entirely doesn't take 48px
      // away from the page as the spinner goes (everything below jumped).
      if (location.pathname === '/') {
        for (const bar of el.matches('[role="progressbar"]') ? [el] : el.querySelectorAll('[role="progressbar"]')) {
          const wrap = bar.parentElement;
          const list = wrap?.parentElement;
          if (!wrap || !list || !list.closest('main') || !list.querySelector('article')) continue;
          mark(wrap, 'spinner');
          list.setAttribute('data-dbl-feedlist', '');
        }
      }
      // Instagram's hover labels for its nav icons, which the words rail makes
      // redundant (and which would sit over the page beside it).
      for (const t of el.matches('[role="tooltip"]') ? [el] : el.querySelectorAll('[role="tooltip"]')) {
        if (NAV_TIPS.has((t.textContent ?? '').trim())) mark(t, 'navtip');
      }
    }

    // A post's kinds (ad, suggested, feedreel, after): the page-world stamp
    // marks them as Instagram inserts the post; this checks again as the post
    // changes, and adds what only this script marks.
    function post(art: Element) {
      addKinds(art, postKinds(art));
      for (const liked of art.querySelectorAll('a[href$="/liked_by/"]')) mark(liked.closest('section') ?? solo(liked), 'likes');
    }

    // Icons: post actions become words, the navigation's items get their word.
    function icon(svg: SVGElement) {
      const label = svg.getAttribute('aria-label');
      if (!label || svg.getAttribute('data-dbl-seen') === label) return;
      svg.setAttribute('data-dbl-seen', label);
      const act = ACTIONS[label];
      if (act) {
        const btn = svg.closest<HTMLElement>('[role="button"], button');
        if (btn && btn.closest('article, [role="dialog"], main') && inActionRow(btn)) {
          btn.dataset.dblAct = '';
          btn.dataset.dblWord = act[0];
          btn.toggleAttribute('data-dbl-on', act[1]);
          const n = countAfter(btn);
          if (n) {
            n.setAttribute('data-dbl-count', '');
            if (act[0] === 'like' || act[0] === 'liked') mark(n, 'likes');
          }
        }
        return;
      }
      const word = NAV[label];
      if (word && !svg.closest('main, article, [role="dialog"]') && inRail(svg)) {
        const item = svg.closest<HTMLElement>('a, [role="link"], [role="button"], button');
        if (!item) return;
        // The floating "Messages" bubble in the corner is a button, not a link.
        if (word === 'messages' && item.tagName !== 'A') {
          mark(item, 'dock');
          return;
        }
        item.dataset.dblNavItem = '';
        item.dataset.dblWord = word;
        if (word === 'reels') mark(solo(item), 'reels');
        if (word === 'explore') mark(solo(item), 'explore');
        if (word === 'threads' || word === 'meta') mark(solo(item), 'meta');
        if (word === 'home') rail(item);
        return;
      }
      if (label === 'Meta AI') mark(solo(svg.closest('a, [role="button"], button') ?? svg), 'meta');
    }

    // In Instagram's nav: a few levels up there is a block that also holds
    // its Home and Create (or New post) icons. Search boxes, panels and
    // avatars elsewhere outside <main> don't pass.
    function inRail(el: Element): boolean {
      let c: Element | null = el.parentElement;
      for (let i = 0; i < 12 && c && c !== document.body; i++, c = c.parentElement) {
        if (c.querySelector('svg[aria-label="Home"]') && c.querySelector('svg[aria-label="New post"], svg[aria-label="Create"]')) return true;
      }
      return false;
    }

    // The row under a post that holds both its like and comment buttons.
    // Instagram also keeps a hidden "repost" button beside the media, shown
    // on hover as an icon; a word drawn there would float beside the post.
    function inActionRow(btn: Element): boolean {
      let c: Element | null = btn.parentElement;
      for (let i = 0; i < 6 && c; i++, c = c.parentElement) {
        if (c.querySelector('svg[aria-label="Like"], svg[aria-label="Unlike"]') && c.querySelector('svg[aria-label="Comment"]')) return true;
      }
      return false;
    }

    // Links, by where they go.
    function link(a: HTMLAnchorElement) {
      if (a.hasAttribute('data-dbl-link')) return;
      a.setAttribute('data-dbl-link', '');
      const href = a.getAttribute('href')!;
      const inMain = !!a.closest('main');
      if (/threads\.(net|com)|meta\.ai|^\/meta_ai/.test(href)) mark(solo(a), 'meta');
      else if (!inMain && href === '/reels/') mark(solo(a), 'reels');
      // (No rule for href="/explore/": Instagram's Search link goes there too.
      // A separate Explore item, where there is one, is found by its icon.)
      // A profile's own reels tab: /name/reels/.
      else if (inMain && /^\/[^/]+\/reels\/$/.test(href) && (a.getAttribute('role') === 'tab' || a.closest('[role="tablist"]'))) mark(a, 'reels');
      // Your own picture in the navigation is the profile link. Only in the
      // rail itself: the notifications panel and Messages are outside <main>
      // too, and their avatars are links of the same shape.
      else if (!inMain && !a.closest('[role="dialog"]') && a.querySelector('img') && !a.dataset.dblNavItem && /^\/[^/]+\/$/.test(href) && inRail(a)) {
        a.dataset.dblNavItem = '';
        a.dataset.dblWord = 'profile';
      }
    }

    // The column of nav items, so the words can sit at the top of it rather
    // than in its middle.
    // Instagram's nav floats over the page: a fixed box holding a 72px
    // absolutely placed column, with the page beside it padded or offset by
    // 72px (each page its own way). For one rail on every page, three things
    // are marked: the list of items (data-dbl-rail), every wrapper from an
    // item up to the column (data-dbl-railbox, widened to the rail), and the
    // page beside the fixed box (data-dbl-shell, moved over by the difference).
    // The column itself only gets a minimum width: Instagram opens its
    // notifications and search panels inside it, and they need to grow.
    function rail(home: Element) {
      for (let c = home.parentElement, i = 0; c && i < 8; c = c.parentElement, i++) {
        if (c.children.length >= 5) {
          c.setAttribute('data-dbl-rail', '');
          break;
        }
      }
      let col: Element | null = null;
      for (let c = home.parentElement; c && c !== document.body; c = c.parentElement) {
        if (getComputedStyle(c).position === 'absolute') {
          col = c;
          break;
        }
        c.setAttribute('data-dbl-railbox', '');
      }
      if (!col) return;
      col.setAttribute('data-dbl-navcol', '');
      let fixed: Element | null = col.parentElement;
      while (fixed && fixed !== document.body && getComputedStyle(fixed).position !== 'fixed') fixed = fixed.parentElement;
      if (!fixed || fixed === document.body || !fixed.parentElement) return;
      for (const sib of fixed.parentElement.children) {
        if (sib !== fixed && !sib.contains(col)) sib.setAttribute('data-dbl-shell', '');
      }
    }

    // The nav item for the page you're on.
    function markCurrent() {
      const p = location.pathname;
      for (const el of document.querySelectorAll<HTMLElement>('[data-dbl-nav-item]')) {
        const href = el.getAttribute('href');
        const on = !!href && href !== '#' && (href === '/' ? p === '/' : p.startsWith(href));
        el.toggleAttribute('data-dbl-current', on);
      }
    }

    // Unread counts: with the icons gone, the number is carried into the word.
    function badges() {
      if (s.nav !== 'words') return;
      for (const el of document.querySelectorAll<HTMLElement>('[data-dbl-nav-item]')) {
        const n = /\d+\+?/.exec(el.textContent ?? '')?.[0] ?? '';
        if ((el.dataset.dblBadge ?? '') !== n) {
          if (n) el.dataset.dblBadge = n;
          else delete el.dataset.dblBadge;
        }
      }
    }

    // Page-level blocks. Each is looked for until it's found, then left alone
    // (until a navigation replaces it).
    function page(suggested: boolean, caught: boolean) {
      if (!document.body) return;
      detectTokens();
      recolor();
      const main = document.querySelector('main');
      if (!main) return;
      if (/^\/explore\/?$/.test(location.pathname)) scanExplore(main);
      if (/^\/accounts\//.test(location.pathname)) settingsNav();
      if (/^\/direct\//.test(location.pathname) && !isLive('notes')) notesTray();
      // The right-hand column is drawn before the feed's first post arrives,
      // so it's found by its width rather than beside a post.
      if (!isLive('sidebar')) scanSidebarEarly(main);
      if (!main.querySelector('article')) return;
      if (!isLive('sidebar')) scanSidebar();
      if (location.pathname !== '/') return;
      if (!isLive('stories')) scanStories(main);
      if (suggested) scanSuggestedBlocks(main);
      if (caught && !isLive('caughtup')) scanCaughtUp(main);
    }

    function isLive(kind: string): boolean {
      return !!document.querySelector(`[data-dbl-kind~="${kind}"]`);
    }

    // /explore/ is search's page now: the search box stays, the grid under it goes.
    function scanExplore(main: Element) {
      const input = main.querySelector('input');
      if (!input) return;
      let row: Element = input;
      while (row.parentElement && row.parentElement !== main && !row.parentElement.querySelector('a[href*="/p/"], a[href*="/reel/"]')) row = row.parentElement;
      if (row.parentElement === main) return;
      for (let sib = row.nextElementSibling; sib; sib = sib.nextElementSibling) {
        if (sib.querySelector('a[href*="/p/"], a[href*="/reel/"]')) mark(sib, 'explore');
      }
    }

    // The number beside a like button is its own little button, next to the
    // like button's wrapper.
    function countAfter(btn: Element): Element | null {
      let c: Element | null = btn;
      for (let i = 0; i < 4 && c; i++, c = c.parentElement) {
        const n = c.nextElementSibling;
        if (n && n.getAttribute('role') === 'button' && /^[\d.,\s]+[KkMm]?$/.test(n.textContent?.trim() ?? '')) return n;
        if (n) break;
      }
      return null;
    }

    // Before the feed is there: the column is the widest ancestor of its "see
    // all" link that is still under half the width of the page's content. One
    // layout read, made only while the link is on the page and the column not
    // yet found.
    function scanSidebarEarly(main: Element) {
      const link = main.querySelector('a[href="/explore/people/"]');
      if (!link) return;
      const limit = main.getBoundingClientRect().width / 2;
      let col: Element | null = null;
      for (let c = link.parentElement; c && c !== main; c = c.parentElement) {
        const w = c.getBoundingClientRect().width;
        if (w >= limit) break;
        col = c;
      }
      if (col && col.getBoundingClientRect().width >= 200 && !col.querySelector('svg[aria-label="Home"]')) mark(col, 'sidebar');
    }

    // The right-hand column hangs off its "see all" suggestions link (or, failing
    // that, Instagram's footer links).
    function scanSidebar() {
      const anchor = document.querySelector('a[href="/explore/people/"], a[href^="https://about.meta.com"], a[href^="https://about.instagram.com"]');
      if (!anchor) return;
      const col = beside(anchor);
      // (The column has a <nav> of its own, for the footer links; what it must
      // never hold is the feed or the left navigation.)
      if (!col || col.querySelector('main, svg[aria-label="Home"]')) return;
      mark(col, 'sidebar');
      // Inside it, just the suggestions, for when the column itself stays.
      const title = findText(col, SUGGESTED);
      if (title) {
        let box: Element = title;
        while (box.parentElement && box.parentElement !== col && box.querySelectorAll('[role="button"], button').length < 3) box = box.parentElement;
        if (box !== col) mark(box, 'suggested');
      }
    }

    // Story rings are drawn on <canvas>. The tray is the block above the feed
    // that holds several of them (one ring alone is usually your own avatar).
    function scanStories(main: Element) {
      const counts = new Map<Element, number>();
      for (const el of main.querySelectorAll('canvas, [aria-label^="Story by"]')) {
        if (el.closest('article, [role="dialog"], [data-dbl-kind~="sidebar"]')) continue;
        const b = beside(el);
        if (b) counts.set(b, (counts.get(b) ?? 0) + 1);
      }
      for (const [b, n] of counts) if (n >= 3 && !b.querySelector('a[href="/explore/people/"]')) mark(b, 'stories');
    }

    // "Suggested for you" carousels between posts.
    function scanSuggestedBlocks(main: Element) {
      const r = document.evaluate(`.//*[normalize-space(text())='${SUGGESTED}']`, main, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      for (let i = 0; i < r.snapshotLength; i++) {
        const el = r.snapshotItem(i) as Element;
        if (el.closest('article, [data-dbl-kind~="sidebar"], [data-dbl-kind~="suggested"]')) continue;
        const b = beside(el);
        if (b) mark(b, 'suggested');
      }
    }

    // Home ends where Instagram says you're caught up. What it adds after that
    // (suggested posts, older posts) is marked "after".
    function scanCaughtUp(main: Element) {
      for (const phrase of CAUGHT_UP) {
        const el = findText(main, phrase);
        const marker = el && beside(el);
        if (!marker) continue;
        mark(marker, 'caughtup');
        for (const art of main.querySelectorAll('article')) {
          if (marker.compareDocumentPosition(art) & Node.DOCUMENT_POSITION_FOLLOWING) mark(art, 'after');
        }
        return;
      }
    }

    // ── Menus ────────────────────────────────────────────────────────────────
    // Instagram's popover menus ("more", a post's "…", and the like) are small
    // dialogs of 50px rows, each an icon and a label. They're found by that
    // shape, not by their words, so every menu gets the same treatment: a
    // quiet list of words. Read once per dialog as its rows arrive (a few
    // layout reads, only while a dialog is opening).
    function menu(d: Element) {
      const box = d.getBoundingClientRect();
      if (box.width === 0 || box.width > 420) return;
      const rows = [...d.querySelectorAll<HTMLElement>('a, [role="button"], [role="link"], button')].filter((el) => {
        if (el.parentElement?.closest('[data-dbl-mi]')) return false;
        const r = el.getBoundingClientRect();
        return r.height >= 36 && r.height <= 64 && r.width >= box.width * 0.7 && !!el.textContent?.trim();
      });
      if (rows.length < 3) return;
      d.setAttribute('data-dbl-menu', '');
      for (const row of rows) {
        row.setAttribute('data-dbl-mi', '');
        hideIcons(row);
      }
      if (!d.querySelector('[data-dbl-panel]')) {
        // The panel is the first block under the dialog that draws a background.
        for (const el of d.querySelectorAll('div')) {
          const bg = getComputedStyle(el).backgroundColor;
          if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
            el.setAttribute('data-dbl-panel', '');
            break;
          }
        }
      }
    }

    // In a row of icon + label, the icon's own block (an <svg> carries its
    // label as a <title>, so "holds no other text" is the test).
    function hideIcons(row: Element) {
      for (const g of row.querySelectorAll('svg, img')) {
        if (g.closest('[data-dbl-ico]')) continue;
        // Up from the icon for as long as the block holds nothing but it.
        const title = (g.textContent ?? '').trim();
        let c: Element = g;
        while (c.parentElement && c.parentElement !== row && (c.parentElement.textContent ?? '').trim() === title) c = c.parentElement;
        c.setAttribute('data-dbl-ico', '');
      }
    }

    // ── Settings ─────────────────────────────────────────────────────────────
    // The settings list on the left of /accounts/…: the column that holds the
    // links to /accounts/ pages. Its rows lose their icons, its section titles
    // are marked so they can be set small.
    function settingsNav() {
      let col = document.querySelector('[data-dbl-setnav]');
      if (!col) {
        const first = [...document.querySelectorAll('a[href="/accounts/edit/"]')].find((a) => !a.closest('[data-dbl-nav-item]'));
        if (!first) return;
        for (let c = first.parentElement; c && c !== document.body; c = c.parentElement) {
          if (c.querySelectorAll('a[href^="/accounts/"]').length >= 8) {
            col = c;
            break;
          }
        }
        if (!col || col.querySelector('main')) return;
        col.setAttribute('data-dbl-setnav', '');
      }
      for (const a of col.querySelectorAll('a[href]:not([data-dbl-setlink])')) {
        a.setAttribute('data-dbl-setlink', '');
        hideIcons(a);
      }
      // Section titles: text that isn't in a row or the search box.
      const walk = document.createTreeWalker(col, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const el = n.parentElement;
        if (!el || !(n.nodeValue ?? '').trim() || el.closest('a, input, [role="button"], [data-dbl-sethead]')) continue;
        el.setAttribute('data-dbl-sethead', '');
      }
      const p = location.pathname;
      for (const a of col.querySelectorAll<HTMLAnchorElement>('a[data-dbl-setlink]')) {
        const href = a.getAttribute('href') ?? '';
        a.toggleAttribute('data-dbl-current', href.startsWith('/') && p.startsWith(href));
      }
    }

    // ── Messages ─────────────────────────────────────────────────────────────
    // The row of notes above the inbox: from the "Your note" label's list up
    // to the largest block that still holds no part of the inbox (its
    // Requests link), so the tray's scroll arrows go with it.
    function notesTray() {
      const label = findText(document.body, 'Your note');
      const list = label?.closest('ul');
      if (!list) return;
      let tray: Element = list;
      while (tray.parentElement && tray.parentElement !== document.body && !tray.parentElement.querySelector('a[href*="/direct/requests"], input')) tray = tray.parentElement;
      if (tray.querySelector('a[href*="/direct/t/"]')) return;
      mark(tray, 'notes');
    }

    // ── Instagram's own colors, wherever they're written ────────────────────
    // The palette in style.css re-points Instagram's named tokens. But
    // Instagram also writes colors where a rule on <html> can't reach them: as
    // tokens on its generated classes (--x8919pa: rgba(74, 93, 249, 1) on
    // .x1d2itub, a carousel's dot) and as plain values (._at8n {
    // background-color: rgb(33, 35, 40) }, the post view's panel). So each
    // stylesheet is read once as it arrives, and every declaration holding one
    // of Instagram's blues or cool grays gets the same selector back, pointed
    // at debloat's palette. Token names style.css already maps are left to it.
    const MAPPED = /^--(ig-primary-button|ig-colors-button-|primary-button|ig-primary-button-background|ig-outgoing-message-bubble|ig-link|ig-badge|ig-(primary|secondary|elevated|highlight|banner)-background|ig-(primary|secondary|tertiary)-(text|icon)|ig-(separator|elevated-separator|stroke))/;
    const COLOR_PROPS = new Set(['color', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'border-inline-start-color', 'border-inline-end-color', 'fill', 'stroke']);
    const readSheets = new WeakSet<CSSStyleSheet>();
    let sheetCount = 0;
    function recolor() {
      const sheets = document.styleSheets;
      if (sheets.length === sheetCount) return;
      sheetCount = sheets.length;
      let out = '';
      for (const sheet of sheets) {
        if (readSheets.has(sheet) || sheet.ownerNode === style || sheet.ownerNode === blue) continue;
        readSheets.add(sheet);
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue; // another origin's sheet, without CORS
        }
        out += colorRules(rules);
      }
      if (out) {
        blue.textContent += `\n${out}`;
        // Kept for the next first paint, within reason.
        const all = [...remapped].join('\n');
        if (all.length < 200_000) safeSet(REMAP, all);
      }
    }
    function colorRules(rules: CSSRuleList): string {
      let out = '';
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule) {
          let decls = '';
          for (const p of rule.style) {
            const custom = p.startsWith('--');
            if (custom ? MAPPED.test(p) : !COLOR_PROPS.has(p)) continue;
            const v = rule.style.getPropertyValue(p);
            const to = ourColor(v, p);
            if (to) decls += `${p}:${to}!important;`;
          }
          if (decls) {
            const line = `${QUIET} :is(${rule.selectorText}),${QUIET}:is(${rule.selectorText}){${decls}}`;
            if (!remapped.has(line)) {
              remapped.add(line);
              out += `${line}\n`;
            }
          }
        } else if ('cssRules' in rule) {
          out += colorRules((rule as CSSGroupingRule).cssRules);
        }
      }
      return out;
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    // The largest ancestor of el that still holds no feed post: the block el
    // lives in, beside the feed (the stories tray, a suggestions carousel, the
    // right-hand column). Null when there is no feed to stand beside, so that
    // nothing is ever marked before the page is there.
    function beside(el: Element): Element | null {
      if (!document.querySelector('main article')) return null;
      let cur = el;
      while (cur.parentElement && cur.parentElement !== document.body && !cur.parentElement.querySelector('article')) cur = cur.parentElement;
      if (cur.querySelector('article') || cur.parentElement === document.body) return null;
      return cur;
    }

    // el, or the wrappers around it that hold nothing else, so hiding a nav
    // item doesn't leave its padding behind.
    function solo(el: Element): Element {
      let cur = el;
      for (let i = 0; i < 4; i++) {
        const p = cur.parentElement;
        if (!p || p === document.body || p.matches('nav, main, ul, [role="tablist"]') || p.children.length !== 1) break;
        cur = p;
      }
      return cur;
    }

    function mark(el: Element, kind: string) {
      const have = el.getAttribute('data-dbl-kind') ?? '';
      if (have.split(' ').includes(kind)) return;
      el.setAttribute('data-dbl-kind', have ? `${have} ${kind}` : kind);
    }

    function findText(root: Element, text: string): Element | null {
      const q = text.includes("'") ? `"${text}"` : `'${text}'`;
      const r = document.evaluate(`.//*[normalize-space(text())=${q}]`, root, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
      return r.singleNodeValue as Element | null;
    }
  },
});

// The gate for re-pointed colors: on, with debloat's own palette.
const QUIET = `html[data-dbl][data-dbl-tokens]:is([data-dbl-theme='paper'],[data-dbl-theme='ink'])`;

function kebab(k: string) {
  return k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

function readMirror(): Settings {
  const raw = safeGet(MIRROR);
  try {
    return sanitize(raw ? JSON.parse(raw) : null);
  } catch {
    return sanitize(null);
  }
}

function safeGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

function safeSet(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage blocked: the first paint just waits for chrome.storage */
  }
}
