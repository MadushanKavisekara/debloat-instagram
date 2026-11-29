// Reading ahead in the home feed.
//
// Instagram's server sends the home feed 10 items at a time, about 2.5s per
// batch, and asks for the next one when you're within about a screen and a half
// of the end. With ads and suggested posts taken out (lib/filter.ts) a batch
// often leaves only 2-4 posts, so you reached the end every few posts and
// waited at the spinner.
//
// So as soon as a batch arrives, the next one is requested in the background,
// exactly as Instagram itself would ask for it (same address, same body with
// the new cursor, same headers, your own session); up to four batches ahead.
// When Instagram then asks for that batch, it gets the copy at once instead of
// waiting on the network (the request is pointed at a local copy, so the
// browser itself delivers it). Anything unexpected (an error, a response type other
// than text, a cursor nobody fetched) falls through to Instagram's own request,
// untouched.

const QUERY = 'PolarisFeedRootPagination';
// Batches arrive one at a time (each carries the cursor for the next), about
// 2.5s apart; four ahead is roughly a dozen posts ready while you read.
const AHEAD = 4;

type Saved = { text: string; headers: string; url: string };
type Entry = { done: Promise<Saved | null>; result?: Saved | null };

type Xhr = XMLHttpRequest & { __dblUrl?: string; __dblMethod?: string; __dblHeaders?: [string, string][] };

export function installPrefetch(enabled: () => boolean) {
  const proto = XMLHttpRequest.prototype;
  const open = proto.open;
  const send = proto.send;
  const setHeader = proto.setRequestHeader;
  const cache = new Map<string, Entry>();

  proto.open = function (this: Xhr, method: string, url: string | URL, ...rest: unknown[]) {
    this.__dblMethod = method;
    this.__dblUrl = String(url);
    this.__dblHeaders = [];
    return (open as (...a: unknown[]) => void).call(this, method, url, ...rest);
  } as typeof proto.open;

  proto.setRequestHeader = function (this: Xhr, name: string, value: string) {
    this.__dblHeaders?.push([name, value]);
    return setHeader.call(this, name, value);
  };

  proto.send = function (this: Xhr, body?: Document | XMLHttpRequestBodyInit | null) {
    try {
      if (enabled() && typeof body === 'string' && body.includes(QUERY) && (this.responseType === '' || this.responseType === 'text')) {
        const cursor = afterOf(body);
        const entry = cursor ? cache.get(cursor) : undefined;
        if (entry) {
          cache.delete(cursor!);
          const answer = (saved: Saved | null) => {
            if (!saved) {
              send.call(this, body); // the read-ahead failed: ask the network after all
              return;
            }
            // The same request object, pointed at the saved copy: the browser
            // delivers it through a real load (every event and property as
            // Instagram expects), just without the trip to the server.
            const url = URL.createObjectURL(new Blob([saved.text], { type: contentType(saved.headers) }));
            open.call(this, 'GET', url, true);
            send.call(this, null);
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
            ahead(this, body, saved.text, AHEAD);
          };
          if (entry.result !== undefined) setTimeout(() => answer(entry.result!), 0);
          else entry.done.then(answer);
          return;
        }
        // Instagram's own request: when it lands, read the next batches ahead.
        this.addEventListener('load', () => {
          try {
            if (this.status === 200) ahead(this, body, this.responseText, AHEAD);
          } catch {
            /* never in Instagram's way */
          }
        });
      }
    } catch {
      /* never in Instagram's way */
    }
    return send.call(this, body);
  };

  // Start reading the batch after the one in `text`, and (as each lands) the
  // ones after that, `depth` batches in all.
  function ahead(template: Xhr, body: string, text: string, depth: number) {
    if (depth <= 0) return;
    const next = endCursor(text);
    if (!next || cache.has(next)) return;
    const nextBody = withAfter(body, next);
    if (!nextBody) return;
    const entry: Entry = {
      done: fetchLike(template, nextBody).then(
        (saved) => {
          entry.result = saved;
          if (saved) ahead(template, nextBody, saved.text, depth - 1);
          return saved;
        },
        () => (entry.result = null),
      ),
    };
    cache.set(next, entry);
    // A batch nobody asked for within a few minutes is forgotten.
    setTimeout(() => cache.get(next) === entry && cache.delete(next), 5 * 60_000);
  }

  // The same request Instagram made, with a different body.
  function fetchLike(template: Xhr, body: string): Promise<Saved | null> {
    return new Promise((resolve) => {
      const x = new XMLHttpRequest();
      open.call(x, template.__dblMethod ?? 'POST', template.__dblUrl ?? '/graphql/query', true);
      x.withCredentials = template.withCredentials;
      for (const [k, v] of template.__dblHeaders ?? []) setHeader.call(x, k, v);
      x.onload = () => resolve(x.status === 200 ? { text: x.responseText, headers: x.getAllResponseHeaders(), url: x.responseURL } : null);
      x.onerror = x.onabort = x.ontimeout = () => resolve(null);
      send.call(x, body);
    });
  }
}

function contentType(headers: string): string {
  return /^content-type:\s*([^;\r\n]+)/im.exec(headers)?.[1]?.trim() ?? 'application/json';
}

function afterOf(body: string): string | null {
  try {
    const v = JSON.parse(new URLSearchParams(body).get('variables') ?? '{}') as { after?: string };
    return typeof v.after === 'string' ? v.after : null;
  } catch {
    return null;
  }
}

function withAfter(body: string, after: string): string | null {
  try {
    const p = new URLSearchParams(body);
    const v = JSON.parse(p.get('variables') ?? '{}') as Record<string, unknown>;
    v.after = after;
    p.set('variables', JSON.stringify(v));
    return p.toString();
  } catch {
    return null;
  }
}

// The cursor for the batch after this one, read without parsing the whole
// response (it's the feed connection's page_info.end_cursor).
function endCursor(text: string): string | null {
  const m = /"page_info":\{[^{}]*?"end_cursor":"((?:[^"\\]|\\.)*)"[^{}]*?\}/.exec(text);
  if (!m) return null;
  if (/"has_next_page":false/.test(m[0])) return null;
  try {
    return JSON.parse(`"${m[1]}"`) as string;
  } catch {
    return null;
  }
}
