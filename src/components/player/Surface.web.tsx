import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

import { playerUrl } from '@/lib/api';

import type { PlayerMsg, SurfaceHandle, SurfaceProps } from './types';

export const Surface = forwardRef<SurfaceHandle, SurfaceProps>(function Surface({ videoId, startAt = 0, menu = false, onMessage }, ref) {
  const frame = useRef<HTMLIFrameElement>(null);
  const cb = useRef(onMessage);
  cb.current = onMessage;

  useImperativeHandle(ref, () => ({
    send: (c) => frame.current?.contentWindow?.postMessage(JSON.stringify(c), '*'),
  }));

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      try {
        const m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        if (m?.source === 'tvkids-player') cb.current(m as PlayerMsg);
      } catch {}
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);

  return (
    <iframe
      ref={frame}
      src={playerUrl(videoId, startAt, menu)}
      allow="autoplay; encrypted-media; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, background: '#000' }}
    />
  );
});
