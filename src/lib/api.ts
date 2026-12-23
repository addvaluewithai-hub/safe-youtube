import { Platform } from 'react-native';

import type { Channel, ChannelList, SearchItem, Video } from './types';

/** The Cloudflare Worker (API + player page). The web build is served by that same Worker, so on web it is just the page's origin. */
export const API_BASE =
  process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === 'web' && typeof location !== 'undefined' ? location.origin : 'https://tvkids.addvaluewithai.workers.dev');

export async function resolveChannel(q: string): Promise<Channel | null> {
  const res = await fetch(`${API_BASE}/api/resolve?q=${encodeURIComponent(q)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`resolve failed: ${res.status}`);
  return res.json();
}

/** Latest videos of approved channels + videos of approved playlists. Split into requests of 16 sources (the Worker's limit). */
export async function fetchFeed(channelIds: string[], playlistIds: string[] = []): Promise<Video[]> {
  const sources = [...channelIds.map((id) => ['ids', id]), ...playlistIds.map((id) => ['pl', id])];
  if (!sources.length) return [];
  const chunks: string[][][] = [];
  for (let i = 0; i < sources.length; i += 16) chunks.push(sources.slice(i, i + 16));
  const parts = await Promise.all(
    chunks.map(async (chunk) => {
      const ids = chunk.filter(([k]) => k === 'ids').map(([, v]) => v);
      const pl = chunk.filter(([k]) => k === 'pl').map(([, v]) => v);
      const res = await fetch(`${API_BASE}/api/feed?ids=${ids.join(',')}&pl=${pl.join(',')}`);
      if (!res.ok) throw new Error(`feed failed: ${res.status}`);
      return ((await res.json()) as { videos: Video[] }).videos;
    }),
  );
  const seen = new Set<string>();
  return parts
    .flat()
    .filter((v) => !seen.has(v.id) && seen.add(v.id))
    .sort((a, b) => b.published.localeCompare(a.published));
}

/** Up to ~100 videos of one section of an approved channel. */
export async function fetchChannelList(channelId: string, list: ChannelList): Promise<Video[]> {
  const res = await fetch(`${API_BASE}/api/channel?id=${channelId}&list=${list}`);
  if (!res.ok) throw new Error(`channel failed: ${res.status}`);
  return ((await res.json()) as { videos: Video[] }).videos;
}

/** Search YouTube (Restricted Mode) — or look up a pasted channel / video / playlist link. Parent area only. */
export async function searchYouTube(q: string, type: 'all' | 'video' | 'channel' | 'playlist'): Promise<SearchItem[]> {
  const res = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(q)}&type=${type}`);
  if (!res.ok) throw new Error(`search failed: ${res.status}`);
  return ((await res.json()) as { items: SearchItem[] }).items;
}

/** `menu` shows YouTube's own controls, for the parents' quality screen */
export const playerUrl = (videoId: string, startAt = 0, menu = false) => `${API_BASE}/player?v=${videoId}${startAt ? `&t=${startAt}` : ''}${menu ? '&menu=1' : ''}`;
