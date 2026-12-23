import { useScrollToTop } from 'expo-router';
import { useRef, type ReactElement } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '@/lib/store';
import { K } from '@/lib/theme';
import type { Video } from '@/lib/types';
import { TAB_BAR_HEIGHT, useLayout } from '@/lib/useColumns';

import { useChromeScroll } from './Chrome';
import { ShortCard } from './ShortCard';
import { VideoCard } from './VideoCard';

type Props = {
  videos: Video[];
  /** height of the bar floating over the top of the list */
  barHeight?: number;
  /** Shorts are shown as tall cards, more of them per row */
  tall?: boolean;
  /** Shorts: keep swiping inside this channel */
  from?: string;
  header?: ReactElement;
  footer?: ReactElement;
  empty?: ReactElement;
  refreshable?: boolean;
  onEnd?: () => void;
  /** the screen has the bottom tab bar over it */
  tabs?: boolean;
};

export function VideoGrid({ videos, barHeight = 0, tall = false, from, header, footer, empty, refreshable = true, onEnd, tabs = false }: Props) {
  const { cols, tallCols, wide } = useLayout();
  const insets = useSafeAreaInsets();
  const { loading, refresh } = useStore();
  const chrome = useChromeScroll();
  const list = useRef<FlatList<Video>>(null);
  useScrollToTop(list as never); // tapping the tab you are on goes back to the top

  const n = tall ? tallCols : cols;
  const top = insets.top + barHeight;
  return (
    <FlatList
      ref={list}
      key={`${tall}-${n}`}
      data={videos}
      numColumns={n}
      keyExtractor={(v) => v.id}
      ListHeaderComponent={header}
      ListFooterComponent={videos.length ? footer : undefined}
      ListEmptyComponent={empty}
      onEndReached={onEnd}
      onEndReachedThreshold={1.2}
      initialNumToRender={tall ? 6 : 5}
      contentContainerStyle={{
        paddingTop: top + 12,
        paddingHorizontal: tall ? 8 : n > 1 ? 8 : 0,
        paddingBottom: insets.bottom + (tabs && !wide ? TAB_BAR_HEIGHT : 0) + 24,
      }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={
        refreshable ? <RefreshControl refreshing={loading} onRefresh={refresh} progressViewOffset={top} tintColor={K.pinkDeep} colors={[K.pinkDeep, K.blueDeep]} /> : undefined
      }
      renderItem={({ item, index }) =>
        tall ? (
          <View style={{ width: `${100 / n}%`, padding: 6 }}>
            <ShortCard video={item} from={from} index={index} />
          </View>
        ) : (
          <View style={{ width: `${100 / n}%` }}>
            <VideoCard video={item} index={index} />
          </View>
        )
      }
      {...chrome}
    />
  );
}
