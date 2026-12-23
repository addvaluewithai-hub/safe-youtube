import { router } from 'expo-router';

import type { Video } from './types';

/** Shorts open in the vertical player, everything else in the normal one. `from` keeps swiping inside one channel. */
export function openVideo(v: Video, from?: string) {
  if (v.short) router.push({ pathname: '/shorts/[id]', params: from ? { id: v.id, from } : { id: v.id } });
  else router.push({ pathname: '/watch/[id]', params: { id: v.id } });
}

export const openChannel = (id: string) => router.push({ pathname: '/channel/[id]', params: { id } });

export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
