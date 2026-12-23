import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ImageStyle } from 'react-native';

import { Text } from '@/components/Text';
import { openVideo } from '@/lib/open';
import { CANDY, softShadow } from '@/lib/theme';
import type { Video } from '@/lib/types';

/** The tall cover of a Short. Falls back to the ordinary thumbnail (its middle is the same picture). */
export function ShortCover({ video, style }: { video: Video; style?: StyleProp<ImageStyle> }) {
  const [plain, setPlain] = useState(false);
  return (
    <Image
      source={{ uri: plain ? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg` : video.thumbnail }}
      onError={() => setPlain(true)}
      style={style ?? StyleSheet.absoluteFill}
      contentFit="cover"
      transition={200}
    />
  );
}

export function ShortCard({ video, from, index = 0 }: { video: Video; from?: string; index?: number }) {
  return (
    <Pressable
      onPress={() => openVideo(video, from)}
      accessibilityLabel={video.title}
      style={({ pressed }) => [styles.card, softShadow, { backgroundColor: CANDY[index % CANDY.length] }, pressed && { transform: [{ scale: 0.96 }] }]}>
      <ShortCover video={video} />
      <LinearGradient colors={['transparent', 'rgba(59,52,112,0.9)']} style={styles.shade} />
      <View style={styles.play}>
        <MaterialCommunityIcons name="lightning-bolt" size={18} color="#fff" />
      </View>
      <View style={{ padding: 10 }}>
        <Text numberOfLines={2} style={styles.title}>
          {video.title}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, aspectRatio: 9 / 15, borderRadius: 22, overflow: 'hidden', borderWidth: 3, borderColor: '#fff', justifyContent: 'flex-end' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '45%' },
  play: { position: 'absolute', top: 8, right: 8, width: 30, height: 30, borderRadius: 15, backgroundColor: '#F5B400', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontWeight: '700', fontSize: 13.5, lineHeight: 19 },
});
