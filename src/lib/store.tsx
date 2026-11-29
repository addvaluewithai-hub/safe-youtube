import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { fetchFeed } from './api';
import type { Channel, Playlist, SearchEntry, Video, WatchEntry } from './types';

type Persisted = {
  channels: Channel[];
  /** approved playlists: every video in them is allowed */
  playlists: Playlist[];
  /** individually approved videos */
  videos: Video[];
  pin: string | null;
  childName: string;
  history: string[]; // video ids, most recent first (drives suggestions + 'watched' badges)
  watchLog: WatchEntry[]; // parent-only, newest first, never cleared from the UI
  searchLog: SearchEntry[]; // parent-only, newest first, never cleared from the UI
  saved: string[];
  /** videos YouTube refused to play in the embedded player; hidden from now on */
  broken: string[];
  feed: Video[];
};

type Store = Persisted & {
  ready: boolean;
  loading: boolean;
  error: string | null;
  videosById: Map<string, Video>;
  channelsById: Map<string, Channel>;
  refresh: () => Promise<void>;
  addChannel: (c: Channel) => void;
  removeChannel: (id: string) => void;
  addPlaylist: (p: Playlist) => void;
  removePlaylist: (id: string) => void;
  addVideo: (v: Video) => void;
  removeVideo: (id: string) => void;
  setPin: (pin: string) => void;
  setChildName: (name: string) => void;
  markWatched: (v: Video) => void;
  logSearch: (q: string, results: number) => void;
  toggleSaved: (id: string) => void;
  markBroken: (id: string) => void;
};

type Actions = Pick<
  Store,
  | 'addChannel'
  | 'removeChannel'
  | 'addPlaylist'
  | 'removePlaylist'
  | 'addVideo'
  | 'removeVideo'
  | 'setPin' | 'setChildName' | 'markWatched' | 'logSearch' | 'toggleSaved' | 'markBroken'
>;

const KEY = 'tvkids:v1';
const empty: Persisted = { channels: [], playlists: [], videos: [], pin: null, childName: '', history: [], watchLog: [], searchLog: [], saved: [], broken: [], feed: [] };
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Persisted>(empty);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sourcesRef = useRef({ channels: [] as string[], playlists: [] as string[] });
  useEffect(() => {
    sourcesRef.current = { channels: state.channels.map((c) => c.id), playlists: state.playlists.map((p) => p.id) };
  }, [state.channels, state.playlists]);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setState({ ...empty, ...JSON.parse(raw) }))
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state, ready]);

  const refresh = useCallback(async () => {
    const { channels, playlists } = sourcesRef.current;
    setLoading(true);
    setError(null);
    try {
      const videos = await fetchFeed(channels, playlists);
      setState((s) => ({ ...s, feed: videos }));
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const channelKey = [...state.channels.map((c) => c.id), ...state.playlists.map((p) => p.id)].join(',');
  useEffect(() => {
    // fetch the feed whenever the approved channel list changes (refresh sets loading state; that is intended)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ready) refresh();
  }, [ready, channelKey, refresh]);

  // actions only use the functional setState, so they are created once and keep a stable identity
  const actions = useMemo<Actions>(
    () => ({
        addChannel: (c) =>
          setState((s) => (s.channels.some((x) => x.id === c.id) ? s : { ...s, channels: [...s.channels, c] })),
        removeChannel: (id) => setState((s) => ({ ...s, channels: s.channels.filter((c) => c.id !== id) })),
        addPlaylist: (p) => setState((s) => (s.playlists.some((x) => x.id === p.id) ? s : { ...s, playlists: [...s.playlists, p] })),
        removePlaylist: (id) => setState((s) => ({ ...s, playlists: s.playlists.filter((p) => p.id !== id) })),
        addVideo: (v) => setState((s) => (s.videos.some((x) => x.id === v.id) ? s : { ...s, videos: [{ ...v, playlistId: undefined }, ...s.videos] })),
        removeVideo: (id) => setState((s) => ({ ...s, videos: s.videos.filter((v) => v.id !== id) })),
        setPin: (pin) => setState((s) => ({ ...s, pin })),
        setChildName: (childName) => setState((s) => ({ ...s, childName })),
        markWatched: (v) =>
          setState((s) => {
            const last = s.watchLog[0];
            const now = Date.now();
            // re-opening the same video within 10 minutes doesn't add a new log line
            const dup = last && last.id === v.id && now - last.at < 10 * 60 * 1000;
            const entry: WatchEntry = { id: v.id, title: v.title, channelTitle: v.channelTitle, thumbnail: v.thumbnail, at: now };
            return {
              ...s,
              history: [v.id, ...s.history.filter((x) => x !== v.id)].slice(0, 200),
              watchLog: dup ? s.watchLog : [entry, ...s.watchLog].slice(0, 2000),
            };
          }),
        logSearch: (q, results) =>
          setState((s) => {
            const now = Date.now();
            const last = s.searchLog[0];
            // typing "car" -> "cars" a moment later counts as one search
            const refine = last && now - last.at < 15000 && (q.startsWith(last.q) || last.q.startsWith(q));
            const entry: SearchEntry = { q, at: now, results };
            return { ...s, searchLog: [entry, ...(refine ? s.searchLog.slice(1) : s.searchLog)].slice(0, 1000) };
          }),
        toggleSaved: (id) =>
          setState((s) => ({
            ...s,
            saved: s.saved.includes(id) ? s.saved.filter((x) => x !== id) : [id, ...s.saved],
          })),
        markBroken: (id) => setState((s) => (s.broken.includes(id) ? s : { ...s, broken: [...s.broken, id].slice(-500) })),
    }),
    [],
  );

  const value = useMemo<Store>(() => {
    const allowed = new Set(state.channels.map((c) => c.id));
    const allowedPl = new Set(state.playlists.map((p) => p.id));
    const broken = new Set(state.broken);
    // Only approved sources, even from the cached feed: an approved channel, an approved playlist,
    // or a single approved video. Videos that can't play are hidden.
    const seen = new Set<string>();
    const feed = [...state.feed.filter((v) => allowed.has(v.channelId) || (v.playlistId && allowedPl.has(v.playlistId))), ...state.videos]
      .filter((v) => !broken.has(v.id) && !seen.has(v.id) && seen.add(v.id))
      .sort((a, b) => b.published.localeCompare(a.published));
    return {
      ...state,
      feed,
      ready,
      loading,
      error,
      videosById: new Map(feed.map((v) => [v.id, v])),
      channelsById: new Map(state.channels.map((c) => [c.id, c])),
      refresh,
      ...actions,
    };
  }, [state, ready, loading, error, refresh, actions]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
