import type React from 'react';
import { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet } from 'react-native';
import WebViewBase, { type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { API_BASE, playerUrl } from '@/lib/api';

import type { PlayerMsg, SurfaceHandle, SurfaceProps } from './types';

// the published typings omit `ref`; the component does forward it
const WebView = WebViewBase as unknown as React.ComponentType<React.ComponentProps<typeof WebViewBase> & { ref?: React.Ref<WebViewRef> }>;
type WebViewRef = { injectJavaScript: (js: string) => void };

// Frames the player is allowed to load. Anything else (youtube.com watch pages, links in the video,
// ads opening the store...) is blocked, so a child can never leave the app from inside the player.
const ALLOWED = [API_BASE, 'https://www.youtube.com/embed', 'https://www.youtube-nocookie.com/embed', 'about:', 'https://www.youtube.com/iframe_api', 'https://www.youtube.com/s/'];

export const Surface = forwardRef<SurfaceHandle, SurfaceProps>(function Surface({ videoId, startAt = 0, menu = false, onMessage }, ref) {
  const web = useRef<WebViewRef>(null);
  useImperativeHandle(ref, () => ({
    send: (c) => web.current?.injectJavaScript(`handle(${JSON.stringify(JSON.stringify(c))});true;`),
  }));

  return (
    <WebView
      ref={web}
      source={{ uri: playerUrl(videoId, startAt, menu) }}
      style={StyleSheet.absoluteFill}
      containerStyle={{ backgroundColor: '#000' }}
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      allowsFullscreenVideo={false}
      setSupportMultipleWindows={false}
      javaScriptEnabled
      scrollEnabled={false}
      bounces={false}
      onShouldStartLoadWithRequest={(req: ShouldStartLoadRequest) => {
        if (req.isTopFrame === false) return true; // the YouTube iframe itself and its internals
        return ALLOWED.some((a) => req.url.startsWith(a));
      }}
      onMessage={(e: WebViewMessageEvent) => {
        try {
          const m = JSON.parse(e.nativeEvent.data);
          if (m?.source === 'tvkids-player') onMessage(m as PlayerMsg);
        } catch {}
      }}
    />
  );
});
