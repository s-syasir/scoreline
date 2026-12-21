import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { Match } from '../api/espn';
import { C, R, visibleColor, withAlpha } from '../theme';
import { LiveDot, Logo, T, Tap } from './ui';
import { openMatch } from './MatchRow';
import { kickoff, shortDate, statusLabel } from '../lib/format';
import { sameLocalDay } from '../api/espn';
import { useIsMuted, useMuted } from '../store/muted';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

export function HeroMatch({ m, width }: { m: Match; width?: number }) {
  const hc = visibleColor(m.home.color);
  const ac = visibleColor(m.away.color);
  const live = m.state === 'in';
  const muted = useIsMuted(m.sport, m.id);
  return (
    <Tap onPress={() => openMatch(m)} onLongPress={() => useMuted.getState().toggle(m)} delayLongPress={350} style={[styles.card, width ? { width } : null]}>
      <LinearGradient
        colors={[withAlpha(hc, 0.55), withAlpha(hc, 0.08), withAlpha(ac, 0.08), withAlpha(ac, 0.55)]}
        locations={[0, 0.42, 0.58, 1]}
        start={{ x: 0, y: 0.3 }}
        end={{ x: 1, y: 0.7 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient colors={['transparent', 'rgba(7,8,11,0.65)']} style={StyleSheet.absoluteFill} />
      <View style={styles.top}>
        <T w="semibold" size={11} color="rgba(255,255,255,0.7)" numberOfLines={1} style={{ flex: 1 }}>
          {m.leagueName}
        </T>
        {muted && <MaterialCommunityIcons name="bell-off" size={13} color="rgba(255,255,255,0.7)" style={{ marginRight: 6 }} />}
        {live ? (
          <View style={styles.livePill}>
            <LiveDot size={5} color="#fff" />
            <T w="bold" size={11} color="#fff">
              {statusLabel(m)}
            </T>
          </View>
        ) : (
          <View style={styles.pill}>
            <T w="bold" size={11} color={C.text}>
              {m.state === 'pre' ? (sameLocalDay(m.date, new Date()) ? kickoff(m.date) : `${shortDate(m.date)} · ${kickoff(m.date)}`) : statusLabel(m)}
            </T>
          </View>
        )}
      </View>
      <View style={styles.mid}>
        <View style={styles.side}>
          <Logo uri={m.home.logo} size={46} label={m.home.abbr} color={m.home.color} />
          <T w="semibold" size={12.5} numberOfLines={1} style={{ marginTop: 8 }}>
            {m.home.short}
          </T>
        </View>
        <View style={{ alignItems: 'center', minWidth: 80 }}>
          {m.state === 'pre' ? (
            <T num size={22} color={C.textDim}>
              vs
            </T>
          ) : (
            <T style={{ fontFamily: 'SpaceGrotesk_700Bold' }} size={34} color={C.text}>
              {m.home.score}
              <T num size={26} color={C.textMute}>
                {'  :  '}
              </T>
              {m.away.score}
            </T>
          )}
        </View>
        <View style={styles.side}>
          <Logo uri={m.away.logo} size={46} label={m.away.abbr} color={m.away.color} />
          <T w="semibold" size={12.5} numberOfLines={1} style={{ marginTop: 8 }}>
            {m.away.short}
          </T>
        </View>
      </View>
    </Tap>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 168,
    borderRadius: R.xl,
    overflow: 'hidden',
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.lineHi,
    padding: 16,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { paddingHorizontal: 10, height: 24, borderRadius: R.pill, backgroundColor: 'rgba(255,255,255,0.12)', justifyContent: 'center' },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 24, borderRadius: R.pill, backgroundColor: C.live },
  mid: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  side: { width: 92, alignItems: 'center' },
});
