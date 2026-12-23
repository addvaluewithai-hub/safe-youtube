import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, type ReactNode } from 'react';
import { Animated, Platform, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { K } from '@/lib/theme';

import { Sky } from './Sky';

/**
 * The top bar and the bottom tab bar slide away while scrolling down and come back on the first scroll up,
 * so on a small screen nearly all of the height belongs to the videos. Both follow this one value (0 shown, 1 hidden).
 */
const hidden = new Animated.Value(0);
let target = 0;
function setHidden(to: 0 | 1) {
  if (to === target) return;
  target = to;
  Animated.timing(hidden, { isInteraction: false, toValue: to, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start();
}

/** translateY that moves something `by` pixels when the bars hide */
export const whenHidden = (by: number) => hidden.interpolate({ inputRange: [0, 1], outputRange: [0, by] });

/** Give `onScroll` to the list of a screen whose bars should slide away. */
export function useChromeScroll() {
  const last = useRef(0);
  const travelled = useRef(0);

  useFocusEffect(
    useCallback(() => {
      setHidden(0);
      return () => setHidden(0);
    }, []),
  );

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const y = contentOffset.y;
    const dy = y - last.current;
    last.current = y;
    // ignore the rubber band at both ends
    if (y <= 8) return setHidden(0);
    if (y + layoutMeasurement.height > contentSize.height - 4) return;
    travelled.current = Math.sign(dy) === Math.sign(travelled.current) ? travelled.current + dy : dy;
    if (travelled.current > 24) setHidden(1);
    else if (travelled.current < -24) setHidden(0);
  }, []);

  return { onScroll, scrollEventThrottle: 16 };
}

/** A bar over the top of the screen, on a strip of sky. The list below needs `paddingTop: insets.top + height`. */
export function TopChrome({ height, children }: { height: number; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const full = insets.top + height;
  return (
    <>
      <Animated.View style={[styles.top, { height: full, paddingTop: insets.top, transform: [{ translateY: whenHidden(-full) }] }]}>
        <Sky height={full} />
        {children}
      </Animated.View>
      {/* keeps the clock and battery readable once the bar is gone */}
      <View pointerEvents="none" style={[styles.status, { height: insets.top }]} />
    </>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, overflow: 'hidden', borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  status: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 11, backgroundColor: K.skyTop },
});
