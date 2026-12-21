import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppState } from 'react-native';
// Per-weight imports, since the package roots bundle every weight into the APK.
import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { C } from '../theme';
import { useTrackerSync } from '../hooks/useTrackerSync';
import { useAutoBackup } from '../hooks/useAutoBackup';

SplashScreen.preventAutoHideAsync();
SystemUI.setBackgroundColorAsync(C.bg);

const qc = new QueryClient({
  defaultOptions: { queries: { retry: 2, refetchOnWindowFocus: true, gcTime: 30 * 60_000 } },
});

AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));

function Root() {
  useTrackerSync();
  useAutoBackup();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: C.bg },
        animation: 'fade_from_bottom',
        animationDuration: 260,
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="match/[sport]/[league]/[id]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="team/[sport]/[league]/[id]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="league/[sport]/[league]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="article/[id]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="following" options={{ animation: 'slide_from_right' }} />
    </Stack>
  );
}

export default function Layout() {
  const [loaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });
  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);
  if (!loaded) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <QueryClientProvider client={qc}>
        <StatusBar style="light" />
        <Root />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
