import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Message } from '@/components/Empty';
import { ShortPlayer } from '@/components/player/ShortPlayer';
import { ShortCover } from '@/components/ShortCard';
import { Text } from '@/components/Text';
import { RoundBtn } from '@/components/TopBar';
import { mix } from '@/lib/mix';
import { goBack, openChannel } from '@/lib/open';
import { useStore } from '@/lib/store';
import { K } from '@/lib/theme';
import type { Video } from '@/lib/types';
import { useAnimValue } from '@/lib/useAnimValue';

export default function ShortsPlayerScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const { ready, videosById, shorts, library } = useStore();
  const first = videosById.get(id);

  if (!ready) return <View style={{ flex: 1, backgroundColor: K.ink }} />;
  if (!first)
    return (
      <View style={{ flex: 1, backgroundColor: K.sky, padding: 14, paddingTop: 40 }}>
        <RoundBtn icon="arrow-right" color={K.ink} onPress={goBack} label="رجوع" />
        <Message icon="shield-lock-outline" text="الفيديو ده مش من القنوات اللي ولي الأمر سمح بيها." />
      </View>
    );
  // what a swipe goes through: this channel's Shorts, or everyone's
  const all = from ? library[from]?.shorts ?? shorts.filter((v) => v.channelId === from) : [...mix(shorts), ...Object.values(library).flatMap((l) => l.shorts ?? [])];
  return <Reel first={first} all={all} />;
}

/** Full-screen Shorts: swipe up for the next one, down for the previous one, or use the arrows. */
function Reel({ first, all }: { first: Video; all: Video[] }) {
  const { channelsById, saved, toggleSaved, markWatched, markBroken } = useStore();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width >= 700;
  const stage = wide ? height : height - insets.top - insets.bottom - STRIP;

  // fixed when the screen opens, so the order doesn't change under the child's finger
  const [list] = useState(() => {
    const seen = new Set([first.id]);
    const at = all.findIndex((v) => v.id === first.id);
    return { videos: [...all.slice(0, Math.max(0, at)), first, ...all.slice(at + 1)].filter((v) => v === first || (!seen.has(v.id) && seen.add(v.id))), at: Math.max(0, at) };
  });
  const [index, setIndex] = useState(list.at);
  const video = list.videos[index] ?? first;
  const next = list.videos[index + 1];
  const prev = list.videos[index - 1];

  useEffect(() => {
    markWatched(video);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video.id]);

  // ---- sliding between Shorts ----
  const y = useAnimValue(0);
  const move = useCallback(
    (dir: 1 | -1) => {
      const target = index + dir;
      const ok = target >= 0 && target < list.videos.length;
      Animated.timing(y, { isInteraction: false, toValue: ok ? -dir * height : 0, duration: ok ? 240 : 160, useNativeDriver: Platform.OS !== 'web' }).start(() => ok && setIndex(target));
    },
    [index, list, height, y],
  );
  // the new Short takes the middle place at the same moment the strip jumps back
  useLayoutEffect(() => y.setValue(0), [index, y]);

  const live = useRef(move);
  useLayoutEffect(() => {
    live.current = move;
  });
  // PanResponder.create only stores these callbacks; the ref is read when a gesture happens, not during render.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => y.setValue(g.dy),
      onPanResponderRelease: (_e, g) => {
        if (g.dy < -60 || g.vy < -0.5) live.current(1);
        else if (g.dy > 60 || g.vy > 0.5) live.current(-1);
        else Animated.spring(y, { isInteraction: false, toValue: 0, useNativeDriver: Platform.OS !== 'web', bounciness: 0 }).start();
      },
    }),
  );

  // keyboard and mouse wheel, for computers
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let resting = false;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') live.current(1);
      else if (e.key === 'ArrowUp') live.current(-1);
      else if (e.key === 'Escape') goBack();
    };
    const wheel = (e: WheelEvent) => {
      if (resting || Math.abs(e.deltaY) < 20) return;
      resting = true;
      setTimeout(() => (resting = false), 700);
      live.current(e.deltaY > 0 ? 1 : -1);
    };
    window.addEventListener('keydown', key);
    window.addEventListener('wheel', wheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('wheel', wheel);
    };
  }, []);

  // a Short that won't play is skipped; three in a row means the connection is the problem, so stop there
  const failures = useRef(0);
  const onError = useCallback(() => {
    failures.current += 1;
    if (failures.current > 3) return;
    const bad = video.id;
    setTimeout(() => {
      live.current(1);
      markBroken(bad);
    }, 1800);
  }, [video.id, markBroken]);
  const onPlaying = useCallback(() => {
    failures.current = 0;
  }, []);

  const channel = channelsById.get(video.channelId);
  const isSaved = saved.includes(video.id);

  // Our buttons sit beside the video, never on it: YouTube shows its own title and logo inside the frame.
  const buttons = (
    <>
      <SideBtn icon={isSaved ? 'heart' : 'heart-outline'} label={isSaved ? 'محفوظ' : 'حفظ'} color={K.pinkDeep} onPress={() => toggleSaved(video)} />
      <SideBtn icon="chevron-up" label="اللي قبله" color={K.blueDeep} onPress={() => move(-1)} disabled={!prev} />
      <SideBtn icon="chevron-down" label="اللي بعده" color="#F5B400" onPress={() => move(1)} disabled={!next} />
    </>
  );
  const who = (
    <Pressable onPress={channel ? () => openChannel(channel.id) : undefined} accessibilityLabel={`قناة ${video.channelTitle}`} style={wide ? styles.whoWide : styles.who}>
      <Avatar uri={channel?.avatar} name={video.channelTitle} size={wide ? 64 : 42} />
      <Text numberOfLines={2} style={[styles.whoName, wide && { textAlign: 'center' }]}>
        {channel?.title ?? video.channelTitle}
      </Text>
    </Pressable>
  );
  const back = <RoundBtn icon="arrow-right" color={K.ink} onPress={goBack} label="رجوع" />;

  return (
    <View style={[styles.root, { paddingTop: insets.top }, wide && styles.rootWide]}>
      <StatusBar style="light" />
      <View style={[styles.stage, wide ? { height, width: Math.round((height * 9) / 16) } : { flex: 1 }]} {...pan.panHandlers}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: y }] }]}>
          {prev && (
            <View style={[styles.page, { top: -height, height: stage }]}>
              <ShortCover key={prev.id} video={prev} />
            </View>
          )}
          <View style={[styles.page, { top: 0, bottom: 0 }]}>
            <ShortPlayer key={video.id} video={video} onError={onError} onPlaying={onPlaying} />
          </View>
          {next && (
            <View style={[styles.page, { top: height, height: stage }]}>
              <ShortCover key={next.id} video={next} />
            </View>
          )}
        </Animated.View>
      </View>
      {wide ? (
        <View style={styles.sideWide}>
          {back}
          {who}
          {buttons}
        </View>
      ) : (
        <View style={[styles.strip, { height: STRIP + insets.bottom, paddingBottom: insets.bottom }]}>
          {back}
          {who}
          {buttons}
        </View>
      )}
    </View>
  );
}

const STRIP = 74;

function SideBtn({ icon, label, color, onPress, disabled }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; color: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityLabel={label} style={({ pressed }) => [styles.sideBtn, { backgroundColor: color }, disabled && { opacity: 0.3 }, pressed && { transform: [{ scale: 0.9 }] }]}>
      <MaterialCommunityIcons name={icon} size={28} color="#fff" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: K.ink },
  rootWide: { flexDirection: 'row', justifyContent: 'center', gap: 28 },
  stage: { overflow: 'hidden', backgroundColor: '#000' },
  page: { position: 'absolute', left: 0, right: 0, overflow: 'hidden', backgroundColor: '#000' },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12 },
  sideWide: { width: 130, alignItems: 'center', justifyContent: 'center', gap: 16 },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  whoWide: { alignItems: 'center', gap: 6, marginBottom: 8 },
  whoName: { color: '#fff', fontWeight: '800', fontSize: 13.5, lineHeight: 18, flexShrink: 1 },
  sideBtn: { width: 48, height: 48, borderRadius: 24, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
