import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';

import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Chips } from '@/components/Chips';
import { TopChrome, useChromeScroll } from '@/components/Chrome';
import { QualityCard, QualityScreen } from '@/components/parent/Quality';
import { Reports } from '@/components/parent/Reports';
import { Restore } from '@/components/parent/Restore';
import { YouTubeSearch } from '@/components/parent/YouTubeSearch';
import { RoundBtn } from '@/components/TopBar';
import SUGGESTED from '@/data/suggested-channels.json';
import { hasFamily, logPin, readLog, type LogRow } from '@/lib/activity';
import { goBack as close } from '@/lib/open';
import { useStore } from '@/lib/store';
import { ACCENT, FONT, K, softShadow, usePalette } from '@/lib/theme';
import type { Channel } from '@/lib/types';
import { useLayout } from '@/lib/useColumns';


export default function Parent() {
  const { pin } = useStore();
  const [unlocked, setUnlocked] = useState(false);
  const [restoring, setRestoring] = useState(false);

  if (restoring) return <Restore onDone={() => setRestoring(false)} onCancel={() => setRestoring(false)} />;
  if (!pin) return <PinSetup onDone={() => setUnlocked(true)} onCancel={close} onRestore={hasFamily() ? undefined : () => setRestoring(true)} />;
  if (!unlocked) return <PinEntry title="منطقة ولي الأمر" subtitle="اكتب الرقم السري" onOk={() => setUnlocked(true)} onCancel={close} />;
  return <Manage />;
}

// ---------------- PIN ----------------

function Pad({ title, subtitle, onComplete, onCancel, error, onRestore }: { title: string; subtitle?: string; onComplete: (code: string) => void; onCancel: () => void; error?: string; onRestore?: () => void }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const low = height < 720; // a short window: everything still fits without scrolling
  const [code, setCode] = useState('');
  const press = (d: string) => {
    const c = (code + d).slice(0, 4);
    setCode(c);
    if (c.length === 4) setTimeout(() => (onComplete(c), setCode('')), 120);
  };

  // digits typed on a computer's keyboard
  const live = useRef(press);
  useLayoutEffect(() => {
    live.current = press;
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const key = (e: KeyboardEvent) => {
      const d = e.key.replace(/[٠-٩]/, (x) => String(x.charCodeAt(0) - 0x660));
      if (/^\d$/.test(d)) live.current(d);
      else if (e.key === 'Backspace') setCode((c) => c.slice(0, -1));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  return (
    <ScrollView style={{ flex: 1, backgroundColor: p.bg }} contentContainerStyle={[styles.padWrap, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }, low && { gap: 4 }]}>
      <Pressable onPress={onCancel} style={[styles.closeBtn, low && { marginBottom: 0 }]} hitSlop={10} accessibilityLabel="إغلاق">
        <MaterialCommunityIcons name="close" size={26} color={p.text} />
      </Pressable>
      {!low && (
        <View style={[styles.lockBubble, softShadow]}>
          <MaterialCommunityIcons name="shield-lock" size={48} color={ACCENT} />
        </View>
      )}
      <Text style={[styles.padTitle, { color: p.text }]}>{title}</Text>
      {subtitle ? <Text style={{ color: p.textSecondary, textAlign: 'center' }}>{subtitle}</Text> : null}
      <View style={[styles.dots, { direction: 'ltr' }, low && { marginTop: 6 }]}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.dot, { borderColor: K.pinkDeep }, i < code.length && { backgroundColor: K.pinkDeep }]} />
        ))}
      </View>
      <Text style={{ color: ACCENT, minHeight: 20, fontWeight: '700' }}>{error ?? ''}</Text>
      <View style={[styles.keys, { direction: 'ltr' }]}>
        {keys.map((k, i) =>
          k === '' ? (
            <View key={i} style={styles.key} />
          ) : (
            <Pressable
              key={i}
              onPress={() => (k === '⌫' ? setCode((c) => c.slice(0, -1)) : press(k))}
              style={({ pressed }) => [styles.key, low && { height: 56 }, softShadow, { backgroundColor: pressed ? K.pink : '#fff' }]}>
              <Text style={[styles.keyText, { color: p.text }]}>{k}</Text>
            </Pressable>
          ),
        )}
      </View>
      {onRestore && (
        <Pressable onPress={onRestore} hitSlop={8} style={{ marginTop: 14 }}>
          <Text style={{ color: K.ink, fontWeight: '700', fontSize: 14.5, textDecorationLine: 'underline' }}>استخدمت TV Kids قبل كده؟ استرجاع بالإيميل</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

function PinEntry({ title, subtitle, onOk, onCancel }: { title: string; subtitle: string; onOk: () => void; onCancel: () => void }) {
  const { pin } = useStore();
  const [err, setErr] = useState<string>();
  return (
    <Pad
      title={title}
      subtitle={subtitle}
      error={err}
      onCancel={onCancel}
      onComplete={(c) => {
        logPin(c === pin); // wrong tries show up in the parents' report
        if (c === pin) onOk();
        else setErr('الرقم السري غلط');
      }}
    />
  );
}

/** New PIN, typed twice. */
function PinSetup({ changing = false, onDone, onCancel, onRestore }: { changing?: boolean; onDone: () => void; onCancel: () => void; onRestore?: () => void }) {
  const { setPin } = useStore();
  const [first, setFirst] = useState<string | null>(null);
  const [err, setErr] = useState<string>();
  if (!first)
    return (
      <Pad
        key="new"
        title={changing ? 'اكتب الرقم السري الجديد' : 'اعمل رقم سري'}
        subtitle="٤ أرقام، عشان الأطفال ما يغيروش القنوات"
        onComplete={(c) => (setFirst(c), setErr(undefined))}
        onCancel={onCancel}
        onRestore={onRestore}
        error={err}
      />
    );
  return (
    <Pad
      key="again"
      title="اكتبه مرة كمان للتأكيد"
      onCancel={onCancel}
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

function Manage() {
  const [tab, setTab] = useState<SegKey>('add');
  // changing the PIN: the current one first, so an unlocked phone left on the table is not enough
  const [pinStep, setPinStep] = useState<'current' | 'new' | null>(null);
  const [pinChanged, setPinChanged] = useState(false);
  const [quality, setQuality] = useState(false);

  if (quality) return <QualityScreen onClose={() => setQuality(false)} />;

  if (pinStep === 'current') return <PinEntry title="تغيير الرقم السري" subtitle="اكتب الرقم السري الحالي" onOk={() => setPinStep('new')} onCancel={() => setPinStep(null)} />;
  if (pinStep === 'new')
    return (
      <PinSetup
        changing
        onDone={() => {
          setPinStep(null);
          setPinChanged(true);
        }}
        onCancel={() => setPinStep(null)}
      />
    );

  return (
    <View style={{ flex: 1, backgroundColor: K.sky }}>
      {tab === 'add' && <YouTubeSearch barHeight={PARENT_BAR} />}
      {tab === 'approved' && <Approved />}
      {tab === 'suggested' && <Suggested />}
      {tab === 'logs' && <Logs />}
      {tab === 'settings' && (
        <Settings
          pinChanged={pinChanged}
          onQuality={() => setQuality(true)}
          onChangePin={() => {
            setPinChanged(false);
            setPinStep('current');
          }}
        />
      )}
      <TopChrome height={PARENT_BAR}>
        <View style={styles.header}>
          <RoundBtn icon="close" color={K.ink} onPress={close} label="إغلاق" />
          <Segments
            value={tab}
            onChange={setTab}
            items={[
              { key: 'add', label: 'إضافة', icon: 'magnify-plus-outline' },
              { key: 'approved', label: 'المسموح', icon: 'shield-check-outline' },
              { key: 'suggested', label: 'مقترحات', icon: 'star-shooting' },
              { key: 'logs', label: 'السجل', icon: 'history' },
              { key: 'settings', label: 'الإعدادات', icon: 'cog-outline' },
            ]}
          />
        </View>
      </TopChrome>
    </View>
  );
}

const PARENT_BAR = 62;

/** A tab's page: the bar above it slides away while scrolling, so the list gets the whole screen. */
function Page({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const chrome = useChromeScroll();
  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: insets.top + PARENT_BAR + 14, paddingBottom: insets.bottom + 32, width: '100%', maxWidth: 860, alignSelf: 'center' }}
      keyboardShouldPersistTaps="handled"
      {...chrome}>
      {children}
    </ScrollView>
  );
}

function Settings({ pinChanged, onChangePin, onQuality }: { pinChanged: boolean; onChangePin: () => void; onQuality: () => void }) {
  const { childName, setChildName } = useStore();
  return (
    <Page>
      <Reports />
      <QualityCard onOpen={onQuality} />

      <View style={[styles.card, softShadow]}>
        <Text style={styles.cardTitle}>الرقم السري 🔐</Text>
        <Text style={styles.cardText}>بيقفل منطقة ولي الأمر، عشان الطفل مايقدرش يضيف قنوات أو يشوف السجل.</Text>
        <Pressable onPress={onChangePin} style={({ pressed }) => [styles.bigBtn, pressed && { transform: [{ scale: 0.97 }] }]}>
          <MaterialCommunityIcons name="lock-reset" size={22} color="#fff" />
          <Text style={styles.addBtnText}>تغيير الرقم السري</Text>
        </Pressable>
        {pinChanged && <Text style={styles.done}>تمام، الرقم السري اتغيّر ✅</Text>}
      </View>

      <View style={[styles.card, softShadow]}>
        <Text style={styles.cardTitle}>اسم الطفل 👧🧒</Text>
        <TextInput value={childName} onChangeText={setChildName} placeholder="مثلاً: ليلى" placeholderTextColor={K.inkSoft} style={[styles.input, styles.nameInput, { backgroundColor: K.sky, color: K.ink }]} />
        <Text style={[styles.cardText, { marginTop: 6 }]}>هيظهر في الصفحة الرئيسية: «أهلاً يا {childName.trim() || '...'} 👋»</Text>
      </View>
    </Page>
  );
}

function Approved() {
  const p = usePalette();
  const { channels, playlists, videos, removeChannel, removePlaylist, removeVideo } = useStore();
  const nothing = !channels.length && !playlists.length && !videos.length;

  return (
    <Page>
      {nothing && <Text style={[styles.section, { color: p.text }]}>لسه مفيش حاجة مضافة. روح لـ «إضافة» أو «مقترحات» ✨</Text>}

      {channels.length > 0 && <Text style={[styles.section, { color: p.text }]}>📺 القنوات ({channels.length})</Text>}
      {channels.map((c) => (
        <Row key={c.id} title={c.title} sub={c.handle || 'القناة كلها'} left={<Avatar uri={c.avatar} name={c.title} size={40} />} onRemove={() => removeChannel(c.id)} />
      ))}

      {playlists.length > 0 && <Text style={[styles.section, { color: p.text }]}>📚 قوائم التشغيل ({playlists.length})</Text>}
      {playlists.map((pl) => (
        <Row
          key={pl.id}
          title={pl.title}
          sub={[pl.channelTitle, pl.count].filter(Boolean).join(' • ')}
          left={<Image source={{ uri: pl.thumbnail }} style={styles.rowThumb} contentFit="cover" />}
          onRemove={() => removePlaylist(pl.id)}
        />
      ))}

      {videos.length > 0 && <Text style={[styles.section, { color: p.text }]}>🎬 فيديوهات لوحدها ({videos.length})</Text>}
      {videos.map((v) => (
        <Row
          key={v.id}
          title={v.title}
          sub={v.channelTitle}
          left={<Image source={{ uri: v.thumbnail }} style={styles.rowThumb} contentFit="cover" />}
          onRemove={() => removeVideo(v.id)}
        />
      ))}

      <View style={[styles.note, { backgroundColor: K.pink + '33' }]}>
        <MaterialCommunityIcons name="information-outline" size={20} color={p.text} />
        <Text style={{ color: p.text, flex: 1, lineHeight: 20, fontSize: 13.5 }}>
          الطفل هيشوف اللي في القائمة دي بس. الاقتراحات والبحث بيكونوا منها، ومفيش أي زرار يفتح يوتيوب برّه التطبيق.
        </Text>
      </View>
    </Page>
  );

  function Row({ title, sub, left, onRemove }: { title: string; sub: string; left: ReactNode; onRemove: () => void }) {
    return (
      <View style={[styles.chRow, { borderBottomColor: p.border }]}>
        {left}
        <View style={{ flex: 1 }}>
          <Text style={{ color: p.text, fontWeight: '600', fontSize: 14.5 }} numberOfLines={1}>
            {title}
          </Text>
          {sub ? <Text style={{ color: p.textSecondary, fontSize: 12.5 }} numberOfLines={1}>{sub}</Text> : null}
        </View>
        <Pressable onPress={onRemove} hitSlop={10} accessibilityLabel={`حذف ${title}`}>
          <MaterialCommunityIcons name="trash-can-outline" size={24} color={p.textSecondary} />
        </Pressable>
      </View>
    );
  }
}

function Logs() {
  const [which, setWhich] = useState<'watch' | 'search'>('watch');
  return (
    <Page key={which}>
      <View style={styles.logToggle}>
        {(
          [
            ['watch', 'سجل المشاهدة 🎬'],
            ['search', 'سجل البحث 🔎'],
          ] as const
        ).map(([k, label]) => (
          <Pressable key={k} onPress={() => setWhich(k)} style={[styles.logBtn, which === k && { backgroundColor: K.blueDeep }]}>
            <Text style={{ color: which === k ? '#fff' : K.inkSoft, fontWeight: '700', fontSize: 13.5 }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {which === 'watch' ? <WatchLog /> : <SearchLog />}
    </Page>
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
  const { channels, addChannel, removeChannel } = useStore();
  const [cat, setCat] = useState('arabic');
  const have = new Set(channels.map((c) => c.id));
  const list = (SUGGESTED as (Channel & { cat: string })[]).filter((c) => c.cat === cat);
  const missing = list.filter((c) => !have.has(c.id));

  return (
    <Page>
        <View style={{ marginHorizontal: -16 }}>
          <Chips chips={CATS} value={cat} onChange={setCat} />
        </View>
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
    </Page>
  );
}

// ---------------- parent-only logs (no delete button on purpose) ----------------

const whenFmt = new Intl.DateTimeFormat('ar-EG', { hour: 'numeric', minute: '2-digit' });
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

const minutes = (s: number) => (s < 60 ? 'أقل من دقيقة' : `${Math.round(s / 60).toLocaleString('ar-EG')} د`);

/** The full log from the server, newest first; what is on this device when there's no connection. */
function useLog(kind: 'watch' | 'search') {
  const { watchLog, searchLog } = useStore();
  const [data, setData] = useState<{ total: number; more: boolean; rows: LogRow[] } | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    readLog(kind).then(
      (d) => !gone && setData(d),
      () => !gone && setOffline(true),
    );
    return () => {
      gone = true;
    };
  }, [kind]);
  const older = async () => {
    const last = data?.rows.at(-1);
    if (!last || busy) return;
    setBusy(true);
    try {
      const d = await readLog(kind, last.at);
      setData((x) => (x ? { total: d.total, more: d.more, rows: [...x.rows, ...d.rows] } : d));
    } catch {}
    setBusy(false);
  };
  const local: LogRow[] =
    kind === 'watch'
      ? watchLog.map((w) => ({ id: `${w.id}${w.at}`, kind, at: w.at, seconds: 0, data: { v: w.id, title: w.title, ch: w.channelTitle } }))
      : searchLog.map((x) => ({ id: `${x.q}${x.at}`, kind, at: x.at, seconds: 0, data: { q: x.q, results: x.results } }));
  const loading = !data && !offline;
  return { rows: data?.rows ?? (offline ? local : []), total: data?.total ?? local.length, more: !!data?.more, older, busy, loading, offline };
}

function LogHead({ text, offline }: { text: string; offline: boolean }) {
  return (
    <View style={styles.logHead}>
      <MaterialCommunityIcons name={offline ? 'cloud-off-outline' : 'cloud-lock-outline'} size={20} color={offline ? '#A86A00' : '#1E9E72'} />
      <Text style={{ flex: 1, color: K.ink, fontSize: 13.5, lineHeight: 20 }}>
        {text} {offline ? '• مفيش إنترنت، ده اللي على الجهاز بس' : '• محفوظ برّه الجهاز ومابيتمسحش'}
      </Text>
    </View>
  );
}

function Older({ show, busy, onPress }: { show: boolean; busy: boolean; onPress: () => void }) {
  if (!show) return null;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.older, softShadow, pressed && { transform: [{ scale: 0.97 }] }]}>
      <Text style={{ color: K.ink, fontWeight: '800', fontSize: 15 }}>{busy ? 'ثانية واحدة...' : 'عرض الأقدم'}</Text>
    </Pressable>
  );
}

function WatchLog() {
  const log = useLog('watch');
  if (log.loading) return <EmptyLog text="بنجيب السجل..." />;
  if (!log.rows.length) return <EmptyLog text="لسه مفيش فيديوهات اتشافت" />;
  return (
    <View>
      <LogHead offline={log.offline} text={`${log.total.toLocaleString('ar-EG')} مرة مشاهدة`} />
      {groupByDay(log.rows).map((g) => {
        const seconds = g.rows.reduce((s, r) => s + r.seconds, 0);
        return (
          <View key={g.day}>
            <Text style={styles.day}>
              {g.day}
              {seconds > 0 ? <Text style={{ color: K.inkSoft, fontWeight: '600', fontSize: 13.5 }}>{`  •  ${minutes(seconds)}`}</Text> : null}
            </Text>
            {g.rows.map((r) => (
              <View key={r.id} style={[styles.logRow, softShadow]}>
                <Image source={{ uri: `https://i.ytimg.com/vi/${r.data.v}/mqdefault.jpg` }} style={styles.logThumb} contentFit="cover" />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={2} style={{ color: K.ink, fontWeight: '600', fontSize: 14, lineHeight: 20 }}>
                    {r.data.title}
                  </Text>
                  <Text numberOfLines={1} style={{ color: K.inkSoft, fontSize: 12 }}>
                    {[whenFmt.format(r.at), r.seconds ? minutes(r.seconds) : '', r.data.ch].filter(Boolean).join(' • ')}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        );
      })}
      <Older show={log.more} busy={log.busy} onPress={log.older} />
    </View>
  );
}

function SearchLog() {
  const log = useLog('search');
  if (log.loading) return <EmptyLog text="بنجيب السجل..." />;
  if (!log.rows.length) return <EmptyLog text="لسه مفيش عمليات بحث" />;
  return (
    <View>
      <LogHead offline={log.offline} text={`${log.total.toLocaleString('ar-EG')} عملية بحث`} />
      {groupByDay(log.rows).map((g) => (
        <View key={g.day}>
          <Text style={styles.day}>{g.day}</Text>
          {g.rows.map((r) => (
            <View key={r.id} style={[styles.searchRow, softShadow]}>
              <MaterialCommunityIcons name="magnify" size={20} color={K.blueDeep} />
              <Text style={{ color: K.ink, fontWeight: '700', fontSize: 15, flex: 1 }} numberOfLines={1}>
                {r.data.q}
              </Text>
              <Text style={{ color: K.inkSoft, fontSize: 12 }}>
                {r.data.results ? `${r.data.results.toLocaleString('ar-EG')} نتيجة` : 'مفيش نتايج'} • {whenFmt.format(r.at)}
              </Text>
            </View>
          ))}
        </View>
      ))}
      <Older show={log.more} busy={log.busy} onPress={log.older} />
    </View>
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

type SegKey = 'add' | 'approved' | 'suggested' | 'logs' | 'settings';
function Segments({
  value,
  onChange,
  items,
}: {
  value: SegKey;
  onChange: (k: SegKey) => void;
  items: { key: SegKey; label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }[];
}) {
  const { wide } = useLayout();
  return (
    <View role="tablist" style={[styles.segWrap, softShadow]}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={it.key} role="tab" aria-selected={on} onPress={() => onChange(it.key)} style={[styles.seg, wide && styles.segWide, on && { backgroundColor: K.pinkDeep }]}>
            <MaterialCommunityIcons name={it.icon} size={17} color={on ? '#fff' : K.inkSoft} />
            <Text style={{ color: on ? '#fff' : K.inkSoft, fontWeight: '700', fontSize: wide ? 14 : 11.5, lineHeight: wide ? 20 : 15 }} numberOfLines={1}>
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  padWrap: { flexGrow: 1, alignItems: 'center', gap: 10, paddingHorizontal: 24 },
  closeBtn: { alignSelf: 'flex-start', marginBottom: 16 },
  lockBubble: { width: 92, height: 92, borderRadius: 46, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  padTitle: { fontSize: 22, fontWeight: '800' },
  dots: { flexDirection: 'row', gap: 16, marginTop: 16 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', width: 264, gap: 12, justifyContent: 'center', marginTop: 8 },
  key: { width: 76, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 26, fontWeight: '500' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: PARENT_BAR },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 18, marginBottom: 14 },
  cardTitle: { fontSize: 18, fontWeight: '800', color: K.ink, marginBottom: 4 },
  cardText: { fontSize: 14, color: K.inkSoft, lineHeight: 21 },
  bigBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: K.pinkDeep, borderRadius: 24, height: 48, marginTop: 14 },
  done: { color: '#1E9E72', fontWeight: '700', fontSize: 15, textAlign: 'center', marginTop: 10 },
  label: { fontSize: 13.5, marginBottom: 8, lineHeight: 20 },
  nameInput: { flex: 0, textAlign: 'right', direction: 'rtl', fontFamily: FONT.semibold, fontSize: 17 } as object,
  input: { flex: 1, height: 44, borderRadius: 10, paddingHorizontal: 12, fontSize: 15, textAlign: 'left', direction: 'ltr' } as object,
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  section: { fontSize: 17, fontWeight: '700', marginTop: 14, marginBottom: 6 },
  chRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  note: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, marginTop: 24 },
  addAll: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: K.blueDeep, borderRadius: 14, height: 44, marginBottom: 12 },
  sugRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 18, padding: 10, marginBottom: 8 },
  sugBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 16, paddingHorizontal: 12, height: 34 },
  segWrap: { flex: 1, maxWidth: 760, flexDirection: 'row', backgroundColor: '#fff', borderRadius: 20, padding: 3, gap: 2 },
  seg: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 42, borderRadius: 17 },
  segWide: { flexDirection: 'row', gap: 6 },
  day: { fontSize: 15, fontWeight: '800', color: K.ink, marginTop: 14, marginBottom: 8 },
  logHead: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  older: { alignSelf: 'center', backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 28, height: 44, justifyContent: 'center', marginTop: 12 },
  logRow: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, padding: 6, marginBottom: 8 },
  rowThumb: { width: 72, aspectRatio: 16 / 9, borderRadius: 8 },
  logToggle: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  logBtn: { paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: '#fff' },
  logThumb: { width: 104, aspectRatio: 16 / 9, borderRadius: 10 },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 12, height: 48, marginBottom: 8 },
});
