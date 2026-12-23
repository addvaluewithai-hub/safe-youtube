import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { K, softShadow } from '@/lib/theme';
import { RAIL_WIDTH, TAB_BAR_HEIGHT, useLayout } from '@/lib/useColumns';

import { whenHidden } from './Chrome';
import { Text } from './Text';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
const LOOK: Record<string, { on: IconName; off: IconName; color: string }> = {
  index: { on: 'home-heart', off: 'home-outline', color: K.pinkDeep },
  shorts: { on: 'lightning-bolt', off: 'lightning-bolt-outline', color: '#F5B400' },
  channels: { on: 'television-classic', off: 'television-classic', color: K.blueDeep },
  you: { on: 'star-face', off: 'star-outline', color: '#9B7BFF' },
};

/** Phone: a bar at the bottom that slides away while scrolling. Wide screens: a rail at the side. */
export function KidsTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { wide } = useLayout();

  const items = state.routes.map((route, i) => {
    const focused = state.index === i;
    const look = LOOK[route.name] ?? LOOK.index;
    const label = String(descriptors[route.key].options.title ?? route.name);
    const press = () => {
      const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !e.defaultPrevented) navigateToTab(route.key);
    };
    return (
      <Pressable
        key={route.key}
        onPress={press}
        role="tab"
        aria-selected={focused}
        accessibilityLabel={label}
        style={({ pressed }) => [wide ? styles.railItem : styles.item, pressed && { transform: [{ scale: 0.93 }] }]}>
        <View style={[styles.pill, focused && { backgroundColor: look.color }]}>
          <MaterialCommunityIcons name={focused ? look.on : look.off} size={25} color={focused ? '#fff' : K.inkSoft} />
        </View>
        <Text style={{ fontSize: 12.5, fontWeight: '700', color: focused ? K.ink : K.inkSoft }}>{label}</Text>
      </Pressable>
    );
  });

  if (wide)
    return (
      <View style={[styles.rail, softShadow, { paddingTop: insets.top + 12 }]}>
        {items}
      </View>
    );

  const height = TAB_BAR_HEIGHT + insets.bottom;
  return (
    <Animated.View style={[styles.bar, softShadow, { height, paddingBottom: insets.bottom, transform: [{ translateY: whenHidden(height + 12) }] }]}>
      {items}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 20, flexDirection: 'row', backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  rail: { width: RAIL_WIDTH, backgroundColor: '#fff', alignItems: 'center', zIndex: 20 },
  railItem: { width: RAIL_WIDTH, height: 72, alignItems: 'center', justifyContent: 'center' },
  pill: { borderRadius: 16, paddingHorizontal: 15, paddingVertical: 2 },
});
