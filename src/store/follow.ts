import { create } from 'zustand';
import { persist, createJSONStorage, StateStorage } from 'zustand/middleware';
import { createMMKV } from 'react-native-mmkv';
import { getLeague, leagueKey, LEAGUES, SportId, leaguesOf } from '../data/catalog';

export const mmkv = createMMKV({ id: 'scoreline' });

const storage: StateStorage = {
  getItem: (k) => mmkv.getString(k) ?? null,
  setItem: (k, v) => mmkv.set(k, v),
  removeItem: (k) => {
    mmkv.remove(k);
  },
};

export interface FollowedTeam {
  sport: string;
  league: string;
  id: string;
  name: string;
  short: string;
  abbr: string;
  logo?: string;
  color: string;
  notify: boolean;
}

export interface NotifPrefs {
  kickoff: boolean;
  goals: boolean;
  redCards: boolean;
  halftime: boolean;
  final: boolean;
  ongoing: boolean;
  highlights: boolean;
}

// Minutes since local midnight; alerts inside the window post silently.
export interface QuietHours {
  on: boolean;
  start: number;
  end: number;
}

export const DEFAULT_QUIET: QuietHours = { on: true, start: 23 * 60, end: 8 * 60 };

export interface Briefing {
  id: string;
  label: string;
  on: boolean;
  h: number;
  m: number;
  // JS getDay() numbers, 0 = Sunday.
  days: number[];
}

export const DEFAULT_BRIEFINGS: Briefing[] = [
  { id: 'weekend', label: 'Weekend mornings', on: true, h: 8, m: 0, days: [0, 6] },
  { id: 'daily', label: 'Every afternoon', on: true, h: 13, m: 0, days: [0, 1, 2, 3, 4, 5, 6] },
];

interface FollowState {
  leagues: Record<string, { notify: boolean }>;
  teams: Record<string, FollowedTeam>;
  notif: NotifPrefs;
  quiet: QuietHours;
  tracking: boolean;
  briefings: Briefing[];
  onboarded: boolean;
  toggleLeague: (sport: string, slug: string) => void;
  setLeagueNotify: (sport: string, slug: string, on: boolean) => void;
  setSport: (sport: SportId, on: boolean) => void;
  toggleTeam: (t: Omit<FollowedTeam, 'notify'>) => void;
  setTeamNotify: (sport: string, id: string, on: boolean) => void;
  setNotif: (p: Partial<NotifPrefs>) => void;
  setQuiet: (p: Partial<QuietHours>) => void;
  setTracking: (on: boolean) => void;
  setBriefing: (id: string, p: Partial<Briefing>) => void;
  setOnboarded: () => void;
}

export const teamKey = (sport: string, id: string) => `${sport}/${id}`;

export const useFollow = create<FollowState>()(
  persist(
    (set) => ({
      leagues: {},
      teams: {},
      notif: { kickoff: true, goals: true, redCards: true, halftime: false, final: true, ongoing: true, highlights: true },
      quiet: DEFAULT_QUIET,
      tracking: true,
      briefings: DEFAULT_BRIEFINGS,
      onboarded: false,
      toggleLeague: (sport, slug) =>
        set((s) => {
          const k = leagueKey(sport, slug);
          const leagues = { ...s.leagues };
          if (leagues[k]) delete leagues[k];
          else leagues[k] = { notify: false };
          return { leagues };
        }),
      setLeagueNotify: (sport, slug, on) =>
        set((s) => ({ leagues: { ...s.leagues, [leagueKey(sport, slug)]: { notify: on } } })),
      setSport: (sport, on) =>
        set((s) => {
          const leagues = { ...s.leagues };
          for (const l of leaguesOf(sport)) {
            const k = leagueKey(l.sport, l.slug);
            if (on) leagues[k] = leagues[k] ?? { notify: false };
            else delete leagues[k];
          }
          return { leagues };
        }),
      toggleTeam: (t) =>
        set((s) => {
          const k = teamKey(t.sport, t.id);
          const teams = { ...s.teams };
          if (teams[k]) delete teams[k];
          else teams[k] = { ...t, notify: true };
          return { teams };
        }),
      setTeamNotify: (sport, id, on) =>
        set((s) => {
          const k = teamKey(sport, id);
          if (!s.teams[k]) return s;
          return { teams: { ...s.teams, [k]: { ...s.teams[k], notify: on } } };
        }),
      setNotif: (p) => set((s) => ({ notif: { ...s.notif, ...p } })),
      setQuiet: (p) => set((s) => ({ quiet: { ...s.quiet, ...p } })),
      setTracking: (on) => set({ tracking: on }),
      setBriefing: (id, p) => set((s) => ({ briefings: s.briefings.map((b) => (b.id === id ? { ...b, ...p } : b)) })),
      setOnboarded: () => set({ onboarded: true }),
    }),
    {
      name: 'follow',
      storage: createJSONStorage(() => storage),
      version: 2,
      migrate: (old: any, version) => {
        if (version < 2) {
          old.notif = { ...old.notif, highlights: true };
          old.quiet = DEFAULT_QUIET;
        }
        return old;
      },
    },
  ),
);

export interface FetchPlan {
  sport: string;
  league: string;
  // Only matches involving followed teams are kept when the league itself is not followed.
  teamsOnly: boolean;
}

export function buildFetchPlan(leagues: FollowState['leagues'], teams: FollowState['teams']): FetchPlan[] {
  const plan = new Map<string, FetchPlan>();
  for (const k of Object.keys(leagues)) {
    const [sport, league] = k.split('/');
    if (getLeague(sport, league)) plan.set(k, { sport, league, teamsOnly: false });
  }
  for (const t of Object.values(teams)) {
    const def = getLeague(t.sport, t.league);
    for (const slug of [t.league, ...(def?.cups ?? [])]) {
      const k = leagueKey(t.sport, slug);
      if (!plan.has(k)) plan.set(k, { sport: t.sport, league: slug, teamsOnly: true });
    }
  }
  const order = new Map(LEAGUES.map((l, i) => [leagueKey(l.sport, l.slug), i]));
  return [...plan.values()].sort(
    (a, b) => (order.get(leagueKey(a.sport, a.league)) ?? 999) - (order.get(leagueKey(b.sport, b.league)) ?? 999),
  );
}

export function isFollowedTeam(teams: FollowState['teams'], sport: string, id?: string) {
  return !!id && !!teams[teamKey(sport, id)];
}
