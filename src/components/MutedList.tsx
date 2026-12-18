import React, { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { MutedEvent } from '../../modules/live-tracker';
import { LiveTracker } from '../lib/tracker';
import { C, R } from '../theme';
import { Card, SectionTitle, T, Tap } from './ui';
import { dayLabel, kickoff } from '../lib/format';

function when(ms: number) {
  if (!ms) return '';
  const d = new Date(ms);
  return `${dayLabel(d)} · ${kickoff(d.toISOString())}`;
}

export function MutedList() {
  const [items, setItems] = useState<MutedEvent[]>([]);

  const load = useCallback(() => {
    LiveTracker?.getMuted().then(setItems).catch(() => {});
  }, []);

  useFocusEffect(load);
  // Muting happens from a notification while the app is in the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && load());
    return () => sub.remove();
  }, [load]);

  const unmute = async (key: string) => {
    setItems((xs) => xs.filter((x) => x.key !== key));
    await LiveTracker?.unmute(key).catch(() => {});
    LiveTracker?.syncNow().catch(() => {});
  };

  if (!items.length) return null;
  return (
    <View style={{ paddingHorizontal: 16, marginBottom: 18 }}>
      <SectionTitle>Muted</SectionTitle>
      <Card>
        {items.map((m, i) => (
          <View key={m.key} style={[styles.row, i < items.length - 1 && styles.divider]}>
            <View style={styles.icon}>
              <MaterialCommunityIcons name="bell-off-outline" size={18} color={C.textMute} />
            </View>
            <Tap
              scaleTo={0.985}
              style={{ flex: 1 }}
              onPress={() => m.league && router.push({ pathname: '/match/[sport]/[league]/[id]', params: { sport: m.sport, league: m.league, id: m.id } })}
            >
              <T w="semibold" size={14} numberOfLines={1}>
                {m.label || 'Match'}
              </T>
              <T size={12} color={C.textMute} style={{ marginTop: 2 }}>
                {when(m.date)}
              </T>
            </Tap>
            <Tap haptic onPress={() => unmute(m.key)} style={styles.unmute}>
              <MaterialCommunityIcons name="bell-ring-outline" size={14} color={C.accentInk} />
              <T w="bold" size={12.5} color={C.accentInk}>
                Unmute
              </T>
            </Tap>
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  icon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
  unmute: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.accent, borderRadius: R.pill, paddingHorizontal: 12, height: 32 },
});
