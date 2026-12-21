import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { Match, Side } from '../api/espn';
import { C, F } from '../theme';
import { LiveDot, Logo, T, Tap } from './ui';
import { statusLabel } from '../lib/format';
import { useFollow, teamKey } from '../store/follow';
import { useIsMuted, useMuted } from '../store/muted';

export function openMatch(m: Match) {
  router.push({ pathname: '/match/[sport]/[league]/[id]', params: { sport: m.sport, league: m.league, id: m.id, d: m.date } });
}

function TeamLine({ side, m, dim, followed }: { side: Side; m: Match; dim: boolean; followed: boolean }) {
  const showScore = m.state !== 'pre' && side.score != null;
  return (
    <View style={styles.teamLine}>
      <Logo uri={side.logo} size={20} label={side.abbr} color={side.color} />
      <T
        w={side.winner ? 'bold' : 'medium'}
        size={14.5}
        numberOfLines={1}
        color={dim ? C.textDim : C.text}
        style={{ flex: 1 }}
      >
        {side.short}
      </T>
      {side.reds > 0 && (
        <View style={styles.redRow}>
          {Array.from({ length: Math.min(side.reds, 3) }).map((_, i) => (
            <View key={i} style={styles.redCard} />
          ))}
        </View>
      )}
      {followed && <MaterialCommunityIcons name="star-four-points" size={11} color={C.accent} />}
      {showScore && (
        <T
          style={{ fontFamily: side.winner || m.state === 'in' ? F.numBold : F.num, minWidth: 22, textAlign: 'right' }}
          size={16}
          color={m.state === 'in' ? C.text : dim ? C.textMute : C.text}
        >
          {side.score}
        </T>
      )}
    </View>
  );
}

function SpecialRow({ m }: { m: Match }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <T w="semibold" size={14.5} numberOfLines={1}>
        {m.kind === 'race' ? `${m.subtitle} · ${m.home.name}` : m.title}
      </T>
      {m.kind === 'race' && m.podium?.length ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {m.podium.map((p) => (
            <View key={p.pos} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <T num size={12} color={p.pos === 1 ? C.accent : C.textMute}>
                P{p.pos}
              </T>
              {p.flag && <Logo uri={p.flag} size={12} round />}
              <T size={12} color={C.textDim} numberOfLines={1}>
                {p.name}
              </T>
            </View>
          ))}
        </View>
      ) : (
        <T size={12.5} color={C.textDim} numberOfLines={1}>
          {m.kind === 'race' ? m.venue ?? '' : m.subtitle}
        </T>
      )}
    </View>
  );
}

export const MatchRow = memo(function MatchRow({ m, last }: { m: Match; last?: boolean }) {
  const teams = useFollow((s) => s.teams);
  const live = m.state === 'in';
  const post = m.state === 'post';
  const label = statusLabel(m);
  const fh = !!teams[teamKey(m.sport, m.home.id)];
  const fa = !!teams[teamKey(m.sport, m.away.id)];
  const homeDim = post && m.away.winner === true;
  const awayDim = post && m.home.winner === true;
  const muted = useIsMuted(m.sport, m.id);
  return (
    <Tap onPress={() => openMatch(m)} onLongPress={() => useMuted.getState().toggle(m)} delayLongPress={350} scaleTo={0.985} style={[styles.row, !last && styles.divider]}>
      {live && <View style={styles.liveBar} />}
      <View style={styles.status}>
        {live ? (
          <>
            <LiveDot size={6} />
            <T w="bold" size={12} color={C.live} numberOfLines={2} style={{ marginTop: 5, textAlign: 'center' }}>
              {label}
            </T>
          </>
        ) : (
          <T w={post ? 'semibold' : 'medium'} size={12} color={post ? C.textMute : C.textDim} numberOfLines={2} style={{ textAlign: 'center' }}>
            {label}
          </T>
        )}
        {muted && <MaterialCommunityIcons name="bell-off" size={12} color={C.textMute} style={{ marginTop: 4 }} />}
      </View>
      {m.kind === 'team' ? (
        <View style={{ flex: 1, gap: 9 }}>
          {m.sport === 'soccer' ? (
            <>
              <TeamLine side={m.home} m={m} dim={homeDim} followed={fh} />
              <TeamLine side={m.away} m={m} dim={awayDim} followed={fa} />
            </>
          ) : (
            <>
              <TeamLine side={m.away} m={m} dim={awayDim} followed={fa} />
              <TeamLine side={m.home} m={m} dim={homeDim} followed={fh} />
            </>
          )}
        </View>
      ) : (
        <SpecialRow m={m} />
      )}
    </Tap>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingRight: 16, paddingLeft: 4 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  liveBar: { position: 'absolute', left: 0, top: 14, bottom: 14, width: 3, borderRadius: 2, backgroundColor: C.live },
  status: { width: 62, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  teamLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  redRow: { flexDirection: 'row', gap: 2 },
  redCard: { width: 7, height: 10, borderRadius: 1.5, backgroundColor: C.red },
});
