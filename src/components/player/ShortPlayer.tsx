import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ShortCover } from '@/components/ShortCard';
import { Text } from '@/components/Text';
import { useWatchTime } from '@/lib/activity';
import { noteQuality } from '@/lib/quality';
import { K } from '@/lib/theme';
import type { Video } from '@/lib/types';

import { Surface } from './Surface';
import type { PlayerMsg, SurfaceHandle } from './types';

/**
 * One Short: tap to pause, plays again when it ends. The cover stays on top until the video really starts.
 * The tap layer covers the video, so no touch reaches YouTube's own buttons; swipes are handled by the screen.
 */
export function ShortPlayer({ video, onError, onPlaying }: { video: Video; onError: () => void; onPlaying: () => void }) {
  const surface = useRef<SurfaceHandle>(null);
  const [state, setState] = useState<'loading' | 'playing' | 'paused' | 'error'>('loading');
  const [frac, setFrac] = useState(0);
  useWatchTime(video, state === 'playing');

  // the browser may refuse to start by itself: offer the play button instead of an endless spinner
  useEffect(() => {
    const t = setTimeout(() => setState((s) => (s === 'loading' ? 'paused' : s)), 6000);
    return () => clearTimeout(t);
  }, []);

  const onMessage = useCallback(
    (m: PlayerMsg) => {
      if (m.type === 'time') setFrac(m.duration ? m.current / m.duration : 0);
      else if (m.type === 'quality') noteQuality(m.quality);
      else if (m.type === 'error') {
        setState('error');
        onError();
      } else if (m.type === 'state') {
        if (m.state === 1) {
          setState('playing');
          onPlaying();
        } else if (m.state === 2) setState('paused');
        else if (m.state === 0) {
          surface.current?.send({ cmd: 'seek', to: 0 });
          surface.current?.send({ cmd: 'play' });
        }
      }
    },
    [onError, onPlaying],
  );

  const toggle = () => surface.current?.send({ cmd: state === 'playing' ? 'pause' : 'play' });

  return (
    <View style={StyleSheet.absoluteFill}>
      <Surface ref={surface} videoId={video.id} onMessage={onMessage} />
      {state === 'loading' && <ShortCover video={video} />}
      <Pressable style={[StyleSheet.absoluteFill, styles.center]} onPress={toggle} accessibilityLabel={state === 'playing' ? 'إيقاف' : 'تشغيل'}>
        {state === 'loading' && <ActivityIndicator color="#fff" size="large" />}
        {state === 'paused' && (
          <View style={styles.play}>
            <MaterialCommunityIcons name="play" size={52} color="#fff" />
          </View>
        )}
        {state === 'error' && (
          <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: K.ink }]}>
            <Text style={{ fontSize: 48 }}>🙈</Text>
            <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>الفيديو ده مش راضي يشتغل</Text>
          </View>
        )}
      </Pressable>
      <View style={styles.track} pointerEvents="none">
        <View style={[styles.fill, { width: `${Math.min(1, frac) * 100}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  play: { width: 92, height: 92, borderRadius: 46, backgroundColor: 'rgba(255,95,168,0.92)', alignItems: 'center', justifyContent: 'center' },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(255,255,255,0.35)', direction: 'ltr' },
  fill: { height: 4, backgroundColor: K.pinkDeep },
});
