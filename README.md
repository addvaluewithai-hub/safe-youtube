# 📺 TV Kids

A safe, cute video app for kids. It looks and feels like a familiar video app (home feed, chips, a player with swipe-up suggestions, an "up next" countdown), **but the child can only see videos from channels a parent approved.**

**Live web version:** https://tvkids.addvaluewithai.workers.dev

---

## الفكرة بالعربي

- ولي الأمر **يدوّر في يوتيوب نفسه** (بالوضع المقيّد) باسم فيديو أو قناة، ويضيف **فيديو واحد بس** أو **القناة كلها** أو **قائمة تشغيل كاملة**، ويقدر يتفرج على الفيديو الأول قبل ما يضيفه. ولصق اللينكات شغال برضه.
- أو يختار من **١٠٧ قناة مقترحة** متراجعة.
- الطفل بيشوف فيديوهات القنوات دي بس: الرئيسية، البحث، والاقتراحات كلها من نفس القنوات.
- المشغّل هو مشغّل يوتيوب الرسمي (IFrame) لكن من غير أزرار يوتيوب، وفوقه طبقة بتمنع أي ضغطة توصل ليوتيوب، فالطفل مايقدرش يخرج من التطبيق.
- **سجل المشاهدة وسجل البحث** بيظهروا لولي الأمر بس (ورا الرقم السري)، ومافيش زرار لمسحهم.

## Features

| Kid side | Parent side (PIN-protected) |
| --- | --- |
| "Hi <name> 👋" home on a dreamy sky with drifting clouds | 4-digit PIN |
| | **Search YouTube** (Restricted Mode) by video or channel name, or paste any channel / video / playlist link |
| | Approve **one video**, a **whole channel**, or a **whole playlist**; preview a video before approving; ✓ marks verified channels |
| Candy-coloured filter chips (all / new / per channel / per playlist) | Approved list with delete buttons |
| Player with custom controls: tap, double-tap ±10s, scrub bar | 107 hand-picked, verified channels in 5 categories, one-tap add or "add all" |
| Swipe **up** on the video → fullscreen; swipe up again → suggestions tray | Child's name for the greeting |
| Swipe **down** → leave fullscreen / close the video | **Watch history** and **search history**: parent-only, cannot be cleared from the app |
| "Up next" countdown at the end (replaces YouTube's end screen) | |
| Search, but only inside approved channels | |
| Saved videos | |

## How it works

```
 Expo app (iOS / Android / Web)                Cloudflare Worker  (worker/)
 ─────────────────────────────                 ───────────────────────────
 channels, PIN, logs: on device  ──/api/feed──▶ reads each approved channel's public RSS feed
                                 ──/api/resolve▶ turns @handle / URL / video link into a channel
 parent search                   ──/api/search─▶ YouTube search in Restricted Mode (videos / channels / playlists)
 player (WebView / iframe)       ──/player────▶ page hosting YouTube's IFrame player (no YT controls)
                                               + serves the web build (dist/)
```

- **No YouTube API key is needed.** Channel feeds come from YouTube's public RSS; search results and playlists are read from YouTube's pages (`worker/src/youtube.ts`). If YouTube changes those pages, that file is the one place to update. Optionally set a `YT_API_KEY` secret on the Worker (`npx wrangler secret put YT_API_KEY` inside `worker/`) to add video durations.
- **Videos are played with YouTube's official embedded player**, so playback and ads stay within YouTube's terms.
- Safety in the player: YouTube's controls are off (`controls=0`), a transparent layer catches every touch, and on mobile the WebView refuses to navigate anywhere outside the player.
- Some videos (most often **Shorts**) don't allow embedding. When one fails, the app shows a friendly message, skips to the next video and hides that video from then on.

## Project layout

```
src/app/            screens (Expo Router)
  (tabs)/           Home, Channels, Me
  watch/[id].tsx    player screen
  channel/[id].tsx  channel page
  search.tsx        search inside approved channels
  parent/           PIN, channels, suggestions, watch + search logs
src/components/     UI (logo, sky & clouds, cards, chips, player)
src/data/suggested-channels.json   the curated channel list
src/lib/            store (AsyncStorage), API client, suggestions ranking, theme
worker/             Cloudflare Worker (API + player page + static hosting)
```

## Run it

```bash
npm install
npm --prefix worker install
```

Web (served by the Worker, closest to production):

```bash
npm run build:web
npm run worker:dev     # http://localhost:8787
```

Phone (Expo dev server; the app talks to the deployed Worker by default):

```bash
npx expo start
```

The app uses `react-native-webview`, so on a phone use a development build (`npx expo run:android` / `run:ios`, or `npx eas-cli@latest build --profile development`) rather than Expo Go.

Point the app at another Worker with `EXPO_PUBLIC_API_URL=https://your-worker.workers.dev`.

## Deploy

```bash
npm run deploy         # builds the web app and deploys the Worker (needs CLOUDFLARE_API_TOKEN)
```

Store builds: `npx eas-cli@latest build -p android` / `-p ios`.

## Checks

```bash
npm run typecheck
npm run lint
```
