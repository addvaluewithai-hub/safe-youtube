import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Text } from '@/components/Text';
import { ApiError, addEmail, getFamily, hasFamily, removeEmail, reportNow, setReportHour, type FamilyInfo, type ParentEmail } from '@/lib/activity';
import { FONT, K, softShadow } from '@/lib/theme';

const HOURS = [19, 20, 21, 22, 23];
const hourLabel = (h: number) => `${(h > 12 ? h - 12 : h || 12).toLocaleString('ar-EG')} ${h >= 12 ? 'م' : 'ص'}`;

const STATUS: Record<ParentEmail['status'], { text: string; color: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }> = {
  active: { text: 'شغال، التقرير بيوصله', color: '#1E9E72', icon: 'check-circle' },
  waiting: { text: 'افتح الإيميل واضغط «أكّد»', color: '#A86A00', icon: 'email-alert-outline' },
  blocked: { text: 'لسه متفعّلش. هنبعتله رسالة التأكيد أول ما يتفعّل', color: '#A86A00', icon: 'clock-outline' },
};

export function errorText(e: unknown): string {
  const code = e instanceof ApiError ? e.message : 'offline';
  return (
    {
      bad_email: 'الإيميل ده مكتوب غلط',
      too_many_emails: 'أقصى عدد ٥ إيميلات',
      too_many: 'محاولات كتير النهارده، جرّب بكرة',
      no_active_email: 'لازم إيميل واحد متأكد على الأقل',
      not_sent: 'التقرير ماتبعتش، جرّب تاني بعد شوية',
      bad_code: 'الكود غلط أو وقته خلص',
      offline: 'مفيش اتصال بالإنترنت، جرّب تاني',
    }[code] ?? 'حصلت مشكلة، جرّب تاني'
  );
}

/** Daily report: which parents get it, and when. */
export function Reports() {
  const [info, setInfo] = useState<FamilyInfo | null>(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; good?: boolean } | null>(null);

  const load = useCallback(() => {
    if (!hasFamily()) return;
    getFamily().then(setInfo, () => {});
  }, []);
  // a parent confirms in their mail app and comes back here: pick that up without a reload
  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  const run = async (what: string, job: () => Promise<FamilyInfo | { sent: number }>, done?: string) => {
    setBusy(what);
    setNote(null);
    try {
      const r = await job();
      if ('emails' in r) setInfo(r);
      if (done) setNote({ text: done, good: true });
      return true;
    } catch (e) {
      setNote({ text: errorText(e) });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const add = async () => {
    if (!email.trim() || busy) return;
    if (await run('add', () => addEmail(email.trim()))) setEmail('');
  };

  const active = info?.emails.some((e) => e.status === 'active');

  return (
    <View style={[styles.card, softShadow]}>
      <Text style={styles.title}>التقرير اليومي على الإيميل 💌</Text>
      <Text style={styles.text}>آخر كل يوم بيوصل تقرير فيه وقت المشاهدة، والفيديوهات، والبحث، وأي حاجة تانية حصلت. تقدر تضيف لحد ٥ إيميلات.</Text>

      {info?.emails.map((e) => {
        const s = STATUS[e.status];
        return (
          <View key={e.id} style={styles.row}>
            <MaterialCommunityIcons name={s.icon} size={22} color={s.color} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={styles.email}>
                {e.email}
              </Text>
              <Text style={{ fontSize: 12.5, lineHeight: 18, color: s.color, fontWeight: '600' }}>{s.text}</Text>
            </View>
            {e.status !== 'active' && (
              <Pressable onPress={() => run('add', () => addEmail(e.email))} hitSlop={8} style={styles.link}>
                <Text style={styles.linkText}>{e.status === 'waiting' ? 'ابعت تاني' : 'جرّب تاني'}</Text>
              </Pressable>
            )}
            <Pressable onPress={() => run('remove', () => removeEmail(e.id))} hitSlop={10} accessibilityLabel={`حذف ${e.email}`}>
              <MaterialCommunityIcons name="trash-can-outline" size={22} color={K.inkSoft} />
            </Pressable>
          </View>
        );
      })}

      <View style={styles.addRow}>
        <TextInput
          value={email}
          onChangeText={setEmail}
          onSubmitEditing={add}
          placeholder="parent@example.com"
          placeholderTextColor={K.inkSoft}
          keyboardType="email-address"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          style={styles.input}
        />
        <Pressable onPress={add} disabled={!!busy} style={({ pressed }) => [styles.add, pressed && { transform: [{ scale: 0.96 }] }]}>
          {busy === 'add' ? <ActivityIndicator color="#fff" /> : <Text style={styles.addText}>إضافة</Text>}
        </Pressable>
      </View>

      <Text style={[styles.text, { marginTop: 16, fontWeight: '700', color: K.ink }]}>التقرير يوصل الساعة</Text>
      <View style={styles.hours}>
        {HOURS.map((h) => {
          const on = (info?.reportHour ?? 21) === h;
          return (
            <Pressable key={h} onPress={() => run('hour', () => setReportHour(h))} role="radio" aria-checked={on} style={[styles.hour, on && { backgroundColor: K.blueDeep }]}>
              <Text style={{ fontWeight: '700', fontSize: 14, color: on ? '#fff' : K.ink }}>{hourLabel(h)}</Text>
            </Pressable>
          );
        })}
      </View>

      {active && (
        <Pressable onPress={() => run('now', reportNow, 'التقرير اتبعت، بصّ على الإيميل ✅')} disabled={!!busy} style={({ pressed }) => [styles.now, pressed && { opacity: 0.8 }]}>
          {busy === 'now' ? <ActivityIndicator color={K.pinkDeep} /> : <MaterialCommunityIcons name="email-fast-outline" size={21} color={K.pinkDeep} />}
          <Text style={{ color: K.pinkDeep, fontWeight: '800', fontSize: 15 }}>ابعت تقرير النهارده دلوقتي</Text>
        </Pressable>
      )}
      {note && <Text style={[styles.note, { color: note.good ? '#1E9E72' : '#C4286F' }]}>{note.text}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 18, marginBottom: 14 },
  title: { fontSize: 18, fontWeight: '800', color: K.ink, marginBottom: 4 },
  text: { fontSize: 14, color: K.inkSoft, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: K.sky },
  email: { fontSize: 15, fontWeight: '700', color: K.ink, textAlign: 'right' },
  link: { paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: K.sky, justifyContent: 'center' },
  linkText: { fontSize: 12.5, fontWeight: '700', color: K.ink },
  addRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  input: { flex: 1, minWidth: 0, height: 46, borderRadius: 14, paddingHorizontal: 12, fontSize: 15.5, fontFamily: FONT.semibold, backgroundColor: K.sky, color: K.ink, textAlign: 'left', direction: 'ltr', outlineStyle: 'none' } as object,
  add: { backgroundColor: K.pinkDeep, borderRadius: 14, paddingHorizontal: 20, height: 46, minWidth: 84, alignItems: 'center', justifyContent: 'center' },
  addText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  hours: { flexDirection: 'row', gap: 8, marginTop: 8 },
  hour: { flex: 1, height: 38, borderRadius: 19, backgroundColor: K.sky, alignItems: 'center', justifyContent: 'center' },
  now: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 23, borderWidth: 2, borderColor: K.pinkDeep, marginTop: 16 },
  note: { fontWeight: '700', fontSize: 14, textAlign: 'center', marginTop: 10 },
});
