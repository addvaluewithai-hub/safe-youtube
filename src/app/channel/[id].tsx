import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Message } from '@/components/Empty';
import { VideoGrid } from '@/components/VideoGrid';
import { useStore } from '@/lib/store';
import { usePalette } from '@/lib/theme';

export default function ChannelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { channelsById, feed } = useStore();
  const ch = channelsById.get(id);
  const videos = feed.filter((v) => v.channelId === id);

  const header = ch ? (
    <View style={styles.head}>
      <Avatar uri={ch.avatar} name={ch.title} size={80} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.name, { color: p.text }]}>{ch.title}</Text>
        <Text style={{ color: p.textSecondary, marginTop: 2 }}>
          {[ch.handle, `${videos.length} فيديو`].filter(Boolean).join(' • ')}
        </Text>
        <View style={[styles.badge, { backgroundColor: p.chip }]}>
          <MaterialCommunityIcons name="shield-check" size={15} color={p.accent} />
          <Text style={{ color: p.text, fontSize: 12.5 }}>ولي الأمر وافق على القناة دي</Text>
        </View>
      </View>
    </View>
  ) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top }}>
      <View style={styles.bar}>
        <Pressable hitSlop={10} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
          <MaterialCommunityIcons name="arrow-right" size={26} color={p.text} />
        </Pressable>
        <Text style={[styles.barTitle, { color: p.text }]} numberOfLines={1}>
          {ch?.title ?? ''}
        </Text>
      </View>
      {ch ? (
        <VideoGrid videos={videos} header={header} />
      ) : (
        <Message icon="shield-lock-outline" text="القناة دي مش في قائمة القنوات المسموح بيها." />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 12, height: 48 },
  barTitle: { fontSize: 18, fontWeight: '600', flex: 1 },
  head: { flexDirection: 'row', gap: 16, alignItems: 'center', padding: 16 },
  name: { fontSize: 22, fontWeight: '800' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, marginTop: 8 },
});
