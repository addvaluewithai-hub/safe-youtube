import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * Video quality. YouTube only lets people choose it in its own menu, and remembers that choice on the device for
 * every video (components/parent/Quality.tsx). Here we just keep what the last video really played at.
 */
const KEY = 'tvkids:quality:v1';

/** MB per hour, measured on two cartoons in December 2026. Busier videos use more. */
export const QUALITIES = [
  { code: 'tiny', label: '144p', mb: 95 },
  { code: 'small', label: '240p', mb: 125 },
  { code: 'medium', label: '360p', mb: 175 },
  { code: 'large', label: '480p', mb: 240 },
  { code: 'hd720', label: '720p', mb: 370 },
  { code: 'hd1080', label: '1080p', mb: 550 },
] as const;

let last: string | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

AsyncStorage.getItem(KEY).then(
  (v) => {
    if (v && !last) {
      last = v;
      tell();
    }
  },
  () => {},
);

export function noteQuality(code: string) {
  if (!code || code === last || code === 'unknown' || code === 'auto') return;
  last = code;
  AsyncStorage.setItem(KEY, code).catch(() => {});
  tell();
}

export const useLastQuality = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => last,
    () => last,
  );

export const qualityLabel = (code: string) => QUALITIES.find((q) => q.code === code)?.label ?? ({ hd1440: '1440p', hd2160: '2160p', highres: '4K+' }[code] ?? code);
