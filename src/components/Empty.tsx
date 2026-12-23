import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { K, softShadow, usePalette } from '@/lib/theme';
import { useAnimValue } from '@/lib/useAnimValue';

import { TvMascot } from './Logo';
import { Cloud } from './Sky';

function MascotOnCloud() {
  return (
    <View style={{ alignItems: 'center', height: 130, justifyContent: 'flex-end' }}>
      <View style={{ position: 'absolute', bottom: 0 }}>
        <Cloud width={190} />
      </View>
      <View style={{ marginBottom: 42 }}>
        <TvMascot size={64} />
      </View>
    </View>
  );
}

export function NoChannels() {
  const p = usePalette();
  return (
    <View style={styles.wrap}>
      <MascotOnCloud />
      <Text style={[styles.title, { color: p.text }]}>لسه مفيش قنوات ☁️</Text>
      <Text style={[styles.body, { color: p.textSecondary }]}>
        خلّي بابا أو ماما يضيفوا القنوات اللي بتحبها، وبعدها هتلاقي الفيديوهات مستنياك هنا!
      </Text>
      <Pressable style={({ pressed }) => [styles.btn, softShadow, pressed && { transform: [{ scale: 0.95 }] }]} onPress={() => router.push('/parent')}>
        <MaterialCommunityIcons name="plus-circle" size={20} color="#fff" />
        <Text style={styles.btnText}>إضافة قنوات</Text>
      </Pressable>
    </View>
  );
}

/** The little TV bouncing on its cloud while videos load. */
export function Loading({ text = 'ثانية واحدة، بنجيب الفيديوهات...' }: { text?: string }) {
  const y = useAnimValue(0);
  useEffect(() => {
    const step = (toValue: number) => Animated.timing(y, { isInteraction: false, toValue, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' });
    const loop = Animated.loop(Animated.sequence([step(-10), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [y]);
  return (
    <View style={styles.wrap}>
      <Animated.View style={{ transform: [{ translateY: y }] }}>
        <MascotOnCloud />
      </Animated.View>
      <Text style={[styles.body, { color: K.inkSoft }]}>{text}</Text>
    </View>
  );
}

/** Last line of a long list: more is coming, or that was everything. */
export function EndNote({ busy, done }: { busy: boolean; done: boolean }) {
  if (!busy && !done) return null;
  return <Text style={styles.end}>{busy ? 'لسه فيه كمان... 🎈' : 'خلاص، دي كل الفيديوهات 🎉'}</Text>;
}

export function Message({ icon, text, action, onAction }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; text: string; action?: string; onAction?: () => void }) {
  const p = usePalette();
  return (
    <View style={styles.wrap}>
      <View style={[styles.bubble, softShadow]}>
        <MaterialCommunityIcons name={icon} size={44} color={K.blueDeep} />
      </View>
      <Text style={[styles.body, { color: p.textSecondary }]}>{text}</Text>
      {action && (
        <Pressable style={({ pressed }) => [styles.btn, softShadow, pressed && { transform: [{ scale: 0.95 }] }]} onPress={onAction}>
          <Text style={styles.btnText}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  end: { textAlign: 'center', color: K.inkSoft, fontWeight: '700', fontSize: 15, paddingVertical: 18 },
  wrap: { alignItems: 'center', padding: 28, gap: 10, marginTop: 24 },
  title: { fontSize: 22, fontWeight: '800' },
  body: { fontSize: 15.5, textAlign: 'center', lineHeight: 24, maxWidth: 360 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: K.pinkDeep, paddingHorizontal: 24, paddingVertical: 10, borderRadius: 24, marginTop: 8 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  bubble: { width: 88, height: 88, borderRadius: 44, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
