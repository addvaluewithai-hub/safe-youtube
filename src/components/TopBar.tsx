import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { useStore } from '@/lib/store';
import { K, softShadow } from '@/lib/theme';

import { Logo } from './Logo';
import { Sky } from './Sky';

function RoundBtn({ icon, color, onPress, label }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; color: string; onPress: () => void; label: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [styles.btn, softShadow, pressed && { transform: [{ scale: 0.92 }] }]}>
      <MaterialCommunityIcons name={icon} size={22} color={color} />
    </Pressable>
  );
}

/** Sky header: logo, round buttons and (on Home) a big "Hi <name>" greeting floating on clouds. */
export function TopBar({ greeting = false, subtitle }: { greeting?: boolean; subtitle?: string }) {
  const insets = useSafeAreaInsets();
  const { childName } = useStore();
  const height = insets.top + (greeting ? 150 : 64);
  return (
    <View style={{ height, paddingTop: insets.top }}>
      <Sky height={height} />
      <View style={styles.bar}>
        <Logo size={30} />
        <View style={styles.icons}>
          <RoundBtn icon="magnify" color={K.blueDeep} onPress={() => router.push('/search')} label="بحث" />
          <RoundBtn icon="shield-lock-outline" color={K.pinkDeep} onPress={() => router.push('/parent')} label="ولي الأمر" />
        </View>
      </View>
      {greeting && (
        <View style={styles.greet}>
          <Text style={styles.hi}>
            أهلاً يا {childName.trim() || 'بطل'} 👋
          </Text>
          <Text style={styles.sub}>{subtitle ?? 'عايز تتفرج على إيه النهارده؟ ☁️'}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 60 },
  icons: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  btn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  greet: { paddingHorizontal: 20, paddingTop: 4 },
  hi: { fontSize: 30, fontWeight: '800', color: K.ink, lineHeight: 42 },
  sub: { fontSize: 15, color: K.inkSoft, marginTop: -2 },
});
