import { MaterialCommunityIcons } from '@expo/vector-icons';
import type React from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';

import { clock } from '@/lib/format';
import { useWatchTime } from '@/lib/activity';
import type { Video } from '@/lib/types';
import { noteQuality } from '@/lib/quality';
import { flushProgress, knownDuration, resumeAt, saveProgress } from '@/lib/progress';
import { ACCENT } from '@/lib/theme';

import { Surface } from './Surface';
import type { PlayerMsg, SurfaceHandle } from './types';

type Props = {
  videoId: string;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  /** swipe up on the video (YouTube: enter fullscreen / open suggestions) */
  onSwipeUp: () => void;
  /** swipe down on the video (YouTube: leave fullscreen / minimise) */
  onSwipeDown: () => void;
  onEnded: () => void;
  /** YouTube refused to play this video (e.g. embedding disabled) */
  onError?: (code: number) => void;
  onPlaying?: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  /** extra layers drawn above the controls (suggestion tray, autoplay card) */
  children?: ReactNode;
  /** while true, taps & swipes on the video are ignored (e.g. a tray is open) */
  gesturesDisabled?: boolean;
  /** carry on from where the child stopped, and remember where they stop this time */
  resume?: boolean;
  /** the child is watching this: count the time. Not set for a parent's preview. */
  watching?: Video;
};

const HIDE_AFTER = 3000;

export function VideoPlayer(props: Props) {
  const { videoId, fullscreen } = props;
  const surface = useRef<SurfaceHandle>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  // read once: the player starts here, and changing it later would reload the video
  const [startAt] = useState(() => (props.resume ? resumeAt(videoId) : 0));
  const [time, setTime] = useState(() => ({ current: startAt, duration: startAt ? knownDuration(videoId) : 0, buffered: 0 }));
  const [controls, setControls] = useState(true);
  const [error, setError] = useState<number | null>(null);
  const [seekFlash, setSeekFlash] = useState<{ side: 'back' | 'fwd'; key: number } | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // latest props/state for the PanResponder callbacks (created once)
  // (the parent remounts this component per video via `key`, so state starts fresh for each one)
  const live = useRef({ props, playing, controls, time, scrub });
  useLayoutEffect(() => {
    live.current = { props, playing, controls, time, scrub };
  });

  const armHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (live.current.playing && live.current.scrub == null) setControls(false);
    }, HIDE_AFTER);
  }, []);

  useEffect(() => {
    if (playing && controls) armHide();
  }, [playing, controls, armHide]);

  useWatchTime(props.watching, playing);

  // leaving the page, or moving to another video, keeps the last second
  useEffect(() => () => flushProgress(), []);

  // If the browser refuses to start by itself, show the play button instead of a spinner that never ends.
  useEffect(() => {
    const t = setTimeout(() => {
      if (!live.current.playing) setBuffering(false);
    }, 6000);
    return () => clearTimeout(t);
  }, []);

  const onMessage = useCallback(
    (m: PlayerMsg) => {
      if (m.type === 'time') {
        // before playback starts the player reports 0; that must not wipe the saved place
        if (!live.current.playing && m.current < 1) return;
        const { props: p } = live.current;
        setTime({ current: m.current, duration: m.duration, buffered: m.buffered });
        if (p.resume && m.current >= 1 && m.duration > 0) saveProgress(p.videoId, m.current, m.duration);
      } else if (m.type === 'quality') noteQuality(m.quality);
      else if (m.type === 'ready') setTime((t) => ({ ...t, duration: m.duration }));
      else if (m.type === 'error') {
        setError(m.code);
        live.current.props.onError?.(m.code);
      }
      else if (m.type === 'state') {
        setPlaying(m.state === 1);
        if (m.state === 1) live.current.props.onPlaying?.();
        setBuffering(m.state === 3 || m.state === -1);
        if (m.state === 2 && live.current.props.resume) flushProgress();
        if (m.state === 0) {
          const { props: p, time: t } = live.current;
          if (p.resume && t.duration) saveProgress(p.videoId, t.duration, t.duration); // finished: next time starts over
          setControls(true);
          live.current.props.onEnded();
        }
      }
    },
    [],
  );

  const send = (c: Parameters<SurfaceHandle['send']>[0]) => surface.current?.send(c);
  const togglePlay = () => {
    send({ cmd: live.current.playing ? 'pause' : 'play' });
    armHide();
  };
  const seekBy = (d: number) => {
    const t = live.current.time;
    send({ cmd: 'seek', to: Math.max(0, Math.min(t.duration || Infinity, t.current + d)) });
  };

  // ---- gestures on the video surface: tap, double-tap seek, swipe up / down ----
  const width = useRef(1);
  const lastTap = useRef({ t: 0, x: 0 });
  const startX = useRef(0);
  // PanResponder.create only stores these callbacks; refs are read when a gesture happens, not during render.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => !live.current.props.gesturesDisabled,
      onMoveShouldSetPanResponder: () => !live.current.props.gesturesDisabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        startX.current = e.nativeEvent.locationX;
      },
      onPanResponderRelease: (_e, g) => {
        const { props: p } = live.current;
        if (Math.abs(g.dy) > 40 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2) {
          if (g.dy < 0) p.onSwipeUp();
          else p.onSwipeDown();
          return;
        }
        if (Math.abs(g.dx) > 12 || Math.abs(g.dy) > 12) return;
        const now = Date.now();
        const x = startX.current;
        const side = x < width.current / 2 ? 'back' : 'fwd';
        if (now - lastTap.current.t < 300 && Math.abs(x - lastTap.current.x) < 80) {
          // double tap: YouTube-style ±10s
          seekBy(side === 'back' ? -10 : 10);
          setSeekFlash({ side, key: now });
          setControls(live.current.controls); // undo the toggle from the first tap
          lastTap.current = { t: 0, x: 0 };
          return;
        }
        lastTap.current = { t: now, x };
        setControls((c) => !c);
      },
    }),
  );

  useEffect(() => {
    if (!seekFlash) return;
    const t = setTimeout(() => setSeekFlash(null), 600);
    return () => clearTimeout(t);
  }, [seekFlash]);

  // ---- progress bar scrubbing ----
  const bar = useRef<React.ComponentRef<typeof View>>(null);
  const barBox = useRef({ x: 0, w: 1 });
  const pressX = useRef(0);
  const fracAt = (pageX: number) => Math.max(0, Math.min(1, (pageX - barBox.current.x) / barBox.current.w));
  // PanResponder.create only stores these callbacks; refs are read when a gesture happens, not during render.
  // eslint-disable-next-line react-hooks/refs
  const [scrubber] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        pressX.current = e.nativeEvent.pageX;
        bar.current?.measureInWindow((x, _y, w) => {
          barBox.current = { x, w: w || 1 };
          setScrub(fracAt(pressX.current));
        });
        setControls(true);
      },
      onPanResponderMove: (_e, g) => {
        pressX.current = g.moveX;
        setScrub(fracAt(g.moveX));
      },
      onPanResponderRelease: () => {
        // Measure again before seeking: a quick tap ends before the first measurement is back, and
        // seeking with the old numbers sent the video to the beginning.
        bar.current?.measureInWindow((x, _y, w) => {
          barBox.current = { x, w: w || 1 };
          const { duration } = live.current.time;
          if (duration) {
            const to = fracAt(pressX.current) * duration;
            send({ cmd: 'seek', to });
            setTime((t) => ({ ...t, current: to }));
          }
          setScrub(null);
          armHide();
        });
      },
    }),
  );

  const frac = scrub ?? (time.duration ? time.current / time.duration : 0);
  const shown = error == null && !props.gesturesDisabled && (controls || !playing || scrub != null);

  return (
    <View
      style={[styles.root, fullscreen ? StyleSheet.absoluteFill : styles.portrait]}
      onLayout={(e) => (width.current = e.nativeEvent.layout.width || 1)}>
      <Surface ref={surface} videoId={videoId} startAt={startAt} onMessage={onMessage} />

      {/* gesture layer covers the whole video, so no touch ever reaches YouTube's own UI */}
      <View style={StyleSheet.absoluteFill} {...pan.panHandlers}>
        {shown && <View style={[StyleSheet.absoluteFill, styles.dim]} pointerEvents="none" />}
      </View>

      {seekFlash && (
        <View
          pointerEvents="none"
          style={[styles.flash, seekFlash.side === 'back' ? { left: 0 } : { right: 0 }]}>
          <MaterialCommunityIcons name={seekFlash.side === 'back' ? 'rewind' : 'fast-forward'} size={28} color="#fff" />
          <Text style={styles.flashText}>١٠ ثواني</Text>
        </View>
      )}

      {(buffering || error != null) && (
        <View style={[StyleSheet.absoluteFill, styles.center, error != null && styles.errorBg]} pointerEvents="none">
          {error != null ? (
            <>
              <Text style={styles.errorEmoji}>🙈</Text>
              <Text style={styles.errorText}>الفيديو ده مش راضي يشتغل هنا{props.onNext ? '\nهنشغّلك اللي بعده...' : ''}</Text>
            </>
          ) : (
            !shown && <ActivityIndicator color="#fff" size="large" />
          )}
        </View>
      )}

      {shown && (
        <>
          {!fullscreen && (
            <Pressable style={styles.topLeft} hitSlop={10} onPress={props.onSwipeDown}>
              <MaterialCommunityIcons name="chevron-down" size={30} color="#fff" />
            </Pressable>
          )}
          <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="box-none">
            <View style={styles.centerRow} pointerEvents="box-none">
              <CircleBtn icon="skip-previous" size={30} onPress={props.onPrev} disabled={!props.onPrev} />
              {buffering && error == null ? (
                <View style={styles.bigBtn}>
                  <ActivityIndicator color="#fff" size="large" />
                </View>
              ) : (
                <CircleBtn icon={playing ? 'pause' : 'play'} size={44} big onPress={togglePlay} />
              )}
              <CircleBtn icon="skip-next" size={30} onPress={props.onNext} disabled={!props.onNext} />
            </View>
          </View>
          <View style={[styles.bottomRow, fullscreen && styles.bottomRowFs]} pointerEvents="box-none">
            <Text style={styles.time}>
              {clock(scrub != null ? scrub * time.duration : time.current)}
              <Text style={{ color: '#ccc' }}> / {clock(time.duration)}</Text>
            </Text>
            <Pressable hitSlop={10} onPress={props.onToggleFullscreen}>
              <MaterialCommunityIcons name={fullscreen ? 'fullscreen-exit' : 'fullscreen'} size={28} color="#fff" />
            </Pressable>
          </View>
          {fullscreen && (
            <Pressable style={styles.swipeHint} onPress={props.onSwipeUp} hitSlop={8}>
              <MaterialCommunityIcons name="chevron-up" size={22} color="#fff" />
              <Text style={styles.swipeHintText}>اسحب لفوق للاقتراحات</Text>
            </Pressable>
          )}
        </>
      )}

      {/* progress bar: always visible as a thin red line, grows when controls are shown */}
      <View
        ref={bar}
        style={[styles.barHit, fullscreen && shown && styles.barHitFs]}
        {...scrubber.panHandlers}>
        <View style={[styles.barTrack, shown && styles.barTrackShown]}>
          <View style={[styles.barBuffered, { width: `${(time.buffered || 0) * 100}%` }]} />
          <View style={[styles.barFill, { width: `${frac * 100}%` }]} />
        </View>
        {shown && <View style={[styles.knob, { left: `${frac * 100}%` }]} />}
      </View>

      {props.children}
    </View>
  );
}

function CircleBtn({
  icon,
  size,
  onPress,
  big,
  disabled,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  size: number;
  onPress?: () => void;
  big?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      style={[big ? styles.bigBtn : styles.smallBtn, disabled && { opacity: 0.35 }]}>
      <MaterialCommunityIcons name={icon} size={size} color="#fff" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: '#000', overflow: 'hidden', direction: 'ltr' },
  portrait: { width: '100%', aspectRatio: 16 / 9 },
  errorBg: { backgroundColor: '#3B3470', gap: 6 },
  dim: { backgroundColor: 'rgba(0,0,0,0.45)' },
  center: { alignItems: 'center', justifyContent: 'center' },
  centerRow: { flexDirection: 'row', alignItems: 'center', gap: 44 },
  bigBtn: { width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  smallBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  topLeft: { position: 'absolute', top: 6, left: 8 },
  bottomRow: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bottomRowFs: { bottom: 40, left: 24, right: 24 },
  time: { color: '#fff', fontSize: 12.5, fontWeight: '600' },
  // taller than it looks, for small fingers
  barHit: { position: 'absolute', left: 0, right: 0, bottom: -8, height: 28, justifyContent: 'center' },
  barHitFs: { left: 24, right: 24, bottom: 14 },
  barTrack: { height: 3, backgroundColor: 'rgba(255,255,255,0.3)' },
  barTrackShown: { height: 4 },
  barBuffered: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: 'rgba(255,255,255,0.5)' },
  barFill: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: ACCENT },
  knob: { position: 'absolute', width: 16, height: 16, borderRadius: 8, backgroundColor: ACCENT, borderWidth: 2.5, borderColor: '#fff', marginLeft: -8, top: 6 },
  flash: { position: 'absolute', top: 0, bottom: 0, width: '35%', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  flashText: { color: '#fff', fontSize: 12, marginTop: 4, fontWeight: '600' },
  errorText: { color: '#fff', fontSize: 16, paddingHorizontal: 24, textAlign: 'center', fontWeight: '700', lineHeight: 26 },
  errorEmoji: { fontSize: 44 },
  swipeHint: { position: 'absolute', bottom: 0, alignSelf: 'center', alignItems: 'center', paddingBottom: 2, opacity: 0.85 },
  swipeHintText: { color: '#fff', fontSize: 11, marginTop: -4 },
});
