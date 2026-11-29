// Which kinds a feed post is: shared by the content script (which re-checks
// posts as they change) and the page-world stamp (which checks each post the
// moment Instagram inserts it, before Instagram's feed measures it).

// The label Instagram puts under the name on a paid post ("Ad" in 2026, "Sponsored"
// before), in the languages it is most often seen in. Matched as a whole label only.
export const SPONSORED = new Set(['Ad', 'Sponsored', 'Anzeige', 'Gesponsert', 'Publicité', 'Sponsorisé', 'Publicidad', 'Patrocinado', 'Pubblicità', 'Sponsorizzato', 'Advertentie', 'Gesponsord', 'Reklama', 'Sponsorowane', 'Annons', 'Sponsrad', 'Annonse', 'Sponset', 'Mainos', 'Реклама', '広告', '광고', '广告', '赞助内容', '廣告', '贊助']);
export const SUGGESTED = 'Suggested for you';
const SUGGESTED_LABELS = new Set(['Follow', SUGGESTED]);

// A post's name line is the first block of its first block (Instagram's
// posts have had no <header> since 2025); a <header>, where there is one.
export function nameLine(art: Element): Element | null {
  return art.querySelector('header') ?? art.firstElementChild?.firstElementChild ?? null;
}

// Some element under root whose own text is exactly one of words.
export function hasLabel(root: Element, words: Set<string>): boolean {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (words.has((n.nodeValue ?? '').trim())) return true;
  }
  return false;
}

/** The kinds a post is, from what's in it: ad, suggested (home only), feedreel, after. */
export function postKinds(art: Element): string[] {
  const kinds: string[] = [];
  const head = nameLine(art);
  if (head && !head.querySelector('video')) {
    const t = head.textContent ?? '';
    if (t && hasLabel(head, SPONSORED)) kinds.push('ad');
    if (location.pathname === '/' && (t.includes('Follow') || t.includes(SUGGESTED)) && hasLabel(head, SUGGESTED_LABELS)) kinds.push('suggested');
  }
  if (art.querySelector('a[href*="/reel/"]')) kinds.push('feedreel');
  const end = document.querySelector('[data-dbl-kind~="caughtup"]');
  if (end && end.compareDocumentPosition(art) & Node.DOCUMENT_POSITION_FOLLOWING) kinds.push('after');
  return kinds;
}

export function addKinds(el: Element, kinds: string[]) {
  if (!kinds.length) return;
  const have = (el.getAttribute('data-dbl-kind') ?? '').split(' ').filter(Boolean);
  const next = [...new Set([...have, ...kinds])];
  if (next.length !== have.length) el.setAttribute('data-dbl-kind', next.join(' '));
}
