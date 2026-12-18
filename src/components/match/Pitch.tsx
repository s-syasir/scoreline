import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { C, R, visibleColor } from '../../theme';
import { Card, Logo, SectionTitle, T } from '../ui';

interface P {
  id: string;
  name: string;
  jersey: string;
  pos: string;
  place: number;
  starter: boolean;
  subIn?: boolean;
  subOut?: boolean;
  goals: number;
  yellow: boolean;
  red: boolean;
  flag?: 'out' | 'doubt';
}

function depth(pos: string, hasDeepForwards: boolean) {
  const p = pos.toUpperCase();
  if (p === 'G' || p === 'GK') return 0;
  if (/^(CD|CB|LB|RB|D|LWB|RWB|SW)/.test(p)) return /WB/.test(p) ? 1.6 : 1;
  if (/^(DM|CDM)/.test(p)) return 2;
  if (/^(CM|LM|RM|M)(-|$)/.test(p)) return 3;
  if (/^(AM|CAM|LAM|RAM)/.test(p)) return 4;
  if (/^(LW|RW|LF|RF)/.test(p)) return 4.5;
  if (/^CF-(L|R)$/.test(p)) return hasDeepForwards ? 4.7 : 5;
  if (/^(F|CF|ST|S)/.test(p)) return 5;
  return 3;
}

function lateral(pos: string) {
  const p = pos.toUpperCase();
  let v = 0;
  if (/^L/.test(p)) v -= 2;
  if (/^R/.test(p)) v += 2;
  if (/-L$/.test(p)) v -= 1;
  if (/-R$/.test(p)) v += 1;
  return v;
}

export function rowsFor(starters: P[], formation?: string): P[][] {
  const gk = starters.filter((p) => depth(p.pos, false) === 0);
  const out = starters.filter((p) => depth(p.pos, false) !== 0);
  const deepF = out.some((p) => /^(F|CF|ST)$/.test(p.pos.toUpperCase())) && out.some((p) => /^CF-(L|R)$/.test(p.pos.toUpperCase()));
  const sorted = [...out].sort((a, b) => depth(a.pos, deepF) - depth(b.pos, deepF) || a.place - b.place);
  const counts = (formation ?? '').split('-').map((n) => parseInt(n, 10)).filter((n) => n > 0);
  const rows: P[][] = [];
  if (counts.length && counts.reduce((a, b) => a + b, 0) === sorted.length) {
    let i = 0;
    for (const c of counts) {
      rows.push(sorted.slice(i, i + c));
      i += c;
    }
  } else {
    const groups = new Map<number, P[]>();
    for (const p of sorted) {
      const d = Math.round(depth(p.pos, deepF));
      groups.set(d, [...(groups.get(d) ?? []), p]);
    }
    rows.push(...[...groups.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v));
  }
  return [gk.slice(0, 1), ...rows].map((r) => [...r].sort((a, b) => lateral(a.pos) - lateral(b.pos)));
}

function surname(n: string) {
  const parts = n.split(' ');
  return parts.length > 1 ? parts.slice(1).join(' ') : n;
}

export function PitchPlayer({ p, color, x, y }: { p: P; color: string; x: number; y: number }) {
  return (
    <View style={[styles.player, { left: x - 36, top: y - 17 }]}>
      <View style={[styles.shirt, { backgroundColor: color }]}>
        <T num size={12.5} color="#fff">
          {p.jersey}
        </T>
        {p.goals > 0 && (
          <View style={[styles.badge, { right: -8, top: -6 }]}>
            <MaterialCommunityIcons name="soccer" size={12} color="#fff" />
            {p.goals > 1 && (
              <T w="bold" size={9} color="#fff">
                {p.goals}
              </T>
            )}
          </View>
        )}
        {(p.yellow || p.red) && <View style={[styles.cardBadge, { backgroundColor: p.red ? C.red : C.yellow }]} />}
        {p.flag && (
          <View style={[styles.badge, { left: -9, top: -6, backgroundColor: p.flag === 'out' ? C.red : C.draw, padding: 1 }]}>
            <MaterialCommunityIcons name="medical-bag" size={10} color={p.flag === 'out' ? '#fff' : '#111'} />
          </View>
        )}
        {p.subOut && (
          <View style={[styles.badge, { left: -9, bottom: -5, backgroundColor: C.loss }]}>
            <MaterialCommunityIcons name="arrow-down" size={10} color="#fff" />
          </View>
        )}
      </View>
      <T w="semibold" size={10.5} numberOfLines={1} style={styles.pname}>
        {surname(p.name)}
      </T>
    </View>
  );
}

function parseRoster(r: any, keyEvents: any[]): { players: P[]; formation?: string; team: any } {
  const tally = new Map<string, { goals: number; yellow: boolean; red: boolean }>();
  for (const k of keyEvents ?? []) {
    const id = k.participants?.[0]?.athlete?.id;
    if (!id) continue;
    const t = tally.get(id) ?? { goals: 0, yellow: false, red: false };
    const type = k.type?.type ?? '';
    if (k.scoringPlay && !/own/i.test(type)) t.goals++;
    if (/yellow/.test(type)) t.yellow = true;
    if (/red/.test(type)) t.red = true;
    tally.set(id, t);
  }
  const players: P[] = (r.roster ?? []).map((x: any) => {
    const id = String(x.athlete?.id);
    const t = tally.get(id);
    return {
      id,
      name: x.athlete?.displayName ?? '',
      jersey: x.jersey ?? '',
      pos: x.position?.abbreviation ?? '',
      place: Number(x.formationPlace ?? 0),
      starter: !!x.starter,
      subIn: !!x.subbedIn,
      subOut: !!x.subbedOut,
      goals: t?.goals ?? 0,
      yellow: t?.yellow ?? false,
      red: t?.red ?? false,
    };
  });
  return { players, formation: r.formation, team: r.team };
}

export interface XISpot {
  id: string;
  name: string;
  jersey?: string;
  pos: string;
  place: number;
  flag?: 'out' | 'doubt';
}

// One team on a half pitch, attacking upwards.
export function TeamPitch({ spots, formation, color }: { spots: XISpot[]; formation?: string; color: string }) {
  const [w, setW] = useState(0);
  const h = w * 1.08;
  const players: P[] = spots.map((s) => ({ ...s, jersey: s.jersey ?? '', starter: true, goals: 0, yellow: false, red: false }));
  const rows = w ? rowsFor(players, formation) : [];
  const n = rows.length;
  const placed = rows.flatMap((row, ri) => {
    const y = h * (0.9 - (ri / Math.max(1, n - 1)) * 0.78);
    return row.map((p, ci) => ({ p, x: ((ci + 1) / (row.length + 1)) * w, y }));
  });
  return (
    <View style={{ backgroundColor: C.pitch }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <View style={{ height: h }}>
          <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
            {Array.from({ length: 6 }).map((_, i) => (
              <Rect key={i} x={0} y={(i * h) / 6} width={w} height={h / 12} fill="rgba(255,255,255,0.018)" />
            ))}
            <Rect x={10} y={-10} width={w - 20} height={h} stroke={C.pitchLine} strokeWidth={1.5} fill="none" rx={4} />
            <Circle cx={w / 2} cy={0} r={w * 0.13} stroke={C.pitchLine} strokeWidth={1.5} fill="none" />
            <Rect x={w * 0.2} y={h - 10 - h * 0.17} width={w * 0.6} height={h * 0.17} stroke={C.pitchLine} strokeWidth={1.5} fill="none" />
            <Rect x={w * 0.37} y={h - 10 - h * 0.065} width={w * 0.26} height={h * 0.065} stroke={C.pitchLine} strokeWidth={1.5} fill="none" />
          </Svg>
          {placed.map(({ p, x, y }) => (
            <PitchPlayer key={p.id} p={p} color={color} x={x} y={y} />
          ))}
        </View>
      )}
    </View>
  );
}

export function Lineups({ rosters, keyEvents, homeId }: { rosters: any[]; keyEvents: any[]; homeId: string }) {
  const [w, setW] = useState(0);
  const home = rosters.find((r) => String(r.team?.id) === homeId) ?? rosters[0];
  const away = rosters.find((r) => r !== home) ?? rosters[1];
  const H = useMemo(() => (home ? parseRoster(home, keyEvents) : null), [home, keyEvents]);
  const A = useMemo(() => (away ? parseRoster(away, keyEvents) : null), [away, keyEvents]);
  if (!H || !A || !H.players.some((p) => p.starter)) {
    return (
      <Card style={{ padding: 24, alignItems: 'center' }}>
        <MaterialCommunityIcons name="account-group-outline" size={32} color={C.textMute} />
        <T color={C.textDim} style={{ marginTop: 8 }}>
          Lineups appear about an hour before kickoff.
        </T>
      </Card>
    );
  }
  const height = w * 1.45;
  const half = height / 2;
  const place = (rows: P[][], top: boolean) => {
    const out: { p: P; x: number; y: number }[] = [];
    const n = rows.length;
    rows.forEach((row, ri) => {
      const frac = 0.07 + (ri / Math.max(1, n - 1)) * 0.76;
      const y = top ? frac * half : height - frac * half;
      row.forEach((p, ci) => {
        const fx = (ci + 1) / (row.length + 1);
        out.push({ p, x: top ? w - fx * w : fx * w, y });
      });
    });
    return out;
  };
  const hc = visibleColor(home.team?.color);
  let ac = visibleColor(away.team?.color);
  if (ac.toLowerCase() === hc.toLowerCase()) ac = visibleColor(away.team?.alternateColor);
  const hp = place(rowsFor(H.players.filter((p) => p.starter), H.formation), false);
  const ap = place(rowsFor(A.players.filter((p) => p.starter), A.formation), true);
  const bench = (x: ReturnType<typeof parseRoster>) => x.players.filter((p) => !p.starter);
  return (
    <View style={{ gap: 14 }}>
      <Card>
        <View style={styles.formRow}>
          <Logo uri={A.team?.logo ?? A.team?.logos?.[0]?.href} size={20} label={A.team?.abbreviation} />
          <T w="bold" size={13} style={{ flex: 1 }}>
            {A.team?.displayName}
          </T>
          <T num size={13} color={C.textDim}>
            {A.formation}
          </T>
        </View>
        <View style={{ backgroundColor: C.pitch }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          {w > 0 && (
            <View style={{ height }}>
              <Svg width={w} height={height} style={StyleSheet.absoluteFill}>
                {Array.from({ length: 8 }).map((_, i) => (
                  <Rect key={i} x={0} y={(i * height) / 8} width={w} height={height / 16} fill="rgba(255,255,255,0.018)" />
                ))}
                <Rect x={10} y={10} width={w - 20} height={height - 20} stroke={C.pitchLine} strokeWidth={1.5} fill="none" rx={4} />
                <Line x1={10} y1={half} x2={w - 10} y2={half} stroke={C.pitchLine} strokeWidth={1.5} />
                <Circle cx={w / 2} cy={half} r={w * 0.13} stroke={C.pitchLine} strokeWidth={1.5} fill="none" />
                <Rect x={w * 0.22} y={10} width={w * 0.56} height={height * 0.13} stroke={C.pitchLine} strokeWidth={1.5} fill="none" />
                <Rect x={w * 0.22} y={height - 10 - height * 0.13} width={w * 0.56} height={height * 0.13} stroke={C.pitchLine} strokeWidth={1.5} fill="none" />
                <Rect x={w * 0.38} y={10} width={w * 0.24} height={height * 0.05} stroke={C.pitchLine} strokeWidth={1.5} fill="none" />
                <Rect x={w * 0.38} y={height - 10 - height * 0.05} width={w * 0.24} height={height * 0.05} stroke={C.pitchLine} strokeWidth={1.5} fill="none" />
              </Svg>
              {ap.map(({ p, x, y }) => (
                <PitchPlayer key={'a' + p.id} p={p} color={ac} x={x} y={y} />
              ))}
              {hp.map(({ p, x, y }) => (
                <PitchPlayer key={'h' + p.id} p={p} color={hc} x={x} y={y} />
              ))}
            </View>
          )}
        </View>
        <View style={styles.formRow}>
          <Logo uri={H.team?.logo ?? H.team?.logos?.[0]?.href} size={20} label={H.team?.abbreviation} />
          <T w="bold" size={13} style={{ flex: 1 }}>
            {H.team?.displayName}
          </T>
          <T num size={13} color={C.textDim}>
            {H.formation}
          </T>
        </View>
      </Card>
      <SectionTitle>Substitutes</SectionTitle>
      <Card style={{ flexDirection: 'row', padding: 14, gap: 14 }}>
        {[H, A].map((x, i) => (
          <View key={i} style={{ flex: 1, gap: 10 }}>
            {bench(x).map((p) => (
              <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T num size={12} color={C.textMute} style={{ width: 20, textAlign: 'right' }}>
                  {p.jersey}
                </T>
                <T size={12.5} numberOfLines={1} color={p.subIn ? C.text : C.textDim} style={{ flex: 1 }}>
                  {p.name}
                </T>
                {p.subIn && <MaterialCommunityIcons name="arrow-up" size={13} color={C.win} />}
                {p.goals > 0 && <MaterialCommunityIcons name="soccer" size={12} color={C.text} />}
              </View>
            ))}
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  formRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, backgroundColor: C.cardHi },
  player: { position: 'absolute', width: 72, alignItems: 'center' },
  shirt: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  pname: {
    marginTop: 3,
    color: '#fff',
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowRadius: 4,
    maxWidth: 72,
  },
  badge: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    borderRadius: R.pill,
    paddingHorizontal: 2,
    paddingVertical: 1,
  },
  cardBadge: { position: 'absolute', right: -5, bottom: -3, width: 8, height: 11, borderRadius: 2 },
});
