import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Surface } from '@/components/player/Surface';
import type { PlayerMsg } from '@/components/player/types';
import { RoundBtn } from '@/components/TopBar';
import { Text } from '@/components/Text';
import { QUALITIES, noteQuality, qualityLabel, useLastQuality } from '@/lib/quality';
import { useStore } from '@/lib/store';
import { K, softShadow } from '@/lib/theme';

const mb = (n: number) => `حوالي ${n.toLocaleString('ar-EG')} ميجا في الساعة`;

export function QualityCard({ onOpen }: { onOpen: () => void }) {
  const last = useLastQuality();
  const known = QUALITIES.find((q) => q.code === last);
  return (
    <View style={[styles.card, softShadow]}>
      <Text style={styles.title}>جودة الفيديو وتوفير النت 📶</Text>
      <Text style={styles.text}>كل ما الجودة تقل، النت اللي بيتصرف يقل. تقدر تنزل لحد 144p.</Text>
      {last && (
        <Text style={[styles.text, { color: K.ink, fontWeight: '700', marginTop: 6 }]}>
          آخر فيديو اشتغل على {qualityLabel(last)}
          {known ? ` (${mb(known.mb)})` : ''}
        </Text>
      )}
      <Pressable onPress={onOpen} style={({ pressed }) => [styles.btn, pressed && { transform: [{ scale: 0.97 }] }]}>
        <MaterialCommunityIcons name="tune-variant" size={21} color="#fff" />
        <Text style={styles.btnText}>اختار الجودة</Text>
      </Pressable>
    </View>
  );
}

const STEPS = ['المس الفيديو، وبعدها الترس ⚙️ اللي فوق', 'اختار «الجودة»', 'انزل بالقائمة واختار اللي يناسبك'];

/**
 * YouTube's own player with its own menu. The app can't press that menu for the parent, but once they choose,
 * YouTube uses the same quality for every video on this device, ours included.
 */
export function QualityScreen({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { feed } = useStore();
  const [videoId] = useState(() => feed[0]?.id ?? 'fUvXqs9DhLM');
  const [now, setNow] = useState<string | null>(null);

  const onMessage = useCallback((m: PlayerMsg) => {
    if (m.type !== 'quality') return;
    setNow(m.quality);
    noteQuality(m.quality);
  }, []);

  const wide = width >= 900;
  return (
    <View style={{ flex: 1, backgroundColor: K.sky, paddingTop: insets.top }}>
      <View style={styles.head}>
        <RoundBtn icon="arrow-right" color={K.ink} onPress={onClose} label="رجوع" />
        <Text style={styles.headTitle}>جودة الفيديو</Text>
      </View>
      <ScrollView contentContainerStyle={[{ padding: 14, paddingBottom: insets.bottom + 24 }, wide && { flexDirection: 'row', gap: 18, alignItems: 'flex-start' }]}>
        {/* tall enough for YouTube's list of qualities to open inside it */}
        <View style={[styles.player, wide ? { flex: 1, height: Math.max(360, height - 100) } : { height: Math.min(400, height * 0.5) }]}>
          <Surface videoId={videoId} menu onMessage={onMessage} />
        </View>

        <View style={wide ? { width: 380 } : undefined}>
          <View style={[styles.card, softShadow, { marginTop: wide ? 0 : 14 }]}>
            {STEPS.map((s, i) => (
              <View key={s} style={styles.step}>
                <View style={styles.num}>
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>{(i + 1).toLocaleString('ar-EG')}</Text>
                </View>
                <Text style={{ flex: 1, color: K.ink, fontWeight: '600', fontSize: 15 }}>{s}</Text>
              </View>
            ))}
            <Text style={[styles.text, { marginTop: 6 }]}>بتختار مرة واحدة، وبتتطبّق على كل الفيديوهات على الجهاز ده.</Text>
          </View>

          <View style={[styles.card, softShadow]}>
            <Text style={styles.title}>{now ? `دلوقتي: ${qualityLabel(now)}` : 'النت اللي بيتصرف'}</Text>
            {QUALITIES.map((q) => {
              const on = q.code === now;
              return (
                <View key={q.code} style={[styles.row, on && { backgroundColor: '#DDF7EC' }]}>
                  <MaterialCommunityIcons name={on ? 'check-circle' : 'circle-outline'} size={19} color={on ? '#1E9E72' : K.blue} />
                  <Text style={{ width: 62, color: K.ink, fontWeight: '800', fontSize: 15 }}>{q.label}</Text>
                  <Text style={{ flex: 1, color: K.inkSoft, fontSize: 13.5 }}>{mb(q.mb)}</Text>
                </View>
              );
            })}
            <Text style={[styles.text, { marginTop: 8, fontSize: 12.5 }]}>أرقام تقريبية، وبتزيد في الفيديوهات اللي حركتها كتير. لو عايز ترجّعها زي الأول اختار «تلقائي».</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 18, marginBottom: 14 },
  title: { fontSize: 18, fontWeight: '800', color: K.ink, marginBottom: 4 },
  text: { fontSize: 14, color: K.inkSoft, lineHeight: 21 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: K.blueDeep, borderRadius: 24, height: 48, marginTop: 14 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 15.5 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 56 },
  headTitle: { fontSize: 20, fontWeight: '800', color: K.ink },
  player: { borderRadius: 20, overflow: 'hidden', backgroundColor: '#000' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 },
  num: { width: 26, height: 26, borderRadius: 13, backgroundColor: K.pinkDeep, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, height: 36, borderRadius: 12 },
});
