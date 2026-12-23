import { View } from 'react-native';

import { EndNote, Loading, Message, NoChannels } from '@/components/Empty';
import { BAR, TopBar } from '@/components/TopBar';
import { VideoGrid } from '@/components/VideoGrid';
import { useStore } from '@/lib/store';
import { K } from '@/lib/theme';
import { useMore } from '@/lib/useMore';

/** Shorts of the approved channels, apart from the normal videos. */
export default function Shorts() {
  const { ready, channels, shorts, loading } = useStore();
  const { videos, loadMore, busy, done } = useMore('shorts', shorts);
  const empty =
    !ready || (loading && !shorts.length) ? <Loading /> : !channels.length ? <NoChannels /> : <Message icon="lightning-bolt-outline" text="القنوات دي مفيهاش شورتس" />;
  return (
    <View style={{ flex: 1, backgroundColor: K.sky }}>
      <VideoGrid tall tabs barHeight={BAR} videos={videos} empty={empty} onEnd={loadMore} footer={<EndNote busy={busy} done={done} />} />
      <TopBar title="شورتس ⚡" />
    </View>
  );
}
