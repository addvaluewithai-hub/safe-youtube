import { Tabs } from 'expo-router/js-tabs';

import { KidsTabBar } from '@/components/KidsTabBar';
import { K } from '@/lib/theme';
import { useLayout } from '@/lib/useColumns';

export default function TabsLayout() {
  const { wide } = useLayout();
  return (
    <Tabs
      tabBar={(props) => <KidsTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: K.sky }, tabBarPosition: wide ? 'left' : 'bottom' }}>
      <Tabs.Screen name="index" options={{ title: 'الرئيسية' }} />
      <Tabs.Screen name="shorts" options={{ title: 'شورتس' }} />
      <Tabs.Screen name="channels" options={{ title: 'القنوات' }} />
      <Tabs.Screen name="you" options={{ title: 'أنا' }} />
    </Tabs>
  );
}
