import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Loading, Message } from '@/components/Empty';
import { Text } from '@/components/Text';
import { BAR, BackBar } from '@/components/TopBar';
import { VideoGrid } from '@/components/VideoGrid';
import { useStore } from '@/lib/store';
import { K } from '@/lib/theme';

export default function PlaylistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { playlists, feed, loading, ready } = useStore();
  const pl = playlists.find((x) => x.id === id);
  const empty = !ready || (pl && loading) ? <Loading /> : <Message icon="shield-lock-outline" text={pl ? 'القائمة دي فاضية' : 'القائمة دي مش من اللي ولي الأمر سمح بيه.'} />;
  return (
    <View style={{ flex: 1, backgroundColor: K.sky }}>
      <VideoGrid barHeight={BAR} videos={pl ? feed.filter((v) => v.playlistId === id) : []} empty={empty} />
      <BackBar>
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 18, fontWeight: '800', color: K.ink }}>
          {pl?.title ?? ''}
        </Text>
      </BackBar>
    </View>
  );
}
