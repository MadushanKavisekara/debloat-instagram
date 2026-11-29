// Every lever debloat has. Stored in chrome.storage.local, and mirrored into
// instagram.com's localStorage so the very first paint (document_start, before
// chrome.storage has answered) already knows them.

export type Settings = {
  /** Schema version, for migrations of stored settings later on. */
  v: number;
  enabled: boolean;

  // ── look ──
  /** auto follows the system; ink and paper are debloat's own palette; instagram leaves its colors alone. */
  theme: 'auto' | 'ink' | 'paper' | 'instagram';
  /** Like · comment · share · save as words, or Instagram's icons. */
  actions: 'words' | 'icons';
  /** The left navigation as words, or Instagram's icons. */
  nav: 'words' | 'icons';
  /** Photos and videos in color, or gray until you point at them. */
  photos: 'color' | 'gray';

  // ── feed ──
  /** Posts from accounts you don't follow, and "suggested for you" blocks. */
  suggested: 'hide' | 'show';
  /** Posts someone paid to show you: hidden, or shown as Instagram shows them. */
  ads: 'hide' | 'show';
  /** The stories tray at the top of home. */
  stories: 'show' | 'hide';
  /** Stop home at "you've completely caught up" instead of rolling into suggested posts. */
  caughtUp: 'stop' | 'scroll';
  /** Reels posted by people you follow, in the home feed. */
  feedReels: 'show' | 'hide';
  /** Like counts and "liked by" lines. */
  likes: 'show' | 'hide';
  /** Videos in the feed start on their own, or only when you press them. */
  autoplay: 'on' | 'off';
  /** The right-hand column (your account, suggestions, footer). */
  sidebar: 'hide' | 'show';

  // ── pages ──
  /** The reels tab, the /reels/ page and the reels tab on profiles. Single reels (/reel/…) still open. */
  reels: 'hide' | 'show';
  /** The explore grid. Search lives on /explore/ now, so the page stays and only the grid goes. */
  explore: 'hide' | 'show';
  /** Threads, Meta AI and "also from Meta" links. */
  meta: 'hide' | 'show';
  /** The row of notes above the Messages inbox. */
  notes: 'hide' | 'show';
};

export const DEFAULTS: Settings = {
  v: 1,
  enabled: true,
  theme: 'auto',
  actions: 'words',
  nav: 'words',
  photos: 'color',
  suggested: 'hide',
  ads: 'hide',
  stories: 'show',
  caughtUp: 'stop',
  feedReels: 'show',
  likes: 'show',
  autoplay: 'on',
  sidebar: 'hide',
  reels: 'hide',
  explore: 'hide',
  meta: 'hide',
  notes: 'hide',
};

export const KEY = 'dbl:settings';

/** The choices for each setting, default first. */
export const CHOICES = {
  theme: ['auto', 'ink', 'paper', 'instagram'],
  actions: ['words', 'icons'],
  nav: ['words', 'icons'],
  photos: ['color', 'gray'],
  suggested: ['hide', 'show'],
  ads: ['hide', 'show'],
  stories: ['show', 'hide'],
  caughtUp: ['stop', 'scroll'],
  feedReels: ['show', 'hide'],
  likes: ['show', 'hide'],
  autoplay: ['on', 'off'],
  sidebar: ['hide', 'show'],
  reels: ['hide', 'show'],
  explore: ['hide', 'show'],
  meta: ['hide', 'show'],
  notes: ['hide', 'show'],
} as const satisfies { [K in Exclude<keyof Settings, 'v' | 'enabled'>]: readonly Settings[K][] };

export type Choice = keyof typeof CHOICES;

/** How the popup lists them: a group name, then [setting, label, hint]. */
export const GROUPS: [string, [Choice, string, string][]][] = [
  [
    'look',
    [
      ['theme', 'theme', ''],
      ['actions', 'post actions', 'like · comment · share · save'],
      ['nav', 'navigation', ''],
      ['photos', 'photos', 'gray until you point at one'],
    ],
  ],
  [
    'feed',
    [
      ['suggested', 'suggested posts', 'from accounts you don’t follow'],
      ['ads', 'sponsored posts', 'posts someone paid to show you'],
      ['caughtUp', 'after “caught up”', 'end the feed there, or keep going'],
      ['stories', 'stories tray', ''],
      ['feedReels', 'reels in the feed', 'reels from people you follow'],
      ['likes', 'like counts', 'the number beside like, and “liked by”'],
      ['autoplay', 'video autoplay', 'off: videos wait for a press'],
      ['sidebar', 'right column', 'suggestions, footer and chat bubble'],
    ],
  ],
  [
    'pages',
    [
      ['reels', 'reels', 'the tab and feed; reels sent to you still open'],
      ['explore', 'explore grid', 'the grid under search; search still works'],
      ['meta', 'threads & meta ai', ''],
      ['notes', 'notes in messages', 'the row above your inbox'],
    ],
  ],
];

export function sanitize(raw: unknown): Settings {
  const s: Settings = { ...DEFAULTS };
  if (raw && typeof raw === 'object') {
    const r = raw as Record<string, unknown>;
    if (typeof r.enabled === 'boolean') s.enabled = r.enabled;
    // Every value must be one the popup offers, whatever the source: the mirror
    // lives in instagram.com's own localStorage, where any page script can write.
    for (const k of Object.keys(CHOICES) as Choice[]) {
      const v = r[k];
      if (typeof v === 'string' && (CHOICES[k] as readonly string[]).includes(v)) (s as Record<string, unknown>)[k] = v;
    }
  }
  s.v = DEFAULTS.v;
  return s;
}
