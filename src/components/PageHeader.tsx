import React from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { C, R, visibleColor, withAlpha } from '../theme';
import { Logo, T, Tap } from './ui';

export function FollowButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Tap
      onPress={() => {
        onPress();
        Haptics.impactAsync(on ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }}
      style={[styles.follow, on ? { backgroundColor: 'rgba(255,255,255,0.1)', borderColor: C.lineHi } : { backgroundColor: C.accent, borderColor: C.accent }]}
    >
      <MaterialCommunityIcons name={on ? 'check' : 'plus'} size={16} color={on ? C.text : C.accentInk} />
      <T w="bold" size={13} color={on ? C.text : C.accentInk}>
        {on ? 'Following' : 'Follow'}
      </T>
    </Tap>
  );
}

export function BellButton({ on, onPress, disabled }: { on: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Tap
      haptic
      disabled={disabled}
      onPress={onPress}
      style={[styles.bell, { opacity: disabled ? 0.35 : 1 }, on && { backgroundColor: C.violetSoft, borderColor: 'rgba(139,124,255,0.4)' }]}
    >
      <MaterialCommunityIcons name={on ? 'bell-ring' : 'bell-outline'} size={18} color={on ? C.violet : C.textDim} />
    </Tap>
  );
}

export function PageHeader({
  title,
  subtitle,
  logo,
  color,
  tile,
  right,
}: {
  title: string;
  subtitle?: string;
  logo?: string;
  color?: string;
  tile?: boolean;
  right?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const c = visibleColor(color ?? C.violet);
  return (
    <View>
      <LinearGradient colors={[withAlpha(c, 0.55), withAlpha(c, 0.12), C.bg]} style={StyleSheet.absoluteFill} />
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 12 }}>
        <Tap haptic onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.back}>
          <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
        </Tap>
      </View>
      <View style={styles.body}>
        <View style={[styles.logo, tile && { backgroundColor: 'rgba(255,255,255,0.94)' }]}>
          <Logo uri={logo} size={58} label={title} color={color} />
        </View>
        <View style={{ flex: 1 }}>
          <T w="black" size={24} numberOfLines={2} style={{ letterSpacing: -0.5 }}>
            {title}
          </T>
          {subtitle && (
            <T size={13} color={C.textDim} style={{ marginTop: 3 }} numberOfLines={2}>
              {subtitle}
            </T>
          )}
        </View>
      </View>
      {right && <View style={styles.actions}>{right}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  body: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingTop: 14 },
  logo: { width: 80, height: 80, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: C.line },
  actions: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 6, alignItems: 'center' },
  follow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, height: 40, borderRadius: R.pill, borderWidth: 1 },
  bell: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: C.line },
});

// The status-bar-high spacer keeps the tabs readable once they stick to the top.
export function StickyTabs({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={{ backgroundColor: C.bg, paddingTop: insets.top, paddingHorizontal: 16, paddingBottom: 12 }}>{children}</View>;
}
