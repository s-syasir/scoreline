import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGrad, Line, Path, Stop } from 'react-native-svg';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import type { Match, Side, StandingGroup } from '../../api/espn';
import { TABLE_COLS } from '../../api/espn';
import { C, F, R, visibleColor, withAlpha } from '../../theme';
import { Card, Logo, SectionTitle, T, Tap } from '../ui';
import { longDate, kickoff } from '../../lib/format';

/* ---------- Soccer timeline ---------- */

function EventIcon({ type }: { type: string }) {
  if (/goal|penalty---scored/.test(type)) return <MaterialCommunityIcons name="soccer" size={16} color={C.text} />;
  if (/red/.test(type)) return <View style={[styles.cardIcon, { backgroundColor: C.red }]} />;
  if (/yellow/.test(type)) return <View style={[styles.cardIcon, { backgroundColor: C.yellow }]} />;
  if (/substitution/.test(type)) return <MaterialCommunityIcons name="swap-vertical" size={16} color={C.win} />;
  if (/penalty---missed|penalty---saved/.test(type)) return <MaterialCommunityIcons name="close-circle-outline" size={16} color={C.loss} />;
  if (/var/.test(type)) return <MaterialCommunityIcons name="monitor-eye" size={15} color={C.violet} />;
  return <MaterialCommunityIcons name="circle-small" size={16} color={C.textMute} />;
}

const KEEP = /goal|penalty|card|substitution|halftime|end-regular-time|var|own/;

export function Timeline({ events, m }: { events: any[]; m: Match }) {
  const list = (events ?? []).filter((e) => KEEP.test(e.type?.type ?? ''));
  if (!list.length) return null;
  let h = 0;
  let a = 0;
  const rows = list.map((e) => {
    const type = e.type?.type ?? '';
    const isHome = String(e.team?.id) === m.home.id;
    if (e.scoringPlay) {
      if (isHome) h++;
      else a++;
    }
    return { e, type, isHome, score: e.scoringPlay ? `${h} - ${a}` : null };
  });
  return (
    <Card style={{ paddingVertical: 8 }}>
      {rows.reverse().map(({ e, type, isHome, score }, i) => {
        if (/halftime|end-regular-time/.test(type)) {
          return (
            <View key={e.id ?? i} style={styles.divider}>
              <View style={styles.divLine} />
              <T w="bold" size={11} color={C.textMute} style={{ letterSpacing: 1 }}>
                {/halftime/.test(type) ? 'HALF TIME' : 'FULL TIME'}
              </T>
              <View style={styles.divLine} />
            </View>
          );
        }
        const main = e.participants?.[0]?.athlete?.displayName ?? e.shortText ?? e.type?.text;
        const second = e.participants?.[1]?.athlete?.displayName;
        const isSub = /substitution/.test(type);
        const content = (
          <View style={{ flex: 1, alignItems: isHome ? 'flex-end' : 'flex-start' }}>
            <View style={{ flexDirection: isHome ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, maxWidth: '100%' }}>
              <EventIcon type={type} />
              <T w={e.scoringPlay ? 'bold' : 'semibold'} size={13.5} numberOfLines={1} style={{ flexShrink: 1 }}>
                {main}
              </T>
              {score && (
                <View style={styles.scoreChip}>
                  <T num size={11.5} color={C.accentInk}>
                    {score}
                  </T>
                </View>
              )}
            </View>
            {second && (
              <T size={11.5} color={C.textMute} numberOfLines={1} style={{ marginTop: 2 }}>
                {isSub ? `Off: ${second}` : `Assist: ${second}`}
              </T>
            )}
            {/penalty/.test(type) && !second && (
              <T size={11.5} color={C.textMute} style={{ marginTop: 2 }}>
                Penalty
              </T>
            )}
          </View>
        );
        return (
          <Animated.View entering={FadeIn.delay(i * 25)} key={e.id ?? i} style={styles.tlRow}>
            {isHome ? content : <View style={{ flex: 1 }} />}
            <View style={styles.minute}>
              <T num size={12} color={e.scoringPlay ? C.accent : C.textDim}>
                {e.clock?.displayValue || '-'}
              </T>
            </View>
            {!isHome ? content : <View style={{ flex: 1 }} />}
          </Animated.View>
        );
      })}
    </Card>
  );
}

/* ---------- Team stat comparison ---------- */

const PREFERRED = ['Possession', 'SHOTS', 'ON GOAL', 'Corner Kicks', 'Fouls', 'Offsides', 'Saves', 'Yellow Cards', 'Red Cards'];

function num(v?: string) {
  if (!v) return NaN;
  const m = v.match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : NaN;
}

function Bar({ value, total, color, align }: { value: number; total: number; color: string; align: 'left' | 'right' }) {
  const p = useSharedValue(0);
  React.useEffect(() => {
    p.value = withDelay(80, withTiming(total > 0 ? value / total : 0, { duration: 700 }));
  }, [value, total, p]);
  const st = useAnimatedStyle(() => ({ width: `${p.value * 100}%` }));
  return (
    <View style={[styles.barTrack, { alignItems: align === 'left' ? 'flex-end' : 'flex-start' }]}>
      <Animated.View style={[styles.barFill, { backgroundColor: color }, st]} />
    </View>
  );
}

export function StatCompare({ teams, m }: { teams: any[]; m: Match }) {
  const ht = teams.find((t) => String(t.team?.id) === m.home.id) ?? teams[0];
  const at = teams.find((t) => t !== ht) ?? teams[1];
  if (!ht?.statistics?.length || !at?.statistics?.length) return <NoData text="Stats show up once the game starts." />;
  const amap = new Map<string, any>(at.statistics.map((s: any) => [s.name ?? s.label, s]));
  let rows = ht.statistics
    .map((s: any) => ({ label: s.label ?? s.name, h: s.displayValue, a: amap.get(s.name ?? s.label)?.displayValue }))
    .filter((r: any) => r.a != null && !Number.isNaN(num(r.h)) && !Number.isNaN(num(r.a)) && !/%$|Pct|Percentage/i.test(r.label));
  if (m.sport === 'soccer') {
    rows = rows
      .filter((r: any) => PREFERRED.includes(r.label))
      .sort((x: any, y: any) => PREFERRED.indexOf(x.label) - PREFERRED.indexOf(y.label));
  }
  const hc = visibleColor(m.home.color);
  let ac = visibleColor(m.away.color);
  if (ac === hc) ac = visibleColor(m.away.altColor);
  const pos = rows.find((r: any) => r.label === 'Possession');
  return (
    <View style={{ gap: 12 }}>
      {pos && (
        <Card style={{ padding: 16 }}>
          <T w="bold" size={12} color={C.textMute} style={{ textAlign: 'center', letterSpacing: 1 }}>
            POSSESSION
          </T>
          <View style={styles.possRow}>
            <View style={[styles.poss, { flex: num(pos.h), backgroundColor: hc, borderTopLeftRadius: 10, borderBottomLeftRadius: 10 }]}>
              <T num size={15} color="#fff">
                {Math.round(num(pos.h))}%
              </T>
            </View>
            <View style={[styles.poss, { flex: num(pos.a), backgroundColor: ac, borderTopRightRadius: 10, borderBottomRightRadius: 10, alignItems: 'flex-end' }]}>
              <T num size={15} color="#fff">
                {Math.round(num(pos.a))}%
              </T>
            </View>
          </View>
        </Card>
      )}
      <Card style={{ padding: 16, gap: 16 }}>
        {rows
          .filter((r: any) => r !== pos)
          .map((r: any) => {
            const h = num(r.h);
            const a = num(r.a);
            const tot = Math.abs(h) + Math.abs(a);
            const hWin = h > a;
            const aWin = a > h;
            return (
              <View key={r.label}>
                <View style={styles.statHead}>
                  <T num size={14} color={hWin ? C.text : C.textDim} style={hWin && { fontFamily: F.numBold }}>
                    {r.h}
                  </T>
                  <T w="medium" size={12.5} color={C.textDim} style={{ textTransform: 'capitalize' }}>
                    {String(r.label).toLowerCase()}
                  </T>
                  <T num size={14} color={aWin ? C.text : C.textDim} style={aWin && { fontFamily: F.numBold }}>
                    {r.a}
                  </T>
                </View>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 7 }}>
                  <Bar value={Math.abs(h)} total={tot} color={hWin ? hc : withAlpha(hc, 0.35)} align="left" />
                  <Bar value={Math.abs(a)} total={tot} color={aWin ? ac : withAlpha(ac, 0.35)} align="right" />
                </View>
              </View>
            );
          })}
      </Card>
    </View>
  );
}

/* ---------- Line score ---------- */

export function LineScore({ m }: { m: Match }) {
  const hl = m.home.linescores ?? [];
  const al = m.away.linescores ?? [];
  const n = Math.max(hl.length, al.length);
  if (!n) return null;
  const label = (i: number) => {
    if (m.sport === 'basketball' || m.sport === 'football') return i < 4 ? `Q${i + 1}` : `OT${i > 4 ? i - 3 : ''}`;
    if (m.sport === 'hockey') return i < 3 ? `P${i + 1}` : i === 3 ? 'OT' : 'SO';
    return String(i + 1);
  };
  const row = (s: Side, ls: string[]) => (
    <View style={styles.lsRow}>
      <View style={styles.lsTeam}>
        <Logo uri={s.logo} size={18} label={s.abbr} color={s.color} />
        <T w="bold" size={13}>
          {s.abbr}
        </T>
      </View>
      {Array.from({ length: n }).map((_, i) => (
        <T key={i} num size={13} color={C.textDim} style={styles.lsCell}>
          {ls[i] ?? '-'}
        </T>
      ))}
      <T style={[styles.lsCell, { fontFamily: F.numBold }]} size={14} color={s.winner ? C.accent : C.text}>
        {s.score}
      </T>
    </View>
  );
  return (
    <Card style={{ padding: 14 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ flex: 1 }}>
          <View style={styles.lsRow}>
            <View style={styles.lsTeam} />
            {Array.from({ length: n }).map((_, i) => (
              <T key={i} w="semibold" size={11} color={C.textMute} style={styles.lsCell}>
                {label(i)}
              </T>
            ))}
            <T w="bold" size={11} color={C.textMute} style={styles.lsCell}>
              {m.sport === 'baseball' ? 'R' : 'T'}
            </T>
          </View>
          {row(m.away, al)}
          {row(m.home, hl)}
        </View>
      </ScrollView>
    </Card>
  );
}

/* ---------- Win probability ---------- */

export function WinProb({ data, m }: { data: any[]; m: Match }) {
  const [w, setW] = useState(0);
  if (!data?.length || data.length < 3) return null;
  const H = 120;
  const pts = data.map((d, i) => [(i / (data.length - 1)) * w, (1 - d.homeWinPercentage) * H] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${w},${H / 2} L0,${H / 2} Z`;
  const last = data[data.length - 1].homeWinPercentage;
  const hc = visibleColor(m.home.color);
  const ac = visibleColor(m.away.color);
  return (
    <Card style={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Logo uri={m.home.logo} size={18} label={m.home.abbr} />
          <T num size={15}>{Math.round(last * 100)}%</T>
        </View>
        <T w="bold" size={12} color={C.textMute} style={{ letterSpacing: 1 }}>
          WIN PROBABILITY
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T num size={15}>{Math.round((1 - last) * 100)}%</T>
          <Logo uri={m.away.logo} size={18} label={m.away.abbr} />
        </View>
      </View>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: H }}>
        {w > 0 && (
          <Svg width={w} height={H}>
            <Defs>
              <SvgGrad id="wp" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={hc} stopOpacity="0.55" />
                <Stop offset="0.5" stopColor={hc} stopOpacity="0.02" />
                <Stop offset="0.5" stopColor={ac} stopOpacity="0.02" />
                <Stop offset="1" stopColor={ac} stopOpacity="0.55" />
              </SvgGrad>
            </Defs>
            <Line x1={0} y1={H / 2} x2={w} y2={H / 2} stroke={C.lineHi} strokeDasharray="4 4" />
            <Path d={area} fill="url(#wp)" />
            <Path d={line} stroke={C.text} strokeWidth={1.8} fill="none" />
          </Svg>
        )}
      </View>
    </Card>
  );
}

/* ---------- Scoring plays (US sports) ---------- */

export function ScoringPlays({ plays, m }: { plays: any[]; m: Match }) {
  if (!plays?.length) return null;
  return (
    <Card>
      {plays.map((p, i) => {
        const home = String(p.team?.id) === m.home.id;
        const side = home ? m.home : m.away;
        return (
          <View key={p.id ?? i} style={[styles.playRow, i < plays.length - 1 && styles.rowDiv]}>
            <Logo uri={side.logo} size={26} label={side.abbr} color={side.color} />
            <View style={{ flex: 1 }}>
              <T size={13} numberOfLines={3} style={{ lineHeight: 18 }}>
                {p.text}
              </T>
              <T size={11.5} color={C.textMute} style={{ marginTop: 3 }}>
                {p.type?.text ? `${p.type.text} · ` : ''}
                {p.period?.displayValue ?? `P${p.period?.number}`} {p.clock?.displayValue ?? ''}
              </T>
            </View>
            <View style={styles.playScore}>
              <T num size={13} color={!home ? C.text : C.textMute}>
                {p.awayScore}
              </T>
              <T num size={13} color={C.textMute}>
                -
              </T>
              <T num size={13} color={home ? C.text : C.textMute}>
                {p.homeScore}
              </T>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/* ---------- Leaders ---------- */

export function Leaders({ leaders, m }: { leaders: any[]; m: Match }) {
  if (!leaders?.length || !leaders[0]?.leaders) return null;
  const home = leaders.find((l) => String(l.team?.id) === m.home.id) ?? leaders[0];
  const away = leaders.find((l) => l !== home) ?? leaders[1];
  const cats: any[] = (home?.leaders ?? []).slice(0, 4);
  const pick = (team: any, name: string) => team?.leaders?.find((c: any) => c.name === name)?.leaders?.[0];
  return (
    <Card style={{ padding: 14, gap: 14 }}>
      {cats.map((c) => {
        const hl = pick(home, c.name);
        const al = pick(away, c.name);
        return (
          <View key={c.name}>
            <T w="bold" size={11} color={C.textMute} style={{ textAlign: 'center', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 }}>
              {c.displayName}
            </T>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {[hl, al].map((l, i) => (
                <View key={i} style={[styles.leader, i === 1 && { flexDirection: 'row-reverse' }]}>
                  <Logo uri={l?.athlete?.headshot?.href} size={40} round label={l?.athlete?.shortName} />
                  <View style={{ flex: 1, alignItems: i === 1 ? 'flex-end' : 'flex-start' }}>
                    <T w="semibold" size={12.5} numberOfLines={1}>
                      {l?.athlete?.shortName ?? '-'}
                    </T>
                    <T size={11.5} color={C.textDim} numberOfLines={2} style={{ textAlign: i === 1 ? 'right' : 'left' }}>
                      {l?.displayValue ?? ''}
                    </T>
                  </View>
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/* ---------- Box score ---------- */

export function BoxScore({ players, m }: { players: any[]; m: Match }) {
  const [team, setTeam] = useState(0);
  if (!players?.length) return <NoData text="Box score appears once the game starts." />;
  const ordered = [...players].sort((a, b) => Number(String(a.team?.id) !== m.away.id) - Number(String(b.team?.id) !== m.away.id));
  const t = ordered[team] ?? ordered[0];
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {ordered.map((p, i) => (
          <Tap key={i} haptic onPress={() => setTeam(i)} style={[styles.teamTab, i === team && { backgroundColor: C.cardHi, borderColor: C.lineHi }]}>
            <Logo uri={p.team?.logo} size={18} label={p.team?.abbreviation} />
            <T w="bold" size={13} color={i === team ? C.text : C.textMute}>
              {p.team?.shortDisplayName ?? p.team?.abbreviation}
            </T>
          </Tap>
        ))}
      </View>
      {(t.statistics ?? [])
        .filter((g: any) => g.athletes?.length)
        .map((g: any, gi: number) => (
          <Card key={gi}>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ width: 128, borderRightWidth: 1, borderRightColor: C.line }}>
                <View style={[styles.bxHead, { paddingLeft: 12 }]}>
                  <T w="bold" size={11} color={C.textMute} style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
                    {g.name ?? g.text ?? 'Players'}
                  </T>
                </View>
                {g.athletes.map((a: any, i: number) => (
                  <View key={i} style={[styles.bxCell, { paddingLeft: 12, alignItems: 'flex-start' }]}>
                    <T w={a.starter ? 'semibold' : 'regular'} size={12.5} numberOfLines={1}>
                      {a.athlete?.shortName}
                    </T>
                  </View>
                ))}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View>
                  <View style={[styles.bxHead, { flexDirection: 'row' }]}>
                    {(g.labels ?? []).map((l: string, i: number) => (
                      <T key={i} w="bold" size={11} color={C.textMute} style={styles.bxNum}>
                        {l}
                      </T>
                    ))}
                  </View>
                  {g.athletes.map((a: any, i: number) => (
                    <View key={i} style={[styles.bxCell, { flexDirection: 'row', justifyContent: 'flex-start', paddingLeft: 16 }]}>
                      {!a.stats?.length && (
                        <T w="semibold" size={11.5} color={C.textMute}>
                          {a.didNotPlay ? `DNP${a.reason ? ` · ${a.reason}` : ''}` : '-'}
                        </T>
                      )}
                      {(a.stats ?? []).map((s: string, j: number) => (
                        <T key={j} num size={12.5} color={C.textDim} style={styles.bxNum}>
                          {s}
                        </T>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          </Card>
        ))}
    </View>
  );
}

/* ---------- Standings ---------- */

export function StandingsTable({ groups, sport, highlight, league }: { groups: StandingGroup[]; sport: string; highlight?: string[]; league?: string }) {
  const cols = TABLE_COLS[sport] ?? TABLE_COLS.soccer;
  if (!groups?.length) return <NoData text="No table for this competition." />;
  return (
    <View style={{ gap: 14 }}>
      {groups.map((g) => {
        const notes = new Map<string, string>();
        g.rows.forEach((r) => r.note && notes.set(r.note.color, r.note.description));
        return (
          <View key={g.name}>
            {groups.length > 1 && <SectionTitle>{g.name}</SectionTitle>}
            <Card>
              <View style={[styles.stRow, { backgroundColor: C.cardHi }]}>
                <T w="bold" size={11} color={C.textMute} style={{ width: 26, textAlign: 'center' }}>
                  #
                </T>
                <T w="bold" size={11} color={C.textMute} style={{ flex: 1 }}>
                  TEAM
                </T>
                {cols.map((c) => (
                  <T key={c.key} w="bold" size={11} color={C.textMute} style={styles.stNum}>
                    {c.label}
                  </T>
                ))}
              </View>
              {g.rows.map((r, i) => {
                const hi = highlight?.includes(r.teamId);
                return (
                  <Tap
                    key={r.teamId + i}
                    scaleTo={0.99}
                    onPress={() =>
                      league && router.push({ pathname: '/team/[sport]/[league]/[id]', params: { sport, league, id: r.teamId } })
                    }
                    style={[styles.stRow, i < g.rows.length - 1 && styles.rowDiv, hi && { backgroundColor: C.accentSoft }]}
                  >
                    <View style={{ width: 26, alignItems: 'center' }}>
                      {r.note && <View style={[styles.noteBar, { backgroundColor: r.note.color }]} />}
                      <T num size={12.5} color={hi ? C.accent : C.textDim}>
                        {r.rank}
                      </T>
                    </View>
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                      <Logo uri={r.logo} size={20} label={r.abbr} />
                      <T w={hi ? 'bold' : 'medium'} size={13} numberOfLines={1} style={{ flex: 1 }}>
                        {r.short}
                      </T>
                    </View>
                    {cols.map((c, ci) => (
                      <T
                        key={c.key}
                        num
                        size={12.5}
                        color={ci === cols.length - 1 && sport === 'soccer' ? C.text : C.textDim}
                        style={[styles.stNum, ci === cols.length - 1 && sport === 'soccer' && { fontFamily: F.numBold }]}
                      >
                        {r.stats[c.key] ?? '-'}
                      </T>
                    ))}
                  </Tap>
                );
              })}
            </Card>
            {notes.size > 0 && (
              <View style={{ gap: 6, marginTop: 10, paddingHorizontal: 4 }}>
                {[...notes.entries()].map(([color, d]) => (
                  <View key={color} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
                    <T size={11.5} color={C.textDim}>
                      {d}
                    </T>
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

/* ---------- Info + misc ---------- */

export function InfoCard({ m, summary }: { m: Match; summary?: any }) {
  const gi = summary?.gameInfo ?? {};
  const venue = gi.venue?.fullName ?? m.venue;
  const city = [gi.venue?.address?.city, gi.venue?.address?.state ?? gi.venue?.address?.country].filter(Boolean).join(', ');
  const ref = gi.officials?.[0]?.displayName;
  const rows: [string, string, string | undefined][] = [
    ['calendar-blank-outline', 'Date', `${longDate(m.date)} · ${kickoff(m.date)}`],
    ['stadium-variant', 'Venue', venue ? `${venue}${city ? ` · ${city}` : ''}` : undefined],
    ['television-classic', 'TV', m.broadcast],
    ['account-group-outline', 'Attendance', gi.attendance ? Number(gi.attendance).toLocaleString() : undefined],
    ['whistle-outline', 'Referee', ref],
  ];
  return (
    <Card style={{ padding: 6 }}>
      {rows
        .filter((r) => r[2])
        .map(([icon, label, val]) => (
          <View key={label} style={styles.infoRow}>
            <MaterialCommunityIcons name={icon as any} size={18} color={C.textMute} />
            <T size={12.5} color={C.textMute} style={{ width: 78 }}>
              {label}
            </T>
            <T size={13} style={{ flex: 1 }} numberOfLines={2}>
              {val}
            </T>
          </View>
        ))}
    </Card>
  );
}

export function FormGuide({ last5, m }: { last5: any[]; m: Match }) {
  if (!last5?.length) return null;
  return (
    <Card style={{ padding: 14, gap: 12 }}>
      {last5.map((t: any) => {
        const side = String(t.team?.id) === m.home.id ? m.home : m.away;
        return (
          <View key={t.team?.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Logo uri={side.logo} size={22} label={side.abbr} color={side.color} />
            <T w="semibold" size={13} style={{ flex: 1 }} numberOfLines={1}>
              {side.short}
            </T>
            <View style={{ flexDirection: 'row', gap: 5 }}>
              {(t.events ?? []).slice(0, 5).map((e: any, i: number) => {
                const r = e.gameResult ?? '-';
                const bg = r === 'W' ? C.win : r === 'L' ? C.loss : r === 'D' ? C.draw : C.cardHi;
                return (
                  <View key={i} style={[styles.formPill, { backgroundColor: bg }]}>
                    <T w="black" size={11} color="#08090C">
                      {r}
                    </T>
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

export function NoData({ text }: { text: string }) {
  return (
    <Card style={{ padding: 28, alignItems: 'center' }}>
      <MaterialCommunityIcons name="chart-box-outline" size={30} color={C.textMute} />
      <T color={C.textDim} style={{ marginTop: 8, textAlign: 'center' }}>
        {text}
      </T>
    </Card>
  );
}

const styles = StyleSheet.create({
  cardIcon: { width: 11, height: 15, borderRadius: 2 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  divLine: { flex: 1, height: 1, backgroundColor: C.line },
  tlRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 9 },
  minute: { width: 50, height: 26, marginHorizontal: 8, borderRadius: R.pill, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
  scoreChip: { backgroundColor: C.accent, borderRadius: R.pill, paddingHorizontal: 7, paddingVertical: 2 },
  possRow: { flexDirection: 'row', height: 34, marginTop: 12, gap: 3 },
  poss: { justifyContent: 'center', paddingHorizontal: 12, borderRadius: 4 },
  statHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  barTrack: { flex: 1, height: 7, borderRadius: 4, backgroundColor: C.cardHi, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  lsRow: { flexDirection: 'row', alignItems: 'center', height: 34 },
  lsTeam: { width: 74, flexDirection: 'row', alignItems: 'center', gap: 8 },
  lsCell: { minWidth: 36, textAlign: 'center', flexGrow: 1 },
  playRow: { flexDirection: 'row', gap: 12, padding: 14, alignItems: 'center' },
  rowDiv: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  playScore: { flexDirection: 'row', gap: 4, backgroundColor: C.cardHi, paddingHorizontal: 9, paddingVertical: 5, borderRadius: R.pill },
  leader: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.cardHi, padding: 10, borderRadius: R.md },
  teamTab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 40, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  bxHead: { height: 34, justifyContent: 'center', alignItems: 'center', backgroundColor: C.cardHi },
  bxCell: { height: 36, justifyContent: 'center', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  bxNum: { width: 50, textAlign: 'center' },
  stRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingRight: 12 },
  stNum: { width: 34, textAlign: 'center' },
  noteBar: { position: 'absolute', left: 0, width: 3, height: 22, borderRadius: 2, top: -4 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 11 },
  formPill: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
});
