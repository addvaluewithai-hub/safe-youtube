import { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Chips } from '@/components/Chips';
import { Message, NoChannels } from '@/components/Empty';
import { TopBar } from '@/components/TopBar';
import { VideoGrid } from '@/components/VideoGrid';
import { useStore } from '@/lib/store';
import { usePalette } from '@/lib/theme';

export default function Home() {
  const p = usePalette();
  const { ready, channels, feed, loading, error } = useStore();
  const [chip, setChip] = useState('all');

  const chips = useMemo(
    () => [
      { key: 'all', label: 'الكل', emoji: '🌈' },
      { key: 'new', label: 'جديد', emoji: '✨' },
      ...channels.map((c) => ({ key: c.id, label: c.title })),
    ],
    [channels],
  );

  const videos = useMemo(() => {
    if (chip === 'all') return feed;
    if (chip === 'new') {
      const newest = Math.max(0, ...feed.map((v) => new Date(v.published).getTime()));
      return feed.filter((v) => newest - new Date(v.published).getTime() < 7 * 86400000);
    }
    return feed.filter((v) => v.channelId === chip);
  }, [chip, feed]);

  const empty = !ready || (loading && !feed.length) ? (
    <ActivityIndicator style={{ marginTop: 60 }} color={p.accent} size="large" />
  ) : !channels.length ? (
    <NoChannels />
  ) : error && !feed.length ? (
    <Message icon="wifi-off" text="مش قادرين نجيب الفيديوهات دلوقتي. اسحب لتحت عشان تحاول تاني." />
  ) : (
    <Message icon="video-off-outline" text="مفيش فيديوهات هنا" />
  );

  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <TopBar greeting />
      {channels.length > 0 && <Chips chips={chips} value={chip} onChange={setChip} />}
      <VideoGrid videos={videos} empty={empty} />
    </View>
  );
}
