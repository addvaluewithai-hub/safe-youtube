import { useEffect, useState } from 'react';
import { Animated, FlatList, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';

import type { Video } from '@/lib/types';
import { useAnimValue } from '@/lib/useAnimValue';

import { MiniCard } from '../VideoCard';

/**
 * Fullscreen "swipe up" tray: a row of suggestions slides up over the playing video, like YouTube's
 * fullscreen related-videos shelf. Swipe it down (or tap the dim area) to close.
 */
export function SuggestionsTray({
  open,
  videos,
  onPick,
  onClose,
}: {
  open: boolean;
  videos: Video[];
  onPick: (v: Video) => void;
  onClose: () => void;
}) {
  const y = useAnimValue(1);
  useEffect(() => {
    Animated.spring(y, { isInteraction: false, toValue: open ? 0 : 1, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
  }, [open, y]);

  // onClose is a stable setState wrapper from the parent, safe to capture once
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dy > 10 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderRelease: (_e, g) => {
        if (g.dy > 30) onClose();
      },
    }),
  );

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={open ? 'auto' : 'none'}>
      {open && <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />}
      <Animated.View
        {...pan.panHandlers}
        style={[
          styles.tray,
          { transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, 320] }) }] },
        ]}>
        <View style={styles.handle} />
        <Text style={styles.heading}>فيديوهات مقترحة</Text>
        <FlatList
          horizontal
          data={videos}
          keyExtractor={(v) => v.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 12, paddingHorizontal: 24 }}
          renderItem={({ item }) => <MiniCard video={item} onPress={() => onPick(item)} />}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  tray: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 8,
    paddingBottom: 20,
    backgroundColor: 'rgba(59,52,112,0.94)',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.5)', marginBottom: 6 },
  heading: { color: '#fff', fontWeight: '700', fontSize: 15, paddingHorizontal: 24, marginBottom: 10 },
});
