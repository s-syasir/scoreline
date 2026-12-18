export type SportId = 'soccer' | 'football' | 'basketball' | 'baseball' | 'hockey' | 'racing' | 'mma';
export type LeagueKind = 'team' | 'race' | 'fight';

export interface LeagueDef {
  sport: SportId;
  slug: string;
  name: string;
  short: string;
  logo: string;
  region: string;
  kind: LeagueKind;
  hasTable?: boolean;
  hasTransactions?: boolean;
  // Cups a club from this league also plays in, so followed teams show up there too.
  cups?: string[];
}

export interface SportDef {
  id: SportId;
  name: string;
  icon: string;
  tint: string;
}

export const SPORTS: SportDef[] = [
  { id: 'soccer', name: 'Football', icon: 'soccer', tint: '#3BE6A4' },
  { id: 'basketball', name: 'Basketball', icon: 'basketball', tint: '#FF8A3D' },
  { id: 'football', name: 'American Football', icon: 'football', tint: '#C08A5A' },
  { id: 'baseball', name: 'Baseball', icon: 'baseball', tint: '#F25A5A' },
  { id: 'hockey', name: 'Ice Hockey', icon: 'hockey-puck', tint: '#5AC8FA' },
  { id: 'racing', name: 'Motorsport', icon: 'racing-helmet', tint: '#FF2E4D' },
  { id: 'mma', name: 'MMA', icon: 'boxing-glove', tint: '#B07CFF' },
];

const SL = 'https://a.espncdn.com/i/leaguelogos/soccer/500/';
const ENG_CUPS = ['uefa.champions', 'uefa.europa', 'uefa.europa.conf', 'eng.fa', 'eng.league_cup'];
const EU = ['uefa.champions', 'uefa.europa', 'uefa.europa.conf'];

export const LEAGUES: LeagueDef[] = [
  { sport: 'soccer', slug: 'eng.1', name: 'Premier League', short: 'EPL', logo: SL + '23.png', region: 'England', kind: 'team', hasTable: true, cups: ENG_CUPS },
  { sport: 'soccer', slug: 'uefa.champions', name: 'Champions League', short: 'UCL', logo: SL + '2.png', region: 'Europe', kind: 'team', hasTable: true },
  { sport: 'soccer', slug: 'esp.1', name: 'LaLiga', short: 'LaLiga', logo: SL + '15.png', region: 'Spain', kind: 'team', hasTable: true, cups: [...EU, 'esp.copa_del_rey'] },
  { sport: 'soccer', slug: 'ger.1', name: 'Bundesliga', short: 'BL', logo: SL + '10.png', region: 'Germany', kind: 'team', hasTable: true, cups: [...EU, 'ger.dfb_pokal'] },
  { sport: 'soccer', slug: 'ita.1', name: 'Serie A', short: 'Serie A', logo: SL + '12.png', region: 'Italy', kind: 'team', hasTable: true, cups: [...EU, 'ita.coppa_italia'] },
  { sport: 'soccer', slug: 'fra.1', name: 'Ligue 1', short: 'L1', logo: SL + '9.png', region: 'France', kind: 'team', hasTable: true, cups: [...EU, 'fra.coupe_de_france'] },
  { sport: 'soccer', slug: 'uefa.europa', name: 'Europa League', short: 'UEL', logo: SL + '2310.png', region: 'Europe', kind: 'team', hasTable: true },
  { sport: 'soccer', slug: 'uefa.europa.conf', name: 'Conference League', short: 'UECL', logo: SL + '20296.png', region: 'Europe', kind: 'team', hasTable: true },
  { sport: 'soccer', slug: 'usa.1', name: 'MLS', short: 'MLS', logo: SL + '19.png', region: 'USA', kind: 'team', hasTable: true },
  { sport: 'soccer', slug: 'eng.2', name: 'Championship', short: 'EFL', logo: SL + '24.png', region: 'England', kind: 'team', hasTable: true, cups: ['eng.fa', 'eng.league_cup'] },
  { sport: 'soccer', slug: 'eng.fa', name: 'FA Cup', short: 'FA Cup', logo: SL + '40.png', region: 'England', kind: 'team' },
  { sport: 'soccer', slug: 'eng.league_cup', name: 'Carabao Cup', short: 'EFL Cup', logo: SL + '41.png', region: 'England', kind: 'team' },
  { sport: 'soccer', slug: 'ned.1', name: 'Eredivisie', short: 'ERE', logo: SL + '11.png', region: 'Netherlands', kind: 'team', hasTable: true, cups: EU },
  { sport: 'soccer', slug: 'por.1', name: 'Liga Portugal', short: 'LPT', logo: SL + '14.png', region: 'Portugal', kind: 'team', hasTable: true, cups: EU },
  { sport: 'soccer', slug: 'mex.1', name: 'Liga MX', short: 'LMX', logo: SL + '22.png', region: 'Mexico', kind: 'team', hasTable: true },
  { sport: 'soccer', slug: 'esp.copa_del_rey', name: 'Copa del Rey', short: 'CdR', logo: SL + '80.png', region: 'Spain', kind: 'team' },
  { sport: 'soccer', slug: 'ger.dfb_pokal', name: 'DFB-Pokal', short: 'DFB', logo: SL + '2061.png', region: 'Germany', kind: 'team' },
  { sport: 'soccer', slug: 'ita.coppa_italia', name: 'Coppa Italia', short: 'CI', logo: SL + '2192.png', region: 'Italy', kind: 'team' },
  { sport: 'soccer', slug: 'fra.coupe_de_france', name: 'Coupe de France', short: 'CdF', logo: SL + '182.png', region: 'France', kind: 'team' },
  { sport: 'soccer', slug: 'fifa.world', name: 'World Cup', short: 'WC', logo: SL + '4.png', region: 'World', kind: 'team', hasTable: true },

  { sport: 'basketball', slug: 'nba', name: 'NBA', short: 'NBA', logo: 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png', region: 'USA', kind: 'team', hasTable: true, hasTransactions: true },
  { sport: 'basketball', slug: 'wnba', name: 'WNBA', short: 'WNBA', logo: 'https://a.espncdn.com/i/teamlogos/leagues/500/wnba.png', region: 'USA', kind: 'team', hasTable: true, hasTransactions: true },
  { sport: 'basketball', slug: 'mens-college-basketball', name: 'NCAA Men', short: 'NCAAM', logo: 'https://a.espncdn.com/redesign/assets/img/icons/NCAASports_MensBasketball.png', region: 'USA', kind: 'team' },

  { sport: 'football', slug: 'nfl', name: 'NFL', short: 'NFL', logo: 'https://a.espncdn.com/i/teamlogos/leagues/500/nfl.png', region: 'USA', kind: 'team', hasTable: true, hasTransactions: true },
  { sport: 'football', slug: 'college-football', name: 'College Football', short: 'NCAAF', logo: 'https://a.espncdn.com/redesign/assets/img/icons/NCAASports_Football.png', region: 'USA', kind: 'team' },

  { sport: 'baseball', slug: 'mlb', name: 'MLB', short: 'MLB', logo: 'https://a.espncdn.com/i/teamlogos/leagues/500/mlb.png', region: 'USA', kind: 'team', hasTable: true, hasTransactions: true },

  { sport: 'hockey', slug: 'nhl', name: 'NHL', short: 'NHL', logo: 'https://a.espncdn.com/i/teamlogos/leagues/500/nhl.png', region: 'USA', kind: 'team', hasTable: true, hasTransactions: true },

  { sport: 'racing', slug: 'f1', name: 'Formula 1', short: 'F1', logo: 'https://a.espncdn.com/i/teamlogos/leagues/500/f1.png', region: 'World', kind: 'race' },

  { sport: 'mma', slug: 'ufc', name: 'UFC', short: 'UFC', logo: 'https://a.espncdn.com/i/teamlogos/leagues/500/ufc.png', region: 'World', kind: 'fight' },
];

export const leagueKey = (sport: string, slug: string) => `${sport}/${slug}`;

const byKey = new Map(LEAGUES.map((l) => [leagueKey(l.sport, l.slug), l]));
export function getLeague(sport: string, slug: string): LeagueDef | undefined {
  return byKey.get(leagueKey(sport, slug));
}
export function getSport(id: string): SportDef | undefined {
  return SPORTS.find((s) => s.id === id);
}
export function leaguesOf(sport: SportId) {
  return LEAGUES.filter((l) => l.sport === sport);
}
