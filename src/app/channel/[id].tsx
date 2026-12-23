import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { EndNote, Loading, Message } from '@/components/Empty';
import { Text } from '@/components/Text';
import { BAR, BackBar } from '@/components/TopBar';
import { VideoGrid } from '@/components/VideoGrid';
import { useStore } from '@/lib/store';
import { K, softShadow } from '@/lib/theme';
import type { ChannelList } from '@/lib/types';
import { useLayout } from '@/lib/useColumns';

type Tab = 'new' | 'all' | 'popular' | 'shorts';
const TABS: { key: Tab; label: string; color: string; list: ChannelList }[] = [
  { key: 'new', label: '✨ الجديد', color: K.pinkDeep, list: 'latest' },
  { key: 'all', label: '🎬 الكل', color: K.blueDeep, list: 'latest' },
  { key: 'popular', label: '⭐ الأشهر', color: '#9B7BFF', list: 'popular' },
  { key: 'shorts', label: '⚡ شورتس', color: '#F5B400', list: 'shorts' },
];
const MONTH = 30 * 86400000;

export default function ChannelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ready, channelsById, feed, shorts, library, loadList, openedAt } = useStore();
  const { wide } = useLayout();
  const [tab, setTab] = useState<Tab>('new');
  const [failed, setFailed] = useState<ChannelList | null>(null);

  const channel = channelsById.get(id);
  const approved = !!channel;
  const { list } = TABS.find((t) => t.key === tab)!;
  const loaded = library[id]?.[list];

  const load = useCallback(() => {
    loadList(id, list).then(
      () => setFailed(null),
      () => setFailed(list),
    );
  }, [loadList, id, list]);
  useEffect(() => {
    if (approved) load();
  }, [approved, load]);

  const videos = useMemo(() => {
    if (!approved) return [];
    // until the full list arrives, show what the feed already has
    const have = loaded ?? (list === 'latest' ? feed : list === 'shorts' ? shorts : []).filter((v) => v.channelId === id);
    if (tab !== 'new') return have;
    const recent = have.filter((v) => openedAt - Date.parse(v.published) < MONTH);
    // a channel that rarely posts still has something to show here
    return recent.length >= 6 ? recent : have.slice(0, 12);
  }, [approved, loaded, list, feed, shorts, id, tab, openedAt]);

  const empty =
    !ready || (approved && !loaded && failed !== list) ? (
      <Loading />
    ) : !approved ? (
      <Message icon="shield-lock-outline" text="القناة دي مش في قائمة القنوات المسموح بيها." />
    ) : failed === list ? (
      <Message icon="wifi-off" text="مش قادرين نجيب الفيديوهات دلوقتي." action="جرّب تاني" onAction={load} />
    ) : (
      <Message icon="video-off-outline" text={tab === 'shorts' ? 'القناة دي مفيهاش شورتس' : 'مفيش فيديوهات هنا'} />
    );

  const tabs = (
    <View role="tablist" style={[styles.tabs, wide && { width: 480, height: BAR, paddingBottom: 0 }]}>
      {TABS.map((t) => {
        const on = t.key === tab;
        return (
          <Pressable
            key={t.key}
            role="tab"
            aria-selected={on}
            onPress={() => setTab(t.key)}
            style={({ pressed }) => [styles.tab, softShadow, on && { backgroundColor: t.color }, pressed && { transform: [{ scale: 0.95 }] }]}>
            <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '800', color: on ? '#fff' : K.ink }}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const barHeight = wide ? BAR : BAR + 46;
  return (
    <View style={{ flex: 1, backgroundColor: K.sky }}>
      <VideoGrid
        key={tab}
        tall={tab === 'shorts'}
        from={id}
        barHeight={barHeight}
        videos={videos}
        empty={empty}
        refreshable={false}
        footer={<EndNote busy={!loaded && failed !== list} done={!!loaded && tab !== 'new'} />}
      />
      <BackBar height={barHeight} below={wide ? null : tabs}>
        <Avatar uri={channel?.avatar} name={channel?.title} size={38} />
        <Text numberOfLines={1} style={styles.name}>
          {channel?.title ?? ''}
        </Text>
        {wide && tabs}
      </BackBar>
    </View>
  );
}

const styles = StyleSheet.create({
  name: { flex: 1, fontSize: 19, fontWeight: '800', color: K.ink },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, height: 46, paddingBottom: 8 },
  tab: { flex: 1, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
