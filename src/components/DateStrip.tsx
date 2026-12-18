import React, { useEffect, useMemo, useRef } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { C, R } from '../theme';
import { T, Tap } from './ui';
import { dayLabel } from '../lib/format';

const ITEM_W = 58;
const GAP = 8;
const RANGE = 10;

export function DateStrip({ value, onChange }: { value: Date; onChange: (d: Date) => void }) {
  const ref = useRef<FlatList<Date>>(null);
  const { width } = useWindowDimensions();
  const ready = useRef(false);
  const centered = useRef(false);
  const days = useMemo(() => {
    const t = new Date();
    t.setHours(12, 0, 0, 0);
    return Array.from({ length: RANGE * 2 + 1 }, (_, i) => {
      const d = new Date(t);
      d.setDate(t.getDate() + i - RANGE);
      return d;
    });
  }, []);
  const idx = days.findIndex((d) => d.toDateString() === value.toDateString());

  useEffect(() => {
    if (!ready.current) {
      ready.current = true;
      return;
    }
    if (idx >= 0) ref.current?.scrollToIndex({ index: idx, viewPosition: 0.5, animated: true });
  }, [idx]);

  return (
    <FlatList
      ref={ref}
      horizontal
      data={days}
      keyExtractor={(d) => d.toDateString()}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, gap: GAP }}
      getItemLayout={(_, i) => ({ length: ITEM_W + GAP, offset: 16 + i * (ITEM_W + GAP), index: i })}
      onContentSizeChange={() => {
        if (centered.current) return;
        centered.current = true;
        ref.current?.scrollToOffset({ offset: Math.max(0, 16 + RANGE * (ITEM_W + GAP) - width / 2 + ITEM_W / 2), animated: false });
      }}
      renderItem={({ item, index }) => {
        const sel = index === idx;
        const today = index === RANGE;
        return (
          <Tap haptic onPress={() => onChange(item)} style={[styles.day, sel && styles.sel]}>
            <T w="semibold" size={11} color={sel ? C.accentInk : today ? C.accent : C.textMute} style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
              {dayLabel(item).slice(0, today ? 5 : 3)}
            </T>
            <T num size={19} color={sel ? C.accentInk : C.text} style={{ marginTop: 3 }}>
              {item.getDate()}
            </T>
            {today && !sel && <View style={styles.todayDot} />}
          </Tap>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  day: {
    width: ITEM_W,
    height: 62,
    borderRadius: R.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
  },
  sel: { backgroundColor: C.accent, borderColor: C.accent },
  todayDot: { position: 'absolute', bottom: 6, width: 4, height: 4, borderRadius: 2, backgroundColor: C.accent },
});
