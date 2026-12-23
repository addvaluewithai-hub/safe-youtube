import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';

import { K } from '@/lib/theme';
import { useAnimValue } from '@/lib/useAnimValue';

/** A fluffy cloud made of overlapping circles. */
export function Cloud({ width = 120, opacity = 1, color = '#fff' }: { width?: number; opacity?: number; color?: string }) {
  const h = width * 0.5;
  return (
    <View style={{ width, height: h, opacity }}>
      <View style={[styles.puff, { backgroundColor: color, width: width * 0.42, height: width * 0.42, left: width * 0.1, bottom: h * 0.18 }]} />
      <View style={[styles.puff, { backgroundColor: color, width: width * 0.52, height: width * 0.52, left: width * 0.3, bottom: h * 0.28 }]} />
      <View style={[styles.puff, { backgroundColor: color, width: width * 0.36, height: width * 0.36, right: width * 0.06, bottom: h * 0.15 }]} />
      <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: h * 0.42, borderRadius: h, backgroundColor: color }} />
    </View>
  );
}

// Lists wait for running animations before drawing more rows, so an endless one has to say it isn't an interaction.
function Drift({ children, from, to, duration, top, delay = 0 }: { children: ReactNode; from: number; to: number; duration: number; top: number; delay?: number }) {
  const x = useAnimValue(0);
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(x, { isInteraction: false, toValue: 1, duration, delay, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(x, { isInteraction: false, toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [x, duration, delay]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{ position: 'absolute', top, left: 0, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) }] }}>
      {children}
    </Animated.View>
  );
}

function Twinkle({ left, top, size, color, delay }: { left: number; top: number; size: number; color: string; delay: number }) {
  const o = useAnimValue(0.3);
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { isInteraction: false, toValue: 1, duration: 1200, delay, useNativeDriver: true }),
        Animated.timing(o, { isInteraction: false, toValue: 0.3, duration: 1200, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [o, delay]);
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left, top, opacity: o, transform: [{ scale: o }] }}>
      <MaterialCommunityIcons name="star-four-points" size={size} color={color} />
    </Animated.View>
  );
}

/** Dreamy sky backdrop with drifting clouds, a little rainbow and twinkling stars. Sits behind the header. */
export function Sky({ height }: { height: number }) {
  const { width } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height, overflow: 'hidden', direction: 'ltr' }]}>
      <LinearGradient colors={[K.skyTop, '#D9F1FF', K.sky]} style={StyleSheet.absoluteFill} />
      {/* rainbow peeking from the corner */}
      <View style={{ position: 'absolute', left: -78, top: height * 0.3 }}>
        {[K.pink, K.yellow, K.mint, K.blue, K.lavender].map((c, i) => (
          <View
            key={c}
            style={{
              position: 'absolute',
              width: 170 - i * 18,
              height: 170 - i * 18,
              borderRadius: 100,
              borderWidth: 9,
              borderColor: c,
              opacity: 0.55,
              left: i * 9,
              top: i * 9,
            }}
          />
        ))}
      </View>
      <Drift from={-40} to={30} duration={9000} top={height * 0.08}>
        <Cloud width={110} />
      </Drift>
      <Drift from={width * 0.45} to={width * 0.3} duration={11000} top={height * 0.34} delay={600}>
        <Cloud width={90} opacity={0.9} />
      </Drift>
      <Drift from={width * 0.7} to={width * 0.82} duration={8000} top={height * 0.05} delay={300}>
        <Cloud width={70} opacity={0.85} />
      </Drift>
      <Drift from={width * 0.12} to={width * 0.2} duration={10000} top={height * 0.62}>
        <Cloud width={140} opacity={0.75} />
      </Drift>
      <Twinkle left={width * 0.28} top={height * 0.12} size={14} color={K.yellow} delay={0} />
      <Twinkle left={width * 0.62} top={height * 0.26} size={11} color={K.pinkDeep} delay={500} />
      <Twinkle left={width * 0.86} top={height * 0.58} size={13} color="#fff" delay={900} />
      <Twinkle left={width * 0.06} top={height * 0.45} size={10} color={K.blueDeep} delay={1300} />
    </View>
  );
}

const styles = StyleSheet.create({
  puff: { position: 'absolute', borderRadius: 999 },
});
