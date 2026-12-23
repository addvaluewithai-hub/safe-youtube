import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { clock, formatViews, timeAgo } from '@/lib/format';
import { openChannel, openVideo } from '@/lib/open';
import { useProgress } from '@/lib/progress';
import { useStore } from '@/lib/store';
import { CANDY, K, softShadow, usePalette } from '@/lib/theme';
import type { Video } from '@/lib/types';

import { Avatar } from './Avatar';

export function Thumbnail({ video, radius = 18 }: { video: Video; radius?: number }) {
  const progress = useProgress(video.id);
  return (
    <View style={{ aspectRatio: 16 / 9, borderRadius: radius, overflow: 'hidden', backgroundColor: K.blue }}>
      <Image source={{ uri: video.thumbnail }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
      {video.duration ? (
        <View style={styles.duration}>
          <Text style={styles.durationText}>{clock(video.duration)}</Text>
        </View>
      ) : null}
      {progress >= 1 ? (
        <View style={styles.watched}>
          <MaterialCommunityIcons name="check-circle" size={14} color="#fff" />
          <Text style={styles.watchedText}>شفته</Text>
        </View>
      ) : progress > 0 ? (
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${progress * 100}%` }]} />
        </View>
      ) : null}
    </View>
  );
}

/** Puffy feed card: rounded thumbnail on a white "cloud" card, YouTube-style meta row underneath. */
export function VideoCard({ video, onPress, index = 0 }: { video: Video; onPress?: () => void; index?: number }) {
  const p = usePalette();
  const { channelsById } = useStore();
  const ch = channelsById.get(video.channelId);
  const open = onPress ?? (() => openVideo(video));
  // the channel page only exists for approved channels (not for a single video or a playlist's video)
  const onAvatar = ch ? () => openChannel(video.channelId) : open;

  return (
    <Pressable onPress={open} style={({ pressed }) => [styles.card, softShadow, pressed && { transform: [{ scale: 0.98 }] }]}>
      <Thumbnail video={video} />
      <View style={styles.meta}>
        <Pressable hitSlop={6} onPress={onAvatar}>
          <View style={[styles.ring, { borderColor: CANDY[index % CANDY.length] }]}>
            <Avatar uri={ch?.avatar || video.channelAvatar} name={video.channelTitle} size={36} />
          </View>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={[styles.title, { color: p.text }]}>
            {video.title}
          </Text>
          <Text numberOfLines={1} style={[styles.sub, { color: p.textSecondary }]}>
            {[video.channelTitle, formatViews(video.views), video.noDate ? '' : timeAgo(video.published)].filter(Boolean).join(' • ')}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

/** Small card for the fullscreen "swipe up" tray and the shelves on the You tab. */
export function MiniCard({ video, onPress, width = 200, onDark = true }: { video: Video; onPress: () => void; width?: number; onDark?: boolean }) {
  const p = usePalette();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width }, pressed && { transform: [{ scale: 0.96 }] }]}>
      <Thumbnail video={video} radius={14} />
      <Text numberOfLines={2} style={[styles.miniTitle, !onDark && { color: p.text }]}>
        {video.title}
      </Text>
      <Text numberOfLines={1} style={[styles.miniSub, !onDark && { color: p.textSecondary }]}>
        {video.channelTitle}
      </Text>
    </Pressable>
  );
}

/** Thumbnail-beside-text row, used for the side column on wide screens. */
export function CompactRow({ video, onPress }: { video: Video; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.compact, pressed && { opacity: 0.8 }]}>
      <View style={{ width: 168 }}>
        <Thumbnail video={video} radius={12} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={[styles.cTitle, { color: p.text }]}>
          {video.title}
        </Text>
        <Text numberOfLines={1} style={[styles.cSub, { color: p.textSecondary }]}>
          {video.channelTitle}
        </Text>
        <Text numberOfLines={1} style={[styles.cSub, { color: p.textSecondary }]}>
          {[formatViews(video.views), video.noDate ? '' : timeAgo(video.published)].filter(Boolean).join(' • ')}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 26, padding: 8, marginHorizontal: 14, marginBottom: 18 },
  meta: { flexDirection: 'row', gap: 10, paddingHorizontal: 4, paddingTop: 8, paddingBottom: 2, alignItems: 'flex-start' },
  ring: { borderWidth: 2.5, borderRadius: 22, padding: 1.5 },
  title: { fontSize: 15.5, fontWeight: '700', lineHeight: 22 },
  sub: { fontSize: 12.5, marginTop: 1 },
  duration: { position: 'absolute', bottom: 10, right: 8, backgroundColor: K.pinkDeep, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1 },
  // where the child stopped; runs left to right like the player's own bar
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 5, backgroundColor: 'rgba(255,255,255,0.75)', direction: 'ltr' },
  barFill: { height: 5, backgroundColor: K.pinkDeep, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  durationText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  watched: { position: 'absolute', top: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(45,190,140,0.95)', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1 },
  watchedText: { color: '#fff', fontSize: 11.5, fontWeight: '700' },
  miniTitle: { color: '#fff', fontSize: 13, fontWeight: '600', marginTop: 6, lineHeight: 18 },
  miniSub: { color: '#ddd', fontSize: 11.5, marginTop: 1 },
  compact: { flexDirection: 'row', gap: 10, marginBottom: 12, backgroundColor: '#fff', borderRadius: 16, padding: 6 },
  cTitle: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  cSub: { fontSize: 12, marginTop: 1 },
});
