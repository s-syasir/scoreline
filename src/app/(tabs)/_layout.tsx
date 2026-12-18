import React from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabBar } from '../../components/TabBar';
import { C } from '../../theme';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Tabs
        tabBar={(p) => <TabBar {...p} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg }, animation: 'shift' }}
      >
        <Tabs.Screen name="index" options={{ title: 'Matches' }} />
        <Tabs.Screen name="news" options={{ title: 'News' }} />
        <Tabs.Screen name="following" options={{ title: 'Following' }} />
        <Tabs.Screen name="settings" options={{ title: 'Alerts' }} />
      </Tabs>
      <LinearGradient
        pointerEvents="none"
        colors={[C.bg, 'rgba(7,8,11,0.85)', 'rgba(7,8,11,0)']}
        locations={[0, 0.6, 1]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 14 }}
      />
    </View>
  );
}
