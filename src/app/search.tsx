import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ChannelRow } from '@/components/ChannelBubble';
import { Loading, Message } from '@/components/Empty';
import { ShortCard } from '@/components/ShortCard';
import { Text } from '@/components/Text';
import { BAR, BackBar } from '@/components/TopBar';
import { VideoGrid } from '@/components/VideoGrid';
import { searchLibrary } from '@/lib/search';
import { useStore } from '@/lib/store';
import { FONT, K, softShadow } from '@/lib/theme';

/** Search only inside the approved channels — there is no way to search all of YouTube from here. */
export default function Search() {
  const { channels, feed, shorts, library, loadList, logSearch } = useStore();
  const [q, setQ] = useState('');
  const term = useDeferredValue(q).trim(); // typing stays smooth; results follow
  const [looking, setLooking] = useState(false);

  const pool = useMemo(() => {
    const seen = new Set<string>();
    return [...feed, ...shorts, ...Object.values(library).flatMap((l) => [...(l.latest ?? []), ...(l.popular ?? []), ...(l.shorts ?? [])])].filter(
      (v) => !seen.has(v.id) && seen.add(v.id),
    );
  }, [feed, shorts, library]);
  const found = useMemo(() => searchLibrary(term, channels, pool), [term, channels, pool]);
  const videos = found.videos.filter((v) => !v.short);
  const clips = found.videos.filter((v) => v.short).slice(0, 15);
  const total = found.channels.length + found.videos.length;

  // The feed is only each channel's newest videos. Once something is typed, bring the older ones too
  // (the channel that was asked for first), a few channels at a time.
  const typed = term.length >= 2;
  const wanted = found.channels[0]?.id;
  useEffect(() => {
    if (wanted) loadList(wanted, 'latest').catch(() => {});
  }, [wanted, loadList]);
  useEffect(() => {
    if (!typed) return;
    let stop = false;
    (async () => {
      const ids = channels.slice(0, 15).map((c) => c.id);
      setLooking(true);
      for (let i = 0; i < ids.length && !stop; i += 3) await Promise.allSettled(ids.slice(i, i + 3).map((id) => loadList(id, 'latest')));
      setLooking(false);
    })();
    return () => {
      stop = true;
    };
  }, [typed, channels, loadList]);

  // log the search once the child stops typing (visible to parents only)
  useEffect(() => {
    if (term.length < 2) return;
    const t = setTimeout(() => logSearch(term, total), 1200);
    return () => clearTimeout(t);
  }, [term, total, logSearch]);

  const header = !term ? (
    channels.length > 0 ? (
      <View>
        <Text style={styles.heading}>اختار قناة 📺</Text>
        <ChannelRow channels={channels} />
      </View>
    ) : undefined
  ) : (
    <View>
      {found.channels.length > 0 && <ChannelRow channels={found.channels} />}
      {clips.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.clips} keyboardShouldPersistTaps="handled">
          {clips.map((v, i) => (
            <View key={v.id} style={{ width: 118 }}>
              <ShortCard video={v} index={i} />
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: K.sky }}>
      <VideoGrid
        barHeight={BAR}
        videos={videos}
        refreshable={false}
        header={header}
        footer={looking ? <Text style={styles.note}>بندوّر في فيديوهات أكتر... 🔎</Text> : undefined}
        empty={
          !term ? (
            <Message icon="magnify" text="اكتب أي حاجة: اسم قناة، شخصية، أو حتى نص الكلمة" />
          ) : total ? undefined : looking ? (
            <Loading text="بندوّر..." />
          ) : (
            <Message icon="emoticon-sad-outline" text="ملقيناش حاجة. جرّب كلمة تانية 🎈" />
          )
        }
      />
      <BackBar>
        <View style={[styles.input, softShadow]}>
          <MaterialCommunityIcons name="magnify" size={22} color={K.blueDeep} />
          <TextInput
            autoFocus
            value={q}
            onChangeText={setQ}
            placeholder="عايز تتفرج على إيه؟"
            placeholderTextColor={K.inkSoft}
            autoCorrect={false}
            style={styles.text}
            returnKeyType="search"
          />
          {!!q && (
            <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="امسح">
              <MaterialCommunityIcons name="close-circle" size={20} color={K.inkSoft} />
            </Pressable>
          )}
        </View>
      </BackBar>
    </View>
  );
}

const styles = StyleSheet.create({
  input: { flex: 1, maxWidth: 720, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 21, paddingHorizontal: 12, height: 42, backgroundColor: '#fff' },
  text: { flex: 1, fontSize: 16, fontFamily: FONT.semibold, color: K.ink, outlineStyle: 'none' } as object,
  heading: { fontSize: 18, fontWeight: '800', color: K.ink, paddingHorizontal: 18, marginBottom: 10 },
  clips: { paddingHorizontal: 14, paddingBottom: 16, gap: 10 },
  note: { textAlign: 'center', color: K.inkSoft, fontWeight: '700', paddingVertical: 14 },
});
