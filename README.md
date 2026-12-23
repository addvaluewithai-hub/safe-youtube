# 📺 TV Kids

A safe, cute video app for kids. It looks and feels like a familiar video app (home feed, chips, a player with swipe-up suggestions, an "up next" countdown), **but the child can only see videos from channels a parent approved.**

**Live web version:** https://tvkids.addvaluewithai.workers.dev

---

## الفكرة بالعربي

- ولي الأمر **يدوّر في يوتيوب نفسه** (بالوضع المقيّد) باسم فيديو أو قناة، ويضيف **فيديو واحد بس** أو **القناة كلها** أو **قائمة تشغيل كاملة**، ويقدر يتفرج على الفيديو الأول قبل ما يضيفه. ولصق اللينكات شغال برضه.
- أو يختار من **٩٨ قناة مقترحة** متراجعة.
- الطفل بيشوف فيديوهات القنوات دي بس: الرئيسية، البحث، والاقتراحات كلها من نفس القنوات.
- المشغّل هو مشغّل يوتيوب الرسمي (IFrame) لكن من غير أزرار يوتيوب، وفوقه طبقة بتمنع أي ضغطة توصل ليوتيوب، فالطفل مايقدرش يخرج من التطبيق.
- **سجل المشاهدة وسجل البحث** بيظهروا لولي الأمر بس (ورا الرقم السري). محفوظين برّه الجهاز، وقاعدة البيانات نفسها بترفض مسحهم أو تعديلهم.
- **تقرير يومي على الإيميل** لحد ٥ أولياء أمور: وقت المشاهدة، والفيديوهات، والبحث، وأي نشاط تاني.

## Features

**Kid side**

- **Home**: "أهلاً يا <name> 👋", a row of channel pictures, then an endless mix of every approved channel, one video from each in turn.
- **Shorts**: kept apart from normal videos, in their own tab. Swipe up and down (or use the arrows) in a full-height player.
- **Channels**: a shelf of big round pictures with how many new videos each has. A channel's page has **New / All / Most popular / Shorts**, up to about 100 videos in each.
- **Search** only inside approved channels, and forgiving: typos, half words, Arabic spelling variants, and names written in the other alphabet ("بيبا بيج" finds *Peppa Pig*). Channels show up in the results too.
- **Videos carry on where the child stopped**, after fullscreen, leaving the page or closing the app. A bar on each picture shows how far they got.
- Player: tap, double-tap ±10s, a wide scrub bar; swipe up for fullscreen, again for suggestions; swipe down to leave. "Up next" countdown at the end.
- The bars slide away while scrolling so the videos get the whole screen; wide screens use a side rail instead of a bottom bar.
- Saved videos.

**Parent side** (4-digit PIN, changeable in **Settings**)

- **Add**: search YouTube itself (Restricted Mode) or paste a channel / video / playlist link. Approve one video, a whole channel or a whole playlist, with a preview first. ✓ marks verified channels.
- **Approved**: everything added so far, with delete buttons.
- **Suggested**: 98 hand-picked channels in 5 categories.
- **History**: what was watched (and for how long) and what was searched. Parents only. It is kept on the server, so clearing the app or the browser doesn't clear it.
- **Daily report by email** to up to 5 parents, at an hour they choose: watch time, videos, searches, wrong PIN attempts, changes to the approved list. Each address confirms first, and every report has a stop link.
- **Video quality**, down to 144p (about 95 MB an hour instead of 370 or more). The parent picks it once in YouTube's own menu, which is the only place YouTube allows it; YouTube then uses it for every video on that device.
- **Restore by email** on a wiped or new device: brings back the approved list and the history.

## How it works

```
 Expo app (iOS / Android / Web)                Cloudflare Worker  (worker/)
 ─────────────────────────────                 ───────────────────────────
 app (works offline)              ──/api/feed──▶ reads each approved channel's public RSS feed
 channel page                    ──/api/channel▶ up to ~100 videos of one section (new, popular, Shorts)
                                 ──/api/resolve▶ turns @handle / URL / video link into a channel
 parent search                   ──/api/search─▶ YouTube search in Restricted Mode (videos / channels / playlists)
 activity queue on the device    ──/api/family▶ activity log, parents' emails, backup (D1) + daily report (cron)
 player (WebView / iframe)       ──/player────▶ page hosting YouTube's IFrame player (no YT controls)
                                               + serves the web build (dist/)
```

- **No YouTube API key is needed.** The newest videos come from YouTube's public RSS; channel pages, search results and playlists are read from YouTube's pages (`worker/src/youtube.ts`). If YouTube changes those pages, that file is the one place to update. Optionally set a `YT_API_KEY` secret on the Worker (`npx wrangler secret put YT_API_KEY` inside `worker/`) to add video durations.
- **Videos are played with YouTube's official embedded player**, so playback and ads stay within YouTube's terms.
- Safety in the player: YouTube's controls are off (`controls=0`), a transparent layer catches every touch, and on mobile the WebView refuses to navigate anywhere outside the player.
- If a video won't play, the app shows a friendly message, moves to the next one and hides that video for a few hours. After three failures in a row it stops, since that means the connection is the problem.

### The activity log and the reports (`worker/src/family.ts`, `worker/src/report.ts`)

- The app writes everything to a queue on the device first and sends it when there is a connection.
- `events` in D1 only grows: triggers in `worker/migrations/0001_family.sql` refuse `DELETE`, and any `UPDATE` other than a longer watch time.
- A cron job runs every ten minutes and sends the reports that are due in each family's own time zone. Each event remembers how much of it was reported, so a device that was offline for days, or a video still playing at report time, is neither missed nor counted twice.
- Emails go out through [Cloudflare Email Service](https://developers.cloudflare.com/email-service/) from `MAIL_FROM` in `worker/wrangler.jsonc`, which has to be on a domain of the account with Email Routing or Email Sending turned on.
  **On the Workers Free plan Cloudflare only delivers to addresses verified in the account** (Email > Destination addresses). Others show as "not enabled yet" in Settings and are tried again every hour. The Workers Paid plan with a sending domain reaches any address.

## Project layout

```
src/app/            screens (Expo Router)
  (tabs)/           Home, Shorts, Channels, Me
  watch/[id].tsx    player screen
  shorts/[id].tsx   swipeable Shorts player
  playlist/[id].tsx an approved playlist
  channel/[id].tsx  channel page (new / all / popular / Shorts)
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
npm --prefix worker run migrate   # only when worker/migrations has something new
npm run deploy                    # builds the web app and deploys the Worker (needs CLOUDFLARE_API_TOKEN)
```

Store builds: `npx eas-cli@latest build -p android` / `-p ios`.

## Checks

```bash
npm run typecheck
npm run lint
```
