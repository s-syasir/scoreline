import { Linking, PermissionsAndroid, Platform } from 'react-native';
import LiveTracker from '../../modules/live-tracker';
import { buildFetchPlan, useFollow } from '../store/follow';
import { getLeague, leagueKey } from '../data/catalog';

export { LiveTracker };

// Explicit taps (the Allow button) fall through to app settings once Android stops showing the dialog.
export async function ensureNotificationPermission(explicit = false) {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return true;
  const perm = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if (await PermissionsAndroid.check(perm)) return true;
  const r = await PermissionsAndroid.request(perm);
  if (r === 'granted') return true;
  if (explicit && r === 'never_ask_again') Linking.openSettings();
  return false;
}

export function trackerConfig() {
  const { leagues, teams, notif, quiet, tracking, briefings } = useFollow.getState();
  const notifyTeams = Object.values(teams).filter((t) => t.notify);
  const notifyLeagues = Object.entries(leagues).filter(([, v]) => v.notify).map(([k]) => k);
  // Only poll leagues that can actually produce an alert.
  const plan = buildFetchPlan(
    Object.fromEntries(notifyLeagues.map((k) => [k, leagues[k]])),
    Object.fromEntries(notifyTeams.map((t) => [`${t.sport}/${t.id}`, t])),
  );
  return {
    enabled: tracking,
    prefs: notif,
    quiet,
    leagues: plan.map((p) => ({
      sport: p.sport,
      league: p.league,
      name: getLeague(p.sport, p.league)?.name ?? p.league,
      all: !p.teamsOnly && !!leagues[leagueKey(p.sport, p.league)]?.notify,
    })),
    teams: Object.values(teams).map((t) => ({ sport: t.sport, id: t.id, notify: t.notify })),
    // Highlights cover every followed team, bell or not, plus fight cards with the bell on (they have no teams).
    highlights: buildFetchPlan(Object.fromEntries(notifyLeagues.filter((k) => k.startsWith('mma/')).map((k) => [k, leagues[k]])), teams).map((p) => ({
      sport: p.sport,
      league: p.league,
      all: !p.teamsOnly,
    })),
    // Briefings cover everything followed, bells or not.
    briefing: {
      slots: briefings.filter((b) => b.on && b.days.length).map((b) => ({ h: b.h, m: b.m, days: b.days })),
      leagues: buildFetchPlan(leagues, teams).map((p) => ({
        sport: p.sport,
        league: p.league,
        name: getLeague(p.sport, p.league)?.short ?? p.league,
        teamsOnly: p.teamsOnly,
      })),
    },
  };
}

export async function pushTrackerConfig() {
  if (!LiveTracker) return;
  try {
    await LiveTracker.setConfig(JSON.stringify(trackerConfig()));
  } catch (e) {
    console.warn('tracker config failed', e);
  }
}
