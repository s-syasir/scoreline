import { getLeague, LeagueKind } from '../data/catalog';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports';
const V2 = 'https://site.api.espn.com/apis/v2/sports';

export async function getJSON<T = any>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

export type State = 'pre' | 'in' | 'post';

export interface Side {
  id: string;
  name: string;
  short: string;
  abbr: string;
  logo?: string;
  color: string;
  altColor: string;
  score?: string;
  winner?: boolean;
  record?: string;
  form?: string;
  linescores?: string[];
  reds: number;
  homeAway: 'home' | 'away';
}

export interface Podium {
  pos: number;
  name: string;
  flag?: string;
  winner?: boolean;
}

export interface Match {
  key: string;
  id: string;
  sport: string;
  league: string;
  leagueName: string;
  leagueLogo?: string;
  kind: LeagueKind;
  date: string;
  state: State;
  completed: boolean;
  statusName: string;
  short: string;
  detail: string;
  clock?: string;
  period?: number;
  home: Side;
  away: Side;
  venue?: string;
  broadcast?: string;
  note?: string;
  title?: string;
  subtitle?: string;
  podium?: Podium[];
}

export function ymd(d: Date) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

export function sameLocalDay(iso: string, day: Date) {
  const d = new Date(iso);
  return d.getFullYear() === day.getFullYear() && d.getMonth() === day.getMonth() && d.getDate() === day.getDate();
}

function scoreOf(s: any): string | undefined {
  if (s == null) return undefined;
  if (typeof s === 'object') return s.displayValue ?? (s.value != null ? String(s.value) : undefined);
  return String(s);
}

function logoOf(team: any): string | undefined {
  if (!team) return undefined;
  if (team.logo) return team.logo;
  const logos: any[] = team.logos ?? [];
  const dark = logos.find((l) => l.rel?.includes('dark'));
  return (dark ?? logos[0])?.href;
}

export function sideOf(c: any, reds = 0): Side {
  const t = c?.team ?? c?.athlete ?? {};
  return {
    id: String(t.id ?? c?.id ?? ''),
    name: t.displayName ?? t.fullName ?? t.name ?? 'TBD',
    short: t.shortDisplayName ?? t.shortName ?? t.name ?? t.displayName ?? 'TBD',
    abbr: t.abbreviation ?? (t.shortDisplayName ?? t.displayName ?? '').slice(0, 3).toUpperCase(),
    logo: logoOf(t) ?? t.flag?.href,
    color: t.color ?? '3A4152',
    altColor: t.alternateColor ?? '1A1D25',
    score: scoreOf(c?.score),
    winner: c?.winner,
    record: c?.records?.[0]?.summary ?? c?.record?.[0]?.displayValue,
    form: c?.form,
    linescores: c?.linescores?.map((l: any) => l.displayValue ?? String(l.value ?? '')),
    reds,
    homeAway: c?.homeAway === 'away' ? 'away' : 'home',
  };
}

function statusOf(st: any) {
  const t = st?.type ?? {};
  return {
    state: (t.state ?? 'pre') as State,
    completed: !!t.completed,
    statusName: t.name ?? '',
    short: t.shortDetail ?? t.detail ?? '',
    detail: t.detail ?? t.description ?? '',
    clock: st?.displayClock,
    period: st?.period,
  };
}

function broadcastOf(comp: any): string | undefined {
  const b = comp?.broadcasts?.[0]?.names?.[0] ?? comp?.broadcasts?.[0]?.media?.shortName ?? comp?.geoBroadcasts?.[0]?.media?.shortName;
  return b || undefined;
}

export function normalizeTeamEvent(ev: any, sport: string, league: string, leagueName?: string, leagueLogo?: string): Match | null {
  const comp = ev.competitions?.[0];
  if (!comp) return null;
  const cs: any[] = comp.competitors ?? [];
  const homeC = cs.find((c) => c.homeAway === 'home') ?? cs[0];
  const awayC = cs.find((c) => c.homeAway === 'away') ?? cs[1];
  if (!homeC || !awayC) return null;
  const reds = (id: string) =>
    (comp.details ?? []).filter((d: any) => d.redCard && String(d.team?.id) === String(id)).length;
  const def = getLeague(sport, league);
  const st = statusOf(comp.status ?? ev.status);
  return {
    key: `${sport}/${league}/${ev.id}`,
    id: String(ev.id),
    sport,
    league,
    leagueName: def?.name ?? leagueName ?? ev.league?.abbreviation ?? league,
    leagueLogo: def?.logo ?? leagueLogo,
    kind: 'team',
    date: comp.date ?? ev.date,
    ...st,
    home: sideOf(homeC, reds(homeC.team?.id ?? homeC.id)),
    away: sideOf(awayC, reds(awayC.team?.id ?? awayC.id)),
    venue: comp.venue?.fullName,
    broadcast: broadcastOf(comp),
    note: comp.notes?.[0]?.headline ?? comp.altGameNote,
  };
}

const blankSide = (name: string): Side => ({
  id: '', name, short: name, abbr: '', color: '3A4152', altColor: '1A1D25', reds: 0, homeAway: 'home',
});

function podiumOf(comp: any): Podium[] {
  return [...(comp.competitors ?? [])]
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
    .slice(0, 3)
    .map((c, i) => ({
      pos: c.order ?? i + 1,
      name: c.athlete?.shortName ?? c.athlete?.displayName ?? c.team?.displayName ?? '?',
      flag: c.athlete?.flag?.href,
      winner: c.winner,
    }));
}

function normalizeRace(ev: any, sport: string, league: string): Match[] {
  const def = getLeague(sport, league);
  return (ev.competitions ?? []).map((comp: any) => {
    const st = statusOf(comp.status);
    return {
      key: `${sport}/${league}/${ev.id}#${comp.id}`,
      id: String(ev.id),
      sport,
      league,
      leagueName: def?.name ?? league,
      leagueLogo: def?.logo,
      kind: 'race' as const,
      date: comp.date ?? ev.date,
      ...st,
      home: blankSide(ev.shortName ?? ev.name),
      away: blankSide(''),
      venue: comp.venue?.fullName ?? ev.circuit?.fullName,
      broadcast: broadcastOf(comp),
      title: ev.name,
      subtitle: comp.type?.abbreviation ?? comp.type?.text ?? 'Session',
      podium: st.state === 'pre' ? undefined : podiumOf(comp),
    };
  });
}

function normalizeFight(ev: any, sport: string, league: string): Match {
  const def = getLeague(sport, league);
  const comps: any[] = ev.competitions ?? [];
  const main = comps[comps.length - 1];
  const names = (main?.competitors ?? []).map((c: any) => c.athlete?.shortName ?? c.athlete?.displayName);
  const st = statusOf(ev.status ?? main?.status);
  return {
    key: `${sport}/${league}/${ev.id}`,
    id: String(ev.id),
    sport,
    league,
    leagueName: def?.name ?? league,
    leagueLogo: def?.logo,
    kind: 'fight',
    date: ev.date,
    ...st,
    home: main ? sideOf(main.competitors?.[0]) : blankSide(''),
    away: main ? sideOf(main.competitors?.[1]) : blankSide(''),
    venue: main?.venue?.fullName,
    broadcast: broadcastOf(main),
    title: ev.name,
    subtitle: names.length === 2 ? `${names[0]} vs ${names[1]}` : `${comps.length} bouts`,
  };
}

export function normalizeEvent(ev: any, sport: string, league: string, kind: LeagueKind, leagueName?: string, leagueLogo?: string): Match[] {
  if (kind === 'race') return normalizeRace(ev, sport, league);
  if (kind === 'fight') return [normalizeFight(ev, sport, league)];
  const m = normalizeTeamEvent(ev, sport, league, leagueName, leagueLogo);
  return m ? [m] : [];
}

async function scoreboardDays(sport: string, league: string, days: Date[]): Promise<any[]> {
  // ESPN rejects date ranges for most leagues, so fetch each day separately.
  const settled = await Promise.allSettled(
    days.map((d) => getJSON(`${SITE}/${sport}/${league}/scoreboard?dates=${ymd(d)}&limit=400`)),
  );
  const ok = settled.filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled').map((r) => r.value);
  if (!ok.length) throw (settled[0] as PromiseRejectedResult).reason;
  return ok;
}

export async function getScoreboard(sport: string, league: string, day: Date): Promise<Match[]> {
  const next = new Date(day);
  next.setDate(day.getDate() + 1);
  // ESPN buckets by US Eastern date, so late local games can sit on the next day's board.
  const pages = await scoreboardDays(sport, league, [day, next]);
  const kind = getLeague(sport, league)?.kind ?? 'team';
  const seen = new Set<string>();
  const all: Match[] = [];
  for (const data of pages) {
    const lg = data.leagues?.[0];
    for (const ev of data.events ?? []) {
      for (const m of normalizeEvent(ev, sport, league, kind, lg?.name, lg?.logos?.[0]?.href)) {
        if (seen.has(m.key)) continue;
        seen.add(m.key);
        all.push(m);
      }
    }
  }
  return all.filter((m) => sameLocalDay(m.date, day));
}

export async function getEventRaw(sport: string, league: string, id: string, dateISO?: string) {
  const d = dateISO ? new Date(dateISO) : new Date();
  const days = [-1, 0, 1].map((o) => {
    const x = new Date(d);
    x.setDate(d.getDate() + o);
    return x;
  });
  const pages = await scoreboardDays(sport, league, days);
  for (const data of pages) {
    const ev = (data.events ?? []).find((e: any) => String(e.id) === String(id));
    if (ev) return ev;
  }
  return null;
}

export async function getSummary(sport: string, league: string, id: string) {
  return getJSON(`${SITE}/${sport}/${league}/summary?event=${id}`);
}

export interface TeamLite {
  id: string;
  name: string;
  short: string;
  abbr: string;
  logo?: string;
  color: string;
}

export async function getTeams(sport: string, league: string): Promise<TeamLite[]> {
  const data = await getJSON(`${SITE}/${sport}/${league}/teams?limit=500`);
  const teams: any[] = data.sports?.[0]?.leagues?.[0]?.teams ?? [];
  return teams
    .map(({ team: t }) => ({
      id: String(t.id),
      name: t.displayName,
      short: t.shortDisplayName ?? t.name,
      abbr: t.abbreviation,
      logo: logoOf(t),
      color: t.color ?? '3A4152',
    }))
    .sort((a, b) => a.short.localeCompare(b.short));
}

export async function getTeamInfo(sport: string, league: string, id: string) {
  const data = await getJSON(`${SITE}/${sport}/${league}/teams/${id}`);
  const t = data.team ?? {};
  return {
    id: String(t.id),
    name: t.displayName as string,
    short: (t.shortDisplayName ?? t.name) as string,
    abbr: t.abbreviation as string,
    logo: logoOf(t),
    color: (t.color ?? '3A4152') as string,
    altColor: (t.alternateColor ?? '1A1D25') as string,
    record: t.record?.items?.[0]?.summary as string | undefined,
    standing: t.standingSummary as string | undefined,
    location: t.location as string | undefined,
  };
}

export async function getTeamSchedule(sport: string, league: string, id: string): Promise<Match[]> {
  const [past, next] = await Promise.all([
    getJSON(`${SITE}/${sport}/${league}/teams/${id}/schedule`).catch(() => ({ events: [] })),
    getJSON(`${SITE}/${sport}/${league}/teams/${id}/schedule?fixture=true`).catch(() => ({ events: [] })),
  ]);
  const seen = new Set<string>();
  const out: Match[] = [];
  for (const ev of [...(past.events ?? []), ...(next.events ?? [])]) {
    if (seen.has(String(ev.id))) continue;
    seen.add(String(ev.id));
    const slug = ev.league?.slug ?? league;
    const m = normalizeTeamEvent(ev, sport, slug, ev.league?.name ?? ev.league?.abbreviation);
    if (m) out.push(m);
  }
  return out.sort((a, b) => +new Date(a.date) - +new Date(b.date));
}

export interface StandingRow {
  teamId: string;
  name: string;
  short: string;
  abbr: string;
  logo?: string;
  rank: number;
  stats: Record<string, string>;
  note?: { color: string; description: string };
}

export interface StandingGroup {
  name: string;
  rows: StandingRow[];
}

export const TABLE_COLS: Record<string, { key: string; label: string }[]> = {
  soccer: [
    { key: 'gamesPlayed', label: 'P' },
    { key: 'wins', label: 'W' },
    { key: 'ties', label: 'D' },
    { key: 'losses', label: 'L' },
    { key: 'pointDifferential', label: 'GD' },
    { key: 'points', label: 'PTS' },
  ],
  basketball: [
    { key: 'wins', label: 'W' },
    { key: 'losses', label: 'L' },
    { key: 'winPercent', label: 'PCT' },
    { key: 'gamesBehind', label: 'GB' },
    { key: 'streak', label: 'STRK' },
  ],
  football: [
    { key: 'wins', label: 'W' },
    { key: 'losses', label: 'L' },
    { key: 'ties', label: 'T' },
    { key: 'winPercent', label: 'PCT' },
    { key: 'streak', label: 'STRK' },
  ],
  hockey: [
    { key: 'gamesPlayed', label: 'GP' },
    { key: 'wins', label: 'W' },
    { key: 'losses', label: 'L' },
    { key: 'otLosses', label: 'OTL' },
    { key: 'points', label: 'PTS' },
  ],
  baseball: [
    { key: 'wins', label: 'W' },
    { key: 'losses', label: 'L' },
    { key: 'winPercent', label: 'PCT' },
    { key: 'gamesBehind', label: 'GB' },
  ],
};

export async function getStandings(sport: string, league: string): Promise<StandingGroup[]> {
  const data = await getJSON(`${V2}/${sport}/${league}/standings`);
  const groups: StandingGroup[] = [];
  const walk = (n: any) => {
    if (n?.standings?.entries) {
      const rows: StandingRow[] = n.standings.entries.map((e: any, i: number) => {
        const stats: Record<string, string> = {};
        for (const s of e.stats ?? []) if (s.name) stats[s.name] = s.displayValue ?? String(s.value ?? '');
        const rank = Number(stats.rank) || Number(stats.playoffSeed) || i + 1;
        return {
          teamId: String(e.team?.id),
          name: e.team?.displayName,
          short: e.team?.shortDisplayName ?? e.team?.name,
          abbr: e.team?.abbreviation,
          logo: logoOf(e.team),
          rank,
          stats,
          note: e.note ? { color: e.note.color, description: e.note.description } : undefined,
        };
      });
      rows.sort((a, b) => a.rank - b.rank);
      groups.push({ name: n.name ?? n.abbreviation ?? 'Table', rows });
    }
    for (const c of n?.children ?? []) walk(c);
  };
  walk(data);
  return groups;
}

export interface NewsItem {
  id: string;
  headline: string;
  description?: string;
  image?: string;
  url: string;
  published: string;
  source: string;
  byline?: string;
  tags: string[];
  teamIds: string[];
  kind: 'story' | 'transaction' | 'gossip';
  teamLogo?: string;
  league?: string;
  articleId?: string;
  // ESPN 'Media' items are videos with no article text; they open on the website.
  video?: boolean;
}

export async function getNews(sport: string, league: string, teamId?: string): Promise<NewsItem[]> {
  const url = `${SITE}/${sport}/${league}/news?limit=40${teamId ? `&team=${teamId}` : ''}`;
  const data = await getJSON(url);
  return (data.articles ?? [])
    .filter((a: any) => a.links?.web?.href || a.links?.mobile?.href)
    .map((a: any) => ({
      id: String(a.id ?? a.dataSourceIdentifier ?? a.headline),
      headline: a.headline,
      description: a.description,
      image: a.images?.find((i: any) => i.type !== 'stitcher')?.url ?? a.images?.[0]?.url,
      url: a.links?.web?.href ?? a.links?.mobile?.href,
      published: a.published ?? a.lastModified,
      source: 'ESPN',
      byline: a.byline,
      tags: (a.categories ?? []).map((c: any) => c.description).filter(Boolean),
      teamIds: (a.categories ?? []).filter((c: any) => c.type === 'team').map((c: any) => String(c.teamId ?? c.team?.id)),
      kind: 'story' as const,
      league: `${sport}/${league}`,
      articleId: /\/sports\/news\/(\d+)/.exec(a.links?.api?.self?.href ?? '')?.[1],
      video: a.type === 'Media',
    }));
}

export async function getTransactions(sport: string, league: string): Promise<NewsItem[]> {
  const data = await getJSON(`${SITE}/${sport}/${league}/transactions?limit=60`);
  return (data.transactions ?? []).map((t: any, i: number) => ({
    id: `${league}-tx-${t.date}-${t.team?.id}-${i}`,
    headline: t.description,
    url: t.team?.links?.[0]?.href ?? `https://www.espn.com/${league}/transactions`,
    published: t.date,
    source: getLeague(sport, league)?.short ?? league.toUpperCase(),
    byline: t.team?.displayName,
    tags: [t.team?.displayName].filter(Boolean),
    teamIds: [String(t.team?.id)],
    kind: 'transaction' as const,
    teamLogo: logoOf(t.team),
    league: `${sport}/${league}`,
  }));
}

const TRANSFER_RX = /\b(transfers?|sign(s|ed|ing)|loan(s|ed)?|trade[sd]?|trade deadline|waive[sd]?|release[sd]?|contract|extension|free agen\w*|bid for|deal with)\b/i;
const NOISE_TX = /^(assigned|recalled|reassigned|activated|placed .* on the (injured|reserve)|sent .*\((AHL|G League|minors?|ECHL)\))/i;
export function isTransferish(n: NewsItem) {
  if (n.kind === 'transaction') return !NOISE_TX.test(n.headline);
  return n.kind === 'gossip' || TRANSFER_RX.test(n.headline);
}
