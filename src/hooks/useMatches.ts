import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { getScoreboard, Match, sameLocalDay } from '../api/espn';
import { buildFetchPlan, teamKey, useFollow } from '../store/follow';
import { getLeague, LeagueDef } from '../data/catalog';

export interface LeagueGroup {
  key: string;
  def?: LeagueDef;
  sport: string;
  league: string;
  name: string;
  logo?: string;
  matches: Match[];
}

const stateRank = { in: 0, pre: 1, post: 2 } as const;

export function useMatches(day: Date) {
  const leagues = useFollow((s) => s.leagues);
  const teams = useFollow((s) => s.teams);
  const plan = useMemo(() => buildFetchPlan(leagues, teams), [leagues, teams]);
  const dayKey = day.toDateString();
  const isToday = sameLocalDay(new Date().toISOString(), day);

  const results = useQueries({
    queries: plan.map((p) => ({
      queryKey: ['scoreboard', p.sport, p.league, dayKey],
      queryFn: () => getScoreboard(p.sport, p.league, day),
      staleTime: isToday ? 15_000 : 5 * 60_000,
      refetchInterval: (q: any) => {
        const data = q.state.data as Match[] | undefined;
        if (data?.some((m) => m.state === 'in')) return 20_000;
        return isToday ? 90_000 : false;
      },
    })),
  });

  const groups = useMemo(() => {
    const out: LeagueGroup[] = [];
    plan.forEach((p, i) => {
      let ms = (results[i]?.data ?? []) as Match[];
      if (p.teamsOnly) ms = ms.filter((m) => teams[teamKey(m.sport, m.home.id)] || teams[teamKey(m.sport, m.away.id)]);
      if (!ms.length) return;
      const def = getLeague(p.sport, p.league);
      out.push({
        key: `${p.sport}/${p.league}`,
        def,
        sport: p.sport,
        league: p.league,
        name: def?.name ?? ms[0].leagueName,
        logo: def?.logo ?? ms[0].leagueLogo,
        matches: [...ms].sort((a, b) => stateRank[a.state] - stateRank[b.state] || +new Date(a.date) - +new Date(b.date)),
      });
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results.map((r) => r.dataUpdatedAt).join(','), plan, teams]);

  const yours = useMemo(() => {
    const seen = new Set<string>();
    const list: Match[] = [];
    for (const g of groups)
      for (const m of g.matches)
        if ((teams[teamKey(m.sport, m.home.id)] || teams[teamKey(m.sport, m.away.id)]) && !seen.has(m.key)) {
          seen.add(m.key);
          list.push(m);
        }
    return list.sort((a, b) => stateRank[a.state] - stateRank[b.state] || +new Date(a.date) - +new Date(b.date));
  }, [groups, teams]);

  return {
    plan,
    groups,
    yours,
    loading: results.some((r) => r.isLoading),
    allLoading: plan.length > 0 && results.every((r) => r.isLoading),
    refreshing: results.some((r) => r.isRefetching && !r.isLoading),
    errorCount: results.filter((r) => r.isError).length,
    refetch: () => Promise.all(results.map((r) => r.refetch())),
    liveCount: groups.reduce((n, g) => n + g.matches.filter((m) => m.state === 'in').length, 0),
  };
}
