<p>
  <img src="brand/logo.svg" alt="debloat: a quiet theme for Instagram" width="300">
</p>

debloat is a Chrome extension that restyles instagram.com in place: one column, a rail of words in place of icons, menus and settings as plain lists, and one warm palette in dark or light. It also leaves out what you scroll past to reach the people you follow, like reels, the explore grid and suggested posts. Each of those is a setting.

It runs only on instagram.com and asks for one permission, `storage`, to remember your settings. It makes one kind of request of its own, and only to Instagram: the next part of your home feed, asked for a little early, exactly as Instagram itself asks for it (see [Reading ahead](#how-it-works)). Nothing leaves your browser for anywhere else, and it collects no data.

Inspired by [X–Minimal](https://github.com/os6/x-minimal) for x.com. No code is shared with it. Not affiliated with Meta; Instagram is a trademark of Meta Platforms, Inc.

![debloat on Instagram's home feed, in ink: a rail of words on the left and one quiet column of posts](docs/readme/1-hero.jpg)

| | |
|---|---|
| ![Instagram's home feed as it comes: icons, stories, suggestions and a chat bubble](docs/readme/2-instagram.jpg) | ![The same feed with debloat, in paper](docs/readme/4-paper.jpg) |
| Instagram as it comes | debloat, in paper |
| ![A post with its actions as words: like 292 · comment 1 · repost 7 · share 79 · save](docs/readme/3-post.jpg) | ![The "more" menu as a plain list of words](docs/readme/5-menu.jpg) |
| Actions as words, with their counts | Every menu as a plain list |

<p align="center"><img src="docs/readme/6-popup.jpg" alt="The settings popup: segmented choices for look and feed" width="340"></p>

<sub>The screenshots use placeholder names and images in place of real accounts.</sub>

## Install

Build from source with [Bun](https://bun.sh):

```sh
git clone https://github.com/MadushanKavisekara/debloat-instagram.git
cd debloat-instagram
bun install
bun run build            # writes .output/chrome-mv3
```

Open `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and pick `.output/chrome-mv3`.

## Settings

Click the toolbar icon. Every change applies at once to open Instagram tabs, without a reload. `⌥⇧I` / `Alt+Shift+I` turns debloat on or off. The default comes first.

### Look

| Setting | Options | What it does |
|---|---|---|
| theme | auto · ink · paper · instagram | Auto follows your system's dark or light mode. Ink and paper are one warm gray palette across every page, menu and dialog: Instagram's blue (links, "Follow", carousel dots, verified checks) becomes ink, filled buttons are dark gray, story rings are gray. Instagram's own light/dark mode is switched to match, so its dark-only parts never show through paper. Instagram leaves its colors alone. |
| post actions | words · icons | `like 10K · comment 2 · repost 9 · share 14 · save`. A like or save you've made is shown in the accent color. |
| navigation | words · icons | `home · messages · search · notifications · create · profile`: one 168px rail, the same on every page, with the page you're on in ink and unread counts after their word. Every page is moved over to make room, so nothing runs into it. Below 768px, where Instagram puts its nav along the bottom, it keeps Instagram's icons. |
| photos | color · gray | Gray until you point at the post. |

### Feed

| Setting | Options | What it does |
|---|---|---|
| suggested posts | hide · show | Posts from accounts you don't follow (the ones with a Follow button on the name line), and "suggested for you" blocks. |
| sponsored posts | hide · show | Posts someone paid to show you: hidden, or shown as Instagram shows them. |
| after "caught up" | stop · scroll | Home ends at "you've completely caught up" instead of rolling on into suggested posts. |
| stories tray | show · hide | The row of stories at the top of home. |
| reels in the feed | show · hide | Reels from people you follow. |
| like counts | show · hide | The number beside like, and "liked by …". |
| video autoplay | on · off | Off: feed videos start only when you press them. Stories and reels you open still play. |
| right column | hide · show | Your account, the suggestions and the footer beside the feed, and the floating chat bubble. |

### Pages

| Setting | Options | What it does |
|---|---|---|
| reels | hide · show | The reels tab, the endless `/reels/` page (it sends you home) and the reels tab on profiles. A single reel someone sends you (`/reel/…`) still opens. |
| explore grid | hide · show | The grid on `/explore/`. Instagram's search lives on that page now, so the search box stays. |
| threads & meta ai | hide · show | Threads, Meta AI and "also from Meta" links. |
| notes in messages | hide · show | The row of notes above your Messages inbox. |

### Always on

- The rail: Instagram's nav floats over the page with the page offset by 72px, each page its own way. debloat widens the rail's own column to 168px and moves the page beside it over by the difference, so the rail is identical on home, Messages, Settings, profiles and every other page. The notifications and search panels, which Instagram opens inside the same column, still grow to their full width.
- Every popover menu ("more", a post's "…") is one solid panel with a hairline edge and a list of lowercase words, no icons.
- Settings: the list on the left is words only, with small gray section titles and the page you're on highlighted.
- One palette across home, profiles, posts, Messages, Settings, search, notifications and every dialog, in both grounds.

## How it works

Instagram's class names are generated and change with every release, so the extension never uses them. A content script runs at `document_start`. It adds one stylesheet and puts each setting on `<html>` as `data-dbl-<setting>`. A scanner then reads what is stable on the page (link paths, ARIA labels on icons, roles, a few words of text) and labels elements with `data-dbl-kind="suggested reels …"`. The stylesheet decides what each kind looks like under the current settings, so changing a setting never needs a rescan, and turning debloat off brings back Instagram as it was.

- **From the first frame**: the observer is attached at `document_start`, before the parser adds anything, so what Instagram draws while the page is still loading is marked before it's painted. The right column is found by its width as soon as it appears, without waiting for the feed. The color remap from the last visit is kept in `localStorage` and applied at once.
- **The home feed's data**: Instagram's feed lays posts out from heights it knows from its own data, and draws only the ones near the screen. A post hidden on the page but still in the data kept its place in those sums, and after a few the feed drew posts far above where you were looking: a blank screen. So the posts you've chosen to leave out (suggested posts, sponsored posts, and reels if you hide them) are taken out of the data itself, as Instagram parses it, by a small script in the page's own world (`entrypoints/stamp.content.ts`, `lib/filter.ts`). It reads the settings from the copy the content script keeps in the site's storage. Changing one of those settings reloads the home feed.
- **Reading ahead**: Instagram's server sends the feed 10 items at a time, about 2.5s per batch, and in a typical batch only 2–4 are posts from people you follow. So as soon as a batch lands, debloat asks for the next ones in the background, exactly as Instagram would (up to four ahead), and when Instagram asks for one it's delivered from that copy through a real request to a local `blob:` URL (`lib/prefetch.ts`). While the end of the feed is near, the page is also told it scrolled, so Instagram keeps loading even when a short feed can't scroll yet. A batch is never filtered down to nothing: Instagram would read that as "you follow nobody" and stop.
- **No flashes**: the scanner runs inside the MutationObserver callback, which runs after Instagram adds something and before the browser paints it. A post, a nav item or an ad is marked in the same frame it first appears, so nothing is drawn as Instagram's and then swapped. Each callback looks only at what was just added and reads no layout. In a 40-step scroll test, no icon or ad reached the screen untagged.
- **Colors**: Instagram's own tokens (`--ig-primary-background`, `--ig-primary-text`, …) are re-pointed at the palette, on `<html>`, on Instagram's mode classes, and on containers that set them inline (the post view). Instagram writes them as `r, g, b` triplets in some releases and as colors in others, so the script reads which form the page uses and the sheet has a map for each. Instagram also writes blues and cool grays straight onto its generated classes (`._at8n { background-color: rgb(33, 35, 40) }`). The script reads each stylesheet once as it arrives and gives those declarations back, pointed at the palette.
- **Ads**: the label under the poster's name, matched as a whole word and only on the post's top line, so a caption that says "Ad" doesn't count.
- **Side blocks** (stories tray, right column, suggestion carousels): each is the largest block around its anchor that holds no feed post. Nothing is hidden until the feed itself is on the page.
- **First paint**: settings are mirrored into instagram.com's `localStorage`, so the first frame is already styled before `chrome.storage` answers.

Files:

- `lib/settings.ts`: every setting, its choices and the popup's labels.
- `entrypoints/content/index.ts`: the scanner, the route guard and autoplay.
- `entrypoints/content/style.css`: the palette, the token map and what each kind looks like.
- `entrypoints/popup/`: the toolbar popup.
- `entrypoints/background.ts`: the `⌥⇧I` command and the "off" badge.
- `scripts/icons.ts`: draws the toolbar icons with no image library (`bun run icons`).

## Known limits

- Text matching is English for "Suggested for you", "Follow" and "caught up"; ads are matched in about 15 languages. With Instagram in another language, those blocks may stay visible. Everything matched by link or icon still works.
- Hidden posts still load in the background: Instagram keeps fetching as you scroll, it just isn't shown.
- Instagram changes its markup often. When something shows through, the fix is almost always one selector or label in `entrypoints/content/index.ts`.

## Develop

A local build (`bun run build:local`) reloads itself when a new build lands on disk: each build writes a stamp to `build.txt`, and the background compares it with its own every few seconds while an Instagram tab is open, then reloads the extension and the tab. Store builds (`bun run build`, `bun run zip`) leave this out entirely.

```sh
bun run build:local      # a local build, which reloads itself (see above)
bun run dev              # WXT dev mode, reloads the extension as you edit
bun run check            # types
bun run zip              # the Chrome Web Store package (store/listing.md has the listing)
```

## Contributing

Instagram changes its markup often. If something shows through or looks off, open an issue with the page it's on and a screenshot. Pull requests are welcome; keep each to one fix and say which page you checked it on. Run `bun run check` first.

## License

[MIT](LICENSE). Instagram is a trademark of Meta Platforms, Inc. This project is not affiliated with Meta.

The Inter font in `scripts/fonts`, used only to draw the logo (`bun run brand`), is under the SIL Open Font License ([scripts/fonts/OFL.txt](scripts/fonts/OFL.txt)).
