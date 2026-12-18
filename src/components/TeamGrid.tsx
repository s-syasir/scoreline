import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { getTeams, TeamLite } from '../api/espn';
import { C, R } from '../theme';
import { Logo, Skeleton, T, Tap } from './ui';
import { teamKey, useFollow } from '../store/follow';
import { ensureNotificationPermission } from '../lib/tracker';

export function useLeagueTeams(sport: string, league: string, enabled = true) {
  return useQuery({ queryKey: ['teams', sport, league], queryFn: () => getTeams(sport, league), staleTime: 24 * 3600_000, enabled });
}

export function TeamChip({ t, sport, league, compact }: { t: TeamLite; sport: string; league: string; compact?: boolean }) {
  const on = useFollow((s) => !!s.teams[teamKey(sport, t.id)]);
  const toggle = useFollow((s) => s.toggleTeam);
  return (
    <Tap
      scaleTo={0.94}
      onPress={() => {
        Haptics.impactAsync(on ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
        if (!on) ensureNotificationPermission();
        toggle({ sport, league, ...t });
      }}
      onLongPress={() => router.push({ pathname: '/team/[sport]/[league]/[id]', params: { sport, league, id: t.id } })}
      style={[styles.chip, compact && { width: '31%' }, on && styles.chipOn]}
    >
      <Logo uri={t.logo} size={compact ? 30 : 36} label={t.abbr} color={t.color} />
      <T w={on ? 'bold' : 'medium'} size={11.5} numberOfLines={1} color={on ? C.text : C.textDim} style={{ marginTop: 7, maxWidth: '100%' }}>
        {t.short}
      </T>
      {on && (
        <Animated.View entering={ZoomIn.springify().damping(12)} style={styles.star}>
          <MaterialCommunityIcons name="star-four-points" size={11} color={C.accentInk} />
        </Animated.View>
      )}
    </Tap>
  );
}

export function TeamGrid({ sport, league, filter = '' }: { sport: string; league: string; filter?: string }) {
  const q = useLeagueTeams(sport, league);
  const list = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (q.data ?? []).filter((t) => !f || t.name.toLowerCase().includes(f) || t.abbr?.toLowerCase().includes(f));
  }, [q.data, filter]);
  if (q.isLoading) {
    return (
      <View style={styles.grid}>
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} w="31%" h={86} r={16} />
        ))}
      </View>
    );
  }
  if (q.isError) return <T color={C.textMute} style={{ padding: 12 }}>Couldn't load teams.</T>;
  return (
    <View>
      <T size={11.5} color={C.textMute} style={{ marginBottom: 10, marginLeft: 2 }}>
        Tap to follow · long-press to open
      </T>
      <View style={styles.grid}>
        {list.map((t) => (
          <TeamChip key={t.id} t={t} sport={sport} league={league} compact />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-start' },
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: R.md,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
  },
  chipOn: { borderColor: 'rgba(184,243,74,0.55)', backgroundColor: 'rgba(184,243,74,0.07)' },
  star: { position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
});
