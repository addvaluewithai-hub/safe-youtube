import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { goBack } from '@/lib/open';
import { useStore } from '@/lib/store';
import { K, softShadow } from '@/lib/theme';

import { TopChrome } from './Chrome';
import { Logo, TvMascot } from './Logo';
import { Sky } from './Sky';

export const BAR = 56;

export function RoundBtn({ icon, color, onPress, label }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; color: string; onPress: () => void; label: string }) {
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

/** The slim bar of the main tabs: logo (or the tab's title), search, and the parents' door. */
export function TopBar({ title }: { title?: string }) {
  return (
    <TopChrome height={BAR}>
      <View style={styles.bar}>
        {title ? <Text style={styles.title}>{title}</Text> : <Logo size={28} />}
        <View style={styles.icons}>
          <RoundBtn icon="magnify" color={K.blueDeep} onPress={() => router.push('/search')} label="بحث" />
          <RoundBtn icon="shield-lock-outline" color={K.pinkDeep} onPress={() => router.push('/parent')} label="ولي الأمر" />
        </View>
      </View>
    </TopChrome>
  );
}

/** The slim bar of inner pages: back, then whatever the page needs. */
export function BackBar({ height = BAR, children, below }: { height?: number; children: ReactNode; below?: ReactNode }) {
  return (
    <TopChrome height={height}>
      <View style={styles.bar}>
        <RoundBtn icon="arrow-right" color={K.ink} onPress={goBack} label="رجوع" />
        {children}
      </View>
      {below}
    </TopChrome>
  );
}

/** "أهلاً يا ليلى" on a little piece of sky. It scrolls away with the videos. */
export function Greeting({ small }: { small: boolean }) {
  const { childName } = useStore();
  return (
    <View style={[styles.greet, softShadow, small && { height: 60 }]}>
      <Sky height={small ? 60 : 84} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[styles.hi, small && { fontSize: 20, lineHeight: 30 }]}>
          أهلاً يا {childName.trim() || 'بطل'} 👋
        </Text>
        {!small && <Text style={styles.sub}>عايز تتفرج على إيه النهارده؟ ☁️</Text>}
      </View>
      {!small && <TvMascot size={42} />}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 14, height: BAR },
  icons: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  btn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: K.ink },
  greet: { height: 84, borderRadius: 24, overflow: 'hidden', marginHorizontal: 14, marginBottom: 12, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', borderWidth: 3, borderColor: '#fff' },
  hi: { fontSize: 24, fontWeight: '800', color: K.ink, lineHeight: 34 },
  sub: { fontSize: 14, color: K.ink, opacity: 0.75, marginTop: -2 },
});
