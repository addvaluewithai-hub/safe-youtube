import type { ReactElement } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';

import { useStore } from '@/lib/store';
import { K } from '@/lib/theme';
import type { Video } from '@/lib/types';
import { useColumns } from '@/lib/useColumns';

import { VideoCard } from './VideoCard';

export function VideoGrid({ videos, header, empty, refreshable = true }: { videos: Video[]; header?: ReactElement; empty?: ReactElement; refreshable?: boolean }) {
  const { cols } = useColumns();
  const { loading, refresh, history } = useStore();
  const watched = new Set(history);
  return (
    <FlatList
      key={cols}
      data={videos}
      numColumns={cols}
      keyExtractor={(v) => v.id}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      contentContainerStyle={{ paddingHorizontal: cols > 1 ? 8 : 0, paddingBottom: 32 }}
      refreshControl={refreshable ? <RefreshControl refreshing={loading} onRefresh={refresh} tintColor={K.pinkDeep} colors={[K.pinkDeep, K.blueDeep]} /> : undefined}
      renderItem={({ item, index }) => (
        <View style={{ flex: 1 / cols }}>
          <VideoCard video={item} index={index} watched={watched.has(item.id)} />
        </View>
      )}
    />
  );
}
