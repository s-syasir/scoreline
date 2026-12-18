import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, PressableProps, StyleProp, StyleSheet, Text, TextProps, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { C, F, R, visibleColor } from '../theme';

const APressable = Animated.createAnimatedComponent(Pressable);

export function Tap({
  children,
  style,
  scaleTo = 0.97,
  haptic,
  onPress,
  ...rest
}: PressableProps & { style?: StyleProp<ViewStyle>; scaleTo?: number; haptic?: boolean; children?: React.ReactNode }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <APressable
      {...rest}
      onPressIn={(e) => {
        s.value = withSpring(scaleTo, { damping: 18, stiffness: 420 });
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.value = withSpring(1, { damping: 14, stiffness: 300 });
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) Haptics.selectionAsync();
        onPress?.(e);
      }}
      style={[style, a]}
    >
      {children}
    </APressable>
  );
}

export function T({ style, w = 'medium', size = 14, color = C.text, num, ...rest }: TextProps & { w?: keyof typeof F; size?: number; color?: string; num?: boolean }) {
  return (
    <Text
      {...rest}
      style={[{ fontFamily: num ? F.num : F[w], fontSize: size, color, includeFontPadding: false }, style]}
    />
  );
}

export function Logo({ uri, size = 24, label, color, round }: { uri?: string; size?: number; label?: string; color?: string; round?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!uri || failed) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: round ? size / 2 : size * 0.3,
          backgroundColor: visibleColor(color),
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <T w="bold" size={size * 0.36} color="#fff">
          {(label ?? '?').slice(0, 3).toUpperCase()}
        </T>
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={{ width: size, height: size, borderRadius: round ? size / 2 : 0 }}
      contentFit="contain"
      transition={180}
      cachePolicy="memory-disk"
      onError={() => setFailed(true)}
    />
  );
}

export function LiveDot({ size = 7, color = C.live }: { size?: number; color?: string }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1, false);
  }, [p]);
  const ring = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 1], [0.7, 0]),
    transform: [{ scale: interpolate(p.value, [0, 1], [1, 2.8]) }],
  }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: color }, ring]} />
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: color }} />
    </View>
  );
}

// Reanimated's entering animations can stay at opacity 0 for cards mounted during app startup.
export function Rise({ delay = 0, children, style }: { delay?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) }));
  }, []);
  const a = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: (1 - v.value) * 14 }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

export function Skeleton({ w, h, r = 8, style }: { w: number | `${number}%`; h: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const x = useSharedValue(0);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    x.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.quad) }), -1, false);
  }, [x]);
  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(x.value, [0, 1], [-width, width]) }] }));
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[{ width: w, height: h, borderRadius: r, backgroundColor: C.cardHi, overflow: 'hidden' }, style]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, sweep]}>
        <LinearGradient
          colors={['transparent', 'rgba(255,255,255,0.06)', 'transparent']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Chip({
  label,
  active,
  onPress,
  icon,
  count,
  tone = 'accent',
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: React.ReactNode;
  count?: number;
  tone?: 'accent' | 'live';
}) {
  const bg = active ? (tone === 'live' ? C.live : C.accent) : C.card;
  const fg = active ? (tone === 'live' ? '#fff' : C.accentInk) : C.textDim;
  return (
    <Tap onPress={onPress} haptic style={[styles.chip, { backgroundColor: bg, borderColor: active ? bg : C.line }]}>
      {icon}
      <T w="semibold" size={13} color={fg}>
        {label}
      </T>
      {count != null && count > 0 && (
        <View style={[styles.count, { backgroundColor: active ? 'rgba(0,0,0,0.18)' : C.cardHi }]}>
          <T w="bold" size={11} color={fg}>
            {count}
          </T>
        </View>
      )}
    </Tap>
  );
}

export function Segmented({ tabs, index, onChange }: { tabs: string[]; index: number; onChange: (i: number) => void }) {
  const [widths, setWidths] = useState<number[]>([]);
  const [xs, setXs] = useState<number[]>([]);
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  useEffect(() => {
    if (xs[index] != null) {
      x.value = withSpring(xs[index], { damping: 20, stiffness: 220 });
      w.value = withSpring(widths[index], { damping: 20, stiffness: 220 });
    }
  }, [index, xs, widths, x, w]);
  const ind = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }], width: w.value }));
  return (
    <View style={styles.seg}>
      <Animated.View style={[styles.segInd, ind]} />
      {tabs.map((t, i) => (
        <Pressable
          key={t}
          onLayout={(e) => {
            const { x: lx, width } = e.nativeEvent.layout;
            setXs((p) => Object.assign([...p], { [i]: lx }));
            setWidths((p) => Object.assign([...p], { [i]: width }));
          }}
          onPress={() => {
            Haptics.selectionAsync();
            onChange(i);
          }}
          style={[styles.segItem, tabs.length > 4 && { paddingHorizontal: 6 }]}
        >
          <T w={i === index ? 'bold' : 'medium'} size={tabs.length > 4 ? 12.5 : 13} color={i === index ? C.text : C.textMute}>
            {t}
          </T>
        </Pressable>
      ))}
    </View>
  );
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      <T w="bold" size={12} color={C.textMute} style={{ letterSpacing: 1.2, textTransform: 'uppercase' }}>
        {children}
      </T>
      {right}
    </View>
  );
}

export function Empty({ icon, title, body, action }: { icon?: React.ReactNode; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <View style={styles.empty}>
      {icon}
      <T w="bold" size={18} style={{ marginTop: 14, textAlign: 'center' }}>
        {title}
      </T>
      {body && (
        <T size={14} color={C.textDim} style={{ marginTop: 6, textAlign: 'center', lineHeight: 20 }}>
          {body}
        </T>
      )}
      {action && <View style={{ marginTop: 18 }}>{action}</View>}
    </View>
  );
}

export function Button({ label, onPress, kind = 'primary', icon }: { label: string; onPress?: () => void; kind?: 'primary' | 'ghost'; icon?: React.ReactNode }) {
  const primary = kind === 'primary';
  return (
    <Tap
      haptic
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 18,
        paddingVertical: 12,
        borderRadius: R.pill,
        backgroundColor: primary ? C.accent : C.cardHi,
        borderWidth: primary ? 0 : 1,
        borderColor: C.lineHi,
        alignSelf: 'center',
      }}
    >
      {icon}
      <T w="bold" size={14} color={primary ? C.accentInk : C.text}>
        {label}
      </T>
    </Tap>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 34,
    borderRadius: R.pill,
    borderWidth: 1,
  },
  count: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  seg: { flexDirection: 'row', backgroundColor: C.card, borderRadius: R.pill, padding: 4, borderWidth: 1, borderColor: C.line },
  segInd: { position: 'absolute', top: 4, bottom: 4, left: 0, borderRadius: R.pill, backgroundColor: C.cardHi, borderWidth: 1, borderColor: C.lineHi },
  segItem: { paddingHorizontal: 14, height: 32, alignItems: 'center', justifyContent: 'center', flexGrow: 1 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 10, marginTop: 6 },
  empty: { alignItems: 'center', paddingHorizontal: 36, paddingVertical: 48 },
});
