import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, FlatList, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Message } from '@/components/Empty';
import { SuggestionsTray } from '@/components/player/SuggestionsTray';
import { UpNext } from '@/components/player/UpNext';
import { VideoPlayer } from '@/components/player/VideoPlayer';
import { CompactRow, VideoCard } from '@/components/VideoCard';
import { formatViews, timeAgo } from '@/lib/format';
import { related } from '@/lib/related';
import { useStore } from '@/lib/store';
import { usePalette } from '@/lib/theme';
import type { Video } from '@/lib/types';

const isWeb = Platform.OS === 'web';

export default function Watch() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { ready, videosById, channelsById, feed, history, saved, markWatched, toggleSaved, markBroken } = useStore();

  const video = videosById.get(id);
  const [fullscreen, setFullscreen] = useState(false);
  const [tray, setTray] = useState(false);
  const [ended, setEnded] = useState(false);
  const [moreInfo, setMoreInfo] = useState(false);

  const suggestions = useMemo(() => related(video, feed, history), [video, feed, history]);
  const next = suggestions[0];
  const prevId = history.find((h) => h !== id && videosById.has(h));

  useEffect(() => {
    if (video) markWatched(video);
    setEnded(false);
    setTray(false);
    setMoreInfo(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video?.id]);

  const play = useCallback((v: Video) => router.setParams({ id: v.id }), []);
  const close = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/')), []);

  const enterFs = useCallback(() => {
    setFullscreen(true);
    if (isWeb) document.documentElement.requestFullscreen?.().catch(() => {});
    else ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
  }, []);
  const exitFs = useCallback(() => {
    setFullscreen(false);
    setTray(false);
    if (isWeb) {
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    } else ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);

  // leave fullscreen when the screen closes, on Android back, or when the browser exits fullscreen (Esc)
  useEffect(() => () => {
    if (!isWeb) ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);
  useEffect(() => {
    if (!fullscreen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (exitFs(), true));
    let onFs: (() => void) | undefined;
    if (isWeb) {
      onFs = () => !document.fullscreenElement && (setFullscreen(false), setTray(false));
      document.addEventListener('fullscreenchange', onFs);
    }
    return () => {
      sub.remove();
      if (onFs) document.removeEventListener('fullscreenchange', onFs);
    };
  }, [fullscreen, exitFs]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: '#000' }} />;

  if (!video) {
    // Only videos from approved channels can be played. A link to anything else lands here.
    return (
      <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top }}>
        <Pressable onPress={close} style={{ padding: 12 }}>
          <MaterialCommunityIcons name="arrow-right" size={26} color={p.text} />
        </Pressable>
        <Message icon="shield-lock-outline" text="الفيديو ده مش من القنوات اللي ولي الأمر سمح بيها." />
      </View>
    );
  }

  const channel = channelsById.get(video.channelId);
  const isSaved = saved.includes(video.id);
  const wide = width >= 1000 && !fullscreen;

  const player = (
    <VideoPlayer
      key={video.id}
      videoId={video.id}
      fullscreen={fullscreen}
      onToggleFullscreen={fullscreen ? exitFs : enterFs}
      onSwipeUp={fullscreen ? () => setTray(true) : enterFs}
      onSwipeDown={fullscreen ? exitFs : close}
      onEnded={() => setEnded(true)}
      onError={() => {
        // YouTube won't play this one embedded (Shorts often can't be). Skip ahead and hide it from now on.
        if (!next) return;
        const bad = video.id;
        setTimeout(() => {
          play(next);
          markBroken(bad);
        }, 2200);
      }}
      onNext={next ? () => play(next) : undefined}
      onPrev={prevId ? () => router.setParams({ id: prevId }) : undefined}
      gesturesDisabled={tray || (ended && !!next)}>
      {ended && next && <UpNext key={video.id} video={next} onPlay={() => play(next)} onCancel={() => setEnded(false)} />}
      {fullscreen && (
        <SuggestionsTray open={tray} videos={suggestions} onPick={(v) => play(v)} onClose={() => setTray(false)} />
      )}
    </VideoPlayer>
  );

  if (fullscreen) {
    return (
      <View style={styles.fs}>
        <StatusBar hidden />
        {player}
      </View>
    );
  }

  const info = (
    <View style={styles.info}>
      <Pressable onPress={() => setMoreInfo((m) => !m)}>
        <Text style={[styles.title, { color: p.text }]} numberOfLines={moreInfo ? undefined : 2}>
          {video.title}
        </Text>
        <Text style={[styles.meta, { color: p.textSecondary }]}>
          {[formatViews(video.views), video.noDate ? '' : timeAgo(video.published)].filter(Boolean).join('  ')}
          <Text style={{ color: p.text, fontWeight: '600' }}>{moreInfo ? '  أقل' : '  ...المزيد'}</Text>
        </Text>
      </Pressable>

      <Pressable
        style={styles.channelRow}
        disabled={!channel}
        onPress={() => router.push({ pathname: '/channel/[id]', params: { id: video.channelId } })}>
        <Avatar uri={channel?.avatar || video.channelAvatar} name={video.channelTitle} size={38} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.channelName, { color: p.text }]} numberOfLines={1}>
            {video.channelTitle}
          </Text>
          {channel?.handle ? <Text style={{ color: p.textSecondary, fontSize: 12 }}>{channel.handle}</Text> : null}
        </View>
        <View style={[styles.approved, { backgroundColor: p.chip }]}>
          <MaterialCommunityIcons name="shield-check" size={16} color={p.accent} />
          <Text style={{ color: p.text, fontSize: 13, fontWeight: '600' }}>{channel ? 'قناة آمنة' : 'فيديو آمن'}</Text>
        </View>
      </Pressable>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.actions}>
        <ActionChip icon={isSaved ? 'bookmark' : 'bookmark-outline'} label={isSaved ? 'محفوظ' : 'حفظ'} onPress={() => toggleSaved(video.id)} />
        <ActionChip icon="fullscreen" label="ملء الشاشة" onPress={enterFs} />
        {next && <ActionChip icon="skip-next" label="التالي" onPress={() => play(next)} />}
      </ScrollView>

      {moreInfo && !!video.description && (
        <View style={[styles.desc, { backgroundColor: p.chip }]}>
          <Text style={{ color: p.text, fontSize: 13.5, lineHeight: 20 }}>{video.description}</Text>
        </View>
      )}
    </View>
  );

  if (wide) {
    return (
      <View style={[styles.wide, { backgroundColor: p.bg }]}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24 }}>
          <View style={{ borderRadius: 12, overflow: 'hidden' }}>{player}</View>
          {info}
        </ScrollView>
        <ScrollView style={{ width: 420, flexGrow: 0 }} contentContainerStyle={{ paddingVertical: 24, paddingEnd: 24 }}>
          {suggestions.map((v) => (
            <CompactRow key={v.id} video={v} onPress={() => play(v)} />
          ))}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <View style={{ height: insets.top, backgroundColor: '#000' }} />
      <StatusBar style="light" />
      {player}
      <FlatList
        data={suggestions}
        keyExtractor={(v) => v.id}
        ListHeaderComponent={info}
        renderItem={({ item }) => <VideoCard video={item} onPress={() => play(item)} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
      />
    </View>
  );

  function ActionChip({ icon, label, onPress }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; onPress: () => void }) {
    return (
      <Pressable onPress={onPress} style={[styles.chip, { backgroundColor: p.chip }]}>
        <MaterialCommunityIcons name={icon} size={20} color={p.text} />
        <Text style={{ color: p.text, fontSize: 14, fontWeight: '500' }}>{label}</Text>
      </Pressable>
    );
  }
}

const styles = StyleSheet.create({
  fs: { flex: 1, backgroundColor: '#000' },
  wide: { flex: 1, flexDirection: 'row' },
  info: { paddingVertical: 12 },
  title: { fontSize: 18, fontWeight: '700', lineHeight: 25, paddingHorizontal: 12 },
  meta: { fontSize: 12.5, marginTop: 6, paddingHorizontal: 12 },
  channelRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, marginTop: 14 },
  channelName: { fontSize: 15, fontWeight: '600' },
  approved: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, height: 34, borderRadius: 17 },
  actions: { gap: 8, paddingHorizontal: 12, paddingVertical: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 36, borderRadius: 18 },
  desc: { marginHorizontal: 12, borderRadius: 12, padding: 12, marginBottom: 8 },
});
