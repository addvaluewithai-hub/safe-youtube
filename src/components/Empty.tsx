import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { K, softShadow, usePalette } from '@/lib/theme';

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

export function Message({ icon, text }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; text: string }) {
  const p = usePalette();
  return (
    <View style={styles.wrap}>
      <View style={[styles.bubble, softShadow]}>
        <MaterialCommunityIcons name={icon} size={44} color={K.blueDeep} />
      </View>
      <Text style={[styles.body, { color: p.textSecondary }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', padding: 28, gap: 10, marginTop: 24 },
  title: { fontSize: 22, fontWeight: '800' },
  body: { fontSize: 15.5, textAlign: 'center', lineHeight: 24, maxWidth: 360 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: K.pinkDeep, paddingHorizontal: 24, paddingVertical: 10, borderRadius: 24, marginTop: 8 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  bubble: { width: 88, height: 88, borderRadius: 44, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
