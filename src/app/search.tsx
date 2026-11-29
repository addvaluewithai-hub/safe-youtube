import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Message } from '@/components/Empty';
import { VideoGrid } from '@/components/VideoGrid';
import { useStore } from '@/lib/store';
import { usePalette } from '@/lib/theme';

const norm = (s: string) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ً-ٟ]/g, '');

/** Search only inside the approved channels' videos — there is no way to search all of YouTube. */
export default function Search() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { feed, logSearch } = useStore();
  const [q, setQ] = useState('');

  const results = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return feed.filter((v) => {
      const hay = norm(`${v.title} ${v.channelTitle} ${v.description}`);
      return words.every((w) => hay.includes(w));
    });
  }, [q, feed]);

  // log the search once the child stops typing (visible to parents only)
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const t = setTimeout(() => logSearch(term, results.length), 1200);
    return () => clearTimeout(t);
  }, [q, results.length, logSearch]);

  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top }}>
      <View style={styles.bar}>
        <Pressable hitSlop={10} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
          <MaterialCommunityIcons name="arrow-right" size={26} color={p.text} />
        </Pressable>
        <View style={[styles.input, { backgroundColor: p.chip }]}>
          <TextInput
            autoFocus
            value={q}
            onChangeText={setQ}
            placeholder="ابحث في القنوات المسموح بيها"
            placeholderTextColor={p.textSecondary}
            style={[styles.text, { color: p.text }]}
            returnKeyType="search"
          />
          {!!q && (
            <Pressable onPress={() => setQ('')} hitSlop={8}>
              <MaterialCommunityIcons name="close" size={20} color={p.text} />
            </Pressable>
          )}
        </View>
      </View>
      <VideoGrid
        videos={results}
        refreshable={false}
        empty={q ? <Message icon="magnify-close" text="مفيش نتايج" /> : <Message icon="magnify" text="اكتب اسم فيديو أو قناة" />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, height: 56 },
  input: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 20, paddingHorizontal: 14, height: 40 },
  text: { flex: 1, fontSize: 15, outlineStyle: 'none' } as object,
});
