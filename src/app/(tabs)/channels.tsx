import { Image } from 'expo-image';
import { router, useScrollToTop } from 'expo-router';
import type React from 'react';
import { useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChannelBubble } from '@/components/ChannelBubble';
import { useChromeScroll } from '@/components/Chrome';
import { NoChannels } from '@/components/Empty';
import { Text } from '@/components/Text';
import { BAR, TopBar } from '@/components/TopBar';
import { useStore } from '@/lib/store';
import { K, softShadow } from '@/lib/theme';
import { TAB_BAR_HEIGHT, useLayout } from '@/lib/useColumns';

const WEEK = 7 * 86400000;

/** The child's shelf of channels: big pictures, one tap opens the channel. */
export default function Channels() {
  const { channels, playlists, feed, shorts, openedAt } = useStore();
  const { width } = useLayout();
  const insets = useSafeAreaInsets();
  const chrome = useChromeScroll();
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(list as never);

  const fresh = useMemo(() => {
    const n = new Map<string, number>();
    for (const v of [...feed, ...shorts]) if (openedAt - Date.parse(v.published) < WEEK) n.set(v.channelId, (n.get(v.channelId) ?? 0) + 1);
    return n;
  }, [feed, shorts, openedAt]);

  const perRow = Math.max(3, Math.floor(width / 150));
  const size = Math.min(112, Math.floor((width - 24) / perRow) - 22);

  return (
    <View style={{ flex: 1, backgroundColor: K.sky }}>
      <ScrollView ref={list} contentContainerStyle={{ paddingTop: insets.top + BAR + 18, paddingBottom: insets.bottom + TAB_BAR_HEIGHT + 24 }} {...chrome}>
        {!channels.length && !playlists.length && <NoChannels />}
        <View style={styles.grid}>
          {channels.map((c, i) => (
            <View key={c.id} style={[styles.cell, { width: `${100 / perRow}%` }]}>
              <ChannelBubble channel={c} index={i} size={size} fresh={fresh.get(c.id)} />
            </View>
          ))}
        </View>
        {playlists.length > 0 && <Text style={styles.heading}>قوائم تشغيل 📚</Text>}
        <View style={styles.grid}>
          {playlists.map((pl) => (
            <Pressable
              key={pl.id}
              onPress={() => router.push({ pathname: '/playlist/[id]', params: { id: pl.id } })}
              style={({ pressed }) => [styles.list, softShadow, { width: width < 640 ? '100%' : 300 }, pressed && { transform: [{ scale: 0.97 }] }]}>
              <Image source={{ uri: pl.thumbnail }} style={styles.listImg} contentFit="cover" />
              <Text numberOfLines={2} style={{ flex: 1, color: K.ink, fontWeight: '700', fontSize: 14.5, lineHeight: 21 }}>
                {pl.title}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <TopBar title="قنواتي 📺" />
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, rowGap: 20 },
  cell: { alignItems: 'center' },
  heading: { fontSize: 20, fontWeight: '800', color: K.ink, paddingHorizontal: 18, marginTop: 28, marginBottom: 12 },
  list: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 20, padding: 8, marginEnd: 12 },
  listImg: { width: 120, aspectRatio: 16 / 9, borderRadius: 14 },
});
