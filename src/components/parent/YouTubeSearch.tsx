import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Animated, FlatList, Modal, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Chips } from '@/components/Chips';
import { useChromeScroll, whenHidden } from '@/components/Chrome';
import { VideoPlayer } from '@/components/player/VideoPlayer';
import { Text } from '@/components/Text';
import { searchYouTube } from '@/lib/api';
import { clock, formatViews } from '@/lib/format';
import { useStore } from '@/lib/store';
import { FONT, K, softShadow, usePalette } from '@/lib/theme';
import type { Channel, Playlist, SearchItem, Video } from '@/lib/types';

type Kind = 'all' | 'video' | 'channel' | 'playlist';
const KINDS: { key: Kind; label: string; emoji: string }[] = [
  { key: 'all', label: 'الكل', emoji: '🔎' },
  { key: 'video', label: 'فيديوهات', emoji: '🎬' },
  { key: 'channel', label: 'قنوات', emoji: '📺' },
  { key: 'playlist', label: 'قوائم تشغيل', emoji: '📚' },
];

const channelOf = (v: Video): Channel => ({ id: v.channelId, title: v.channelTitle, handle: '', avatar: v.channelAvatar ?? '' });

/** YouTube's "verified" check: the channel is authentic (not an impersonator). It does NOT mean kid-safe. */
function Verified({ on }: { on?: boolean }) {
  if (!on) return null;
  return <MaterialCommunityIcons name="check-decagram" size={14} color={K.blueDeep} style={{ marginStart: 3 }} />;
}

/** Parent-only: search YouTube (Restricted Mode) or paste a link, then approve a video, a whole channel or a playlist. */
export function YouTubeSearch({ barHeight }: { barHeight: number }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [items, setItems] = useState<SearchItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<Video | null>(null);
  const { width } = useWindowDimensions();
  const chrome = useChromeScroll();
  const cols = width < 760 ? 1 : width < 1150 ? 2 : 3;

  const run = async (k: Kind = kind) => {
    const term = q.trim();
    if (!term) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await searchYouTube(term, k);
      setItems(res);
      if (!res.length) setErr('مفيش نتايج. جرّب كلمة تانية أو الصق لينك.');
    } catch {
      setErr('حصلت مشكلة في الاتصال، جرّب تاني');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        key={cols}
        numColumns={cols}
        columnWrapperStyle={cols > 1 ? { gap: 12 } : undefined}
        data={items ?? []}
        keyExtractor={(it, i) => it.kind + i}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: insets.top + barHeight + SEARCH_ROW, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        {...chrome}
        ListHeaderComponent={
          <View>
            <View style={{ marginHorizontal: -16 }}>
              <Chips
                chips={KINDS}
                value={kind}
                onChange={(k) => {
                  setKind(k as Kind);
                  if (q.trim()) run(k as Kind);
                }}
              />
            </View>
            {err ? (
            <Text style={{ color: K.pinkDeep, marginBottom: 10 }}>{err}</Text>
          ) : items === null ? (
            <View style={[styles.tip, { backgroundColor: K.blue + '40' }]}>
              <MaterialCommunityIcons name="shield-search" size={22} color={K.blueDeep} />
              <Text style={{ color: p.text, flex: 1, lineHeight: 21, fontSize: 13.5 }}>
                البحث هنا في يوتيوب نفسه بالوضع المقيّد. تقدر تضيف فيديو واحد بس، أو القناة كلها، أو قائمة تشغيل كاملة.
                اضغط على أي فيديو عشان تتفرج عليه الأول قبل ما تضيفه. العلامة الزرقا ✓ معناها إن يوتيوب اتأكد إن القناة دي حقيقية ومش منتحلة، بس ده مش معناه إنها مناسبة للأطفال. اتفرج على فيديو منها الأول.
              </Text>
            </View>
          ) : undefined}
          </View>
        }
        renderItem={({ item }) => (
          <View style={{ flex: 1, maxWidth: cols > 1 ? `${100 / cols}%` : undefined }}>
          {item.kind === 'video' ? (
            <VideoResult video={item.video} onPreview={() => setPreview(item.video)} />
          ) : item.kind === 'channel' ? (
            <ChannelResult channel={item.channel} />
          ) : (
            <PlaylistResult playlist={item.playlist} />
          )}
          </View>
        )}
      />
      {/* stays on screen: when the bar above slides away, the search box takes its place */}
      <Animated.View style={[styles.sticky, { top: insets.top + barHeight, transform: [{ translateY: whenHidden(-barHeight) }] }]}>
        <View style={styles.searchRow}>
          <View style={[styles.inputWrap, softShadow]}>
            <MaterialCommunityIcons name="magnify" size={22} color={K.blueDeep} />
            <TextInput
              value={q}
              onChangeText={setQ}
              onSubmitEditing={() => run()}
              placeholder="دوّر باسم فيديو أو قناة، أو الصق لينك"
              placeholderTextColor={p.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={[styles.input, { color: p.text }]}
            />
            {!!q && (
              <Pressable onPress={() => (setQ(''), setItems(null), setErr(null))} hitSlop={8}>
                <MaterialCommunityIcons name="close-circle" size={18} color={p.textSecondary} />
              </Pressable>
            )}
          </View>
          <Pressable onPress={() => run()} style={[styles.goBtn, softShadow]} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.goText}>بحث</Text>}
          </Pressable>
        </View>
      </Animated.View>

      <Preview video={preview} onClose={() => setPreview(null)} />
    </View>
  );
}

// ---------------- result rows ----------------

function AddBtn({ added, label, addedLabel = 'مضاف', onAdd, onRemove, color = K.pinkDeep }: { added: boolean; label: string; addedLabel?: string; onAdd: () => void; onRemove: () => void; color?: string }) {
  return (
    <Pressable
      onPress={added ? onRemove : onAdd}
      hitSlop={4}
      style={({ pressed }) => [styles.addBtn, { backgroundColor: added ? K.mint : color }, pressed && { transform: [{ scale: 0.95 }] }]}>
      <MaterialCommunityIcons name={added ? 'check' : 'plus'} size={16} color="#fff" />
      <Text style={styles.addText} numberOfLines={1}>
        {added ? addedLabel : label}
      </Text>
    </Pressable>
  );
}

/** "this video only" / "the whole channel" buttons */
function VideoActions({ video }: { video: Video }) {
  const { videos, channels, addVideo, removeVideo, addChannel, removeChannel } = useStore();
  return (
    <View style={styles.actions}>
      <AddBtn
        added={videos.some((v) => v.id === video.id)}
        label="الفيديو ده بس"
        addedLabel="الفيديو مضاف"
        onAdd={() => addVideo(video)}
        onRemove={() => removeVideo(video.id)}
      />
      {!!video.channelId && (
        <AddBtn
          added={channels.some((c) => c.id === video.channelId)}
          label="القناة كلها"
          addedLabel="القناة مضافة"
          color={K.blueDeep}
          onAdd={() => addChannel(channelOf(video))}
          onRemove={() => removeChannel(video.channelId)}
        />
      )}
    </View>
  );
}

function VideoResult({ video, onPreview }: { video: Video; onPreview: () => void }) {
  const p = usePalette();
  return (
    <View style={[styles.card, softShadow]}>
      <Pressable onPress={onPreview} style={styles.row}>
        <View style={styles.thumbWrap}>
          <Image source={{ uri: video.thumbnail }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <View style={styles.playBubble}>
            <MaterialCommunityIcons name="play" size={18} color="#fff" />
          </View>
          {video.duration ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{clock(video.duration)}</Text>
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={[styles.title, { color: p.text }]}>
            {video.title}
          </Text>
          <View style={styles.byline}>
            <Text numberOfLines={1} style={[styles.sub, { color: p.textSecondary, flexShrink: 1 }]}>
              {[video.channelTitle, formatViews(video.views)].filter(Boolean).join(' • ')}
            </Text>
            <Verified on={video.verified} />
          </View>
        </View>
      </Pressable>
      <VideoActions video={video} />
    </View>
  );
}

function ChannelResult({ channel }: { channel: Channel }) {
  const p = usePalette();
  const { channels, addChannel, removeChannel } = useStore();
  const added = channels.some((c) => c.id === channel.id);
  return (
    <View style={[styles.card, softShadow, styles.row, { alignItems: 'center' }]}>
      <Avatar uri={channel.avatar} name={channel.title} size={54} />
      <View style={{ flex: 1 }}>
        <View style={styles.byline}>
          <Text numberOfLines={1} style={[styles.title, { color: p.text, flexShrink: 1 }]}>
            {channel.title}
          </Text>
          <Verified on={channel.verified} />
        </View>
        <Text numberOfLines={1} style={[styles.sub, { color: p.textSecondary }]}>
          {[channel.handle, channel.subscribers].filter(Boolean).join(' • ') || 'قناة'}
        </Text>
      </View>
      <AddBtn added={added} label="أضف القناة" addedLabel="مضافة" color={K.blueDeep} onAdd={() => addChannel(channel)} onRemove={() => removeChannel(channel.id)} />
    </View>
  );
}

function PlaylistResult({ playlist }: { playlist: Playlist }) {
  const p = usePalette();
  const { playlists, addPlaylist, removePlaylist } = useStore();
  const added = playlists.some((x) => x.id === playlist.id);
  return (
    <View style={[styles.card, softShadow]}>
      <View style={styles.row}>
        <View style={styles.thumbWrap}>
          {/* stacked look, like a pile of videos */}
          <View style={[styles.stack, { backgroundColor: K.lavender }]} />
          <Image source={{ uri: playlist.thumbnail }} style={[StyleSheet.absoluteFill, { borderRadius: 10 }]} contentFit="cover" />
          <View style={[styles.badge, { backgroundColor: K.blueDeep }]}>
            <MaterialCommunityIcons name="playlist-play" size={12} color="#fff" />
            <Text style={styles.badgeText}>{playlist.count}</Text>
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={[styles.title, { color: p.text }]}>
            {playlist.title}
          </Text>
          <View style={styles.byline}>
            <Text numberOfLines={1} style={[styles.sub, { color: p.textSecondary, flexShrink: 1 }]}>
              قائمة تشغيل • {playlist.channelTitle}
            </Text>
            <Verified on={playlist.verified} />
          </View>
        </View>
      </View>
      <View style={styles.actions}>
        <AddBtn added={added} label="أضف القائمة كلها" addedLabel="القائمة مضافة" color="#9B7BFF" onAdd={() => addPlaylist(playlist)} onRemove={() => removePlaylist(playlist.id)} />
      </View>
    </View>
  );
}

// ---------------- preview before approving ----------------

function Preview({ video, onClose }: { video: Video | null; onClose: () => void }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!video} animationType="slide" onRequestClose={onClose} transparent>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.sheetHead}>
            <Text style={[styles.title, { color: p.text, flex: 1 }]} numberOfLines={1}>
              معاينة قبل الإضافة 👀
            </Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <MaterialCommunityIcons name="close" size={26} color={p.text} />
            </Pressable>
          </View>
          {video && (
            <>
              <View style={{ borderRadius: 14, overflow: 'hidden' }}>
                <VideoPlayer
                  key={video.id}
                  videoId={video.id}
                  fullscreen={false}
                  onToggleFullscreen={() => {}}
                  onSwipeUp={() => {}}
                  onSwipeDown={onClose}
                  onEnded={() => {}}
                />
              </View>
              <View style={{ paddingTop: 10 }}>
                <Text numberOfLines={2} style={[styles.title, { color: p.text }]}>
                  {video.title}
                </Text>
                <Text style={[styles.sub, { color: p.textSecondary }]}>{video.channelTitle}</Text>
                <VideoActions video={video} />
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const SEARCH_ROW = 62;

const styles = StyleSheet.create({
  sticky: { position: 'absolute', left: 0, right: 0, height: SEARCH_ROW, zIndex: 5, backgroundColor: K.sky },
  searchRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 8, width: '100%', maxWidth: 900 },
  inputWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 12, height: 46 },
  input: { flex: 1, fontSize: 15, fontFamily: FONT.medium, outlineStyle: 'none' } as object,
  goBtn: { backgroundColor: K.pinkDeep, borderRadius: 22, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', height: 46 },
  goText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  tip: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 16, marginBottom: 12 },
  card: { backgroundColor: '#fff', borderRadius: 20, padding: 10, marginBottom: 10 },
  row: { flexDirection: 'row', gap: 10 },
  thumbWrap: { width: 136, aspectRatio: 16 / 9, borderRadius: 10, overflow: 'visible', backgroundColor: K.blue },
  stack: { position: 'absolute', left: 6, right: 6, top: -5, height: 10, borderRadius: 6 },
  playBubble: { position: 'absolute', alignSelf: 'center', top: '50%', marginTop: -15, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,95,168,0.9)', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', bottom: 5, right: 5, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'rgba(59,52,112,0.85)', borderRadius: 8, paddingHorizontal: 5, paddingVertical: 1 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  byline: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 14.5, fontWeight: '700', lineHeight: 21 },
  sub: { fontSize: 12, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 16, paddingHorizontal: 12, height: 34 },
  addText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  backdrop: { flex: 1, backgroundColor: 'rgba(59,52,112,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: K.sky, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, width: '100%', maxWidth: 720, alignSelf: 'center' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
});
