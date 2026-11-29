import { Platform } from 'react-native';

import type { Channel, Video } from './types';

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

export async function fetchFeed(channelIds: string[]): Promise<Video[]> {
  if (!channelIds.length) return [];
  const res = await fetch(`${API_BASE}/api/feed?ids=${channelIds.join(',')}`);
  if (!res.ok) throw new Error(`feed failed: ${res.status}`);
  const data = (await res.json()) as { videos: Video[] };
  return data.videos;
}

export const playerUrl = (videoId: string) => `${API_BASE}/player?v=${videoId}`;
