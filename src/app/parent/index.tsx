import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Chips } from '@/components/Chips';
import SUGGESTED from '@/data/suggested-channels.json';
import { resolveChannel } from '@/lib/api';
import { useStore } from '@/lib/store';
import { ACCENT, FONT, K, softShadow, usePalette } from '@/lib/theme';
import type { Channel } from '@/lib/types';

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function Parent() {
  const { pin } = useStore();
  const [unlocked, setUnlocked] = useState(false);
  const [changing, setChanging] = useState(false);

  if (!pin || changing) return <PinSetup onDone={() => { setChanging(false); setUnlocked(true); }} />;
  if (!unlocked) return <PinEntry onOk={() => setUnlocked(true)} />;
  return <Manage onChangePin={() => setChanging(true)} />;
}

// ---------------- PIN ----------------

function Pad({ title, subtitle, onComplete, error }: { title: string; subtitle?: string; onComplete: (code: string) => void; error?: string }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState('');
  const press = (d: string) => {
    const c = (code + d).slice(0, 4);
    setCode(c);
    if (c.length === 4) setTimeout(() => (onComplete(c), setCode('')), 120);
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  return (
    <View style={[styles.padWrap, { backgroundColor: p.bg, paddingTop: insets.top + 12 }]}>
      <Pressable onPress={close} style={styles.closeBtn} hitSlop={10}>
        <MaterialCommunityIcons name="close" size={26} color={p.text} />
      </Pressable>
      <View style={[styles.lockBubble, softShadow]}><MaterialCommunityIcons name="shield-lock" size={48} color={ACCENT} /></View>
      <Text style={[styles.padTitle, { color: p.text }]}>{title}</Text>
      {subtitle ? <Text style={{ color: p.textSecondary, textAlign: 'center' }}>{subtitle}</Text> : null}
      <View style={[styles.dots, { direction: 'ltr' }]}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.dot, { borderColor: K.pinkDeep }, i < code.length && { backgroundColor: K.pinkDeep }]} />
        ))}
      </View>
      <Text style={{ color: ACCENT, minHeight: 20 }}>{error ?? ''}</Text>
      <View style={[styles.keys, { direction: 'ltr' }]}>
        {keys.map((k, i) =>
          k === '' ? (
            <View key={i} style={styles.key} />
          ) : (
            <Pressable
              key={i}
              onPress={() => (k === '⌫' ? setCode((c) => c.slice(0, -1)) : press(k))}
              style={({ pressed }) => [styles.key, softShadow, { backgroundColor: pressed ? K.pink : '#fff' }]}>
              <Text style={[styles.keyText, { color: p.text }]}>{k}</Text>
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

function PinEntry({ onOk }: { onOk: () => void }) {
  const { pin } = useStore();
  const [err, setErr] = useState<string>();
  return (
    <Pad
      title="منطقة ولي الأمر"
      subtitle="اكتب الرقم السري"
      error={err}
      onComplete={(c) => (c === pin ? onOk() : setErr('الرقم السري غلط'))}
    />
  );
}

function PinSetup({ onDone }: { onDone: () => void }) {
  const { setPin } = useStore();
  const [first, setFirst] = useState<string | null>(null);
  const [err, setErr] = useState<string>();
  if (!first)
    return <Pad title="اعمل رقم سري" subtitle="٤ أرقام، عشان الأطفال ما يغيروش القنوات" onComplete={(c) => (setFirst(c), setErr(undefined))} error={err} />;
  return (
    <Pad
      title="أكد الرقم السري"
      onComplete={(c) => {
        if (c === first) {
          setPin(c);
          onDone();
        } else {
          setFirst(null);
          setErr('الرقمين مش زي بعض، جرب تاني');
        }
      }}
    />
  );
}

// ---------------- channel management ----------------

function Manage({ onChangePin }: { onChangePin: () => void }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { channels, addChannel, removeChannel, childName, setChildName } = useStore();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Channel | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<SegKey>(channels.length ? 'channels' : 'suggested');

  const search = async () => {
    if (!q.trim()) return;
    setBusy(true);
    setErr(null);
    setFound(null);
    try {
      const ch = await resolveChannel(q.trim());
      if (!ch) setErr('مش لاقيين القناة دي. جرب لينك القناة أو اسمها اللي بيبدأ بـ @');
      else setFound(ch);
    } catch {
      setErr('حصلت مشكلة في الاتصال، جرب تاني');
    } finally {
      setBusy(false);
    }
  };

  const confirm = () => {
    if (!found) return;
    addChannel(found);
    setFound(null);
    setQ('');
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top }}>
      <View style={styles.header}>
        <Pressable onPress={close} hitSlop={10}>
          <MaterialCommunityIcons name="close" size={26} color={p.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: p.text }]}>القنوات المسموح بيها</Text>
        <Pressable onPress={close} hitSlop={10}>
          <Text style={{ color: ACCENT, fontWeight: '700', fontSize: 15 }}>تم</Text>
        </Pressable>
      </View>

      <Segments
        value={tab}
        onChange={setTab}
        items={[
          { key: 'channels', label: 'القنوات', icon: 'television-classic' },
          { key: 'suggested', label: 'مقترحات', icon: 'star-shooting' },
          { key: 'watch', label: 'المشاهدة', icon: 'history' },
          { key: 'search', label: 'البحث', icon: 'magnify' },
        ]}
      />
      {tab === 'suggested' && <Suggested />}
      {tab === 'watch' && <WatchLog />}
      {tab === 'search' && <SearchLog />}
      {tab === 'channels' && (
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        <Text style={[styles.section, { color: p.text, marginTop: 4 }]}>اسم الطفل 👧🧒</Text>
        <TextInput
          value={childName}
          onChangeText={setChildName}
          placeholder="مثلاً: ليلى"
          placeholderTextColor={p.textSecondary}
          style={[styles.input, styles.nameInput, { backgroundColor: p.chip, color: p.text }]}
        />
        <Text style={[styles.label, { color: p.textSecondary, marginTop: 6 }]}>هيظهر في الصفحة الرئيسية: «أهلاً يا {childName.trim() || '...'} 👋»</Text>

        <Text style={[styles.section, { color: p.text }]}>إضافة قناة 📺</Text>
        <Text style={[styles.label, { color: p.textSecondary }]}>
          الصق لينك قناة يوتيوب، أو اسمها (@handle)، أو لينك أي فيديو من القناة
        </Text>
        <View style={styles.addRow}>
          <TextInput
            value={q}
            onChangeText={setQ}
            onSubmitEditing={search}
            placeholder="مثلاً: youtube.com/@channel"
            placeholderTextColor={p.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, { backgroundColor: p.chip, color: p.text, fontFamily: FONT.medium }]}
          />
          <Pressable onPress={search} style={styles.addBtn} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.addBtnText}>بحث</Text>}
          </Pressable>
        </View>
        {err && <Text style={{ color: ACCENT, marginTop: 8 }}>{err}</Text>}

        {found && (
          <View style={[styles.found, { borderColor: p.border }]}>
            <Avatar uri={found.avatar} name={found.title} size={48} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: p.text, fontWeight: '700', fontSize: 16 }}>{found.title}</Text>
              {found.handle ? <Text style={{ color: p.textSecondary }}>{found.handle}</Text> : null}
            </View>
            {channels.some((c) => c.id === found.id) ? (
              <Text style={{ color: p.textSecondary }}>مضافة بالفعل</Text>
            ) : (
              <Pressable onPress={confirm} style={styles.addBtn}>
                <Text style={styles.addBtnText}>إضافة</Text>
              </Pressable>
            )}
          </View>
        )}

        <Text style={[styles.section, { color: p.text }]}>
          {channels.length ? `القنوات (${channels.length})` : 'لسه مفيش قنوات'}
        </Text>
        {channels.map((c) => (
          <View key={c.id} style={[styles.chRow, { borderBottomColor: p.border }]}>
            <Avatar uri={c.avatar} name={c.title} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: p.text, fontWeight: '600', fontSize: 15 }} numberOfLines={1}>
                {c.title}
              </Text>
              {c.handle ? <Text style={{ color: p.textSecondary, fontSize: 12.5 }}>{c.handle}</Text> : null}
            </View>
            <Pressable onPress={() => removeChannel(c.id)} hitSlop={10} accessibilityLabel={`حذف ${c.title}`}>
              <MaterialCommunityIcons name="trash-can-outline" size={24} color={p.textSecondary} />
            </Pressable>
          </View>
        ))}

        <View style={[styles.note, { backgroundColor: K.pink + '33' }]}>
          <MaterialCommunityIcons name="information-outline" size={20} color={p.text} />
          <Text style={{ color: p.text, flex: 1, lineHeight: 20, fontSize: 13.5 }}>
            الطفل هيشوف فيديوهات القنوات دي بس. الاقتراحات والبحث بيكونوا من نفس القنوات، ومفيش أي زرار يفتح يوتيوب برّه التطبيق.
          </Text>
        </View>

        <Pressable onPress={onChangePin} style={styles.linkRow}>
          <MaterialCommunityIcons name="lock-reset" size={22} color={p.text} />
          <Text style={{ color: p.text, fontSize: 15 }}>تغيير الرقم السري</Text>
        </Pressable>
      </ScrollView>
      )}
    </View>
  );
}

// ---------------- suggested channels (hand-picked, verified) ----------------

const CATS = [
  { key: 'arabic', label: 'عربي', emoji: '🌙' },
  { key: 'songs', label: 'أغاني وحضانة', emoji: '🎵' },
  { key: 'shows', label: 'كرتون', emoji: '📺' },
  { key: 'learn', label: 'تعليم وعلوم', emoji: '🔬' },
  { key: 'arts', label: 'رسم وقصص وحركة', emoji: '🎨' },
];

function Suggested() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { channels, addChannel, removeChannel } = useStore();
  const [cat, setCat] = useState('arabic');
  const have = new Set(channels.map((c) => c.id));
  const list = (SUGGESTED as (Channel & { cat: string })[]).filter((c) => c.cat === cat);
  const missing = list.filter((c) => !have.has(c.id));

  return (
    <View style={{ flex: 1 }}>
      <Chips chips={CATS} value={cat} onChange={setCat} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}>
        <Text style={[styles.label, { color: p.textSecondary }]}>
          قنوات رسمية معروفة ومناسبة للأطفال، اخترناها وراجعناها. برضه يُفضّل تبص على القناة قبل ما تضيفها.
        </Text>
        {missing.length > 1 && (
          <Pressable onPress={() => missing.forEach(({ cat: _c, ...ch }) => addChannel(ch))} style={[styles.addAll, softShadow]}>
            <MaterialCommunityIcons name="playlist-plus" size={20} color="#fff" />
            <Text style={styles.addBtnText}>أضف الكل ({missing.length})</Text>
          </Pressable>
        )}
        {list.map(({ cat: _c, ...ch }) => {
          const added = have.has(ch.id);
          return (
            <View key={ch.id} style={[styles.sugRow, softShadow]}>
              <Avatar uri={ch.avatar} name={ch.title} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: p.text, fontWeight: '700', fontSize: 14.5 }} numberOfLines={1}>
                  {ch.title}
                </Text>
                <Text style={{ color: p.textSecondary, fontSize: 12 }} numberOfLines={1}>
                  {ch.handle}
                </Text>
              </View>
              <Pressable
                onPress={() => (added ? removeChannel(ch.id) : addChannel(ch))}
                hitSlop={6}
                style={[styles.sugBtn, added ? { backgroundColor: K.mint } : { backgroundColor: K.pinkDeep }]}>
                <MaterialCommunityIcons name={added ? 'check' : 'plus'} size={18} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{added ? 'مضافة' : 'إضافة'}</Text>
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ---------------- parent-only logs (no delete button on purpose) ----------------

const whenFmt = new Intl.DateTimeFormat('ar-EG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });

function groupByDay<T extends { at: number }>(rows: T[]) {
  const out: { day: string; rows: T[] }[] = [];
  for (const r of rows) {
    const day = dayFmt.format(r.at);
    if (out.at(-1)?.day !== day) out.push({ day, rows: [] });
    out.at(-1)!.rows.push(r);
  }
  return out;
}

function WatchLog() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { watchLog } = useStore();
  if (!watchLog.length) return <EmptyLog text="لسه مفيش فيديوهات اتشافت" />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}>
      <Text style={[styles.label, { color: p.textSecondary }]}>{watchLog.length} مرة مشاهدة • السجل ده بيظهر لولي الأمر بس ومش بيتمسح</Text>
      {groupByDay(watchLog).map((g) => (
        <View key={g.day}>
          <Text style={[styles.day, { color: p.text }]}>{g.day}</Text>
          {g.rows.map((r) => (
            <View key={r.id + r.at} style={[styles.logRow, softShadow]}>
              <Image source={{ uri: r.thumbnail }} style={styles.logThumb} contentFit="cover" />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={{ color: p.text, fontWeight: '600', fontSize: 14, lineHeight: 20 }}>
                  {r.title}
                </Text>
                <Text numberOfLines={1} style={{ color: p.textSecondary, fontSize: 12 }}>
                  {r.channelTitle} • {whenFmt.format(r.at)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

function SearchLog() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { searchLog } = useStore();
  if (!searchLog.length) return <EmptyLog text="لسه مفيش عمليات بحث" />;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}>
      <Text style={[styles.label, { color: p.textSecondary }]}>{searchLog.length} عملية بحث • السجل ده بيظهر لولي الأمر بس ومش بيتمسح</Text>
      {groupByDay(searchLog).map((g) => (
        <View key={g.day}>
          <Text style={[styles.day, { color: p.text }]}>{g.day}</Text>
          {g.rows.map((r) => (
            <View key={r.q + r.at} style={[styles.searchRow, softShadow]}>
              <MaterialCommunityIcons name="magnify" size={20} color={K.blueDeep} />
              <Text style={{ color: p.text, fontWeight: '700', fontSize: 15, flex: 1 }} numberOfLines={1}>
                {r.q}
              </Text>
              <Text style={{ color: p.textSecondary, fontSize: 12 }}>
                {r.results ? `${r.results} نتيجة` : 'مفيش نتايج'} • {whenFmt.format(r.at)}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

function EmptyLog({ text }: { text: string }) {
  const p = usePalette();
  return (
    <View style={{ alignItems: 'center', padding: 40, gap: 10 }}>
      <MaterialCommunityIcons name="clipboard-text-clock-outline" size={48} color={K.blueDeep} />
      <Text style={{ color: p.textSecondary, fontSize: 15 }}>{text}</Text>
    </View>
  );
}

type SegKey = 'channels' | 'suggested' | 'watch' | 'search';
function Segments({
  value,
  onChange,
  items,
}: {
  value: SegKey;
  onChange: (k: SegKey) => void;
  items: { key: SegKey; label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }[];
}) {
  return (
    <View style={[styles.segWrap, softShadow]}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={it.key} onPress={() => onChange(it.key)} style={[styles.seg, on && { backgroundColor: K.pinkDeep }]}>
            <MaterialCommunityIcons name={it.icon} size={17} color={on ? '#fff' : K.inkSoft} />
            <Text style={{ color: on ? '#fff' : K.inkSoft, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  padWrap: { flex: 1, alignItems: 'center', gap: 10, paddingHorizontal: 24 },
  closeBtn: { alignSelf: 'flex-start', marginBottom: 16 },
  lockBubble: { width: 92, height: 92, borderRadius: 46, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  padTitle: { fontSize: 22, fontWeight: '800' },
  dots: { flexDirection: 'row', gap: 16, marginTop: 16 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', width: 264, gap: 12, justifyContent: 'center', marginTop: 8 },
  key: { width: 76, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 26, fontWeight: '500' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52 },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  label: { fontSize: 13.5, marginBottom: 8, lineHeight: 20 },
  nameInput: { flex: 0, textAlign: 'right', direction: 'rtl', fontFamily: FONT.semibold, fontSize: 17 } as object,
  addRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, height: 44, borderRadius: 10, paddingHorizontal: 12, fontSize: 15, textAlign: 'left', direction: 'ltr' } as object,
  addBtn: { backgroundColor: ACCENT, borderRadius: 10, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  found: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 12 },
  section: { fontSize: 17, fontWeight: '700', marginTop: 28, marginBottom: 6 },
  chRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  note: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, marginTop: 24 },
  addAll: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: K.blueDeep, borderRadius: 14, height: 44, marginBottom: 12 },
  sugRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 18, padding: 10, marginBottom: 8 },
  sugBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 16, paddingHorizontal: 12, height: 34 },
  segWrap: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 22, padding: 4, marginHorizontal: 16, marginBottom: 4, gap: 4 },
  seg: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, height: 36, borderRadius: 18 },
  day: { fontSize: 15, fontWeight: '800', marginTop: 14, marginBottom: 8 },
  logRow: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, padding: 6, marginBottom: 8 },
  logThumb: { width: 104, aspectRatio: 16 / 9, borderRadius: 10 },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 12, height: 48, marginBottom: 8 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 18 },
});
