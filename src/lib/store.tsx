import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { fetchChannelList, fetchFeed, resolveChannel } from './api';
import { findFamily, flushActivity, hasFamily, loadActivity, logApprove, logPinChanged, logSave, logSearchEvent, logWatch, oldHistory, setBackup, startFamily, type Backup } from './activity';
import { loadProgress } from './progress';
import type { Channel, ChannelList, Playlist, SearchEntry, Video, WatchEntry } from './types';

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
  /** watched or saved videos that may have dropped out of the feed since; kept so they can still be opened */
  kept: Video[];
  /** videos that wouldn't play, and when. Hidden for a while only: a bad connection fails the same way. */
  failed: Record<string, number>;
};

/** videos of the channels' own pages, loaded when needed and never written to disk */
type Library = Record<string, Partial<Record<ChannelList, Video[]>>>;

type Store = Persisted & {
  /** newest normal videos of everything approved */
  feed: Video[];
  /** newest Shorts of everything approved; never mixed into the feed */
  shorts: Video[];
  library: Library;
  loadList: (channelId: string, list: ChannelList) => Promise<Video[]>;
  /** when the app was opened: "new" is measured from here, so nothing jumps around while it's in use */
  openedAt: number;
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
  toggleSaved: (v: Video) => void;
  markBroken: (id: string) => void;
  /** puts back what the server kept for this family, on a device that lost it */
  applyBackup: (childName: string | undefined, b: Backup | undefined) => void;
};

type Actions = Pick<
  Store,
  | 'addChannel'
  | 'removeChannel'
  | 'addPlaylist'
  | 'removePlaylist'
  | 'addVideo'
  | 'removeVideo'
  | 'setPin' | 'setChildName' | 'markWatched' | 'logSearch' | 'toggleSaved' | 'markBroken' | 'applyBackup'
>;

const KEY = 'tvkids:v1';
// the feed can be big, so it has its own key: if the browser runs out of room, the PIN, channels and logs are still saved
const FEED_KEY = 'tvkids:feed:v1';
const HIDE_FAILED_FOR = 6 * 3600 * 1000;
const empty: Persisted = { channels: [], playlists: [], videos: [], pin: null, childName: '', history: [], watchLog: [], searchLog: [], saved: [], kept: [], failed: {} };
const keep = (list: Video[], v: Video) => [v, ...list.filter((x) => x.id !== v.id)].slice(0, 300);
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Persisted>(empty);
  const [latest, setLatest] = useState<Video[]>([]);
  const [library, setLibrary] = useState<Library>({});
  // when the app opened; good enough to decide which failed videos are still hidden
  const [now] = useState(() => Date.now());
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sourcesRef = useRef({ channels: [] as string[], playlists: [] as string[] });
  useEffect(() => {
    sourcesRef.current = { channels: state.channels.map((c) => c.id), playlists: state.playlists.map((p) => p.id) };
  }, [state.channels, state.playlists]);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(FEED_KEY), loadProgress(), loadActivity()])
      .then(([raw, rawFeed]) => {
        // `feed` and `broken` were stored here by the first version. `broken` hid videos for good after one
        // failure (Shorts above all), so it is dropped and those videos come back.
        const { feed: oldFeed, broken: _broken, ...saved } = raw ? JSON.parse(raw) : {};
        setState({ ...empty, ...saved });
        setLatest(rawFeed ? JSON.parse(rawFeed) : oldFeed ?? []);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state, ready]);

  const pending = useRef(new Map<string, Promise<Video[]>>());
  const refresh = useCallback(async () => {
    pending.current.clear(); // channel pages load afresh next time too
    const { channels, playlists } = sourcesRef.current;
    setLoading(true);
    setError(null);
    try {
      const videos = await fetchFeed(channels, playlists);
      setLatest(videos);
      const slim = videos.slice(0, 600).map((v) => ({ ...v, description: v.description.slice(0, 120) }));
      AsyncStorage.setItem(FEED_KEY, JSON.stringify(slim)).catch(() => {});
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

  // a channel added from a search result can come without its picture: fetch it once
  const askedPicture = useRef(new Set<string>());
  useEffect(() => {
    if (!ready) return;
    for (const { id, avatar } of state.channels) {
      if (avatar || askedPicture.current.has(id)) continue;
      askedPicture.current.add(id);
      resolveChannel(id)
        .then((c) => c?.avatar && setState((s) => ({ ...s, channels: s.channels.map((x) => (x.id === id ? { ...x, avatar: c.avatar, handle: x.handle || c.handle } : x)) })))
        .catch(() => {});
    }
  }, [ready, state.channels]);

  const titles = useRef(new Map<string, string>());
  useEffect(() => {
    titles.current = new Map(state.channels.map((c) => [c.id, c.title]));
  }, [state.channels]);

  // channel pages: each list is fetched once per visit and shared by the channel page, search, Home and Shorts
  const loadList = useCallback((channelId: string, list: ChannelList) => {
    const key = `${channelId}:${list}`;
    let p = pending.current.get(key);
    if (!p) {
      p = fetchChannelList(channelId, list).then((videos) => {
        const title = titles.current.get(channelId) ?? '';
        const named = videos.map((v) => ({ ...v, channelTitle: title || v.channelTitle }));
        setLibrary((l) => ({ ...l, [channelId]: { ...l[channelId], [list]: named } }));
        return named;
      });
      pending.current.set(key, p);
      p.catch(() => pending.current.delete(key)); // let a retry try again
    }
    return p;
  }, []);
  // latest state for the actions below, which are created once
  const current = useRef(state);
  useEffect(() => {
    current.current = state;
  }, [state]);

  // the approved list travels with the activity log, so a wiped device can get it back
  const { pin, childName, channels, playlists, videos } = state;
  const hasPin = !!pin;
  useEffect(() => {
    if (!ready || !pin) return;
    setBackup(childName, { pin, channels, playlists, videos });
    const t = setTimeout(() => flushActivity(), 2500);
    return () => clearTimeout(t);
  }, [ready, pin, childName, channels, playlists, videos]);

  // The server log starts with the first PIN. Without a connection it is tried again until it works; meanwhile
  // everything waits in the queue on the device.
  useEffect(() => {
    if (!ready || !hasPin || hasFamily()) return;
    const start = () => {
      const s = current.current;
      startFamily(s.childName, () => oldHistory(s.watchLog, s.searchLog))
        .then(() => {
          clearInterval(t);
          setBackup(s.childName, { pin: s.pin, channels: s.channels, playlists: s.playlists, videos: s.videos });
          flushActivity();
        })
        .catch(() => {});
    };
    const t = setInterval(start, 60000);
    start();
    return () => clearInterval(t);
  }, [ready, hasPin]);

  // actions only use the functional setState, so they are created once and keep a stable identity
  const actions = useMemo<Actions>(
    () => ({
        addChannel: (c) => {
          logApprove('channel', c.title, true);
          setState((s) => (s.channels.some((x) => x.id === c.id) ? s : { ...s, channels: [...s.channels, c] }));
        },
        removeChannel: (id) => {
          logApprove('channel', current.current.channels.find((c) => c.id === id)?.title ?? '', false);
          setState((s) => ({ ...s, channels: s.channels.filter((c) => c.id !== id) }));
        },
        addPlaylist: (p) => {
          logApprove('playlist', p.title, true);
          setState((s) => (s.playlists.some((x) => x.id === p.id) ? s : { ...s, playlists: [...s.playlists, p] }));
        },
        removePlaylist: (id) => {
          logApprove('playlist', current.current.playlists.find((p) => p.id === id)?.title ?? '', false);
          setState((s) => ({ ...s, playlists: s.playlists.filter((p) => p.id !== id) }));
        },
        addVideo: (v) => {
          logApprove('video', v.title, true);
          setState((s) => (s.videos.some((x) => x.id === v.id) ? s : { ...s, videos: [{ ...v, playlistId: undefined }, ...s.videos] }));
        },
        removeVideo: (id) => {
          logApprove('video', current.current.videos.find((v) => v.id === id)?.title ?? '', false);
          setState((s) => ({ ...s, videos: s.videos.filter((v) => v.id !== id) }));
        },
        setPin: (pin) => {
          if (current.current.pin) logPinChanged();
          setState((s) => ({ ...s, pin }));
        },
        applyBackup: (childName, b) =>
          setState((s) => {
            const join = <T extends { id: string }>(mine: T[], kept: T[] = []) => [...mine, ...kept.filter((x) => !mine.some((m) => m.id === x.id))];
            return {
              ...s,
              pin: s.pin ?? b?.pin ?? null,
              childName: s.childName || childName || '',
              channels: join(s.channels, b?.channels),
              playlists: join(s.playlists, b?.playlists),
              videos: join(s.videos, b?.videos),
            };
          }),
        setChildName: (childName) => setState((s) => ({ ...s, childName })),
        markWatched: (v) => {
          logWatch(v);
          setState((s) => {
            const last = s.watchLog[0];
            const now = Date.now();
            // re-opening the same video within 10 minutes doesn't add a new log line
            const dup = last && last.id === v.id && now - last.at < 10 * 60 * 1000;
            const entry: WatchEntry = { id: v.id, title: v.title, channelTitle: v.channelTitle, thumbnail: v.thumbnail, at: now };
            return {
              ...s,
              history: [v.id, ...s.history.filter((x) => x !== v.id)].slice(0, 200),
              kept: keep(s.kept, v),
              watchLog: dup ? s.watchLog : [entry, ...s.watchLog].slice(0, 2000),
            };
          });
        },
        logSearch: (q, results) => {
          logSearchEvent(q, results);
          setState((s) => {
            const now = Date.now();
            const last = s.searchLog[0];
            // typing "car" -> "cars" a moment later counts as one search
            const refine = last && now - last.at < 15000 && (q.startsWith(last.q) || last.q.startsWith(q));
            const entry: SearchEntry = { q, at: now, results };
            return { ...s, searchLog: [entry, ...(refine ? s.searchLog.slice(1) : s.searchLog)].slice(0, 1000) };
          });
        },
        toggleSaved: (v) => {
          logSave(v, !current.current.saved.includes(v.id));
          setState((s) => ({
            ...s,
            saved: s.saved.includes(v.id) ? s.saved.filter((x) => x !== v.id) : [v.id, ...s.saved],
            kept: keep(s.kept, v),
          }));
        },
        markBroken: (id) =>
          setState((s) => {
            const now = Date.now();
            const recent = Object.entries(s.failed).filter(([, at]) => now - at < HIDE_FAILED_FOR);
            return { ...s, failed: { ...Object.fromEntries(recent), [id]: now } };
          }),
    }),
    [],
  );

  // web: nothing here, but the browser still remembers the family (see findFamily)
  const { applyBackup } = actions;
  useEffect(() => {
    if (ready && !hasPin) findFamily().then((f) => f && applyBackup(f.childName, f.backup));
  }, [ready, hasPin, applyBackup]);

  const value = useMemo<Store>(() => {
    const allowed = new Set(state.channels.map((c) => c.id));
    const allowedPl = new Set(state.playlists.map((p) => p.id));
    const singles = new Set(state.videos.map((v) => v.id));
    // Only approved sources, even from what was cached: an approved channel, an approved playlist,
    // or a single approved video. Videos that just failed to play are hidden for a few hours.
    const ok = (v: Video) =>
      !(now - (state.failed[v.id] ?? 0) < HIDE_FAILED_FOR) &&
      (allowed.has(v.channelId) || singles.has(v.id) || (!!v.playlistId && allowedPl.has(v.playlistId)));
    const seen = new Set<string>();
    const all = [...latest, ...state.videos]
      .filter((v) => ok(v) && !seen.has(v.id) && seen.add(v.id))
      .sort((a, b) => b.published.localeCompare(a.published));
    const lib: Library = {};
    for (const [id, lists] of Object.entries(library))
      if (allowed.has(id)) lib[id] = Object.fromEntries(Object.entries(lists).map(([k, list]) => [k, list?.filter(ok)]));
    const known = [...state.kept.filter(ok), ...Object.values(lib).flatMap((l) => Object.values(l).flat()), ...all];
    return {
      ...state,
      feed: all.filter((v) => !v.short),
      shorts: all.filter((v) => v.short),
      library: lib,
      loadList,
      openedAt: now,
      ready,
      loading,
      error,
      videosById: new Map(known.map((v) => [v.id, v])),
      channelsById: new Map(state.channels.map((c) => [c.id, c])),
      refresh,
      ...actions,
    };
  }, [state, latest, library, now, ready, loading, error, refresh, loadList, actions]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
