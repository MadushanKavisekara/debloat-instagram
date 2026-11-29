import { addKinds, postKinds } from '../lib/feed';
import { FEED, filterFeed, mirrored } from '../lib/filter';
import { installPrefetch } from '../lib/prefetch';

// Runs in the page's own world, before Instagram's code. Instagram's home feed
// renders only the posts near the screen and pads the rest, working out where
// each post sits from a height it measures once, right after React inserts the
// post. A post hidden a moment later (by the content script, whose observer
// runs after React has finished) was still counted at its full height, so the
// feed's idea of where its posts are drifted further with every hidden one,
// until it drew posts above the screen and left the screen blank.
//
// So a post is classified here, in the same call that inserts it: by the time
// Instagram measures it, it already carries data-dbl-kind="ad …" and the
// stylesheet has hidden it (or not, as the settings say). Nothing else is
// changed, and the check costs nothing for anything that isn't a post.
//
// That alone is not enough: Instagram's feed lays posts out from heights it
// knows from its own data, so a post that is there in the data but hidden on
// the page still takes its place in Instagram's sums, and after a few of them
// the feed drew posts thousands of pixels above where you were looking, and
// the screen went blank. So, first of all, the home feed's ads and suggested
// posts are taken out of the data itself, as Instagram parses it (both the
// first batch, embedded in the page, and every batch after, which come by
// XHR); see lib/filter.ts. The stamp below is the second line, for anything
// the data doesn't say plainly.
export default defineContentScript({
  matches: ['https://www.instagram.com/*', 'https://instagram.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  main() {
    // Read the home feed ahead, so a feed with its ads and suggestions taken
    // out still has posts ready (lib/prefetch.ts).
    installPrefetch(() => location.pathname === '/' && mirrored().enabled);

    const parse = JSON.parse;
    JSON.parse = function (this: unknown, text: string, reviver?: (this: unknown, key: string, value: unknown) => unknown) {
      const out = parse.call(this, text, reviver);
      try {
        // A cheap test first: only payloads that carry the home feed are walked.
        if (typeof text === 'string' && text.length > 2000 && text.includes(FEED)) {
          const s = mirrored();
          if (s.enabled) filterFeed(out, s);
        }
      } catch {
        /* never in Instagram's way */
      }
      return out;
    } as typeof JSON.parse;

    const insertBefore = Node.prototype.insertBefore;
    const appendChild = Node.prototype.appendChild;

    function stamp(parent: Node, node: Node) {
      try {
        if (node.nodeType !== 1 || !parent.isConnected) return;
        const el = node as Element;
        if (el.tagName === 'ARTICLE') addKinds(el, postKinds(el));
        else {
          // A post's parts can also arrive after the post itself.
          const art = (parent as Element).closest?.('article');
          if (art) addKinds(art, postKinds(art));
          for (const a of el.getElementsByTagName('article')) addKinds(a, postKinds(a));
        }
      } catch {
        /* never in Instagram's way */
      }
    }

    Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, child: Node | null): T {
      const out = insertBefore.call(this, node, child) as T;
      stamp(this, node);
      return out;
    };
    Node.prototype.appendChild = function <T extends Node>(this: Node, node: T): T {
      const out = appendChild.call(this, node) as T;
      stamp(this, node);
      return out;
    };
  },
});
