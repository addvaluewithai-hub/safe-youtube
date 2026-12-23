import { useMemo, useRef, useState } from 'react';

import { mix } from './mix';
import { useStore } from './store';
import type { Video } from './types';

/**
 * Endless lists for Home and Shorts: starts with the newest of every channel, then, near the end of the page,
 * brings the older videos of three channels at a time. New ones are only ever added at the bottom.
 */
export function useMore(list: 'latest' | 'shorts', newest: Video[]) {
  const { channels, loadList, videosById } = useStore();
  const [older, setOlder] = useState<Video[]>([]);
  const [asked, setAsked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const waiting = channels.filter((c) => !asked.includes(c.id));

  const loadMore = async () => {
    const batch = waiting.slice(0, 3).map((c) => c.id);
    if (running.current || !batch.length) return;
    running.current = true;
    setBusy(true);
    const got = await Promise.allSettled(batch.map((id) => loadList(id, list)));
    setAsked((a) => [...a, ...batch.filter((_, i) => got[i].status === 'fulfilled')]);
    setOlder((o) => [...o, ...mix(got.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])))]);
    setBusy(false);
    running.current = false;
  };

  const videos = useMemo(() => {
    const seen = new Set<string>();
    const first = mix(newest).filter((v) => !seen.has(v.id) && seen.add(v.id));
    // videosById only knows approved, playable videos, so a removed channel disappears from here too
    return [...first, ...older.filter((v) => videosById.has(v.id) && !seen.has(v.id) && seen.add(v.id))];
  }, [newest, older, videosById]);

  return { videos, loadMore, busy, done: !waiting.length };
}
