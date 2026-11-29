import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';
import { View } from 'react-native';

import { FONT, K, softShadow } from '@/lib/theme';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
const icon = (on: IconName, off: IconName, tint: string) =>
  function TabIcon({ focused }: { focused: boolean; color: ColorValue }) {
    return (
      <View style={{ backgroundColor: focused ? tint : 'transparent', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 2 }}>
        <MaterialCommunityIcons name={focused ? on : off} size={24} color={focused ? '#fff' : K.inkSoft} />
      </View>
    );
  };

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: K.sky },
        tabBarActiveTintColor: K.ink,
        tabBarInactiveTintColor: K.inkSoft,
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopWidth: 0,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          height: 68,
          paddingTop: 6,
          ...softShadow,
        },
        tabBarLabelStyle: { fontSize: 12, fontFamily: FONT.bold },
      }}>
      <Tabs.Screen name="index" options={{ title: 'الرئيسية', tabBarIcon: icon('home-heart', 'home-outline', K.pinkDeep) }} />
      <Tabs.Screen name="subscriptions" options={{ title: 'القنوات', tabBarIcon: icon('television-classic', 'television-classic', K.blueDeep) }} />
      <Tabs.Screen name="you" options={{ title: 'أنا', tabBarIcon: icon('star-face', 'star-outline', '#9B7BFF') }} />
    </Tabs>
  );
}
