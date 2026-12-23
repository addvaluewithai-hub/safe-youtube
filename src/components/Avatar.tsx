import { Image } from 'expo-image';
import { View } from 'react-native';

import { Text } from '@/components/Text';
import { CANDY } from '@/lib/theme';

export function Avatar({ uri, name, size = 36 }: { uri?: string; name?: string; size?: number }) {
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" />;
  const color = CANDY[(name?.charCodeAt(0) ?? 0) % CANDY.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.45 }}>{(name ?? '?').slice(0, 1)}</Text>
    </View>
  );
}
