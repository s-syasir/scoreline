import { getJSON, getSummary, getTeamSchedule } from './espn';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports';

export type Tone = 'out' | 'doubt';

export interface Injury {
  status: string;
  tag: string;
  tone: Tone;
  detail?: string;
  returnDate?: string;
  comment?: string;
}

export interface SquadPlayer {
  id: string;
  name: string;
  short: string;
  jersey?: string;
  pos: string;
  group?: string;
  headshot?: string;
  injury?: Injury;
  apps?: number;
  starts?: number;
}

export interface Slot {
  pos: string;
  player: SquadPlayer;
  next?: SquadPlayer;
}

export interface Unit {
  title: string;
  rows: Slot[][];
  rowLabels?: string[];
}

export interface PitchSpot {
  player: SquadPlayer;
  pos: string;
  place: number;
  starts: number;
}

export interface Squad {
  view: 'pitch' | 'court' | 'diamond' | 'units' | 'none';
  note: string;
  formation?: string;
  pitch?: PitchSpot[];
  sample?: number;
  court?: Slot[];
  diamond?: Slot[];
  units: Unit[];
  bench: { title: string; players: SquadPlayer[] }[];
  injured: SquadPlayer[];
  hasInjuryData: boolean;
}

function tagOf(status: string) {
  const s = status.toLowerCase();
  if (s.includes('injured reserve')) return 'IR';
  if (s.includes('day-to-day')) return 'DTD';
  if (s.includes('questionable')) return 'Q';
  if (s.includes('doubtful')) return 'DOUBT';
  if (s.includes('probable')) return 'PROB';
  if (s.includes('suspen')) return 'SUSP';
  if (s.includes('out')) return 'OUT';
  if (s.includes('missing')) return 'ABSENT';
  return status.slice(0, 4).toUpperCase();
}

function toneOf(status: string): Tone {
  return /out|reserve|suspen|pup|inactive/i.test(status) ? 'out' : 'doubt';
}

function injuryFrom(status?: string, extra?: Partial<Injury>): Injury | undefined {
  if (!status || /^active$/i.test(status)) return undefined;
  return { status, tag: tagOf(status), tone: toneOf(status), ...extra };
}

function statOf(p: any, name: string): number | undefined {
  for (const c of p.statistics?.splits?.categories ?? []) {
    for (const s of c.stats ?? []) if (s.name === name) return s.value;
  }
  return undefined;
}

async function getRoster(sport: string, league: string, id: string): Promise<SquadPlayer[]> {
  const d = await getJSON(`${SITE}/${sport}/${league}/teams/${id}/roster`).catch(() => ({ athletes: [] }));
  const raw: any[] = d.athletes ?? [];
  const flat = raw[0]?.items ? raw.flatMap((g) => (g.items ?? []).map((p: any) => ({ ...p, _group: g.position }))) : raw;
  return flat.map((p: any) => {
    const apps = statOf(p, 'appearances');
    const subs = statOf(p, 'subIns');
    return {
      id: String(p.id),
      name: p.displayName ?? p.fullName ?? '',
      short: p.shortName ?? p.displayName ?? '',
      jersey: p.jersey,
      pos: p.position?.abbreviation ?? '',
      group: p._group ?? p.position?.parent?.displayName ?? p.position?.displayName,
      headshot: p.headshot?.href,
      injury: injuryFrom(p.injuries?.[0]?.status),
      apps,
      starts: apps != null ? apps - (subs ?? 0) : undefined,
    };
  });
}

async function getInjuries(sport: string, league: string, id: string): Promise<Map<string, Injury>> {
  const out = new Map<string, Injury>();
  const d = await getJSON(`${SITE}/${sport}/${league}/injuries?team=${id}`).catch(() => null);
  for (const i of d?.injuries ?? []) {
    const href: string = i.athlete?.links?.find((l: any) => /\/id\/\d+/.test(l.href))?.href ?? '';
    const aid = href.match(/\/id\/(\d+)/)?.[1];
    if (!aid || out.has(aid)) continue;
    const det = i.details ?? {};
    const detail = [det.side && det.side !== 'Not Specified' ? det.side : '', det.type, det.detail && det.detail !== 'Not Specified' && det.detail !== det.type ? det.detail : '']
      .filter(Boolean)
      .join(' ');
    const inj = injuryFrom(i.status, { detail: detail || undefined, returnDate: det.returnDate, comment: i.shortComment });
    if (inj) out.set(aid, inj);
  }
  return out;
}

async function getDepth(sport: string, league: string, id: string): Promise<any[]> {
  const d = await getJSON(`${SITE}/${sport}/${league}/teams/${id}/depthcharts`).catch(() => null);
  return (d?.depthchart ?? []).filter((g: any) => Object.keys(g.positions ?? {}).length);
}

const DIAMOND = ['p', 'c', '1b', '2b', 'ss', '3b', 'lf', 'cf', 'rf', 'dh'];
const COURT = ['pg', 'sg', 'sf', 'pf', 'c'];
const OFFENSE = ['qb', 'rb', 'fb', 'wr1', 'wr2', 'wr3', 'te', 'lt', 'lg', 'c', 'rg', 'rt'];

const GROUP_TITLE: Record<string, string> = {
  offense: 'Offense',
  defense: 'Defense',
  specialTeam: 'Special teams',
  injuredReserveOrOut: 'Injured reserve / out',
  practiceSquad: 'Practice squad',
  suspended: 'Suspended',
};

function benchGroups(players: SquadPlayer[], order?: string[]): { title: string; players: SquadPlayer[] }[] {
  const by = new Map<string, SquadPlayer[]>();
  for (const p of players) {
    const g = GROUP_TITLE[p.group ?? ''] ?? p.group ?? 'Squad';
    by.set(g, [...(by.get(g) ?? []), p]);
  }
  const keys = [...by.keys()];
  if (order) keys.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  return keys.map((k) => ({ title: k, players: by.get(k)! }));
}

// Without a published depth chart, the most frequent starters over recent games stand in.
async function recentStarters(sport: string, league: string, id: string, n: number) {
  const sched = await getTeamSchedule(sport, league, id);
  const games = sched.filter((m) => m.state === 'post').slice(-n);
  const sums = await Promise.allSettled(games.map((m) => getSummary(sport, m.league || league, m.id)));
  return sums.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
}

async function soccerSquad(sport: string, league: string, id: string, roster: SquadPlayer[]): Promise<Squad> {
  const sums = await recentStarters(sport, league, id, 6);
  const games = sums
    .map((s) => s.rosters?.find((r: any) => String(r.team?.id) === id))
    .filter((r: any) => r?.roster?.some((x: any) => x.starter));
  const byId = new Map(roster.map((p) => [p.id, p]));
  const base: Pick<Squad, 'units' | 'hasInjuryData'> = { units: [], hasInjuryData: false };
  if (!games.length) {
    return { ...base, view: 'none', note: 'No recent lineups yet.', bench: benchGroups(roster, GROUPS), injured: [] };
  }
  const formations = new Map<string, number>();
  for (const g of games) formations.set(g.formation ?? '', (formations.get(g.formation ?? '') ?? 0) + 1);
  const top = Math.max(...formations.values());
  const latest = games[games.length - 1];
  const template = [...games].reverse().find((g) => formations.get(g.formation ?? '') === top)!;
  const same = games.filter((g) => g.formation === template.formation);

  const starts = new Map<string, number>();
  const tally: { place: number; pid: string; n: number; last: number }[] = [];
  const cell = new Map<string, (typeof tally)[number]>();
  games.forEach((g, gi) => {
    for (const x of g.roster) {
      if (!x.starter) continue;
      const pid = String(x.athlete?.id);
      starts.set(pid, (starts.get(pid) ?? 0) + 1);
      if (!same.includes(g)) continue;
      const k = `${x.formationPlace}|${pid}`;
      const c = cell.get(k) ?? { place: Number(x.formationPlace), pid, n: 0, last: 0 };
      c.n++;
      c.last = gi;
      if (!cell.has(k)) {
        cell.set(k, c);
        tally.push(c);
      }
    }
  });
  // Optimal slot assignment: slot starts dominate, overall regularity breaks ties, adjacent roles are a fallback.
  const sameStarts = new Map<string, number>();
  const cellN = new Map<string, number>();
  const lastStart = new Map<string, number>();
  for (const c of tally) {
    sameStarts.set(c.pid, (sameStarts.get(c.pid) ?? 0) + c.n);
    cellN.set(`${c.place}|${c.pid}`, c.n);
    lastStart.set(c.pid, Math.max(lastStart.get(c.pid) ?? 0, c.last));
  }
  const posAt = new Map<number, string>(template.roster.filter((x: any) => x.starter).map((x: any) => [Number(x.formationPlace), x.position?.abbreviation ?? '']));
  const usualPos = new Map<string, string>();
  for (const g of same) for (const x of g.roster) if (x.starter) usualPos.set(String(x.athlete?.id), x.position?.abbreviation ?? '');
  const places = [...posAt.keys()];
  const pids = [...sameStarts.keys()];
  const weight = (pl: number, pid: string) => {
    const n = cellN.get(`${pl}|${pid}`) ?? 0;
    const base = 0.15 * sameStarts.get(pid)! + 0.01 * lastStart.get(pid)!;
    if (n) return n + base;
    return posDistance(usualPos.get(pid) ?? '', posAt.get(pl)!) <= 1 ? base - 0.5 : -100;
  };
  const pick = assign(places.map((pl) => pids.map((pid) => -weight(pl, pid))));
  const slotOf = new Map<number, string>();
  places.forEach((pl, i) => pick[i] >= 0 && slotOf.set(pl, pids[pick[i]]));

  // Regulars left out of the latest matchday squad entirely are usually injured or suspended.
  const inLatest = new Set(latest.roster.map((x: any) => String(x.athlete?.id)));
  const flag = (pid: string): Injury | undefined =>
    !inLatest.has(pid) && ((starts.get(pid) ?? 0) >= 2 || (byId.get(pid)?.starts ?? 0) >= 5) ? { status: 'Missing from last squad', tag: 'ABSENT', tone: 'doubt' } : undefined;

  const info = new Map<string, any>();
  for (const g of games) for (const x of g.roster) info.set(String(x.athlete?.id), x);
  const toPlayer = (pid: string): SquadPlayer => {
    const r = byId.get(pid);
    const x = info.get(pid);
    return {
      id: pid,
      name: r?.name ?? x?.athlete?.displayName ?? '',
      short: r?.short ?? x?.athlete?.shortName ?? '',
      jersey: r?.jersey ?? x?.jersey,
      pos: r?.pos ?? '',
      group: r?.group,
      apps: r?.apps,
      starts: r?.starts,
      injury: flag(pid),
    };
  };

  const pitch: PitchSpot[] = template.roster
    .filter((x: any) => x.starter)
    .map((x: any) => {
      const place = Number(x.formationPlace);
      const pid = slotOf.get(place) ?? String(x.athlete?.id);
      return { player: toPlayer(pid), pos: x.position?.abbreviation ?? '', place, starts: starts.get(pid) ?? 0 };
    });

  const xi = new Set(pitch.map((s) => s.player.id));
  const rest = roster
    .filter((p) => !xi.has(p.id))
    .map((p) => ({ ...p, injury: p.injury ?? flag(p.id) }))
    .sort((a, b) => (b.starts ?? -1) - (a.starts ?? -1) || (b.apps ?? -1) - (a.apps ?? -1));
  const injured = [...pitch.map((s) => s.player), ...rest].filter((p) => p.injury);
  return {
    ...base,
    view: 'pitch',
    formation: template.formation,
    note: `Most-used XI from the last ${games.length} games`,
    pitch,
    sample: games.length,
    bench: benchGroups(rest.map((p) => ({ ...p, group: GROUP_NAME[p.pos] ?? 'Squad' })), GROUPS),
    injured,
  };
}

// Hungarian algorithm for an n x m cost matrix (n <= m); returns the column chosen for each row.
function assign(cost: number[][]): number[] {
  const n = cost.length;
  const m = cost[0]?.length ?? 0;
  if (!n || m < n) return cost.map((_, i) => (i < m ? i : -1));
  const u = new Array(n + 1).fill(0);
  const v = new Array(m + 1).fill(0);
  const p = new Array(m + 1).fill(0);
  const way = new Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array(m + 1).fill(Infinity);
    const used = new Array(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const res = new Array(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) res[p[j] - 1] = j - 1;
  return res;
}

function posDepth(p: string) {
  const u = p.toUpperCase();
  if (/^G/.test(u)) return 0;
  if (/^(CD|CB|LB|RB|D|SW)/.test(u)) return /WB/.test(u) ? 1.5 : 1;
  if (/^DM/.test(u)) return 2;
  if (/^(CM|LM|RM|M)/.test(u)) return 3;
  if (/^AM/.test(u)) return 4;
  if (/^(LW|RW|LF|RF)/.test(u)) return 4.5;
  return 5;
}

function posSide(p: string) {
  const u = p.toUpperCase();
  return (/^L|-L$/.test(u) ? -1 : 0) + (/^R|-R$/.test(u) ? 1 : 0);
}

function posDistance(a: string, b: string) {
  return Math.abs(posDepth(a) - posDepth(b)) * 2 + Math.abs(posSide(a) - posSide(b));
}

const GROUP_NAME: Record<string, string> = { G: 'Goalkeepers', D: 'Defenders', M: 'Midfielders', F: 'Forwards' };
const GROUPS = Object.values(GROUP_NAME);

async function buildSquad(sport: string, league: string, id: string): Promise<Squad> {
  const [rosterRaw, inj, depth] = await Promise.all([
    getRoster(sport, league, id),
    getInjuries(sport, league, id),
    sport === 'soccer' ? Promise.resolve([]) : getDepth(sport, league, id),
  ]);
  const roster = rosterRaw.map((p) => ({ ...p, injury: inj.get(p.id) ?? p.injury }));
  if (sport === 'soccer') return soccerSquad(sport, league, id, roster);

  const byId = new Map(roster.map((p) => [p.id, p]));
  const hasInjuryData = true;
  const injuredBase = roster.filter((p) => p.injury);
  const pick = (a: any, pos: string): SquadPlayer | undefined => {
    if (!a) return undefined;
    const r = byId.get(String(a.id));
    return r ?? { id: String(a.id), name: a.displayName, short: a.shortName ?? a.displayName, pos: pos.toUpperCase(), injury: injuryFrom(a.injuries?.[0]?.status) };
  };
  const slot = (g: any, pos: string, i = 0): Slot | null => {
    const list = g?.positions?.[pos]?.athletes ?? [];
    const player = pick(list[i], pos);
    if (!player) return null;
    return { pos: g.positions[pos].position?.abbreviation ?? pos.toUpperCase(), player, next: pick(list[i + 1], pos) };
  };
  const notIn = (ids: Set<string>) => roster.filter((p) => !ids.has(p.id));
  const idsOf = (slots: (Slot | null)[]) => new Set(slots.flatMap((s) => (s ? [s.player.id] : [])));

  if (sport === 'basketball') {
    let court: Slot[] = [];
    let note = 'Depth chart starters';
    if (depth[0]) court = COURT.map((p) => slot(depth[0], p)).filter(Boolean) as Slot[];
    if (court.length < 5) {
      const sums = await recentStarters(sport, league, id, 5);
      const count = new Map<string, number>();
      for (const s of sums) {
        const team = s.boxscore?.players?.find((t: any) => String(t.team?.id) === id);
        for (const a of team?.statistics?.[0]?.athletes ?? []) if (a.starter) count.set(String(a.athlete?.id), (count.get(String(a.athlete?.id)) ?? 0) + 1);
      }
      const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
      court = top.flatMap(([pid]) => (byId.get(pid) ? [{ pos: byId.get(pid)!.pos, player: byId.get(pid)! }] : []));
      note = sums.length ? `Most frequent starters, last ${sums.length} games` : 'Roster';
    }
    const ids = idsOf(court);
    const rot: SquadPlayer[] = [];
    if (depth[0]) {
      for (let r = 1; r < 4; r++) for (const p of COURT) {
        const s = slot(depth[0], p, r);
        if (s && !ids.has(s.player.id) && !rot.some((x) => x.id === s.player.id)) rot.push(s.player);
      }
    }
    const rest = notIn(new Set([...ids, ...rot.map((p) => p.id)]));
    return {
      view: court.length ? 'court' : 'none',
      note,
      court,
      units: [],
      bench: [{ title: 'Bench', players: [...rot, ...rest] }],
      injured: injuredBase,
      hasInjuryData,
    };
  }

  if (sport === 'baseball' && depth[0]) {
    const g = depth[0];
    const diamond = DIAMOND.map((p) => slot(g, p)).filter(Boolean) as Slot[];
    const rotation = (g.positions.p?.athletes ?? []).slice(1, 5).map((a: any) => ({ pos: 'SP', player: pick(a, 'sp')! }));
    const pen = [slot(g, 'cl'), ...(g.positions.rp?.athletes ?? []).map((a: any) => ({ pos: 'RP', player: pick(a, 'rp')! }))].filter(Boolean) as Slot[];
    const ids = idsOf([...diamond, ...rotation, ...pen]);
    return {
      view: 'diamond',
      note: 'Depth chart starters',
      diamond,
      units: [
        { title: 'Rotation', rows: rotation.map((s: Slot) => [s]) },
        { title: 'Bullpen', rows: pen.map((s) => [s]) },
      ].filter((u) => u.rows.length),
      bench: benchGroups(notIn(ids)),
      injured: injuredBase,
      hasInjuryData,
    };
  }

  if (sport === 'hockey' && depth[0]) {
    const g = depth.find((x) => /default|even/i.test(x.name)) ?? depth[0];
    const n = (k: string) => g.positions[k]?.athletes?.length ?? 0;
    const lines: Slot[][] = [];
    for (let i = 0; i < Math.max(n('lw'), n('c'), n('rw')) && i < 4; i++) lines.push(['lw', 'c', 'rw'].map((k) => slot(g, k, i)).filter(Boolean) as Slot[]);
    const pairs: Slot[][] = [];
    for (let i = 0; i < Math.max(n('ld'), n('rd')) && i < 3; i++) pairs.push(['ld', 'rd'].map((k) => slot(g, k, i)).filter(Boolean) as Slot[]);
    const goalies = (g.positions.g?.athletes ?? []).slice(0, 2).map((a: any) => [{ pos: 'G', player: pick(a, 'g')! }]);
    const units: Unit[] = [
      { title: 'Forward lines', rows: lines, rowLabels: lines.map((_, i) => `L${i + 1}`) },
      { title: 'Defence pairs', rows: pairs, rowLabels: pairs.map((_, i) => `D${i + 1}`) },
      { title: 'Goalies', rows: goalies, rowLabels: goalies.map((_: any, i: number) => (i ? 'Backup' : 'Starter')) },
    ].filter((u) => u.rows.length);
    const ids = new Set(units.flatMap((u) => u.rows.flat().map((s) => s.player.id)));
    return { view: 'units', note: 'Depth chart lines', units, bench: [{ title: 'Extras', players: notIn(ids) }], injured: injuredBase, hasInjuryData };
  }

  if (sport === 'football' && depth.length) {
    const off = depth.find((g) => g.positions.qb);
    const st = depth.find((g) => g.positions.pk || g.positions.p);
    const def = depth.find((g) => g !== off && g !== st);
    const unit = (title: string, g: any, keys?: string[]): Unit | null => {
      if (!g) return null;
      const order = keys ? keys.filter((k) => g.positions[k]) : Object.keys(g.positions);
      return { title: `${title}${g.name && !/special/i.test(g.name) ? ` · ${g.name}` : ''}`, rows: order.map((k) => slot(g, k)).filter(Boolean).map((s) => [s!]) };
    };
    const units = [unit('Offense', off, OFFENSE), unit('Defense', def), unit('Special teams', st)].filter((u): u is Unit => !!u?.rows.length);
    const ids = new Set(units.flatMap((u) => u.rows.flat().map((s) => s.player.id)));
    return { view: 'units', note: 'Depth chart starters', units, bench: benchGroups(notIn(ids)), injured: injuredBase, hasInjuryData };
  }

  return { view: 'none', note: 'No depth chart published', units: [], bench: benchGroups(roster), injured: injuredBase, hasInjuryData };
}

const rankOf = (i: Injury) => (/reserve/i.test(i.status) ? 3 : i.tone === 'out' ? 2 : 1);

export async function getSquad(sport: string, league: string, id: string): Promise<Squad> {
  const q = await buildSquad(sport, league, id);
  const starters = new Set([
    ...(q.pitch ?? []).map((s) => s.player.id),
    ...[...(q.court ?? []), ...(q.diamond ?? []), ...q.units.flatMap((u) => u.rows.flat())].map((s) => s.player.id),
  ]);
  // Starters and game-time decisions matter more than long-term reserve lists.
  const injured = [...q.injured].sort((a, b) => Number(starters.has(b.id)) - Number(starters.has(a.id)) || rankOf(a.injury!) - rankOf(b.injury!));
  const bench = q.bench.filter((g) => g.title !== GROUP_TITLE.injuredReserveOrOut);
  return { ...q, injured, bench };
}
