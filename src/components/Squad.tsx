import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { Injury, Slot, Squad, SquadPlayer, Unit } from '../api/squad';
import { C, withAlpha } from '../theme';
import { Card, SectionTitle, T, Tap } from './ui';
import { TeamPitch } from './match/Pitch';
import { shortDate } from '../lib/format';

const toneColor = (i?: Injury) => (i?.tone === 'out' ? C.red : C.draw);

export function InjuryTag({ i, small }: { i: Injury; small?: boolean }) {
  const c = toneColor(i);
  return (
    <View style={[styles.tag, { backgroundColor: withAlpha(c, 0.16) }, small && { paddingHorizontal: 4, paddingVertical: 1 }]}>
      <T w="black" size={small ? 8.5 : 9.5} color={c} style={{ letterSpacing: 0.4 }}>
        {i.tag}
      </T>
    </View>
  );
}

function Avatar({ p, size, color }: { p: SquadPlayer; size: number; color: string }) {
  const [failed, setFailed] = useState(false);
  const ring = p.injury ? toneColor(p.injury) : color;
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, borderColor: ring, backgroundColor: withAlpha(color, 0.35) }]}>
        {p.headshot && !failed ? (
          <Image source={{ uri: p.headshot }} style={{ width: size * 1.3, height: size * 0.95, marginTop: size * 0.12 }} contentFit="cover" onError={() => setFailed(true)} />
        ) : (
          <T num size={size * 0.36} color="#fff">
            {p.jersey ?? p.pos}
          </T>
        )}
      </View>
      {p.injury && (
        <View style={[styles.medBadge, { backgroundColor: toneColor(p.injury) }]}>
          <MaterialCommunityIcons name="medical-bag" size={9} color={p.injury.tone === 'out' ? '#fff' : '#111'} />
        </View>
      )}
    </View>
  );
}

function surname(p: SquadPlayer) {
  const parts = p.name.split(' ');
  return parts.length > 1 ? parts.slice(1).join(' ') : p.name;
}

function Spot({ s, color, x, y }: { s: Slot; color: string; x: number; y: number }) {
  return (
    <View style={[styles.spot, { left: x - 40, top: y - 24 }]}>
      <Avatar p={s.player} size={40} color={color} />
      <T w="semibold" size={10.5} numberOfLines={1} style={styles.spotName}>
        {surname(s.player)}
      </T>
      <T w="bold" size={8.5} color="rgba(255,255,255,0.6)" style={{ letterSpacing: 0.5 }}>
        {s.player.injury ? s.player.injury.tag : s.pos}
      </T>
    </View>
  );
}

const COURT_XY: Record<string, [number, number]> = { PG: [0.5, 0.13], SG: [0.84, 0.33], SF: [0.16, 0.33], PF: [0.28, 0.68], C: [0.68, 0.74] };

function Court({ slots, color }: { slots: Slot[]; color: string }) {
  const [w, setW] = useState(0);
  const h = w * 0.92;
  const line = { stroke: C.pitchLine, strokeWidth: 1.5, fill: 'none' };
  const fallback: [number, number][] = [[0.5, 0.13], [0.84, 0.33], [0.16, 0.33], [0.28, 0.68], [0.68, 0.74]];
  return (
    <View style={{ backgroundColor: '#1A140E' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <View style={{ height: h }}>
          <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
            {Array.from({ length: 10 }).map((_, i) => (
              <Rect key={i} x={(i * w) / 10} y={0} width={w / 20} height={h} fill="rgba(255,255,255,0.015)" />
            ))}
            <Rect x={w * 0.33} y={h * 0.5} width={w * 0.34} height={h * 0.5} {...line} />
            <Circle cx={w / 2} cy={h * 0.5} r={w * 0.12} {...line} />
            <Path d={`M ${w * 0.06} ${h} L ${w * 0.06} ${h * 0.7} A ${w * 0.46} ${w * 0.46} 0 0 1 ${w * 0.94} ${h * 0.7} L ${w * 0.94} ${h}`} {...line} />
            <Circle cx={w / 2} cy={h * 0.91} r={w * 0.025} stroke={withAlpha(C.draw, 0.6)} strokeWidth={2} fill="none" />
            <Line x1={w * 0.44} y1={h * 0.95} x2={w * 0.56} y2={h * 0.95} stroke={C.pitchLine} strokeWidth={2} />
            <Line x1={0} y1={1} x2={w} y2={1} stroke={C.pitchLine} strokeWidth={1.5} />
            <Circle cx={w / 2} cy={0} r={w * 0.12} {...line} />
          </Svg>
          {slots.map((s, i) => {
            const [fx, fy] = COURT_XY[s.pos.toUpperCase()] ?? fallback[i % 5];
            return <Spot key={s.player.id} s={s} color={color} x={fx * w} y={fy * h} />;
          })}
        </View>
      )}
    </View>
  );
}

const DIAMOND_XY: Record<string, [number, number]> = {
  P: [0.5, 0.56], SP: [0.5, 0.56], C: [0.5, 0.9], '1B': [0.8, 0.52], '2B': [0.66, 0.36], SS: [0.34, 0.36], '3B': [0.2, 0.52],
  LF: [0.16, 0.15], CF: [0.5, 0.08], RF: [0.84, 0.15], DH: [0.13, 0.88],
};

function Diamond({ slots, color }: { slots: Slot[]; color: string }) {
  const [w, setW] = useState(0);
  const h = w * 1.02;
  const line = { stroke: C.pitchLine, strokeWidth: 1.5, fill: 'none' };
  const home = [w * 0.5, h * 0.86];
  const b1 = [w * 0.72, h * 0.64];
  const b2 = [w * 0.5, h * 0.42];
  const b3 = [w * 0.28, h * 0.64];
  return (
    <View style={{ backgroundColor: C.pitch }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <View style={{ height: h }}>
          <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
            <Path d={`M ${home[0]} ${home[1]} L ${w * -0.1} ${h * 0.0} M ${home[0]} ${home[1]} L ${w * 1.1} ${h * 0.0}`} {...line} />
            <Path d={`M ${w * 0.02} ${h * 0.19} Q ${w * 0.5} ${h * -0.12} ${w * 0.98} ${h * 0.19}`} {...line} />
            <Path d={`M ${home[0]} ${home[1]} L ${b1[0]} ${b1[1]} L ${b2[0]} ${b2[1]} L ${b3[0]} ${b3[1]} Z`} fill="rgba(160,110,60,0.22)" stroke={C.pitchLine} strokeWidth={1.5} />
            <Circle cx={w / 2} cy={h * 0.64} r={w * 0.045} fill="rgba(160,110,60,0.3)" />
            {[b1, b2, b3].map(([x, y], i) => (
              <Rect key={i} x={x - 5} y={y - 5} width={10} height={10} fill="rgba(255,255,255,0.7)" transform={`rotate(45 ${x} ${y})`} />
            ))}
          </Svg>
          {slots.map((s) => {
            const [fx, fy] = DIAMOND_XY[s.pos.toUpperCase()] ?? [0.87, 0.88];
            return <Spot key={s.pos + s.player.id} s={s} color={color} x={fx * w} y={fy * h} />;
          })}
        </View>
      )}
    </View>
  );
}

function PlayerLine({ p, pos, next, meta, color }: { p: SquadPlayer; pos?: string; next?: SquadPlayer; meta?: string; color: string }) {
  return (
    <View style={styles.line}>
      {pos != null && (
        <T w="bold" size={10.5} color={C.textMute} style={{ width: 34, letterSpacing: 0.4 }} numberOfLines={1}>
          {pos}
        </T>
      )}
      <Avatar p={p} size={34} color={color} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T w="semibold" size={13.5} numberOfLines={1} style={{ flexShrink: 1 }}>
            {p.name}
          </T>
          {p.injury && <InjuryTag i={p.injury} small />}
        </View>
        <T size={11.5} color={C.textMute} numberOfLines={1} style={{ marginTop: 2 }}>
          {[p.jersey && `#${p.jersey}`, pos == null && p.pos, meta, next && `Next: ${next.short}${next.injury ? ` (${next.injury.tag})` : ''}`].filter(Boolean).join(' · ')}
        </T>
      </View>
    </View>
  );
}

function UnitCard({ u, color }: { u: Unit; color: string }) {
  return (
    <View style={{ gap: 0 }}>
      <SectionTitle>{u.title}</SectionTitle>
      <Card>
        {u.rows.map((row, ri) => (
          <View key={ri} style={[ri < u.rows.length - 1 && styles.div]}>
            {row.length === 1 && !u.rowLabels ? (
              <PlayerLine p={row[0].player} pos={row[0].pos} next={row[0].next} color={color} />
            ) : (
              <View style={styles.tiles}>
                {u.rowLabels && (
                  <T w="black" size={10.5} color={C.textMute} style={{ width: 44 }}>
                    {u.rowLabels[ri]}
                  </T>
                )}
                {row.map((s) => (
                  <View key={s.pos + s.player.id} style={styles.tile}>
                    <Avatar p={s.player} size={36} color={color} />
                    <T w="semibold" size={11.5} numberOfLines={1} style={{ marginTop: 5 }}>
                      {surname(s.player)}
                    </T>
                    <T w="bold" size={9} color={s.player.injury ? toneColor(s.player.injury) : C.textMute} style={{ marginTop: 1, letterSpacing: 0.4 }}>
                      {s.player.injury ? s.player.injury.tag : s.pos}
                    </T>
                  </View>
                ))}
              </View>
            )}
          </View>
        ))}
      </Card>
    </View>
  );
}

function InjuryRow({ p, color }: { p: SquadPlayer; color: string }) {
  const i = p.injury!;
  const back = i.returnDate ? `Expected back ${shortDate(i.returnDate + 'T12:00:00')}` : undefined;
  return (
    <View style={[styles.line, { alignItems: 'flex-start' }]}>
      <Avatar p={p} size={34} color={color} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T w="semibold" size={13.5} numberOfLines={1} style={{ flexShrink: 1 }}>
            {p.name}
          </T>
          <InjuryTag i={i} />
        </View>
        <T size={12} color={C.textDim} style={{ marginTop: 3 }}>
          {[i.status, i.detail, back].filter(Boolean).join(' · ')}
        </T>
        {i.comment && (
          <T size={11.5} color={C.textMute} numberOfLines={2} style={{ marginTop: 3, lineHeight: 16 }}>
            {i.comment}
          </T>
        )}
      </View>
    </View>
  );
}

function InjuryCard({ players, title, color }: { players: SquadPlayer[]; title: string; color: string }) {
  const [open, setOpen] = useState(players.length <= 6);
  const shown = open ? players : players.slice(0, 5);
  return (
    <View>
      <SectionTitle right={<T size={12} color={C.textMute}>{players.length}</T>}>{title}</SectionTitle>
      <Card>
        {shown.map((p, i) => (
          <View key={p.id} style={i < shown.length - 1 && styles.div}>
            <InjuryRow p={p} color={color} />
          </View>
        ))}
        {!open && (
          <Tap onPress={() => setOpen(true)} style={styles.more}>
            <T w="semibold" size={12.5} color={C.accent}>
              Show all {players.length}
            </T>
          </Tap>
        )}
      </Card>
    </View>
  );
}

function BenchCard({ title, players, color, soccer }: { title: string; players: SquadPlayer[]; color: string; soccer: boolean }) {
  const [open, setOpen] = useState(players.length <= 12);
  const shown = open ? players : players.slice(0, 10);
  return (
    <View>
      <SectionTitle right={<T size={12} color={C.textMute}>{players.length}</T>}>{title}</SectionTitle>
      <Card>
        {shown.map((p, i) => (
          <View key={p.id} style={i < shown.length - 1 && styles.div}>
            <PlayerLine p={p} color={color} meta={soccer && p.apps != null ? `${p.apps} apps${p.starts ? `, ${p.starts} starts` : ''}` : undefined} />
          </View>
        ))}
        {!open && (
          <Tap onPress={() => setOpen(true)} style={styles.more}>
            <T w="semibold" size={12.5} color={C.accent}>
              Show all {players.length}
            </T>
          </Tap>
        )}
      </Card>
    </View>
  );
}

export function SquadView({ squad, color, sport }: { squad: Squad; color: string; sport: string }) {
  const soccer = sport === 'soccer';
  const field =
    squad.view === 'pitch' && squad.pitch ? (
      <TeamPitch
        color={color}
        formation={squad.formation}
        spots={squad.pitch.map((s) => ({ id: s.player.id, name: s.player.name, jersey: s.player.jersey, pos: s.pos, place: s.place, flag: s.player.injury?.tone }))}
      />
    ) : squad.view === 'court' && squad.court ? (
      <Court slots={squad.court} color={color} />
    ) : squad.view === 'diamond' && squad.diamond ? (
      <Diamond slots={squad.diamond} color={color} />
    ) : null;
  const rotating = (squad.pitch ?? []).filter((s) => s.starts < (squad.sample ?? 0)).sort((a, b) => a.starts - b.starts).slice(0, 3);
  const title = soccer ? 'Usual starting XI' : sport === 'basketball' ? 'Starting 5' : sport === 'baseball' ? 'Starting lineup' : 'Starters';
  return (
    <View style={{ gap: 14 }}>
      {field && (
        <Card>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <T w="bold" size={14}>
                {title}
              </T>
              <T size={11.5} color={C.textMute} style={{ marginTop: 2 }}>
                {squad.note}
              </T>
            </View>
            {squad.formation && (
              <T num size={15} color={C.textDim}>
                {squad.formation}
              </T>
            )}
          </View>
          {field}
          {rotating.length > 0 && (
            <View style={styles.foot}>
              <T size={11} color={C.textMute} numberOfLines={1}>
                Rotating: {rotating.map((s) => `${surname(s.player)} ${s.starts}/${squad.sample}`).join(' · ')}
              </T>
            </View>
          )}
        </Card>
      )}
      {squad.units.map((u) => (
        <UnitCard key={u.title} u={u} color={color} />
      ))}
      {squad.injured.length > 0 && <InjuryCard players={squad.injured} title={soccer ? 'Availability' : 'Injuries'} color={color} />}
      {!squad.hasInjuryData && (
        <View style={styles.notice}>
          <MaterialCommunityIcons name="information-outline" size={16} color={C.textMute} />
          <T size={11.5} color={C.textMute} style={{ flex: 1, lineHeight: 16 }}>
            ESPN doesn't publish football injury reports. Regulars missing from the last matchday squad are flagged ABSENT instead.
          </T>
        </View>
      )}
      {squad.bench.map((g) => (
        <BenchCard key={g.title} title={g.title} players={g.players} color={color} soccer={soccer} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5 },
  avatar: { borderWidth: 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  medBadge: { position: 'absolute', left: -3, top: -3, width: 15, height: 15, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: C.card },
  spot: { position: 'absolute', width: 80, alignItems: 'center' },
  spotName: { marginTop: 3, color: '#fff', textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 4, maxWidth: 80 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14, paddingVertical: 10 },
  tiles: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12 },
  tile: { flex: 1, alignItems: 'center' },
  div: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, backgroundColor: C.cardHi },
  foot: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: C.cardHi },
  more: { alignItems: 'center', paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  notice: { flexDirection: 'row', gap: 8, paddingHorizontal: 6 },
});

