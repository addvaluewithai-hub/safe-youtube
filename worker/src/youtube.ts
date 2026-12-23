/**
 * Reading YouTube pages without an API key.
 * Search results, playlist pages and watch pages embed their data as `ytInitialData` / player JSON;
 * we pull out only the fields the app needs. Everything here is defensive: YouTube changes these
 * shapes now and then, so each parser skips what it doesn't recognise instead of failing.
 */

export type Video = {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  published: string; // ISO date (approximate when YouTube only says "3 weeks ago")
  thumbnail: string;
  views: number | null;
  description: string;
  duration?: number | null;
  short: boolean;
  channelAvatar?: string;
  playlistId?: string;
  /** YouTube didn't say when it was published; `published` is only a sort key */
  noDate?: boolean;
  /** channel has YouTube's verified check */
  verified?: boolean;
};

export type Channel = { id: string; title: string; handle: string; avatar: string; subscribers?: string; verified?: boolean };
export type Playlist = { id: string; title: string; channelTitle: string; channelId: string; thumbnail: string; count: string; verified?: boolean };

export type SearchItem =
  | { kind: 'video'; video: Video }
  | { kind: 'channel'; channel: Channel }
  | { kind: 'playlist'; playlist: Playlist };

export const CHANNEL_ID_RE = /^UC[\w-]{22}$/;
export const VIDEO_ID_RE = /^[\w-]{11}$/;
export const PLAYLIST_ID_RE = /^(PL|OL|UU|FL|LL|RD)[\w-]{8,}$/;

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

/**
 * Fetch a YouTube page. Cookies skip the EU consent page; PREF f2=8000000 turns on Restricted Mode.
 * With `mustContain`, the page is only used and cached when it really holds results — so a rate-limit,
 * bot-check or empty variant of the page is never cached and served again for the next half hour.
 */
export async function fetchYT(url: string, ttl: number, restricted = false, mustContain?: RegExp): Promise<string | null> {
  const headers = {
    'User-Agent': UA,
    'Accept-Language': 'en-US,en;q=0.9',
    Cookie: `CONSENT=YES+1; SOCS=CAI${restricted ? '; PREF=f2=8000000' : ''}`,
  };
  if (!mustContain) {
    const res = await fetch(url, { headers, cf: { cacheTtl: ttl, cacheEverything: true } });
    return res.ok ? res.text() : null;
  }
  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const key = new Request(`${url}${url.includes('?') ? '&' : '?'}__tvkids=v2${restricted ? 'r' : 'n'}`);
  const hit = await cache?.match(key);
  if (hit) return hit.text();
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  const body = await res.text();
  if (!mustContain.test(body)) return null;
  await cache?.put(key, new Response(body, { headers: { 'Cache-Control': `public, max-age=${ttl}`, 'Content-Type': 'text/html' } }));
  return body;
}

function initialData(html: string): unknown {
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s) ?? html.match(/ytInitialData"\] = (\{.*?\});/s);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/** collect every value stored under `key`, anywhere in the tree */
function findAll(o: unknown, key: string, out: any[] = []): any[] {
  if (Array.isArray(o)) for (const v of o) findAll(v, key, out);
  else if (o && typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) {
      if (k === key) out.push(v);
      findAll(v, key, out);
    }
  }
  return out;
}

const text = (t: any): string => (t?.simpleText ?? t?.content ?? (t?.runs ?? []).map((r: any) => r.text).join('') ?? '').trim();
const isVerified = (o: unknown) => /BADGE_STYLE_TYPE_VERIFIED|"accessibilityLabel":"Verified"|CHECK_CIRCLE_FILLED/.test(JSON.stringify(o ?? ''));
const https = (u: string) => (u?.startsWith('//') ? 'https:' + u : u ?? '');

export function parseViews(s: string): number | null {
  const m = s.replace(/,/g, '').match(/([\d.]+)\s*([KMB])?/i);
  if (!m || !/view/i.test(s)) return null;
  const mult = { K: 1e3, M: 1e6, B: 1e9 }[(m[2] ?? '').toUpperCase() as 'K' | 'M' | 'B'] ?? 1;
  return Math.round(Number(m[1]) * mult);
}

export function parseClock(s: string): number | null {
  if (!/^\d+(:\d{2}){1,2}$/.test(s)) return null;
  return s.split(':').reduce((acc, p) => acc * 60 + Number(p), 0);
}

/** "3 weeks ago" / "1d ago" / "Streamed 2 years ago" -> approximate ISO date */
export function relativeToIso(s: string, now = Date.now()): string {
  // longest units first, so "1mo" is a month and not a minute
  const m = s.match(/(\d+)\s*(years?|yrs?|y|months?|mo|weeks?|wks?|w|days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/i);
  if (!m) return new Date(now).toISOString();
  const n = Number(m[1]);
  const u = m[2].toLowerCase();
  const sec =
    u.startsWith('y') ? 31536000 : u.startsWith('mo') ? 2592000 : u.startsWith('w') ? 604800 : u.startsWith('d') ? 86400 : u.startsWith('h') ? 3600 : u.startsWith('m') ? 60 : 1;
  return new Date(now - n * sec * 1000).toISOString();
}

// ---------- renderers ----------

function fromVideoRenderer(v: any): Video | null {
  const id = v?.videoId;
  if (!VIDEO_ID_RE.test(id ?? '')) return null;
  const length = text(v.lengthText);
  if (!length) return null; // live streams / upcoming premieres
  const owner = v.ownerText?.runs?.[0] ?? v.longBylineText?.runs?.[0];
  const channelId = owner?.navigationEndpoint?.browseEndpoint?.browseId ?? '';
  const url: string = v.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url ?? '';
  return {
    id,
    title: text(v.title),
    channelId,
    channelTitle: owner?.text ?? '',
    published: relativeToIso(text(v.publishedTimeText)),
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    views: parseViews(text(v.viewCountText)),
    description: text(v.detailedMetadataSnippets?.[0]?.snippetText ?? v.descriptionSnippet).slice(0, 300),
    duration: parseClock(length),
    short: url.startsWith('/shorts/'),
    verified: isVerified(v.ownerBadges),
    channelAvatar: https(v.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail?.thumbnails?.[0]?.url ?? ''),
  };
}

function fromChannelRenderer(c: any): Channel | null {
  if (!CHANNEL_ID_RE.test(c?.channelId ?? '')) return null;
  const a = text(c.subscriberCountText);
  const b = text(c.videoCountText);
  const thumbs = c.thumbnail?.thumbnails ?? [];
  return {
    id: c.channelId,
    title: text(c.title),
    handle: [a, b].find((x) => x.startsWith('@')) ?? '',
    subscribers: [a, b].find((x) => /subscriber/i.test(x)) ?? '',
    avatar: https(thumbs[thumbs.length - 1]?.url ?? ''),
    verified: isVerified(c.ownerBadges),
  };
}

function lockupRows(l: any): string[][] {
  return (l?.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows ?? []).map((r: any) =>
    (r.metadataParts ?? []).map((p: any) => text(p.text)).filter(Boolean),
  );
}
const browseIdIn = (o: unknown) => JSON.stringify(o).match(/"browseId":"(UC[\w-]{22})"/)?.[1] ?? '';
const badgeTexts = (o: unknown) => findAll(o, 'thumbnailBadgeViewModel').map((b) => String(b?.text ?? ''));

function fromVideoLockup(l: any, playlistId?: string): Video | null {
  const id = l?.contentId;
  if (l?.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO' || !VIDEO_ID_RE.test(id ?? '')) return null;
  const rows = lockupRows(l);
  const flat = rows.flat();
  const dur = badgeTexts(l).map(parseClock).find((x) => x != null) ?? null;
  const ago = flat.find((x) => /ago/i.test(x));
  return {
    id,
    title: text(l.metadata?.lockupMetadataViewModel?.title),
    channelId: browseIdIn(l),
    channelTitle: rows[0]?.[0] ?? '',
    published: relativeToIso(ago ?? ''),
    noDate: !ago,
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    views: parseViews(flat.find((x) => /view/i.test(x)) ?? '') ?? parseViews((flat.find((x) => /^[\d.,]+\s*[KMB]?$/i.test(x)) ?? '') + ' views'),
    description: '',
    duration: dur,
    short: false,
    playlistId,
    verified: isVerified(l.metadata),
  };
}

/** Shorts grid item (a channel's Shorts list) */
function fromShortsLockup(l: any): Video | null {
  const reel = l?.onTap?.innertubeCommand?.reelWatchEndpoint;
  const id = reel?.videoId;
  if (!VIDEO_ID_RE.test(id ?? '')) return null;
  return {
    id,
    title: text(l.overlayMetadata?.primaryText),
    channelId: '',
    channelTitle: '',
    published: '',
    noDate: true,
    thumbnail: https(findAll(l, 'sources').flat().find((s: any) => /i\.ytimg\.com/.test(s?.url ?? ''))?.url ?? `https://i.ytimg.com/vi/${id}/oar2.jpg`),
    views: parseViews((l.overlayMetadata?.secondRow?.metadataParts ?? []).map((p: any) => text(p.text)).join(' ')) ?? parseViews(text(l.overlayMetadata?.secondaryText)),
    description: '',
    short: true,
  };
}

function fromPlaylistLockup(l: any): Playlist | null {
  const type = l?.contentType;
  if (type !== 'LOCKUP_CONTENT_TYPE_PLAYLIST' && type !== 'LOCKUP_CONTENT_TYPE_SHOW') return null;
  if (!PLAYLIST_ID_RE.test(l.contentId ?? '')) return null;
  const rows = lockupRows(l);
  const img = l.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources ?? [];
  return {
    id: l.contentId,
    title: text(l.metadata?.lockupMetadataViewModel?.title),
    channelTitle: rows[0]?.[0] ?? '',
    channelId: browseIdIn(l),
    thumbnail: https(img[0]?.url ?? ''),
    count: badgeTexts(l).find((t) => /\d/.test(t)) ?? '',
    verified: isVerified(l.metadata),
  };
}

// ---------- public operations ----------

/** a results page that actually has results in it */
const RESULTS = /"(videoRenderer|channelRenderer|lockupViewModel)"/;

const SEARCH_FILTER: Record<string, string> = { video: 'EgIQAQ%3D%3D', channel: 'EgIQAg%3D%3D', playlist: 'EgIQAw%3D%3D' };

export async function search(q: string, type: string): Promise<SearchItem[]> {
  const sp = SEARCH_FILTER[type] ? `&sp=${SEARCH_FILTER[type]}` : '';
  const html = await fetchYT(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}${sp}`, 1800, true, RESULTS);
  return html ? parseSearch(html) : [];
}

export function parseSearch(html: string): SearchItem[] {
  const data = initialData(html);
  if (!data) return [];
  const items: SearchItem[] = [];
  const seen = new Set<string>();
  // Walk the result sections in order so results keep YouTube's ranking. If YouTube moved things
  // around and no section matches, fall back to every result-like object anywhere on the page.
  let entries: any[] = findAll(data, 'itemSectionRenderer').flatMap((sec) => sec?.contents ?? []);
  const known = (e: any) => e?.videoRenderer || e?.channelRenderer || e?.lockupViewModel;
  if (!entries.some(known)) {
    entries = [
      ...findAll(data, 'videoRenderer').map((v) => ({ videoRenderer: v })),
      ...findAll(data, 'channelRenderer').map((c) => ({ channelRenderer: c })),
      ...findAll(data, 'lockupViewModel').map((l) => ({ lockupViewModel: l })),
    ];
  }
  {
    for (const it of entries) {
      let item: SearchItem | null = null;
      if (it.videoRenderer) {
        const v = fromVideoRenderer(it.videoRenderer);
        if (v && !v.short) item = { kind: 'video', video: v };
      } else if (it.channelRenderer) {
        const c = fromChannelRenderer(it.channelRenderer);
        if (c) item = { kind: 'channel', channel: c };
      } else if (it.lockupViewModel) {
        const p = fromPlaylistLockup(it.lockupViewModel);
        const v = p ? null : fromVideoLockup(it.lockupViewModel);
        if (p) item = { kind: 'playlist', playlist: p };
        else if (v) item = { kind: 'video', video: v };
      }
      if (!item) continue;
      const key = item.kind + ':' + (item.kind === 'video' ? item.video.id : item.kind === 'channel' ? item.channel.id : item.playlist.id);
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(item);
    }
  }
  return items.slice(0, 40);
}

/** Up to ~100 videos of a playlist, in playlist order. */
export async function playlistVideos(id: string): Promise<{ meta: Playlist | null; videos: Video[] }> {
  const html = await fetchYT(`https://www.youtube.com/playlist?list=${id}`, 900, false, /"lockupViewModel"/);
  const data: any = html && initialData(html);
  if (!data) return { meta: null, videos: [] };
  const now = Date.now();
  const videos = findAll(data, 'lockupViewModel')
    .map((l) => fromVideoLockup(l, id))
    .filter((v): v is Video => !!v)
    .map((v, i) =>
      // playlist pages often omit dates: spread them out in playlist order so they mix into the feed
      v.noDate ? { ...v, published: new Date(now - (i + 1) * 6 * 3600 * 1000).toISOString() } : v,
    );
  const total = html?.match(/"(\d[\d,]*) (?:videos|episodes)"/)?.[1];
  const title = data?.metadata?.playlistMetadataRenderer?.title ?? '';
  const meta: Playlist | null = title
    ? {
        id,
        title,
        channelTitle: videos[0]?.channelTitle ?? '',
        channelId: videos[0]?.channelId ?? '',
        thumbnail: videos[0]?.thumbnail ?? '',
        count: total ? `${total} videos` : `${videos.length} videos`,
      }
    : null;
  return { meta, videos };
}

/**
 * YouTube keeps ready-made lists for every channel, addressed by swapping the "UC" of the channel id:
 * normal videos, most popular videos, and Shorts. RSS gives the newest 15 of each with exact dates;
 * the list page gives up to 100.
 */
export const CHANNEL_LISTS = { latest: 'UULF', popular: 'UULP', shorts: 'UUSH' } as const;
export type ChannelList = keyof typeof CHANNEL_LISTS;
export const listId = (channelId: string, kind: ChannelList) => CHANNEL_LISTS[kind] + channelId.slice(2);

/** Up to 100 videos of one of those lists, in YouTube's order. The parsed result is cached, not the 2 MB page. */
export async function listPage(id: string): Promise<Video[]> {
  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const key = new Request(`https://tvkids.cache/list/v1/${id}`);
  const hit = await cache?.match(key);
  if (hit) return hit.json();
  let videos: Video[] = [];
  // now and then YouTube answers with a page that has no videos in it; a second try nearly always works
  for (let attempt = 0; attempt < 2 && !videos.length; attempt++) {
    const res = await fetch(`https://www.youtube.com/playlist?list=${id}`, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', Cookie: 'CONSENT=YES+1; SOCS=CAI' },
    });
    if (res.status === 404) break; // the channel doesn't have this list (no Shorts, say)
    const data = res.ok ? initialData(await res.text()) : null;
    const seen = new Set<string>();
    videos = [
      ...findAll(data, 'lockupViewModel').map((l) => fromVideoLockup(l)),
      ...findAll(data, 'shortsLockupViewModel').map(fromShortsLockup),
    ].filter((v): v is Video => !!v && !seen.has(v.id) && !!seen.add(v.id));
  }
  // an empty page may be a bot check: don't remember it
  if (videos.length) await cache?.put(key, Response.json(videos, { headers: { 'Cache-Control': 'public, max-age=1800' } }));
  return videos;
}

/** Details of one video from its watch page (ytInitialPlayerResponse). */
export async function videoInfo(id: string): Promise<Video | null> {
  const html = await fetchYT(`https://www.youtube.com/watch?v=${id}`, 3600, false, /var ytInitialPlayerResponse = /);
  const m = html?.match(/var ytInitialPlayerResponse = (\{.*?\});(?:var |<\/script>)/s);
  if (!m) return null;
  let pr: any;
  try {
    pr = JSON.parse(m[1]);
  } catch {
    return null;
  }
  const d = pr?.videoDetails;
  if (!d || !CHANNEL_ID_RE.test(d.channelId ?? '')) return null;
  const mf = pr?.microformat?.playerMicroformatRenderer;
  return {
    id,
    title: d.title ?? '',
    channelId: d.channelId,
    channelTitle: d.author ?? mf?.ownerChannelName ?? '',
    published: mf?.publishDate ? new Date(mf.publishDate).toISOString() : new Date().toISOString(),
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    views: Number(d.viewCount) || null,
    description: String(d.shortDescription ?? '').slice(0, 600),
    duration: Number(d.lengthSeconds) || null,
    short: false,
  };
}

/** Lightweight fallback when the watch page is unavailable (e.g. rate-limited): YouTube oEmbed. */
export async function oembed(id: string): Promise<{ title: string; channelTitle: string; authorUrl: string } | null> {
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`, {
    cf: { cacheTtl: 86400, cacheEverything: true },
  });
  if (!res.ok) return null;
  const d = (await res.json()) as { title?: string; author_name?: string; author_url?: string };
  return d.title ? { title: d.title, channelTitle: d.author_name ?? '', authorUrl: d.author_url ?? '' } : null;
}
