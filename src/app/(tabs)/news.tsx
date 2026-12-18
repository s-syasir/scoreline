import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { getNews, getTransactions, isTransferish, NewsItem } from '../../api/espn';
import { getFeed } from '../../api/rss';
import { getLeague, leagueKey, LEAGUES } from '../../data/catalog';
import { useFollow } from '../../store/follow';
import { C } from '../../theme';
import { Button, Chip, Empty, Logo, Segmented, Skeleton, T } from '../../components/ui';
import { NewsList } from '../../components/News';
import { TAB_BAR_SPACE } from '../../components/TabBar';

function dedupe(items: NewsItem[]) {
  const seen = new Set<string>();
  return items.filter((n) => {
    const k = n.url || n.id;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export default function News() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState(0);
  const [scope, setScope] = useState<string | null>(null);
  const leagues = useFollow((s) => s.leagues);
  const teams = useFollow((s) => s.teams);

  const sources = useMemo(() => {
    const lg = Object.keys(leagues).map((k) => k.split('/') as [string, string]).filter(([s, l]) => getLeague(s, l));
    const tm = Object.values(teams).slice(0, 10);
    const leagueSet = new Set([...lg.map(([s, l]) => leagueKey(s, l)), ...tm.map((t) => leagueKey(t.sport, t.league))]);
    const order = new Map(LEAGUES.map((l, i) => [leagueKey(l.sport, l.slug), i]));
    return { lg, tm, leagueSet: [...leagueSet].sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99)) };
  }, [leagues, teams]);

  const feed = useQuery({
    queryKey: ['newsFeed', sources.leagueSet.join(','), sources.tm.map((t) => t.id).join(',')],
    enabled: sources.leagueSet.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const jobs: Promise<NewsItem[]>[] = [];
      for (const t of sources.tm) jobs.push(getNews(t.sport, t.league, t.id).then((xs) => xs.map((x) => ({ ...x, league: leagueKey(t.sport, t.league), teamIds: [...x.teamIds, t.id] }))));
      for (const [s, l] of sources.lg) jobs.push(getNews(s, l));
      const settled = await Promise.allSettled(jobs);
      const all = settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
      return dedupe(all).sort((a, b) => +new Date(b.published) - +new Date(a.published));
    },
  });

  const wantsSoccer = sources.leagueSet.some((k) => k.startsWith('soccer/'));
  const txLeagues = sources.leagueSet.map((k) => k.split('/') as [string, string]).filter(([s, l]) => getLeague(s, l)?.hasTransactions);

  const moves = useQuery({
    queryKey: ['moves', txLeagues.join(','), wantsSoccer],
    enabled: tab === 1 && sources.leagueSet.length > 0,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const jobs: Promise<NewsItem[]>[] = txLeagues.map(([s, l]) => getTransactions(s, l));
      if (wantsSoccer) jobs.push(getFeed('gossip').then((xs) => xs.map((x) => ({ ...x, league: 'soccer/*' }))));
      const settled = await Promise.allSettled(jobs);
      return settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    },
  });

  const followedTeamIds = useMemo(() => new Set(Object.values(teams).map((t) => t.id)), [teams]);

  const items = useMemo(() => {
    let list: NewsItem[];
    if (tab === 0) list = feed.data ?? [];
    else {
      const stories = (feed.data ?? []).filter(isTransferish);
      let tx = (moves.data ?? []).filter(isTransferish);
      // When teams are followed in a league, only keep their transactions; otherwise show the whole league.
      tx = tx.filter((n) => {
        if (n.kind !== 'transaction') return true;
        const lgTeams = Object.values(teams).filter((t) => leagueKey(t.sport, t.league) === n.league);
        return !lgTeams.length || n.teamIds.some((id) => followedTeamIds.has(id));
      });
      list = dedupe([...stories, ...tx]).sort((a, b) => +new Date(b.published) - +new Date(a.published));
    }
    if (scope) list = list.filter((n) => n.league === scope || (n.league === 'soccer/*' && scope.startsWith('soccer/')));
    return list.slice(0, 80);
  }, [tab, feed.data, moves.data, scope, teams, followedTeamIds]);

  const loading = tab === 0 ? feed.isLoading : feed.isLoading || moves.isLoading;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: TAB_BAR_SPACE + insets.bottom }}
      refreshControl={
        <RefreshControl
          refreshing={feed.isRefetching || moves.isRefetching}
          onRefresh={() => {
            feed.refetch();
            if (tab === 1) moves.refetch();
          }}
          tintColor={C.accent}
          colors={[C.accentInk]}
          progressBackgroundColor={C.accent}
        />
      }
    >
      <View style={{ paddingHorizontal: 20 }}>
        <T w="black" size={30} style={{ letterSpacing: -0.8 }}>
          News
        </T>
        <T size={13} color={C.textMute} style={{ marginTop: 2 }}>
          From everything you follow
        </T>
      </View>
      <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
        <Segmented tabs={['For you', 'Transfers & trades']} index={tab} onChange={setTab} />
      </View>
      {sources.leagueSet.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label="All" active={!scope} onPress={() => setScope(null)} />
          {sources.leagueSet.map((k) => {
            const [s, l] = k.split('/');
            const def = getLeague(s, l);
            return (
              <Chip
                key={k}
                label={def?.short ?? l}
                active={scope === k}
                onPress={() => setScope(scope === k ? null : k)}
                icon={
                  <View style={styles.chipLogo}>
                    <Logo uri={def?.logo} size={14} label={def?.short} />
                  </View>
                }
              />
            );
          })}
        </ScrollView>
      )}
      <Animated.View key={`${tab}-${scope}`} entering={FadeInDown.duration(260)} style={{ paddingHorizontal: 16, marginTop: sources.leagueSet.length > 1 ? 0 : 16 }}>
        {!sources.leagueSet.length ? (
          <Empty
            icon={<MaterialCommunityIcons name="newspaper-variant-outline" size={44} color={C.accent} />}
            title="Nothing followed yet"
            body="Follow a league or team and its stories, transfers and trades land here."
            action={<Button label="Choose what to follow" onPress={() => router.push('/following')} />}
          />
        ) : loading ? (
          <View style={{ gap: 12 }}>
            <Skeleton w="100%" h={300} r={28} />
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} w="100%" h={90} r={18} />
            ))}
          </View>
        ) : items.length ? (
          <NewsList items={items} hero={tab === 0} />
        ) : (
          <Empty
            icon={<MaterialCommunityIcons name="swap-horizontal" size={40} color={C.textMute} />}
            title={tab === 1 ? 'No moves right now' : 'No stories'}
            body={tab === 1 ? 'Trades, signings and transfer gossip for what you follow appear here.' : undefined}
          />
        )}
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chips: { paddingHorizontal: 16, gap: 8, paddingVertical: 14 },
  chipLogo: { width: 20, height: 20, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
});
