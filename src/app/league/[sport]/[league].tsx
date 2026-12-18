import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { getJSON, getNews, getStandings, getTransactions, Match, normalizeEvent } from '../../../api/espn';
import { getLeague, leagueKey } from '../../../data/catalog';
import { C } from '../../../theme';
import { Card, Empty, Segmented, Skeleton } from '../../../components/ui';
import { BellButton, FollowButton, PageHeader, StickyTabs } from '../../../components/PageHeader';
import { MatchRow } from '../../../components/MatchRow';
import { NewsList } from '../../../components/News';
import { StandingsTable } from '../../../components/match/Sections';
import { TeamGrid } from '../../../components/TeamGrid';
import { useFollow } from '../../../store/follow';
import { ensureNotificationPermission } from '../../../lib/tracker';

async function currentRound(sport: string, league: string): Promise<Match[]> {
  const data = await getJSON(`https://site.api.espn.com/apis/site/v2/sports/${sport}/${league}/scoreboard?limit=200`);
  const kind = getLeague(sport, league)?.kind ?? 'team';
  const rank = { in: 0, pre: 1, post: 2 } as const;
  return (data.events ?? [])
    .flatMap((e: any) => normalizeEvent(e, sport, league, kind))
    .sort((a: Match, b: Match) => rank[a.state] - rank[b.state] || +new Date(a.date) - +new Date(b.date));
}

export default function LeagueScreen() {
  const { sport, league } = useLocalSearchParams<{ sport: string; league: string }>();
  const insets = useSafeAreaInsets();
  const def = getLeague(sport, league);
  const k = leagueKey(sport, league);
  const followed = useFollow((s) => s.leagues[k]);
  const toggleLeague = useFollow((s) => s.toggleLeague);
  const setLeagueNotify = useFollow((s) => s.setLeagueNotify);
  const tabs = ['Matches', ...(def?.hasTable ? ['Table'] : []), 'News', ...(def?.kind === 'team' ? ['Teams'] : [])];
  const [tab, setTab] = useState(0);
  const name = tabs[tab];

  const games = useQuery({ queryKey: ['round', sport, league], queryFn: () => currentRound(sport, league), refetchInterval: 60_000 });
  const table = useQuery({ queryKey: ['standings', sport, league], queryFn: () => getStandings(sport, league), enabled: name === 'Table', staleTime: 600_000 });
  const news = useQuery({
    queryKey: ['leagueNews', sport, league],
    queryFn: async () => {
      const [n, tx] = await Promise.all([getNews(sport, league), def?.hasTransactions ? getTransactions(sport, league).catch(() => []) : Promise.resolve([])]);
      return [...n, ...tx.slice(0, 15)].sort((a, b) => +new Date(b.published) - +new Date(a.published));
    },
    enabled: name === 'News',
  });

  let body: React.ReactNode;
  if (name === 'Matches') {
    body = games.isLoading ? (
      <Skeleton w="100%" h={320} r={22} />
    ) : games.data?.length ? (
      <Card>
        {games.data.map((m, i) => (
          <MatchRow key={m.key} m={m} last={i === games.data!.length - 1} />
        ))}
      </Card>
    ) : (
      <Empty title="No games this round" />
    );
  } else if (name === 'Table') {
    body = table.data ? <StandingsTable groups={table.data} sport={sport} league={league} /> : <Skeleton w="100%" h={420} r={22} />;
  } else if (name === 'News') {
    body = news.data ? <NewsList items={news.data} /> : <Skeleton w="100%" h={320} r={22} />;
  } else {
    body = <TeamGrid sport={sport} league={league} />;
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      stickyHeaderIndices={[1]}
      contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      refreshControl={<RefreshControl refreshing={games.isRefetching} onRefresh={() => { games.refetch(); }} tintColor={C.accent} colors={[C.accentInk]} progressBackgroundColor={C.accent} />}
    >
      <PageHeader
        title={def?.name ?? league}
        subtitle={def?.region}
        logo={def?.logo}
        tile
        right={
          <>
            <FollowButton on={!!followed} onPress={() => toggleLeague(sport, league)} />
            <BellButton
              on={!!followed?.notify}
              disabled={!followed}
              onPress={() => {
                if (!followed?.notify) ensureNotificationPermission();
                setLeagueNotify(sport, league, !followed?.notify);
              }}
            />
          </>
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
});
