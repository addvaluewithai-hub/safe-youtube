import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { API_BASE } from './api';
import type { Channel, Playlist, Video } from './types';

/**
 * What the child did, on its way to the family's log on the server.
 *
 * Everything is written to a queue on the device first and sent when there is a connection, so nothing is lost
 * offline. Once sent it can't be removed: the server only ever adds (worker/src/family.ts).
 */
type Kind = 'watch' | 'search' | 'session' | 'save' | 'pin' | 'pin_changed' | 'approve';
type Event = { id: string; kind: Kind; at: number; seconds: number; data: Record<string, unknown>; /** don't send before this: it may still change */ hold?: number };

export type Backup = { channels?: Channel[]; playlists?: Playlist[]; videos?: Video[]; pin?: string | null };
export type ParentEmail = { id: string; email: string; status: 'waiting' | 'blocked' | 'active' };
export type FamilyInfo = { reportHour: number; emails: ParentEmail[] };
type Linked = FamilyInfo & { token: string; childName?: string; backup?: Backup };

const KEY = 'tvkids:activity:v1';
let token: string | null = null;
let queue: Event[] = [];
/** the events that are still growing: the video being watched, and the time the app is open */
let watching: Event | null = null;
let session: (Event & { last: number }) | null = null;
let loaded = false;

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`;
const timeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
};

let saving: ReturnType<typeof setTimeout> | null = null;
function save(now = false) {
  if (!loaded) return;
  if (saving && !now) return;
  const write = () => {
    saving = null;
    AsyncStorage.setItem(KEY, JSON.stringify({ token, queue: queue.slice(-5000) })).catch(() => {});
  };
  if (now) {
    if (saving) clearTimeout(saving);
    write();
  } else saving = setTimeout(write, 1500);
}

/** puts an event in the queue, or the newest version of one that is already there */
function put(e: Event) {
  const i = queue.findIndex((x) => x.id === e.id);
  if (i >= 0) queue[i] = { ...e };
  else queue.push({ ...e });
  save();
}

export async function loadActivity() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      token = d.token ?? null;
      queue = [...(d.queue ?? []), ...queue];
    }
  } catch {}
  loaded = true;
}

// ---------- talking to the server ----------

export class ApiError extends Error {}

async function call<T>(path: string, method: 'GET' | 'POST' | 'DELETE' = 'GET', body?: unknown, keepalive = false): Promise<T> {
  const res = await fetch(`${API_BASE}/api/family${path}`, {
    method,
    keepalive,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? `http_${res.status}`);
  return data;
}

function link(d: Linked): Linked {
  token = d.token;
  save(true);
  return d;
}

/**
 * On the web a cookie also remembers the family, so if the browser threw the app's data away (Safari does that
 * after a week), everything comes back by itself. Returns null when this really is a new device.
 */
export async function findFamily(): Promise<Linked | null> {
  if (token || Platform.OS !== 'web') return null;
  try {
    return link(await call<Linked>(''));
  } catch {
    return null;
  }
}

export const hasFamily = () => !!token;

/** Called once a PIN exists. `old` is the history from before there was a server log. */
export async function startFamily(childName: string, old: () => Event[]) {
  if (token) return;
  link(await call<Linked>('', 'POST', { childName, tz: timeZone() }));
  // what already happened since the update is in the queue; only add what is older
  const first = Math.min(...queue.map((e) => e.at), Infinity);
  for (const e of old()) if (e.at < first - 1000) put(e);
  save(true);
}

/** History kept on the device by earlier versions, with fixed ids so sending it twice changes nothing. */
export function oldHistory(watch: { id: string; title: string; channelTitle: string; at: number }[], search: { q: string; at: number; results: number }[]): Event[] {
  const start = newId();
  return [
    ...watch.map((w): Event => ({ id: `${start}-w${w.at}`, kind: 'watch', at: w.at, seconds: 0, data: { v: w.id, title: w.title, ch: w.channelTitle } })),
    ...search.map((s): Event => ({ id: `${start}-s${s.at}`, kind: 'search', at: s.at, seconds: 0, data: { q: s.q, results: s.results } })),
  ];
}

let extra: { childName?: string; backup?: Backup } = {};
/** The approved list and the child's name go along with the next sending. */
export function setBackup(childName: string, backup: Backup) {
  extra = { childName, backup };
}

let sending = false;
/**
 * Sends what is waiting. 'all' includes searches that may still be refined; 'closing' does too, but only what a
 * browser still lets through while the page goes away (64 KB), newest first.
 */
export async function flushActivity(mode: 'normal' | 'all' | 'closing' = 'normal'): Promise<boolean> {
  if (!token || sending) return false;
  const now = Date.now();
  const last = mode === 'closing';
  const waiting = queue.filter((e) => mode !== 'normal' || !e.hold || e.hold < now);
  const batch = last ? waiting.slice(-40) : waiting.slice(0, 150);
  if (!batch.length && !extra.backup && extra.childName === undefined) return true;
  sending = true;
  const sent = extra;
  extra = {};
  const versions = batch.map((e) => [e.id, e.seconds] as const);
  try {
    await call('/sync', 'POST', { events: batch.map(({ hold: _h, ...e }) => e), tz: timeZone(), ...(last ? { childName: sent.childName } : sent) }, last);
    if (last && sent.backup) extra = { ...sent, ...extra };
    // drop what arrived, unless it grew in the meantime
    const done = new Map(versions);
    queue = queue.filter((e) => done.get(e.id) !== e.seconds);
    save(true);
  } catch (e) {
    extra = { ...sent, ...extra };
    if (e instanceof ApiError && e.message === 'unknown_device') token = null;
    return false;
  } finally {
    sending = false;
  }
  return last || waiting.length <= batch.length ? true : flushActivity(mode);
}

// ---------- what gets logged ----------

const add = (kind: Kind, data: Record<string, unknown>, hold?: number) => {
  const e: Event = { id: newId(), kind, at: Date.now(), seconds: 0, data, hold };
  put(e);
  return e;
};

/** A video was opened. Coming back to the same one within ten minutes carries on the same line. */
export function logWatch(v: Video) {
  const now = Date.now();
  if (watching && watching.data.v === v.id && now - (watching.at + watching.seconds * 1000) < 600000) return;
  watching = add('watch', { v: v.id, title: v.title, ch: v.channelTitle, short: !!v.short });
}

let lastSearch: Event | null = null;
/** Typing "car" then "cars" is one search: the newest wording replaces the last one while it is still waiting here. */
export function logSearchEvent(q: string, results: number) {
  const now = Date.now();
  const l = lastSearch;
  if (l && l.hold! > now && queue.some((e) => e.id === l.id) && (q.startsWith(String(l.data.q)) || String(l.data.q).startsWith(q))) {
    l.data = { q, results };
    l.hold = now + 15000;
    put(l);
  } else lastSearch = add('search', { q, results }, now + 15000);
}

export const logSave = (v: Video, on: boolean) => add('save', { v: v.id, title: v.title, on });
export const logPin = (ok: boolean) => add('pin', { ok });
export const logPinChanged = () => add('pin_changed', {});
export const logApprove = (what: 'channel' | 'playlist' | 'video', title: string, on: boolean) => add('approve', { what, title, on });

/** Counts the seconds a video is really playing. */
export function useWatchTime(video: Video | undefined, playing: boolean) {
  const id = video?.id;
  useEffect(() => {
    if (!id || !playing) return;
    let last = Date.now();
    const count = () => {
      const now = Date.now();
      // a device that slept with a video open must not count the night
      const s = Math.min(15, (now - last) / 1000);
      last = now;
      if (watching?.data.v !== id) return;
      watching.seconds += s;
      put({ ...watching, seconds: Math.round(watching.seconds) });
    };
    const t = setInterval(count, 5000);
    return () => {
      clearInterval(t);
      count();
    };
  }, [id, playing]);
}

const awake = () => (Platform.OS === 'web' ? typeof document !== 'undefined' && document.visibilityState === 'visible' : AppState.currentState === 'active');

/** Time the child's side of the app is on screen. Parents' time in their own area isn't counted. */
export function useSessionTime(counting: boolean) {
  useEffect(() => {
    if (!counting) return;
    let last = Date.now();
    const t = setInterval(() => {
      const now = Date.now();
      const s = Math.min(15, (now - last) / 1000);
      last = now;
      if (!awake() || !token) return;
      if (!session || now - session.last > 300000) session = { ...add('session', {}), at: now - Math.round(s * 1000), last: now };
      session.last = now;
      session.seconds += s;
      const { last: _l, ...e } = session;
      put({ ...e, seconds: Math.round(e.seconds) });
    }, 10000);
    return () => clearInterval(t);
  }, [counting]);
}

/** Sends every half minute, when the connection comes back, and when the app is closed. */
export function useActivitySync() {
  useEffect(() => {
    const t = setInterval(() => flushActivity(), 30000);
    const now = () => {
      flushActivity();
    };
    const closing = () => {
      save(true);
      flushActivity('closing');
    };
    if (Platform.OS === 'web') {
      const hidden = () => document.visibilityState === 'hidden' && closing();
      window.addEventListener('online', now);
      window.addEventListener('pagehide', closing);
      document.addEventListener('visibilitychange', hidden);
      // ask the browser not to clear the app's data to make room
      navigator.storage?.persist?.().catch(() => {});
      return () => {
        clearInterval(t);
        window.removeEventListener('online', now);
        window.removeEventListener('pagehide', closing);
        document.removeEventListener('visibilitychange', hidden);
      };
    }
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? now() : closing()));
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, []);
}

// ---------- for the parents' area ----------

export type LogRow = { id: string; kind: string; at: number; seconds: number; data: { v?: string; title?: string; ch?: string; q?: string; results?: number; short?: boolean } };

/** A page of the log: from the server, with what hasn't been sent yet on top. */
export async function readLog(kind: 'watch' | 'search', before?: number): Promise<{ total: number; more: boolean; rows: LogRow[] }> {
  if (!before) await flushActivity('all');
  const d = await call<{ total: number; more: boolean; rows: LogRow[] }>(`/log?kind=${kind}${before ? `&before=${before}` : ''}`);
  const have = new Set(d.rows.map((r) => r.id));
  const waiting = before ? [] : queue.filter((e) => e.kind === kind && !have.has(e.id));
  return { ...d, total: d.total + waiting.length, rows: [...(waiting as LogRow[]), ...d.rows].sort((a, b) => b.at - a.at) };
}

export const getFamily = () => call<FamilyInfo>('');
export const addEmail = (email: string) => call<FamilyInfo>('/emails', 'POST', { email });
export const removeEmail = (id: string) => call<FamilyInfo>(`/emails/${id}`, 'DELETE');
export const setReportHour = (reportHour: number) => call<FamilyInfo>('/settings', 'POST', { reportHour });
export async function reportNow() {
  await flushActivity('all');
  return call<{ sent: number }>('/report', 'POST', {});
}
export const askRestore = (email: string) => call<{ ok: true }>('/restore', 'POST', { email });
export const restore = async (email: string, code: string) => link(await call<Linked>('/restore', 'POST', { email, code }));
