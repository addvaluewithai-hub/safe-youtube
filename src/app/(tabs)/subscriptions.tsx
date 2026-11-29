import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';

import { Avatar } from '@/components/Avatar';
import { NoChannels } from '@/components/Empty';
import { TopBar } from '@/components/TopBar';
import { VideoGrid } from '@/components/VideoGrid';
import { useStore } from '@/lib/store';
import { usePalette } from '@/lib/theme';

export default function Subscriptions() {
  const p = usePalette();
  const { channels, playlists, videos: singles, feed } = useStore();
  const [sel, setSel] = useState<string | null>(null);
  const videos = useMemo(() => (sel ? feed.filter((v) => v.channelId === sel) : feed), [sel, feed]);

  const header = (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {channels.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => setSel((s) => (s === c.id ? null : c.id))}
            onLongPress={() => router.push({ pathname: '/channel/[id]', params: { id: c.id } })}
            style={[styles.item, sel && sel !== c.id && { opacity: 0.4 }]}>
            <Avatar uri={c.avatar} name={c.title} size={56} />
            <Text numberOfLines={1} style={[styles.name, { color: p.text }]}>
              {c.title}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {sel && (
        <Pressable
          onPress={() => router.push({ pathname: '/channel/[id]', params: { id: sel } })}
          style={styles.open}>
          <Text style={{ color: p.accent, fontWeight: '600' }}>افتح القناة</Text>
        </Pressable>
      )}
      <View style={[styles.sep, { backgroundColor: p.border }]} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <TopBar />
      {channels.length || playlists.length || singles.length ? <VideoGrid videos={videos} header={header} /> : <NoChannels />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 8, paddingVertical: 10, gap: 4 },
  item: { width: 76, alignItems: 'center', gap: 6 },
  name: { fontSize: 11.5, maxWidth: 72 },
  open: { alignSelf: 'flex-end', paddingHorizontal: 16, paddingBottom: 8 },
  sep: { height: StyleSheet.hairlineWidth, marginBottom: 12 },
});
