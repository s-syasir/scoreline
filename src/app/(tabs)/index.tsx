import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { C, R } from '../../theme';
import { Button, Card, Chip, Empty, LiveDot, Logo, Rise, SectionTitle, Skeleton, T, Tap } from '../../components/ui';
import { DateStrip } from '../../components/DateStrip';
import { MatchRow } from '../../components/MatchRow';
import { HeroMatch } from '../../components/HeroMatch';
import { MutedList } from '../../components/MutedList';
import { TAB_BAR_SPACE } from '../../components/TabBar';
import { LeagueGroup, useMatches } from '../../hooks/useMatches';
import { useFollow, teamKey } from '../../store/follow';
import { longDate } from '../../lib/format';
import { LiveTracker } from '../../lib/tracker';
import { useMuted } from '../../store/muted';

type Filter = 'all' | 'live' | 'mine';

function LeagueBlock({ g, index }: { g: LeagueGroup; index: number }) {
  const live = g.matches.filter((m) => m.state === 'in').length;
  return (
    <Rise delay={Math.min(index, 6) * 45}>
      <Card style={{ marginBottom: 12 }}>
        <Tap
          scaleTo={0.99}
          onPress={() => router.push({ pathname: '/league/[sport]/[league]', params: { sport: g.sport, league: g.league } })}
          style={styles.leagueHead}
        >
          <View style={styles.leagueLogo}>
            <Logo uri={g.logo} size={22} label={g.name} />
          </View>
          <View style={{ flex: 1 }}>
            <T w="bold" size={14.5}>
              {g.name}
            </T>
            {g.def?.region && (
              <T size={11.5} color={C.textMute} style={{ marginTop: 1 }}>
                {g.def.region}
              </T>
            )}
          </View>
          {live > 0 && (
            <View style={styles.liveCount}>
              <LiveDot size={5} />
              <T w="bold" size={11} color={C.live}>
                {live}
              </T>
            </View>
          )}
          <MaterialCommunityIcons name="chevron-right" size={20} color={C.textMute} />
        </Tap>
        {g.matches.map((m, i) => (
          <MatchRow key={m.key} m={m} last={i === g.matches.length - 1} />
        ))}
      </Card>
    </Rise>
  );
}

function LoadingCards() {
  return (
    <View style={{ gap: 12 }}>
      {[0, 1, 2].map((i) => (
        <Card key={i} style={{ padding: 16, gap: 16 }}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Skeleton w={30} h={30} r={10} />
            <Skeleton w={140} h={14} />
          </View>
          {[0, 1, 2].map((j) => (
            <View key={j} style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
              <Skeleton w={40} h={12} />
              <View style={{ flex: 1, gap: 8 }}>
                <Skeleton w="70%" h={12} />
                <Skeleton w="55%" h={12} />
              </View>
            </View>
          ))}
        </Card>
      ))}
    </View>
  );
}

export default function Matches() {
  useFocusEffect(useCallback(() => void useMuted.getState().load(), []));
  const insets = useSafeAreaInsets();
  const [day, setDay] = useState(() => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    return d;
  });
  const [filter, setFilter] = useState<Filter>('all');
  const teams = useFollow((s) => s.teams);
  const { plan, groups, yours, allLoading, refreshing, refetch, liveCount, errorCount } = useMatches(day);

  const shown = useMemo(() => {
    if (filter === 'all') return groups;
    return groups
      .map((g) => ({
        ...g,
        matches: g.matches.filter((m) =>
          filter === 'live' ? m.state === 'in' : teams[teamKey(m.sport, m.home.id)] || teams[teamKey(m.sport, m.away.id)],
        ),
      }))
      .filter((g) => g.matches.length);
  }, [groups, filter, teams]);

  const total = groups.reduce((n, g) => n + g.matches.length, 0);

  const header = (
    <View>
      <View style={[styles.titleRow, { paddingTop: insets.top + 10 }]}>
        <View style={{ flex: 1 }}>
          <T w="black" size={30} style={{ letterSpacing: -0.8 }}>
            Matches
          </T>
          <T size={13} color={C.textMute} style={{ marginTop: 2 }}>
            {longDate(day.toISOString())}
            {total ? `  ·  ${total} game${total === 1 ? '' : 's'}` : ''}
          </T>
        </View>
        <Tap haptic onPress={() => router.push('/following')} style={styles.iconBtn}>
          <MaterialCommunityIcons name="tune-variant" size={20} color={C.text} />
        </Tap>
      </View>
      <View style={{ marginTop: 14 }}>
        <DateStrip value={day} onChange={setDay} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        <Chip label="All" active={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip
          label="Live"
          tone="live"
          active={filter === 'live'}
          count={liveCount}
          onPress={() => setFilter('live')}
          icon={liveCount > 0 && filter !== 'live' ? <LiveDot size={6} /> : undefined}
        />
        <Chip label="My teams" active={filter === 'mine'} count={yours.length} onPress={() => setFilter('mine')} />
      </ScrollView>
      {filter === 'all' && <MutedList />}
      {yours.length > 0 && filter === 'all' && (
        <View style={{ marginBottom: 18 }}>
          <View style={{ paddingHorizontal: 16 }}>
            <SectionTitle>Your teams</SectionTitle>
          </View>
          <FlatList
            horizontal
            data={yours}
            keyExtractor={(m) => m.key}
            showsHorizontalScrollIndicator={false}
            snapToInterval={302}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
            renderItem={({ item }) => <HeroMatch m={item} width={290} />}
          />
        </View>
      )}
      {errorCount > 0 && (
        <View style={styles.err}>
          <MaterialCommunityIcons name="wifi-alert" size={16} color={C.draw} />
          <T size={12.5} color={C.textDim}>
            {errorCount} feed{errorCount > 1 ? 's' : ''} failed to load. Pull to retry.
          </T>
        </View>
      )}
    </View>
  );

  let empty: React.ReactNode = null;
  if (!plan.length) {
    empty = (
      <Empty
        icon={<MaterialCommunityIcons name="star-four-points-outline" size={44} color={C.accent} />}
        title="Build your feed"
        body="Pick sports, leagues and teams to follow. Scores, news and alerts all follow that tree."
        action={<Button label="Choose what to follow" onPress={() => router.push('/following')} />}
      />
    );
  } else if (allLoading) {
    empty = <LoadingCards />;
  } else if (!shown.length) {
    empty = (
      <Empty
        icon={<MaterialCommunityIcons name={filter === 'live' ? 'broadcast-off' : 'calendar-blank-outline'} size={40} color={C.textMute} />}
        title={filter === 'live' ? 'Nothing live right now' : 'No games on this day'}
        body={filter === 'live' ? 'Live games from what you follow show up here.' : 'Try another day from the strip above.'}
      />
    );
  }

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: C.bg }}
      data={shown}
      keyExtractor={(g) => g.key}
      ListHeaderComponent={header}
      ListEmptyComponent={<View style={{ paddingHorizontal: 16 }}>{empty}</View>}
      renderItem={({ item, index }) => (
        <View style={{ paddingHorizontal: 16 }}>
          <LeagueBlock g={item} index={index} />
        </View>
      )}
      contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE + insets.bottom }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { refetch(); LiveTracker?.syncNow(); }} tintColor={C.accent} colors={[C.accentInk]} progressBackgroundColor={C.accent} />}
    />
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  filters: { paddingHorizontal: 16, gap: 8, paddingVertical: 16 },
  leagueHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: C.cardHi },
  leagueLogo: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
  liveCount: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.liveSoft, borderRadius: R.pill, paddingHorizontal: 8, height: 22 },
  err: { flexDirection: 'row', gap: 8, alignItems: 'center', marginHorizontal: 16, marginBottom: 12, padding: 10, borderRadius: R.md, backgroundColor: C.card },
});
