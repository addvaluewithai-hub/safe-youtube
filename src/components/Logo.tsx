import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { K } from '@/lib/theme';

export const APP_NAME = 'TV Kids';

/** A happy little TV with antennas, rosy cheeks and a smile. Pure Views, so it scales crisply. */
export function TvMascot({ size = 40 }: { size?: number }) {
  const w = size * 1.18;
  const h = size;
  const u = size / 40; // design unit
  return (
    <View style={{ width: w, height: h + 9 * u, alignItems: 'center', justifyContent: 'flex-end' }}>
      {/* antennas */}
      <View style={[styles.antenna, { height: 13 * u, width: 2.4 * u, left: w / 2 - 7 * u, bottom: h - 3 * u, transform: [{ rotate: '-28deg' }] }]}>
        <View style={[styles.ball, { width: 6 * u, height: 6 * u, borderRadius: 3 * u, backgroundColor: K.yellow, top: -4 * u, left: -1.8 * u }]} />
      </View>
      <View style={[styles.antenna, { height: 13 * u, width: 2.4 * u, left: w / 2 + 5 * u, bottom: h - 3 * u, transform: [{ rotate: '28deg' }] }]}>
        <View style={[styles.ball, { width: 6 * u, height: 6 * u, borderRadius: 3 * u, backgroundColor: K.blueDeep, top: -4 * u, left: -1.8 * u }]} />
      </View>
      {/* body */}
      <View style={{ width: w, height: h, borderRadius: 11 * u, backgroundColor: K.pinkDeep, padding: 4 * u }}>
        {/* screen */}
        <View style={{ flex: 1, borderRadius: 8 * u, backgroundColor: K.blue, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', gap: 9 * u, marginTop: -2 * u, direction: 'ltr' }}>
            <View style={{ width: 4.5 * u, height: 5.5 * u, borderRadius: 3 * u, backgroundColor: K.ink }} />
            <View style={{ width: 4.5 * u, height: 5.5 * u, borderRadius: 3 * u, backgroundColor: K.ink }} />
          </View>
          {/* smile */}
          <View
            style={{
              width: 10 * u,
              height: 5 * u,
              borderBottomLeftRadius: 5 * u,
              borderBottomRightRadius: 5 * u,
              borderWidth: 2 * u,
              borderTopWidth: 0,
              borderColor: K.ink,
              marginTop: 1.5 * u,
            }}
          />
          {/* cheeks */}
          <View style={[styles.cheek, { width: 5 * u, height: 3.4 * u, borderRadius: 2 * u, left: 6 * u, top: 14 * u }]} />
          <View style={[styles.cheek, { width: 5 * u, height: 3.4 * u, borderRadius: 2 * u, right: 6 * u, top: 14 * u }]} />
        </View>
      </View>
      {/* feet */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: w * 0.55, marginTop: -1 }}>
        <View style={{ width: 5 * u, height: 3 * u, borderBottomLeftRadius: 2 * u, borderBottomRightRadius: 2 * u, backgroundColor: K.ink }} />
        <View style={{ width: 5 * u, height: 3 * u, borderBottomLeftRadius: 2 * u, borderBottomRightRadius: 2 * u, backgroundColor: K.ink }} />
      </View>
    </View>
  );
}

const LETTERS: [string, string][] = [
  ['T', K.pinkDeep],
  ['V', K.pinkDeep],
  [' ', K.ink],
  ['K', K.blueDeep],
  ['i', '#F5B400'],
  ['d', '#2DBE8C'],
  ['s', '#9B7BFF'],
];

export function Logo({ size = 30, mascot = true }: { size?: number; mascot?: boolean }) {
  return (
    <View style={styles.row}>
      {mascot && <TvMascot size={size} />}
      <Text style={[styles.word, { fontSize: size * 0.82, lineHeight: size * 1.1 }]}>
        {LETTERS.map(([c, color], i) => (
          <Text key={i} style={{ color, fontWeight: '800' }}>
            {c}
          </Text>
        ))}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, direction: 'ltr' },
  word: { fontWeight: '800', letterSpacing: -0.3, textShadowColor: 'rgba(255,255,255,0.9)', textShadowRadius: 0, textShadowOffset: { width: 0, height: 2 } },
  antenna: { position: 'absolute', backgroundColor: K.ink, borderRadius: 2 },
  ball: { position: 'absolute' },
  cheek: { position: 'absolute', backgroundColor: K.pink, opacity: 0.9 },
});
