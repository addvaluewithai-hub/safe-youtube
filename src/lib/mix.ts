import type { Video } from './types';

/** One video from each channel in turn (newest first), so a channel that posts a lot doesn't fill the whole page. */
export function mix(videos: Video[]): Video[] {
  const groups = new Map<string, Video[]>();
  for (const v of videos) {
    const g = groups.get(v.channelId);
    if (g) g.push(v);
    else groups.set(v.channelId, [v]);
  }
  const lists = [...groups.values()];
  const out: Video[] = [];
  for (let i = 0; out.length < videos.length; i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}
