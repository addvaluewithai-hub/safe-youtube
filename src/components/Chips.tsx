import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { CANDY, softShadow } from '@/lib/theme';

export type Chip = { key: string; label: string; emoji?: string };

/** Candy-coloured filter pills (YouTube's chip row, kid edition). */
export function Chips({ chips, value, onChange }: { chips: Chip[]; value: string; onChange: (k: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={styles.row}>
      {chips.map((c, i) => {
        const active = c.key === value;
        const color = CANDY[i % CANDY.length];
        return (
          <Pressable
            key={c.key}
            onPress={() => onChange(c.key)}
            style={({ pressed }) => [
              styles.chip,
              softShadow,
              { backgroundColor: active ? color : '#fff', borderColor: color },
              pressed && { transform: [{ scale: 0.94 }] },
            ]}>
            <Text style={[styles.label, { color: active ? '#fff' : color }]} numberOfLines={1}>
              {c.emoji ? `${c.emoji} ` : ''}
              {c.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 14, gap: 8 },
  chip: { paddingHorizontal: 16, height: 38, borderRadius: 19, justifyContent: 'center', borderWidth: 2 },
  label: { fontSize: 14.5, fontWeight: '700' },
});
