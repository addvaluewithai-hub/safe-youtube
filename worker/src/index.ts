/**
 * TV Kids API — Cloudflare Worker
 *
 * - GET  /api/resolve?q=<@handle | channel URL | channel id | video URL>
 *        -> { id, title, handle, avatar }
 * - GET  /api/search?q=..&type=all|video|channel|playlist
 *        -> { items: SearchItem[] }  YouTube search in Restricted Mode, or details for a pasted link
 * - GET  /api/feed?ids=UC..,UC..&pl=PL..,PL..
 *        -> { videos: Video[] }  latest videos + Shorts of approved channels, and videos of approved playlists
 * - GET  /api/channel?id=UC..&list=latest|popular|shorts
 *        -> { videos: Video[] }  up to ~100 videos of one channel, for the channel page
 * - GET  /player?v=<videoId>&t=<sec> -> HTML page hosting the YouTube IFrame player with no controls.
 *        The app puts its own controls on top, so kids can't tap through to YouTube.
 * - /api/family/...                 -> the activity log, parents' emails and backup (family.ts, D1 database)
 * - /email/confirm, /email/stop     -> the buttons in the emails; daily reports go out from `scheduled`
 * - GET  /player?v=..&menu=1       -> the same with YouTube's own controls, for parents to pick the quality in
 * - everything else                -> static web build (Expo web export in ../dist)
 *
 * No YouTube API key is needed: channel feeds come from YouTube's public RSS.
 * If the optional secret YT_API_KEY is set, videos get durations as well.
 */

export interface Env extends FamilyEnv {
  ASSETS: Fetcher;
  YT_API_KEY?: string;
}

import { emailPages, familyApi, sendDueReports, type FamilyEnv } from './family';
import {
  CHANNEL_ID_RE,
  CHANNEL_LISTS,
  PLAYLIST_ID_RE,
  VIDEO_ID_RE,
  fetchYT,
  listId,
  listPage,
  oembed,
  playlistVideos,
  search,
  videoInfo,
  type ChannelList,
  type SearchItem,
  type Video,
} from './youtube';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function json(data: unknown, status = 200, maxAge = 0): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
      ...CORS,
    },
  });
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? decodeEntities(m[1].trim()) : '';
};
const attr = (xml: string, name: string, a: string) => {
  const m = xml.match(new RegExp(`<${name}[^>]*\\s${a}="([^"]*)"`));
  return m ? decodeEntities(m[1]) : '';
};


const fetchText = (url: string, ttl: number) => fetchYT(url, ttl);

// ---------- channel resolve ----------

function parseInput(q: string): { channelId?: string; path?: string; videoId?: string } {
  q = q.trim();
  if (CHANNEL_ID_RE.test(q)) return { channelId: q };
  if (q.startsWith('@')) return { path: '/' + encodeURIComponent(q).replace('%40', '@') };
  let url: URL | null = null;
  try {
    url = new URL(q.includes('://') ? q : 'https://' + q);
  } catch {
    url = null;
  }
  if (url && /(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(url.hostname)) {
    if (url.hostname.endsWith('youtu.be')) {
      const id = url.pathname.slice(1, 12);
      if (VIDEO_ID_RE.test(id)) return { videoId: id };
    }
    const v = url.searchParams.get('v');
    if (v && VIDEO_ID_RE.test(v)) return { videoId: v };
    const parts = url.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) return { videoId: parts[1] };
    if (parts[0] === 'channel' && parts[1] && CHANNEL_ID_RE.test(parts[1])) return { channelId: parts[1] };
    if (parts[0]?.startsWith('@')) return { path: '/' + parts[0] };
    if ((parts[0] === 'c' || parts[0] === 'user') && parts[1]) return { path: `/${parts[0]}/${parts[1]}` };
    if (parts[0]) return { path: '/' + parts[0] };
  }
  // plain name -> treat as a handle
  if (/^[\w.\-؀-ۿ]+$/.test(q)) return { path: '/@' + encodeURIComponent(q) };
  return {};
}

async function resolveChannel(q: string) {
  const input = parseInput(q);
  let page: string | null = null;

  if (input.videoId) {
    page = await fetchText(`https://www.youtube.com/watch?v=${input.videoId}`, 3600);
    const m = page?.match(/"channelId":"(UC[\w-]{22})"/);
    page = null;
    if (m) input.channelId = m[1];
    else {
      // watch page unavailable: oEmbed gives the channel URL instead
      const o = await oembed(input.videoId);
      if (!o?.authorUrl) return null;
      Object.assign(input, parseInput(o.authorUrl));
    }
  }

  if (!input.channelId && input.path) {
    page = await fetchText(`https://www.youtube.com${input.path}`, 3600);
    const m =
      page?.match(/"externalId":"(UC[\w-]{22})"/) ||
      page?.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) ||
      page?.match(/"browseId":"(UC[\w-]{22})"/);
    if (!m) return null;
    input.channelId = m[1];
  }

  if (!input.channelId) return null;
  const id = input.channelId;

  if (!page) page = await fetchText(`https://www.youtube.com/channel/${id}`, 3600);

  let title = page ? decodeEntities(page.match(/<meta property="og:title" content="([^"]*)"/)?.[1] ?? '') : '';
  const avatar = page ? decodeEntities(page.match(/<meta property="og:image" content="([^"]*)"/)?.[1] ?? '') : '';
  const handle = page?.match(/"vanityChannelUrl":"https?:\/\/www\.youtube\.com\/(@[^"]+)"/)?.[1] ?? '';

  // confirm via RSS (also gives title if page scraping failed)
  const rss = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, 900);
  if (!rss && !title) return null;
  if (!title && rss) title = tag(rss.split('<entry>')[0], 'title');

  return { id, title, handle: decodeURIComponent(handle), avatar };
}

// ---------- feed ----------

function parseFeed(xml: string): Video[] {
  const head = xml.split('<entry>')[0];
  const channelTitle = tag(head, 'title');
  return xml
    .split('<entry>')
    .slice(1)
    .map((e) => {
      const id = tag(e, 'yt:videoId');
      const views = attr(e, 'media:statistics', 'views');
      const short = /href="https:\/\/www\.youtube\.com\/shorts\//.test(e);
      return {
        id,
        title: tag(e, 'media:title') || tag(e, 'title'),
        channelId: tag(e, 'yt:channelId').replace(/^(?!UC)/, 'UC'),
        channelTitle: tag(e, 'name') || channelTitle,
        published: tag(e, 'published'),
        thumbnail: `https://i.ytimg.com/vi/${id}/${short ? 'oar2' : 'hqdefault'}.jpg`,
        views: views ? Number(views) : null,
        description: tag(e, 'media:description').slice(0, 600),
        short,
      };
    })
    .filter((v) => VIDEO_ID_RE.test(v.id));
}

function isoDurationToSeconds(iso: string): number | null {
  const m = iso.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return null;
  const [, d, h, mi, s] = m.map((x) => Number(x || 0));
  return d * 86400 + h * 3600 + mi * 60 + s;
}

async function addDurations(videos: Video[], key: string) {
  const byId = new Map(videos.map((v) => [v.id, v]));
  const ids = [...byId.keys()];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50).join(',');
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,statistics&id=${chunk}&key=${key}`,
      { cf: { cacheTtl: 3600, cacheEverything: true } },
    );
    if (!res.ok) continue;
    const data = (await res.json()) as {
      items?: { id: string; contentDetails?: { duration?: string }; statistics?: { viewCount?: string } }[];
    };
    for (const it of data.items ?? []) {
      const v = byId.get(it.id);
      if (!v) continue;
      v.duration = it.contentDetails?.duration ? isoDurationToSeconds(it.contentDetails.duration) : null;
      if (it.statistics?.viewCount) v.views = Number(it.statistics.viewCount);
    }
  }
}

async function feed(ids: string[], playlists: string[], env: Env) {
  // The plain channel feed is 15 items with Shorts mixed in, which can leave only a handful of normal
  // videos. Asking for the two lists separately gives 15 of each.
  const results = await Promise.all(
    ids.map(async (id) => {
      const [long, shorts] = await Promise.all([rssList(listId(id, 'latest')), rssList(listId(id, 'shorts'))]);
      if (long.length || shorts.length) return [...long, ...shorts];
      const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, 900);
      return xml ? parseFeed(xml) : [];
    }),
  );
  const allowed = new Set(ids);
  // channel feeds: only ever return videos that belong to an approved channel
  const videos = results.flat().filter((v) => allowed.has(v.channelId));

  const fromPlaylists = await Promise.all(
    playlists.map(async (pl) => {
      const { videos: list } = await playlistVideos(pl).catch(() => ({ videos: [] as Video[] }));
      if (list.length) return list;
      // fallback: the playlist RSS (first 15 videos)
      const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?playlist_id=${pl}`, 900);
      return xml ? parseFeed(xml).map((v) => ({ ...v, playlistId: pl })) : [];
    }),
  );
  const seen = new Set(videos.map((v) => v.id));
  for (const v of fromPlaylists.flat()) if (!seen.has(v.id)) (seen.add(v.id), videos.push(v));

  videos.sort((a, b) => b.published.localeCompare(a.published));
  if (env.YT_API_KEY) await addDurations(videos, env.YT_API_KEY);
  return videos;
}

async function rssList(playlistId: string): Promise<Video[]> {
  const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?playlist_id=${playlistId}`, 900);
  return xml ? parseFeed(xml) : [];
}

/** One section of a channel's page. null = YouTube couldn't be reached (so the app can offer a retry). */
async function channelVideos(id: string, kind: ChannelList): Promise<Video[] | null> {
  const list = listId(id, kind);
  const [recent, page] = await Promise.all([rssList(list), listPage(list).catch(() => [] as Video[])]);
  if (!recent.length && !page.length) {
    const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, 900);
    if (!xml) return null;
    return parseFeed(xml).filter((v) => v.short === (kind === 'shorts'));
  }
  // the page has more videos and durations; RSS has exact dates, descriptions and anything newer than the cached page
  const exact = new Map(recent.map((v) => [v.id, v]));
  const onPage = new Set(page.map((v) => v.id));
  const merged = page.map((v) => {
    const r = exact.get(v.id);
    return r ? { ...v, ...r, duration: v.duration, thumbnail: v.thumbnail, noDate: false } : v;
  });
  const extra = recent.filter((v) => !onPage.has(v.id));
  const videos = kind === 'popular' ? [...merged, ...extra] : [...extra, ...merged];
  return videos.map((v) => ({ ...v, channelId: id, playlistId: undefined }));
}

// ---------- search / pasted links ----------

async function searchOrLookup(q: string, type: string): Promise<SearchItem[]> {
  q = q.trim();
  let url: URL | null = null;
  try {
    if (/^(https?:\/\/)?([\w-]+\.)?(youtube\.com|youtu\.be)\//i.test(q)) url = new URL(q.includes('://') ? q : 'https://' + q);
  } catch {
    url = null;
  }
  const list = url?.searchParams.get('list') ?? (PLAYLIST_ID_RE.test(q) ? q : null);
  const looksLikeLink = !!url || q.startsWith('@') || CHANNEL_ID_RE.test(q) || !!list;
  if (!looksLikeLink) return search(q, type);

  const items: SearchItem[] = [];
  const input = parseInput(q);
  if (input.videoId) {
    let v = await videoInfo(input.videoId);
    if (!v) {
      const o = await oembed(input.videoId);
      const ch = o ? await resolveChannel(o.authorUrl) : null;
      if (o && ch)
        v = {
          id: input.videoId,
          title: o.title,
          channelId: ch.id,
          channelTitle: o.channelTitle,
          published: new Date().toISOString(),
          thumbnail: `https://i.ytimg.com/vi/${input.videoId}/hqdefault.jpg`,
          views: null,
          description: '',
          short: false,
          noDate: true,
        };
    }
    if (v) {
      items.push({ kind: 'video', video: v });
      const ch = await resolveChannel(v.channelId);
      if (ch) items.push({ kind: 'channel', channel: ch });
    }
  }
  if (list && PLAYLIST_ID_RE.test(list)) {
    const { meta } = await playlistVideos(list);
    if (meta) items.unshift({ kind: 'playlist', playlist: meta });
  }
  if (!items.length && !list) {
    const ch = await resolveChannel(q);
    if (ch) items.push({ kind: 'channel', channel: ch });
  }
  return items;
}

// ---------- player page ----------

/**
 * `menu`: YouTube's own controls, in Arabic and muted. Only its quality menu can set the quality (the API ignores
 * requests), and YouTube then remembers the choice for every video played on this device.
 */
function playerPage(videoId: string, menu: boolean): string {
  return `<!doctype html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>
  html,body{margin:0;height:100%;background:#000;overflow:hidden}
  #p{position:absolute;inset:0;width:100%;height:100%}
  /* the app draws its own controls; this layer swallows any stray taps */
  #shield{position:absolute;inset:0;z-index:2${menu ? ';display:none' : ''}}
</style>
</head><body>
<div id="p"></div><div id="shield"></div>
<script>
  var player, timer;
  // where to resume from, in seconds
  var startAt = Math.max(0, parseInt(new URLSearchParams(location.search).get('t'), 10) || 0);
  function send(msg){
    msg.source = 'tvkids-player';
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent !== window) window.parent.postMessage(s, '*');
  }
  function tick(){
    if (!player || !player.getCurrentTime) return;
    send({type:'time', current: player.getCurrentTime() || 0, duration: player.getDuration() || 0,
          buffered: player.getVideoLoadedFraction ? player.getVideoLoadedFraction() : 0});
  }
  function onYouTubeIframeAPIReady(){
    player = new YT.Player('p', {
      videoId: ${JSON.stringify(videoId)},
      host: 'https://www.youtube-nocookie.com',
      playerVars: { autoplay:1, ${menu ? "controls:1, mute:1, hl:'ar'" : 'controls:0'}, disablekb:1, fs:0, iv_load_policy:3, modestbranding:1,
                    playsinline:1, rel:0, cc_load_policy:0, start: startAt, origin: location.origin },
      events: {
        onReady: function(){ player.playVideo(); send({type:'ready', duration: player.getDuration()}); timer = setInterval(tick, 250); },
        onPlaybackQualityChange: function(e){ send({type:'quality', quality: e.data}); },
        onStateChange: function(e){ send({type:'state', state: e.data}); tick(); },
        onError: function(e){ send({type:'error', code: e.data}); }
      }
    });
  }
  function handle(raw){
    var m; try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch(e){ return; }
    if (!m || !player) return;
    if (m.cmd === 'play') player.playVideo();
    else if (m.cmd === 'pause') player.pauseVideo();
    else if (m.cmd === 'seek') { player.seekTo(m.to, true); tick(); }
    else if (m.cmd === 'mute') player.mute();
    else if (m.cmd === 'unmute') player.unMute();
  }
  window.addEventListener('message', function(e){ handle(e.data); });
  document.addEventListener('message', function(e){ handle(e.data); });
  // a click on the page lets mobile browsers start sound
  document.getElementById('shield').addEventListener('click', function(){ send({type:'tap'}); });
</script>
<script src="https://www.youtube.com/iframe_api"></script>
</body></html>`;
}

// ---------- router ----------

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

    try {
      if (url.pathname === '/api/resolve') {
        const q = url.searchParams.get('q') ?? '';
        if (!q.trim()) return json({ error: 'missing q' }, 400);
        const ch = await resolveChannel(q);
        return ch ? json(ch, 200, 3600) : json({ error: 'not_found' }, 404);
      }

      if (url.pathname === '/api/feed') {
        const list = (k: string, re: RegExp) => [...new Set((url.searchParams.get(k) ?? '').split(',').filter((x) => re.test(x)))];
        // a channel costs up to 3 subrequests; stay under the Workers limit of 50. The app splits bigger lists.
        const ids = list('ids', CHANNEL_ID_RE).slice(0, 16);
        const pl = list('pl', PLAYLIST_ID_RE).slice(0, 16 - ids.length);
        if (!ids.length && !pl.length) return json({ videos: [] });
        return json({ videos: await feed(ids, pl, env) }, 200, 300);
      }

      if (url.pathname === '/api/channel') {
        const id = url.searchParams.get('id') ?? '';
        const kind = url.searchParams.get('list') ?? 'latest';
        if (!CHANNEL_ID_RE.test(id) || !Object.hasOwn(CHANNEL_LISTS, kind)) return json({ error: 'bad request' }, 400);
        const videos = await channelVideos(id, kind as ChannelList);
        return videos ? json({ videos }, 200, 300) : json({ error: 'unavailable' }, 502);
      }

      if (url.pathname === '/api/search') {
        const q = (url.searchParams.get('q') ?? '').slice(0, 300);
        if (!q.trim()) return json({ items: [] });
        const type = url.searchParams.get('type') ?? 'all';
        return json({ items: await searchOrLookup(q, type) }, 200, 600);
      }

      if (url.pathname === '/player') {
        const v = url.searchParams.get('v') ?? '';
        if (!VIDEO_ID_RE.test(v)) return new Response('bad id', { status: 400 });
        return new Response(playerPage(v, url.searchParams.get('menu') === '1'), {
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'public, max-age=86400',
            'Referrer-Policy': 'strict-origin-when-cross-origin',
          },
        });
      }

      if (/^\/api\/family(\/|$)/.test(url.pathname)) {
        const res = await familyApi(req, url, env);
        for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
        return res;
      }
      if (url.pathname.startsWith('/email/')) return await emailPages(req, url, env);

      if (url.pathname === '/api/health') return json({ ok: true });
    } catch (err) {
      return json({ error: String(err) }, 500);
    }

    return env.ASSETS.fetch(req);
  },

  async scheduled(event: ScheduledController, env: Env) {
    const r = await sendDueReports(env, event.scheduledTime);
    if (r.due) console.log(JSON.stringify({ reports: r }));
  },
} satisfies ExportedHandler<Env>;
