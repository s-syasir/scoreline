import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Animated, { FadeIn, interpolate, Extrapolation, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { getEventRaw, getStandings, getSummary, Match, normalizeEvent, normalizeTeamEvent, Side } from '../../../../api/espn';
import { getLeague } from '../../../../data/catalog';
import { C, F, R, visibleColor, withAlpha } from '../../../../theme';
import { Card, LiveDot, Logo, Rise, Segmented, SectionTitle, Skeleton, T, Tap } from '../../../../components/ui';
import { hasHighlights, HighlightsTab } from '../../../../components/Highlights';
import { LiveTracker } from '../../../../lib/tracker';
import { useIsMuted, useMuted } from '../../../../store/muted';
import { BoxScore, FormGuide, InfoCard, Leaders, LineScore, NoData, ScoringPlays, StandingsTable, StatCompare, Timeline, WinProb } from '../../../../components/match/Sections';
import { Lineups } from '../../../../components/match/Pitch';
import { countdown, kickoff, longDate, statusLabel } from '../../../../lib/format';

const TOPBAR = 52;

function useTicker(on: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [on]);
  return now;
}

function scorers(events: any[] | undefined, teamId: string) {
  const by = new Map<string, string[]>();
  for (const e of events ?? []) {
    if (!e.scoringPlay || String(e.team?.id) !== teamId) continue;
    const n = e.participants?.[0]?.athlete?.displayName ?? '?';
    const short = n.split(' ').slice(-1)[0];
    const tag = `${e.clock?.displayValue ?? ''}${/penalty/.test(e.type?.type ?? '') ? ' (P)' : ''}${/own/i.test(e.type?.type ?? '') ? ' (OG)' : ''}`;
    by.set(short, [...(by.get(short) ?? []), tag]);
  }
  return [...by.entries()].map(([n, ts]) => `${n} ${ts.join(', ')}`);
}

function TeamBlock({ s, m, goals }: { s: Side; m: Match; goals: string[] }) {
  return (
    <Tap
      scaleTo={0.96}
      onPress={() => s.id && router.push({ pathname: '/team/[sport]/[league]/[id]', params: { sport: m.sport, league: m.league, id: s.id } })}
      style={styles.teamBlock}
    >
      <View style={styles.bigLogo}>
        <Logo uri={s.logo} size={62} label={s.abbr} color={s.color} />
      </View>
      <T w="bold" size={14.5} numberOfLines={2} style={{ textAlign: 'center', marginTop: 10 }}>
        {s.short}
      </T>
      {s.record && (
        <T size={11.5} color={C.textMute} style={{ marginTop: 2 }}>
          {s.record}
        </T>
      )}
      {goals.map((g) => (
        <T key={g} size={11} color={C.textDim} numberOfLines={1} style={{ marginTop: 3, textAlign: 'center' }}>
          {g}
        </T>
      ))}
    </Tap>
  );
}

function TeamHeader({ m, summary }: { m: Match; summary?: any }) {
  const live = m.state === 'in';
  const now = useTicker(m.state === 'pre');
  const ke = summary?.keyEvents;
  const reds = (id: string) => (ke ?? []).filter((e: any) => /red/.test(e.type?.type ?? '') && String(e.team?.id) === id).length;
  const home = { ...m.home, reds: ke ? reds(m.home.id) : m.home.reds };
  const away = { ...m.away, reds: ke ? reds(m.away.id) : m.away.reds };
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 22 }}>
      <Tap
        scaleTo={0.97}
        onPress={() => router.push({ pathname: '/league/[sport]/[league]', params: { sport: m.sport, league: m.league } })}
        style={styles.leaguePill}
      >
        <View style={styles.pillLogo}>
          <Logo uri={m.leagueLogo} size={13} label={m.leagueName} />
        </View>
        <T w="semibold" size={12} color={C.textDim}>
          {m.leagueName}
        </T>
        {m.note && !m.leagueName.includes(m.note) && !m.note.includes(m.leagueName) && (
          <T size={12} color={C.textMute} numberOfLines={1} style={{ maxWidth: 140 }}>
            · {m.note}
          </T>
        )}
      </Tap>
      <View style={styles.scoreRow}>
        <TeamBlock s={home} m={m} goals={m.sport === 'soccer' ? scorers(ke, m.home.id) : []} />
        <View style={styles.center}>
          {m.state === 'pre' ? (
            <>
              <T style={{ fontFamily: F.numBold }} size={30}>
                {kickoff(m.date)}
              </T>
              <T size={12} color={C.textMute} style={{ marginTop: 4 }}>
                {new Date(m.date).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
              </T>
              <View style={[styles.statusPill, { backgroundColor: C.violetSoft, marginTop: 10 }]}>
                <MaterialCommunityIcons name="timer-sand" size={12} color={C.violet} />
                <T num size={12} color={C.violet}>
                  {countdown(m.date, now)}
                </T>
              </View>
            </>
          ) : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {home.reds > 0 && <View style={styles.red} />}
                <T style={{ fontFamily: F.numBold, letterSpacing: -1 }} size={48} color={m.state === 'post' && m.away.winner ? C.textDim : C.text}>
                  {m.home.score}
                </T>
                <T num size={30} color={C.textMute}>
                  -
                </T>
                <T style={{ fontFamily: F.numBold, letterSpacing: -1 }} size={48} color={m.state === 'post' && m.home.winner ? C.textDim : C.text}>
                  {m.away.score}
                </T>
                {away.reds > 0 && <View style={styles.red} />}
              </View>
              <View style={[styles.statusPill, { backgroundColor: live ? C.liveSoft : 'rgba(255,255,255,0.08)' }]}>
                {live && <LiveDot size={6} />}
                <T w="bold" size={12} color={live ? C.live : C.textDim}>
                  {live ? statusLabel(m) : m.detail || statusLabel(m)}
                </T>
              </View>
            </>
          )}
        </View>
        <TeamBlock s={away} m={m} goals={m.sport === 'soccer' ? scorers(ke, m.away.id) : []} />
      </View>
    </View>
  );
}

function RaceView({ ev }: { ev: any }) {
  return (
    <View style={{ gap: 14 }}>
      {[...(ev.competitions ?? [])].reverse().map((c: any) => {
        const st = c.status?.type ?? {};
        const rows = [...(c.competitors ?? [])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
        return (
          <View key={c.id}>
            <SectionTitle right={<T size={12} color={st.state === 'in' ? C.live : C.textMute}>{st.state === 'pre' ? `${longDate(c.date)} · ${kickoff(c.date)}` : st.shortDetail}</T>}>
              {c.type?.text ?? c.type?.abbreviation ?? 'Session'}
            </SectionTitle>
            <Card>
              {st.state === 'pre' ? (
                <T color={C.textDim} style={{ padding: 16 }}>
                  Not started yet.
                </T>
              ) : (
                rows.slice(0, 20).map((r, i) => (
                  <View key={r.id ?? i} style={[styles.raceRow, i < rows.length - 1 && styles.div]}>
                    <View style={[styles.pos, i < 3 && { backgroundColor: [C.accent, '#D9DEE8', '#E0A36A'][i] }]}>
                      <T num size={12.5} color={i < 3 ? '#0A0B0F' : C.textDim}>
                        {r.order ?? i + 1}
                      </T>
                    </View>
                    {r.athlete?.flag?.href && <Logo uri={r.athlete.flag.href} size={18} round />}
                    <T w={i < 3 ? 'bold' : 'medium'} size={13.5} style={{ flex: 1 }} numberOfLines={1}>
                      {r.athlete?.displayName ?? r.team?.displayName}
                    </T>
                    {r.statistics?.[0]?.displayValue && (
                      <T num size={12} color={C.textDim}>
                        {r.statistics[0].displayValue}
                      </T>
                    )}
                  </View>
                ))
              )}
            </Card>
          </View>
        );
      })}
    </View>
  );
}

function FightView({ ev }: { ev: any }) {
  const bouts = [...(ev.competitions ?? [])].reverse();
  return (
    <Card>
      {bouts.map((b: any, i: number) => {
        const [a, c] = b.competitors ?? [];
        const st = b.status?.type ?? {};
        const fighter = (f: any, right?: boolean) => (
          <View style={{ flex: 1, alignItems: right ? 'flex-end' : 'flex-start' }}>
            <View style={{ flexDirection: right ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
              {f?.athlete?.flag?.href && <Logo uri={f.athlete.flag.href} size={14} round />}
              <T w={f?.winner ? 'bold' : 'semibold'} size={13.5} color={st.completed && !f?.winner ? C.textMute : C.text} numberOfLines={1}>
                {f?.athlete?.shortName ?? 'TBA'}
              </T>
              {f?.winner && <MaterialCommunityIcons name="check-decagram" size={14} color={C.accent} />}
            </View>
            <T size={11.5} color={C.textMute} style={{ marginTop: 2 }}>
              {f?.records?.[0]?.summary ?? ''}
            </T>
          </View>
        );
        return (
          <View key={b.id} style={[{ padding: 14 }, i < bouts.length - 1 && styles.div]}>
            <T w="bold" size={10.5} color={i === 0 ? C.accent : C.textMute} style={{ textAlign: 'center', letterSpacing: 1, marginBottom: 8, textTransform: 'uppercase' }}>
              {i === 0 ? 'Main event · ' : ''}
              {b.type?.abbreviation ?? ''}
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {fighter(a)}
              <T w="bold" size={11} color={C.textMute}>
                {st.completed ? st.shortDetail : 'VS'}
              </T>
              {fighter(c, true)}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

function MuteButton({ m }: { m: Match }) {
  const muted = useIsMuted(m.sport, m.id);
  useEffect(() => {
    useMuted.getState().load();
  }, []);
  return (
    <Tap onPress={() => useMuted.getState().toggle(m)} style={[styles.roundBtn, muted && { backgroundColor: C.liveSoft }]} accessibilityLabel={muted ? 'Unmute this match' : 'Mute this match'}>
      <MaterialCommunityIcons name={muted ? 'bell-off' : 'bell-off-outline'} size={20} color={muted ? C.live : C.text} />
    </Tap>
  );
}

export default function MatchScreen() {
  const { sport, league, id, d, tab: openTab } = useLocalSearchParams<{ sport: string; league: string; id: string; d?: string; tab?: string }>();
  const insets = useSafeAreaInsets();
  const def = getLeague(sport, league);
  const kind = def?.kind ?? 'team';
  const [tab, setTab] = useState(0);
  const [hlRefresh, setHlRefresh] = useState(0);

  const summaryQ = useQuery({
    queryKey: ['summary', sport, league, id],
    queryFn: () => getSummary(sport, league, id),
    enabled: kind === 'team',
    refetchInterval: (q) => (q.state.data?.header?.competitions?.[0]?.status?.type?.state === 'in' ? 20_000 : false),
  });
  const rawQ = useQuery({
    queryKey: ['eventRaw', sport, league, id, d],
    queryFn: () => getEventRaw(sport, league, id, d),
    enabled: kind !== 'team',
    refetchInterval: (q) => (q.state.data?.status?.type?.state === 'in' ? 30_000 : false),
  });
  const standingsQ = useQuery({
    queryKey: ['standings', sport, league],
    queryFn: () => getStandings(sport, league),
    enabled: kind === 'team' && !!def?.hasTable,
    staleTime: 10 * 60_000,
  });

  const summary = summaryQ.data;
  const m: Match | null = useMemo(() => {
    if (kind === 'team') {
      const h = summary?.header;
      if (!h) return null;
      return normalizeTeamEvent({ id: h.id, date: h.competitions?.[0]?.date, competitions: h.competitions }, sport, league);
    }
    return rawQ.data ? normalizeEvent(rawQ.data, sport, league, kind)[0] ?? null : null;
  }, [summary, rawQ.data, kind, sport, league]);

  const started = !!m && m.state !== 'pre';
  const tabs = useMemo(() => {
    const hl = started && hasHighlights(sport, league);
    if (kind === 'fight') return hl ? ['Card', 'Highlights'] : [];
    if (kind !== 'team') return [];
    const t = sport === 'soccer' ? ['Summary', 'Stats', 'Lineups'] : ['Summary', 'Box score', 'Stats'];
    if (def?.hasTable) t.push('Table');
    if (hl) t.push('Highlights');
    return t;
  }, [kind, sport, league, def, started]);

  // Highlight notifications open the match straight on its Highlights tab.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || openTab !== 'highlights') return;
    const i = tabs.indexOf('Highlights');
    if (i >= 0) {
      opened.current = true;
      setTab(i);
    }
  }, [tabs, openTab]);

  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  const bgStyle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [0, 220], [1, 0.25], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(y.value, [-200, 0, 300], [60, 0, -120], Extrapolation.CLAMP) }],
  }));
  const headStyle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [0, 160], [1, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(y.value, [-150, 0], [1.08, 1], Extrapolation.CLAMP) }],
  }));
  const compactStyle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [140, 200], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(y.value, [140, 200], [8, 0], Extrapolation.CLAMP) }],
  }));

  const hc = visibleColor(m?.home.color);
  const ac = visibleColor(m?.away.color);
  const tabName = tabs[tab];
  const refreshing = (summaryQ.isRefetching || rawQ.isRefetching) && !summaryQ.isLoading;

  let body: React.ReactNode = null;
  if (!m) {
    body = summaryQ.isError || rawQ.isError ? (
      <NoData text="Couldn't load this match. Pull to retry." />
    ) : (
      <View style={{ gap: 12 }}>
        <Skeleton w="100%" h={160} r={22} />
        <Skeleton w="100%" h={240} r={22} />
      </View>
    );
  } else if (kind === 'race') {
    body = <RaceView ev={rawQ.data} />;
  } else if (tabName === 'Highlights') {
    body = <HighlightsTab m={m} refreshKey={hlRefresh} />;
  } else if (kind === 'fight') {
    body = <FightView ev={rawQ.data} />;
  } else if (tabName === 'Summary') {
    const plays = summary?.scoringPlays ?? (summary?.plays ?? []).filter((p: any) => p.scoringPlay);
    body = (
      <View style={{ gap: 14 }}>
        {sport === 'soccer' ? (
          <>
            {summary?.keyEvents?.length ? (
              <>
                <SectionTitle>Key moments</SectionTitle>
                <Timeline events={summary.keyEvents} m={m} />
              </>
            ) : null}
            {m.state === 'pre' && summary?.lastFiveGames?.length ? (
              <>
                <SectionTitle>Form</SectionTitle>
                <FormGuide last5={summary.lastFiveGames} m={m} />
              </>
            ) : null}
          </>
        ) : (
          <>
            {m.state !== 'pre' && <LineScore m={m} />}
            <WinProb data={summary?.winprobability} m={m} />
            {plays.length > 0 && (
              <>
                <SectionTitle>{sport === 'basketball' ? 'Latest plays' : 'Scoring'}</SectionTitle>
                <ScoringPlays plays={[...plays].reverse().slice(0, sport === 'basketball' ? 12 : 60)} m={m} />
              </>
            )}
            {summary?.leaders?.length ? (
              <>
                <SectionTitle>Top performers</SectionTitle>
                <Leaders leaders={summary.leaders} m={m} />
              </>
            ) : null}
          </>
        )}
        <SectionTitle>Match info</SectionTitle>
        <InfoCard m={m} summary={summary} />
      </View>
    );
  } else if (tabName === 'Stats') {
    body = <StatCompare teams={summary?.boxscore?.teams ?? []} m={m} />;
  } else if (tabName === 'Lineups') {
    body = <Lineups rosters={summary?.rosters ?? []} keyEvents={summary?.keyEvents ?? []} homeId={m.home.id} />;
  } else if (tabName === 'Box score') {
    body = <BoxScore players={summary?.boxscore?.players ?? []} m={m} />;
  } else if (tabName === 'Table') {
    body = standingsQ.data ? (
      <StandingsTable groups={standingsQ.data} sport={sport} league={league} highlight={[m.home.id, m.away.id]} />
    ) : (
      <Skeleton w="100%" h={400} r={22} />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Animated.View style={[StyleSheet.absoluteFill, { height: 460 }, bgStyle]} pointerEvents="none">
        <LinearGradient
          colors={kind === 'team' && m ? [withAlpha(hc, 0.5), withAlpha(hc, 0.12), C.bg] : [withAlpha(C.violet, 0.35), C.bg]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.35, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {kind === 'team' && m && (
          <LinearGradient colors={[withAlpha(ac, 0.5), withAlpha(ac, 0.1), 'transparent']} start={{ x: 1, y: 0 }} end={{ x: 0.6, y: 0.9 }} style={StyleSheet.absoluteFill} />
        )}
        <LinearGradient colors={['transparent', C.bg]} start={{ x: 0, y: 0.55 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
      </Animated.View>

      <View style={[styles.topbar, { paddingTop: insets.top, height: insets.top + TOPBAR }]}>
        <Tap haptic onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.roundBtn}>
          <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
        </Tap>
        <Animated.View style={[styles.compact, compactStyle]}>
          {m && kind === 'team' ? (
            <>
              <Logo uri={m.home.logo} size={22} label={m.home.abbr} />
              <T style={{ fontFamily: F.numBold }} size={17}>
                {m.state === 'pre' ? kickoff(m.date) : `${m.home.score}  -  ${m.away.score}`}
              </T>
              <Logo uri={m.away.logo} size={22} label={m.away.abbr} />
              {m.state === 'in' && <LiveDot size={6} />}
            </>
          ) : (
            <T w="bold" size={15} numberOfLines={1}>
              {m?.title}
            </T>
          )}
        </Animated.View>
        {m && LiveTracker ? <MuteButton m={m} /> : <View style={{ width: 40 }} />}
      </View>

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        stickyHeaderIndices={tabs.length ? [1] : undefined}
        style={{ marginTop: insets.top + TOPBAR }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              if (tabName === 'Highlights') setHlRefresh((n) => n + 1);
              if (kind === 'team') summaryQ.refetch();
              else rawQ.refetch();
            }}
            tintColor={C.accent}
            colors={[C.accentInk]}
            progressBackgroundColor={C.accent}
          />
        }
      >
        <Animated.View style={headStyle}>
          {m && kind === 'team' ? (
            <TeamHeader m={m} summary={summary} />
          ) : m ? (
            <Animated.View entering={FadeIn} style={{ paddingHorizontal: 20, paddingBottom: 24, paddingTop: 8 }}>
              <View style={styles.leaguePill}>
                <Logo uri={m.leagueLogo} size={16} label={m.leagueName} />
                <T w="semibold" size={12} color={C.textDim}>
                  {m.leagueName}
                </T>
              </View>
              <T w="black" size={26} style={{ marginTop: 14, letterSpacing: -0.5 }}>
                {m.title}
              </T>
              <T size={13} color={C.textDim} style={{ marginTop: 6 }}>
                {[m.venue, longDate(m.date)].filter(Boolean).join(' · ')}
              </T>
            </Animated.View>
          ) : (
            <View style={{ height: 230 }} />
          )}
        </Animated.View>
        {tabs.length > 0 && (
          <View style={styles.tabsWrap}>
            <Segmented tabs={tabs} index={tab} onChange={setTab} />
          </View>
        )}
        <Rise key={tabName ?? 'body'} style={{ paddingHorizontal: 16, paddingTop: 14 }}>
          {body}
        </Rise>
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  topbar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  roundBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  compact: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  leaguePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'center',
    paddingHorizontal: 12,
    height: 30,
    borderRadius: R.pill,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderWidth: 1,
    borderColor: C.line,
  },
  scoreRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 20 },
  teamBlock: { flex: 1, alignItems: 'center' },
  bigLogo: { width: 84, height: 84, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: C.line },
  center: { width: 140, alignItems: 'center', paddingTop: 14 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 26, borderRadius: R.pill, marginTop: 6 },
  red: { width: 9, height: 13, borderRadius: 2, backgroundColor: C.red },
  pillLogo: { width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
  tabsWrap: { backgroundColor: C.bg, paddingHorizontal: 16, paddingVertical: 10 },
  raceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  pos: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: C.cardHi },
  div: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
