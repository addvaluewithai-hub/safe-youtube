import { View } from 'react-native';

import { ChannelRow } from '@/components/ChannelBubble';
import { EndNote, Loading, Message, NoChannels } from '@/components/Empty';
import { BAR, Greeting, TopBar } from '@/components/TopBar';
import { VideoGrid } from '@/components/VideoGrid';
import { useStore } from '@/lib/store';
import { K } from '@/lib/theme';
import { useLayout } from '@/lib/useColumns';
import { useMore } from '@/lib/useMore';

/** A mix of everything the parents approved. Going through one channel is what the Channels tab is for. */
export default function Home() {
  const { ready, channels, playlists, videos: singles, feed, loading, error, refresh } = useStore();
  const { wide, height } = useLayout();
  const { videos, loadMore, busy, done } = useMore('latest', feed);
  const nothing = !channels.length && !playlists.length && !singles.length;

  const empty =
    !ready || (loading && !feed.length) ? (
      <Loading />
    ) : nothing ? (
      <NoChannels />
    ) : error && !feed.length ? (
      <Message icon="wifi-off" text="مش قادرين نجيب الفيديوهات دلوقتي." action="جرّب تاني" onAction={refresh} />
    ) : (
      <Message icon="video-off-outline" text="مفيش فيديوهات هنا" />
    );

  const small = height < 700;
  const header = (
    <View style={wide && channels.length ? { flexDirection: 'row', alignItems: 'center' } : undefined}>
      <View style={wide && channels.length ? { width: 340 } : undefined}>
        <Greeting small={small} />
      </View>
      {channels.length > 0 && (
        <View style={wide ? { flex: 1 } : undefined}>
          <ChannelRow channels={channels} />
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: K.sky }}>
      <VideoGrid tabs barHeight={BAR} videos={videos} header={header} empty={empty} onEnd={loadMore} footer={<EndNote busy={busy} done={done} />} />
      <TopBar />
    </View>
  );
}
