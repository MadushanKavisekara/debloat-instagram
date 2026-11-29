# Chrome Web Store listing

Everything the developer console asks for, ready to paste. Images are in this folder.

## Package

`.output/debloat-instagram-1.0.0-chrome.zip` (made with `bun run zip`).

## Store listing

**Name** (from the manifest): debloat: a quiet theme for instagram

**Summary** (from the manifest, 131 of 132 characters): restyles instagram as one quiet column in dark or light, with words in place of icons and less to scroll past. it collects no data.

**Category:** Social Networking

**Language:** English

**Description:**

```
debloat restyles instagram.com in your browser: one quiet column, a rail of words in place of icons, menus and settings as plain lists, and one warm palette in dark or light.

It also leaves out what you scroll past to reach the people you follow. Each of these is a setting in the toolbar popup:

• Suggested posts from accounts you don't follow
• Sponsored posts
• Reels: the tab and the endless reels feed (a reel someone sends you still opens)
• The explore grid (search still works)
• Threads and Meta AI links, and the notes row in Messages
• The stories tray, like counts and video autoplay, if you like

Look
• Theme: auto, ink (dark) or paper (light), or Instagram's own colors
• Post actions as words: like 292 · comment 1 · share 79 · save
• The same rail of words on every page, with the page you're on in ink
• Photos in color, or gray until you point at them

The home feed reads ahead, so posts are ready before you reach them.

Alt+Shift+I turns debloat on or off. Turning it off brings back Instagram as it was, without a reload.

Privacy: debloat collects no data. It has no server, no analytics and no account. Your settings stay in your browser. Its only requests go to Instagram, for the next part of your home feed, exactly as Instagram itself asks for it.

Open source (MIT): https://github.com/MadushanKavisekara/debloat-instagram

Not affiliated with Meta. Instagram is a trademark of Meta Platforms, Inc.
```

**Graphic assets** (in this folder):

- Store icon, 128×128: `icon-128.png`
- Screenshots, 1280×800: `screenshot-1-home.png` … `screenshot-5-popup.png`
- Small promo tile, 440×280: `promo-small-440x280.png`
- Marquee promo tile, 1400×560 (optional): `promo-marquee-1400x560.png`

**Website:** https://github.com/MadushanKavisekara/debloat-instagram

**Support URL:** https://github.com/MadushanKavisekara/debloat-instagram/issues

## Privacy practices

**Single purpose:**

```
debloat restyles instagram.com into a quieter page (one column, a rail of words, a calm palette) and lets you leave out the parts you scroll past, such as suggested posts, sponsored posts, reels and the explore grid.
```

**Permission justification, storage:**

```
Remembers your debloat settings (theme, and which parts of Instagram to hide) in your own browser.
```

**Host permission justification, instagram.com:**

```
debloat only works on instagram.com: its content scripts restyle Instagram's pages and leave out the parts you choose to hide. To keep the home feed from stalling, it also asks Instagram for the next part of your feed a little early, exactly as Instagram itself does, from your browser and session. It runs on no other site.
```

**Remote code:** No, I am not using remote code. (All code ships in the package.)

**Data usage:** debloat collects none of the listed data types. Tick none of them, and certify the three statements (no selling or transferring data, no use unrelated to the single purpose, no use for credit).

**Privacy policy URL:** https://github.com/MadushanKavisekara/debloat-instagram/blob/main/PRIVACY.md

## Distribution

**Visibility:** Public. **Regions:** All regions. **Pricing:** Free.
