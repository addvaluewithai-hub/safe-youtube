import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { openChannel } from '@/lib/open';
import { CANDY, K, softShadow } from '@/lib/theme';
import type { Channel } from '@/lib/types';

import { Avatar } from './Avatar';
import { Text } from './Text';

/** A channel's round picture in a candy ring. Tapping it always does one thing: opens the channel. */
export function ChannelBubble({ channel, size, index, fresh = 0 }: { channel: Channel; size: number; index: number; fresh?: number }) {
  const color = CANDY[index % CANDY.length];
  return (
    <Pressable
      onPress={() => openChannel(channel.id)}
      accessibilityLabel={`افتح قناة ${channel.title}`}
      style={({ pressed }) => [{ width: size + 18, alignItems: 'center', gap: 4 }, pressed && { transform: [{ scale: 0.93 }] }]}>
      <View style={[styles.ring, softShadow, { borderColor: color, borderRadius: size }]}>
        <Avatar uri={channel.avatar} name={channel.title} size={size - 12} />
      </View>
      {fresh > 0 && (
        <View style={[styles.fresh, { backgroundColor: color }]}>
          <Text style={styles.freshText}>{fresh.toLocaleString('ar-EG')} جديد</Text>
        </View>
      )}
      <Text numberOfLines={size > 80 ? 2 : 1} style={{ color: K.ink, fontWeight: '700', fontSize: size > 80 ? 14 : 12, lineHeight: size > 80 ? 19 : 17, textAlign: 'center' }}>
        {channel.title}
      </Text>
    </Pressable>
  );
}

/** One scrolling line of channels, for Home and Search. */
export function ChannelRow({ channels }: { channels: Channel[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
      {channels.map((c, i) => (
        <ChannelBubble key={c.id} channel={c} index={i} size={66} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  ring: { borderWidth: 3, padding: 3, backgroundColor: '#fff' },
  row: { paddingHorizontal: 10, paddingBottom: 12, gap: 2 },
  fresh: { position: 'absolute', top: -4, end: 2, borderRadius: 10, paddingHorizontal: 7, borderWidth: 2, borderColor: '#fff' },
  freshText: { color: '#fff', fontWeight: '800', fontSize: 11 },
});
