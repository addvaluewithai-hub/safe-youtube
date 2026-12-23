import type { Video } from './types';

const STOP = new Set(
  'the a an and or of to in on for with is are be this that from by at it you your my we our i me new full part episode ep video official و في من على الى إلى عن مع هذا هذه ده دي اللي كل ما لا يا أو او حلقة الحلقة جديد'.split(' '),
);

function tokens(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[ً-ٟ]/g, '') // Arabic diacritics
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .split(/[^\p{L}\p{N}]+/u)
      .filter((t) => t.length > 1 && !STOP.has(t)),
  );
}

/**
 * "Up next" suggestions. Only ever picks from the approved feed, so a suggestion can never
 * lead outside the channels a parent added. Similar titles first, then the same channel, then fresh videos.
 */
export function related(current: Video | undefined, feed: Video[], watched: string[] = [], limit = 30): Video[] {
  if (!current) return feed.slice(0, limit);
  const base = tokens(current.title + ' ' + current.description.slice(0, 200));
  const seen = new Set(watched.slice(0, 20));
  const now = Date.now();

  return feed
    .filter((v) => v.id !== current.id)
    .map((v) => {
      const t = tokens(v.title);
      let overlap = 0;
      t.forEach((w) => base.has(w) && overlap++);
      const ageDays = (now - new Date(v.published).getTime()) / 86400000;
      const score =
        overlap * 3 +
        (v.channelId === current.channelId ? 4 : 0) +
        Math.max(0, 2 - ageDays / 15) -
        (seen.has(v.id) ? 3 : 0) -
        (v.short && !current.short ? 2 : 0);
      return { v, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.v);
}
