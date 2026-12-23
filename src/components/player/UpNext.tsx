import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';

import { ACCENT } from '@/lib/theme';
import type { Video } from '@/lib/types';

/** End-of-video card with a countdown, shown instead of YouTube's own end screen. */
export function UpNext({ video, onPlay, onCancel, seconds = 8 }: { video: Video; onPlay: () => void; onCancel: () => void; seconds?: number }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) {
      onPlay();
      return;
    }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left, onPlay]);

  return (
    <View style={[StyleSheet.absoluteFill, styles.wrap]}>
      <Text style={styles.label}>التالي خلال {left}</Text>
      <View style={styles.row}>
        <Image source={{ uri: video.thumbnail }} style={styles.thumb} contentFit="cover" />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={styles.title}>{video.title}</Text>
          <Text numberOfLines={1} style={styles.sub}>{video.channelTitle}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Pressable onPress={onCancel} style={[styles.btn, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
          <Text style={styles.btnText}>إلغاء</Text>
        </Pressable>
        <Pressable onPress={onPlay} style={[styles.btn, { backgroundColor: ACCENT }]}>
          <Text style={styles.btnText}>شغّل دلوقتي</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: 'rgba(0,0,0,0.88)', alignItems: 'center', justifyContent: 'center', padding: 16, gap: 10 },
  label: { color: '#ddd', fontSize: 13 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center', maxWidth: 420 },
  thumb: { width: 120, aspectRatio: 16 / 9, borderRadius: 6 },
  title: { color: '#fff', fontSize: 14, fontWeight: '600' },
  sub: { color: '#bbb', fontSize: 12, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 12 },
  btn: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: 18 },
  btnText: { color: '#fff', fontWeight: '700' },
});
