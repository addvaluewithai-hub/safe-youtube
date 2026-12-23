import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo } from '@/components/Logo';
import { Sky } from '@/components/Sky';
import { MiniCard } from '@/components/VideoCard';
import { openVideo } from '@/lib/open';
import { useStore } from '@/lib/store';
import { TAB_BAR_HEIGHT } from '@/lib/useColumns';
import { usePalette } from '@/lib/theme';
import type { Video } from '@/lib/types';

export default function You() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { saved, videosById, channels, childName } = useStore();
  const pick = (ids: string[]) => ids.map((id) => videosById.get(id)).filter(Boolean) as Video[];
  const sav = pick(saved);


  return (
    <ScrollView style={{ flex: 1, backgroundColor: p.bg }} contentContainerStyle={{ paddingBottom: insets.bottom + TAB_BAR_HEIGHT + 24 }}>
      <View style={[styles.head, { paddingTop: insets.top + 12 }]}>
        <Sky height={insets.top + 150} />
        <Logo size={34} />
        <Text style={[styles.hello, { color: p.text }]}>{childName.trim() ? `ركن ${childName.trim()} ⭐` : 'ركني ⭐'}</Text>
        <Text style={{ color: p.textSecondary }}>{channels.length} قناة مسموح بيها</Text>
      </View>

      <Section title="المحفوظة 💖" />
      <Shelf videos={sav} onPick={openVideo} emptyText="اضغط «حفظ» تحت أي فيديو عشان يظهر هنا" />

      <View style={[styles.sep, { backgroundColor: p.border }]} />
      <Row icon="shield-lock-outline" label="إعدادات ولي الأمر" onPress={() => router.push('/parent')} />
      <Row icon="magnify" label="بحث" onPress={() => router.push('/search')} />
    </ScrollView>
  );

  function Section({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
    return (
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: p.text }]}>{title}</Text>
        {action && (
          <Pressable onPress={onAction} style={[styles.pill, { borderColor: p.border }]}>
            <Text style={{ color: p.text, fontSize: 13 }}>{action}</Text>
          </Pressable>
        )}
      </View>
    );
  }

  function Shelf({ videos, onPick, emptyText }: { videos: Video[]; onPick: (v: Video) => void; emptyText: string }) {
    if (!videos.length) return <Text style={[styles.emptyText, { color: p.textSecondary }]}>{emptyText}</Text>;
    return (
      <FlatList
        horizontal
        data={videos}
        keyExtractor={(v) => v.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 10, paddingHorizontal: 14 }}
        renderItem={({ item }) => (
          <View>
            <MiniCard video={item} onPress={() => onPick(item)} width={160} onDark={false} />
          </View>
        )}
        style={{ flexGrow: 0 }}
      />
    );
  }

  function Row({ icon, label, onPress }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; onPress: () => void }) {
    return (
      <Pressable onPress={onPress} style={styles.row}>
        <MaterialCommunityIcons name={icon} size={24} color={p.text} />
        <Text style={{ color: p.text, fontSize: 15 }}>{label}</Text>
      </Pressable>
    );
  }
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 16, paddingBottom: 16, minHeight: 150 },
  hello: { fontSize: 26, fontWeight: '800', marginTop: 8 },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginTop: 12, marginBottom: 10 },
  sectionTitle: { fontSize: 19, fontWeight: '700' },
  pill: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 4 },
  emptyText: { paddingHorizontal: 16, fontSize: 14 },
  sep: { height: StyleSheet.hairlineWidth, marginVertical: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingHorizontal: 16, paddingVertical: 14 },
});
