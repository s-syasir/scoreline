import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { getNews, getStandings, getTeamInfo, getTeamSchedule, Match } from '../../../../api/espn';
import { getLeague } from '../../../../data/catalog';
import { C, R, visibleColor } from '../../../../theme';
import { getSquad } from '../../../../api/squad';
import { SquadView } from '../../../../components/Squad';
import { Card, Empty, Segmented, Skeleton, T } from '../../../../components/ui';
import { BellButton, FollowButton, PageHeader, StickyTabs } from '../../../../components/PageHeader';
import { MatchRow } from '../../../../components/MatchRow';
import { HeroMatch } from '../../../../components/HeroMatch';
import { NewsList } from '../../../../components/News';
import { StandingsTable } from '../../../../components/match/Sections';
import { teamKey, useFollow } from '../../../../store/follow';
import { shortDate } from '../../../../lib/format';
import { ensureNotificationPermission } from '../../../../lib/tracker';

function resultOf(m: Match, teamId: string) {
  const me = m.home.id === teamId ? m.home : m.away;
  const them = m.home.id === teamId ? m.away : m.home;
  const a = Number(me.score);
  const b = Number(them.score);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return me.winner ? 'W' : them.winner ? 'L' : a === b ? 'D' : a > b ? 'W' : 'L';
}

function MatchList({ list, teamId, results }: { list: Match[]; teamId: string; results?: boolean }) {
  if (!list.length) return <Empty title={results ? 'No results yet' : 'No upcoming games'} />;
  return (
    <Card>
      {list.map((m, i) => {
        const r = results ? resultOf(m, teamId) : null;
        return (
          <View key={m.key} style={styles.fxRow}>
            <View style={styles.fxDate}>
              <T w="semibold" size={11} color={C.textMute}>
                {shortDate(m.date)}
              </T>
              {r && (
                <View style={[styles.res, { backgroundColor: r === 'W' ? C.win : r === 'L' ? C.loss : C.draw }]}>
                  <T w="black" size={10.5} color="#08090C">
                    {r}
                  </T>
                </View>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <MatchRow m={m} last={i === list.length - 1} />
            </View>
          </View>
        );
      })}
    </Card>
  );
}

export default function TeamScreen() {
  const { sport, league, id } = useLocalSearchParams<{ sport: string; league: string; id: string }>();
  const insets = useSafeAreaInsets();
  const def = getLeague(sport, league);
  const [tab, setTab] = useState(0);
  const followed = useFollow((s) => s.teams[teamKey(sport, id)]);
  const toggleTeam = useFollow((s) => s.toggleTeam);
  const setTeamNotify = useFollow((s) => s.setTeamNotify);

  const info = useQuery({ queryKey: ['team', sport, league, id], queryFn: () => getTeamInfo(sport, league, id), staleTime: 3600_000 });
  const sched = useQuery({
    queryKey: ['schedule', sport, league, id],
    queryFn: () => getTeamSchedule(sport, league, id),
    staleTime: 60_000,
    refetchInterval: (q) => (q.state.data?.some((m) => m.state === 'in') ? 30_000 : false),
  });
  const tabs = ['Fixtures', 'Results', 'Squad', 'News', ...(def?.hasTable ? ['Table'] : [])];
  const news = useQuery({ queryKey: ['news', sport, league, id], queryFn: () => getNews(sport, league, id), enabled: tabs[tab] === 'News' });
  const squad = useQuery({ queryKey: ['squad', sport, league, id], queryFn: () => getSquad(sport, league, id), enabled: tabs[tab] === 'Squad', staleTime: 30 * 60_000 });
  const table = useQuery({ queryKey: ['standings', sport, league], queryFn: () => getStandings(sport, league), enabled: tabs[tab] === 'Table', staleTime: 600_000 });

  const { upcoming, results, next } = useMemo(() => {
    const all = sched.data ?? [];
    const upcoming = all.filter((m) => m.state !== 'post');
    const results = all.filter((m) => m.state === 'post').reverse();
    return { upcoming, results, next: upcoming[0] };
  }, [sched.data]);

  const t = info.data;
  let body: React.ReactNode;
  const name = tabs[tab];
  if (name === 'Fixtures' || name === 'Results') {
    body = sched.isLoading ? (
      <Skeleton w="100%" h={300} r={22} />
    ) : name === 'Fixtures' ? (
      <View style={{ gap: 14 }}>
        {next && <HeroMatch m={next} />}
        <MatchList list={upcoming.slice(next ? 1 : 0)} teamId={id} />
      </View>
    ) : (
      <MatchList list={results} teamId={id} results />
    );
  } else if (name === 'Squad') {
    body = squad.data ? (
      <SquadView squad={squad.data} color={visibleColor(t?.color)} sport={sport} />
    ) : squad.isError ? (
      <Empty title="Squad unavailable" body="ESPN didn't return a roster for this team." />
    ) : (
      <View style={{ gap: 12 }}>
        <Skeleton w="100%" h={380} r={22} />
        <Skeleton w="100%" h={200} r={22} />
      </View>
    );
  } else if (name === 'News') {
    body = news.data ? news.data.length ? <NewsList items={news.data} /> : <Empty title="No news" /> : <Skeleton w="100%" h={300} r={22} />;
  } else {
    body = table.data ? <StandingsTable groups={table.data} sport={sport} league={league} highlight={[id]} /> : <Skeleton w="100%" h={400} r={22} />;
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      stickyHeaderIndices={[1]}
      refreshControl={<RefreshControl refreshing={sched.isRefetching} onRefresh={() => { sched.refetch(); if (name === 'Squad') squad.refetch(); }} tintColor={C.accent} colors={[C.accentInk]} progressBackgroundColor={C.accent} />}
    >
      <PageHeader
        title={t?.name ?? followed?.name ?? ' '}
        subtitle={[t?.standing, t?.record].filter(Boolean).join(' · ') || def?.name}
        logo={t?.logo ?? followed?.logo}
        color={t?.color}
        right={
          t && (
            <>
              <FollowButton
                on={!!followed}
                onPress={() => {
                  if (!followed) ensureNotificationPermission();
                  toggleTeam({ sport, league, id, name: t.name, short: t.short, abbr: t.abbr, logo: t.logo, color: t.color });
                }}
              />
              <BellButton on={!!followed?.notify} disabled={!followed} onPress={() => setTeamNotify(sport, id, !followed?.notify)} />
            </>
          )
        }
      />
      <StickyTabs>
        <Segmented tabs={tabs} index={tab} onChange={setTab} />
      </StickyTabs>
      <Animated.View key={name} entering={FadeInDown.duration(240)} style={{ paddingHorizontal: 16, paddingTop: 6 }}>
        {body}
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fxRow: { flexDirection: 'row', alignItems: 'center' },
  fxDate: { width: 54, alignItems: 'center', gap: 5, paddingLeft: 8 },
  res: { width: 20, height: 20, borderRadius: R.sm / 1.6, alignItems: 'center', justifyContent: 'center' },
});
