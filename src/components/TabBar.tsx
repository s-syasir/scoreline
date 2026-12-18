import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { C, R } from '../theme';
import { T, Tap } from './ui';

const ICONS: Record<string, [string, string]> = {
  index: ['scoreboard', 'scoreboard-outline'],
  news: ['newspaper-variant', 'newspaper-variant-outline'],
  following: ['star-four-points', 'star-four-points-outline'],
  settings: ['bell-ring', 'bell-outline'],
};

export const TAB_BAR_SPACE = 96;

export function TabBar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  const n = state.routes.length;
  const slot = w / n;
  const x = useSharedValue(0);
  useEffect(() => {
    x.value = withSpring(state.index * slot, { damping: 18, stiffness: 190, mass: 0.8 });
  }, [state.index, slot, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }], width: slot }));

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.bar} onLayout={(e) => setW(e.nativeEvent.layout.width - 12)}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(16,18,24,0.96)' }]} />
        {w > 0 && (
          <Animated.View style={[styles.pill, pill]}>
            <View style={styles.pillInner} />
          </Animated.View>
        )}
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const { options } = descriptors[route.key];
          const [on, off] = ICONS[route.name] ?? ['circle', 'circle-outline'];
          return (
            <Tap
              key={route.key}
              scaleTo={0.9}
              onPress={() => {
                if (focused) return;
                Haptics.selectionAsync();
                navigateToTab(route.key);
              }}
              style={styles.item}
            >
              <MaterialCommunityIcons name={(focused ? on : off) as any} size={22} color={focused ? C.accent : C.textMute} />
              <T w={focused ? 'bold' : 'medium'} size={10.5} color={focused ? C.text : C.textMute} style={{ marginTop: 3 }}>
                {String(options.title ?? route.name)}
              </T>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  bar: {
    flexDirection: 'row',
    height: 64,
    borderRadius: R.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: C.lineHi,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  pill: { position: 'absolute', left: 6, top: 6, bottom: 6, paddingHorizontal: 4 },
  pillInner: { flex: 1, borderRadius: R.lg, backgroundColor: 'rgba(184,243,74,0.10)', borderWidth: 1, borderColor: 'rgba(184,243,74,0.18)' },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', height: '100%' },
});
