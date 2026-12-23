import {
  BalooBhaijaan2_400Regular,
  BalooBhaijaan2_500Medium,
  BalooBhaijaan2_600SemiBold,
  BalooBhaijaan2_700Bold,
  BalooBhaijaan2_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/baloo-bhaijaan-2';
import { DefaultTheme, ThemeProvider, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { Stack } from 'expo-router/stack';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useActivitySync, useSessionTime } from '@/lib/activity';
import { StoreProvider } from '@/lib/store';
import { usePalette } from '@/lib/theme';

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.dir = 'rtl';
  document.documentElement.lang = 'ar';
}

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Counts the child's time in the app and keeps the activity log on its way to the server. */
function Activity() {
  const path = usePathname();
  useSessionTime(!path.startsWith('/parent'));
  useActivitySync();
  return null;
}

export default function RootLayout() {
  const p = usePalette();
  const [fontsLoaded, fontError] = useFonts({
    BalooBhaijaan2_400Regular,
    BalooBhaijaan2_500Medium,
    BalooBhaijaan2_600SemiBold,
    BalooBhaijaan2_700Bold,
    BalooBhaijaan2_800ExtraBold,
  });
  const fontsReady = fontsLoaded || !!fontError;
  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync().catch(() => {});
  }, [fontsReady]);

  useEffect(() => {
    if (Platform.OS !== 'web') ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);

  if (!fontsReady) return null;
  const base = DefaultTheme;
  return (
    <SafeAreaProvider>
      <ThemeProvider value={{ ...base, colors: { ...base.colors, background: p.bg, card: p.bg, text: p.text, primary: p.accent, border: p.border } }}>
        <StoreProvider>
          <Activity />
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: p.bg } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="watch/[id]" options={{ animation: 'slide_from_bottom', contentStyle: { backgroundColor: p.bg } }} />
            <Stack.Screen name="channel/[id]" />
            <Stack.Screen name="search" options={{ animation: 'fade' }} />
            <Stack.Screen name="parent/index" options={{ presentation: 'modal' }} />
          </Stack>
        </StoreProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
