import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

/**
 * Where the child stopped in each video, so it carries on from there.
 * Kept outside the main store: it changes a few times a second while playing and shouldn't re-render the app.
 */
type Entry = { t: number; d: number; at: number };

const KEY = 'tvkids:progress:v1';
const MAX = 500;
let entries: Record<string, Entry> = {};
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

const finished = (e: Entry) => e.d > 0 && (e.t / e.d >= 0.95 || e.d - e.t <= 5);

export async function loadProgress() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) entries = { ...JSON.parse(raw), ...entries };
  } catch {}
}

/** Write to disk now and refresh the bars on the cards. */
export function flushProgress() {
  if (timer) clearTimeout(timer);
  timer = null;
  const ids = Object.keys(entries);
  if (ids.length > MAX) {
    const keep = ids.sort((a, b) => entries[b].at - entries[a].at).slice(0, MAX);
    entries = Object.fromEntries(keep.map((id) => [id, entries[id]]));
  }
  AsyncStorage.setItem(KEY, JSON.stringify(entries)).catch(() => {});
  listeners.forEach((l) => l());
}

export function saveProgress(id: string, t: number, d: number) {
  if (entries[id]?.t === t && entries[id].d === d) return; // paused
  entries[id] = { t, d, at: Date.now() };
  timer ??= setTimeout(flushProgress, 2000);
}

/** Second to start from: 0 for a new video, one that had barely started, or one that was finished. */
export function resumeAt(id: string): number {
  const e = entries[id];
  return !e || e.t < 5 || finished(e) ? 0 : Math.floor(e.t);
}

export const knownDuration = (id: string) => entries[id]?.d ?? 0;

/** 0..1 for the bar on a card; 1 means finished. */
export function useProgress(id: string): number {
  const get = () => {
    const e = entries[id];
    if (!e || !e.d || e.t < 5) return 0;
    return finished(e) ? 1 : Math.round((e.t / e.d) * 100) / 100;
  };
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    get,
    get,
  );
}

// closing the tab or leaving the app must not lose the last couple of seconds
if (Platform.OS === 'web') {
  if (typeof window !== 'undefined') window.addEventListener('pagehide', () => timer && flushProgress());
} else {
  AppState.addEventListener('change', (s) => {
    if (s !== 'active' && timer) flushProgress();
  });
}
