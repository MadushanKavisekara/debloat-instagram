import { KEY, sanitize, type Settings } from './settings';

// The home feed, as Instagram's data has it: a connection of edges, each a
// post (node.media), an ad (node.ad) or a suggested post (node.explore_story).
// Removing an edge here means Instagram never knows it was there: its feed
// lays out, measures and recycles only what is left, so nothing is hidden
// after the fact and nothing drifts.
export const FEED = 'xdt_api__v1__feed__timeline__connection';

type Edge = { node?: { ad?: unknown; explore_story?: unknown; media?: { product_type?: string; user?: { friendship_status?: { following?: boolean } | null } | null } | null } | null };

/** The settings as the content script last mirrored them into this site's storage. */
export function mirrored(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return sanitize(raw ? JSON.parse(raw) : null);
  } catch {
    return sanitize(null);
  }
}

/** Should this edge be left out, under these settings? */
export function drop(edge: Edge, s: Settings): boolean {
  const n = edge?.node;
  if (!n) return false;
  if (n.ad != null) return s.ads === 'hide';
  if (n.explore_story != null) return s.suggested === 'hide';
  const m = n.media;
  if (!m) return false;
  // A post from an account you don't follow (said outright; your own posts
  // and anything unsure stay).
  if (m.user?.friendship_status?.following === false && s.suggested === 'hide') return true;
  if (m.product_type === 'clips' && s.feedReels === 'hide') return true;
  return false;
}

/** Remove the dropped edges from every home-feed connection inside a parsed payload. */
export function filterFeed(root: unknown, s: Settings): { had: number; kept: number } {
  let had = 0;
  let kept = 0;
  const seen = new Set<object>();
  const walk = (v: unknown, depth: number) => {
    if (!v || typeof v !== 'object' || depth > 40 || seen.has(v)) return;
    seen.add(v);
    if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
      return;
    }
    const o = v as Record<string, unknown>;
    const conn = o[FEED] as { edges?: Edge[] } | undefined;
    if (conn && Array.isArray(conn.edges)) {
      had += conn.edges.length;
      const left = conn.edges.filter((e) => !drop(e, s));
      // Never an empty batch: Instagram reads one as "you follow nobody",
      // shows its empty-feed screen and stops asking for more. If nothing
      // would be left, one item stays (a suggestion rather than an ad), and
      // the stylesheet hides it like any other.
      if (!left.length && conn.edges.length) {
        left.push(conn.edges.find((e) => e?.node?.explore_story != null) ?? conn.edges.find((e) => e?.node?.ad == null) ?? conn.edges[0]!);
      }
      conn.edges = left;
      kept += conn.edges.length;
    }
    for (const k in o) walk(o[k], depth + 1);
  };
  walk(root, 0);
  return { had, kept };
}
