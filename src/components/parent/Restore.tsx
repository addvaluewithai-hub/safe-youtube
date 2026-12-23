import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RoundBtn } from '@/components/TopBar';
import { Text } from '@/components/Text';
import { askRestore, restore } from '@/lib/activity';
import { useStore } from '@/lib/store';
import { FONT, K, softShadow } from '@/lib/theme';

import { errorText } from './Reports';

/** The app's data was wiped, or this is a new phone: a code sent to a parent's email brings the family back. */
export function Restore({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const { applyBackup } = useStore();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const go = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      if (!asked) {
        await askRestore(email.trim());
        setAsked(true);
      } else {
        const f = await restore(email.trim(), code.trim());
        applyBackup(f.childName, f.backup);
        onDone();
      }
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: K.sky }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, maxWidth: 520, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
      <RoundBtn icon="arrow-right" color={K.ink} onPress={onCancel} label="رجوع" />
      <View style={[styles.card, softShadow]}>
        <MaterialCommunityIcons name="cloud-download-outline" size={46} color={K.blueDeep} style={{ alignSelf: 'center' }} />
        <Text style={styles.title}>استرجاع بالإيميل</Text>
        <Text style={styles.text}>{asked ? 'لو الإيميل ده متسجّل عندنا هيوصله كود من ٦ أرقام. اكتبه هنا.' : 'اكتب إيميل من اللي بيوصلهم التقرير اليومي، وهنرجّع القنوات والسجل على الجهاز ده.'}</Text>
        <TextInput
          key={asked ? 'code' : 'email'}
          autoFocus
          value={asked ? code : email}
          onChangeText={asked ? (t) => setCode(t.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/\D/g, '').slice(0, 6)) : setEmail}
          onSubmitEditing={go}
          placeholder={asked ? '000000' : 'parent@example.com'}
          placeholderTextColor={K.inkSoft}
          inputMode={asked ? 'numeric' : 'email'}
          autoComplete={asked ? 'one-time-code' : 'email'}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, asked && { fontSize: 26, letterSpacing: 8, textAlign: 'center' }]}
        />
        {err && <Text style={styles.err}>{err}</Text>}
        <Pressable onPress={go} disabled={busy} style={({ pressed }) => [styles.btn, pressed && { transform: [{ scale: 0.97 }] }]}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{asked ? 'استرجاع' : 'ابعت الكود'}</Text>}
        </Pressable>
        {asked && (
          <Pressable onPress={() => (setAsked(false), setCode(''), setErr(null))} hitSlop={8} style={{ alignSelf: 'center', marginTop: 12 }}>
            <Text style={{ color: K.inkSoft, fontWeight: '700' }}>غيّر الإيميل أو ابعت كود جديد</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 26, padding: 20, marginTop: 14 },
  title: { fontSize: 21, fontWeight: '800', color: K.ink, textAlign: 'center', marginTop: 6 },
  text: { fontSize: 14.5, color: K.inkSoft, lineHeight: 23, textAlign: 'center', marginTop: 4 },
  input: { height: 52, borderRadius: 16, paddingHorizontal: 14, fontSize: 16.5, fontFamily: FONT.semibold, backgroundColor: K.sky, color: K.ink, textAlign: 'left', direction: 'ltr', marginTop: 16, outlineStyle: 'none' } as object,
  err: { color: '#C4286F', fontWeight: '700', textAlign: 'center', marginTop: 10 },
  btn: { backgroundColor: K.pinkDeep, borderRadius: 25, height: 50, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 16.5 },
});
