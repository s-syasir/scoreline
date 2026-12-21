import React, { useCallback, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { LinearGradient } from 'expo-linear-gradient';
import { C, R } from '../../theme';
import { Card, LiveDot, Logo, SectionTitle, T, Tap } from '../../components/ui';
import { TAB_BAR_SPACE } from '../../components/TabBar';
import { Briefing, NotifPrefs, useFollow } from '../../store/follow';
import { getLeague } from '../../data/catalog';
import { ensureNotificationPermission, LiveTracker, trackerConfig } from '../../lib/tracker';
import type { TrackerStatus } from '../../../modules/live-tracker';
import { ago } from '../../lib/format';
import { applyBackup, backupDir, backupNow, lastBackup, pickBackupDir, prettyDir, readBackup } from '../../lib/backup';

const ROWS: { key: keyof NotifPrefs; icon: string; title: string; body: string }[] = [
  { key: 'kickoff', icon: 'whistle', title: 'Kick-off', body: 'When one of your teams starts a game' },
  { key: 'goals', icon: 'soccer', title: 'Goals & scores', body: 'Goals, touchdowns, runs. Not every basket.' },
  { key: 'redCards', icon: 'cards', title: 'Red cards', body: 'Sendings-off in football' },
  { key: 'halftime', icon: 'timer-sand-complete', title: 'Half-time & periods', body: 'Half-time score, end of each NBA quarter' },
  { key: 'final', icon: 'flag-checkered', title: 'Full time', body: 'Final score' },
  { key: 'ongoing', icon: 'pin-outline', title: 'Live scores notification', body: 'Pinned, silent, updates every 30s while your teams play' },
  { key: 'highlights', icon: 'play-box-multiple-outline', title: 'Highlights', body: "When YouTube highlights are up for your teams' games, bell or not, and UFC events" },
];

type Picker = { id: string; label: string; h: number; m: number };

const hm = (min: number) => ({ h: Math.floor(min / 60), m: min % 60 });

function FollowingCard() {
  const teams = useFollow((s) => s.teams);
  const leagues = useFollow((s) => s.leagues);
  const ls = Object.entries(leagues)
    .map(([k, v]) => ({ def: getLeague(...(k.split('/') as [string, string])), notify: v.notify }))
    .filter((x) => x.def);
  const ts = Object.values(teams).sort((a, b) => a.name.localeCompare(b.name));
  const chip = (key: string, logo: string | undefined, label: string, bell: boolean, tile = false) => (
    <View key={key} style={styles.chip}>
      {tile ? (
        <View style={styles.tile}>
          <Logo uri={logo} size={15} label={label} />
        </View>
      ) : (
        <Logo uri={logo} size={18} label={label} />
      )}
      <T w="semibold" size={12.5} numberOfLines={1}>
        {label}
      </T>
      {bell && <MaterialCommunityIcons name="bell-ring" size={12} color={C.violet} />}
    </View>
  );
  return (
    <Tap scaleTo={0.985} onPress={() => router.push('/following')} style={styles.follow}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: ls.length + ts.length ? 12 : 0 }}>
        <View style={{ flex: 1 }}>
          <T w="bold" size={16}>
            Following
          </T>
          <T size={12} color={C.textMute} style={{ marginTop: 2 }}>
            {ls.length + ts.length ? `${ls.length} competition${ls.length === 1 ? '' : 's'} · ${ts.length} team${ts.length === 1 ? '' : 's'}` : 'Pick your sports, competitions and teams'}
          </T>
        </View>
        <View style={styles.edit}>
          <MaterialCommunityIcons name="pencil-outline" size={15} color={C.accentInk} />
          <T w="bold" size={12.5} color={C.accentInk}>
            Edit
          </T>
        </View>
      </View>
      <View style={styles.chips}>
        {ls.map((x) => chip(`${x.def!.sport}/${x.def!.slug}`, x.def!.logo, x.def!.short, x.notify, true))}
        {ts.map((t) => chip(`${t.sport}/${t.id}`, t.logo, t.short || t.name, t.notify))}
      </View>
    </Tap>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ false: C.cardHi, true: 'rgba(184,243,74,0.45)' }}
      thumbColor={value ? C.accent : '#8A90A2'}
    />
  );
}

function HealthRow({ ok, title, body, action, onPress }: { ok: boolean; title: string; body: string; action?: string; onPress?: () => void }) {
  return (
    <View style={styles.health}>
      <View style={[styles.dot, { backgroundColor: ok ? 'rgba(59,230,164,0.15)' : 'rgba(245,192,74,0.15)' }]}>
        <MaterialCommunityIcons name={ok ? 'check' : 'alert'} size={15} color={ok ? C.win : C.draw} />
      </View>
      <View style={{ flex: 1 }}>
        <T w="semibold" size={14}>
          {title}
        </T>
        <T size={12} color={C.textMute} style={{ marginTop: 2, lineHeight: 16 }}>
          {body}
        </T>
      </View>
      {!ok && action && (
        <Tap haptic onPress={onPress} style={styles.fix}>
          <T w="bold" size={12} color={C.accentInk}>
            {action}
          </T>
        </Tap>
      )}
    </View>
  );
}

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function clock(h: number, m: number) {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function TimeSheet({ b, onClose, onPick }: { b: Picker | null; onClose: () => void; onPick: (h: number, m: number) => void }) {
  const [pm, setPm] = useState(false);
  const [h12, setH12] = useState(8);
  const [m, setM] = useState(0);
  const [shown, setShown] = useState<string | null>(null);
  if (b && shown !== b.id) {
    setShown(b.id);
    setPm(b.h >= 12);
    setH12(b.h % 12 || 12);
    setM(b.m);
  }
  const h24 = (h12 % 12) + (pm ? 12 : 0);
  return (
    <Modal visible={!!b} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <T w="bold" size={16}>
            {b?.label}
          </T>
          <T num size={34} style={{ marginTop: 6 }}>
            {clock(h24, m)}
          </T>
          <View style={styles.ampm}>
            {['AM', 'PM'].map((x, i) => (
              <Tap key={x} haptic onPress={() => setPm(i === 1)} style={[styles.ampmBtn, pm === (i === 1) && { backgroundColor: C.accent }]}>
                <T w="bold" size={13} color={pm === (i === 1) ? C.accentInk : C.textDim}>
                  {x}
                </T>
              </Tap>
            ))}
          </View>
          <View style={styles.hours}>
            {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((x) => (
              <Tap key={x} haptic onPress={() => setH12(x)} style={[styles.hour, h12 === x && { backgroundColor: C.accent }]}>
                <T num size={16} color={h12 === x ? C.accentInk : C.text}>
                  {x}
                </T>
              </Tap>
            ))}
          </View>
          <View style={[styles.hours, { marginTop: 10 }]}>
            {[0, 15, 30, 45].map((x) => (
              <Tap key={x} haptic onPress={() => setM(x)} style={[styles.minute, m === x && { backgroundColor: C.violetSoft, borderColor: C.violet }]}>
                <T num size={14} color={m === x ? C.text : C.textDim}>
                  :{String(x).padStart(2, '0')}
                </T>
              </Tap>
            ))}
          </View>
          <Tap
            haptic
            onPress={() => {
              onPick(h24, m);
              onClose();
            }}
            style={styles.done}
          >
            <T w="bold" size={14} color={C.accentInk}>
              Set time
            </T>
          </Tap>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function BriefingRow({ b, onTime, last }: { b: Briefing; onTime: () => void; last: boolean }) {
  const setBriefing = useFollow((s) => s.setBriefing);
  return (
    <View style={[styles.brief, !last && styles.div]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={styles.rowIcon}>
          <MaterialCommunityIcons name={b.id === 'weekend' ? 'weather-sunset-up' : 'calendar-today'} size={18} color={b.on ? C.accent : C.textMute} />
        </View>
        <View style={{ flex: 1 }}>
          <T w="semibold" size={14}>
            {b.label}
          </T>
          <Tap onPress={onTime} style={styles.timeChip}>
            <T num size={13} color={b.on ? C.text : C.textMute}>
              {clock(b.h, b.m)}
            </T>
            <MaterialCommunityIcons name="chevron-down" size={14} color={C.textMute} />
          </Tap>
        </View>
        <Toggle
          value={b.on}
          onChange={(v) => {
            if (v) ensureNotificationPermission();
            setBriefing(b.id, { on: v });
          }}
        />
      </View>
      <View style={styles.days}>
        {DAYS.map((d, i) => {
          const on = b.days.includes(i);
          return (
            <Tap
              key={i}
              haptic
              onPress={() => setBriefing(b.id, { days: on ? b.days.filter((x) => x !== i) : [...b.days, i].sort() })}
              style={[styles.day, on && { backgroundColor: b.on ? C.accentSoft : C.cardHi, borderColor: b.on ? C.accent : C.lineHi }]}
            >
              <T w="bold" size={12} color={on ? (b.on ? C.accent : C.textDim) : C.textMute}>
                {d}
              </T>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

function BackupCard() {
  const [dir, setDir] = useState(backupDir());
  const [last, setLast] = useState(lastBackup());
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => Alert.alert('Backup', e instanceof Error ? e.message : String(e));

  const choose = async () => {
    const d = await pickBackupDir();
    if (!d) return null;
    setDir(d);
    return d;
  };
  const backup = async () => {
    setBusy(true);
    try {
      const d = dir ?? (await choose());
      if (!d) return;
      await backupNow(d);
      setLast(lastBackup());
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const restore = async () => {
    try {
      let d = dir;
      let b = d ? await readBackup(d).catch(() => null) : null;
      if (!b) {
        d = await choose();
        if (!d) return;
        b = await readBackup(d);
      }
      if (!b) return Alert.alert('No backup found', 'There is no scoreline-backup.json in that folder.');
      const nT = Object.keys(b.data.teams ?? {}).length;
      const nL = Object.keys(b.data.leagues ?? {}).length;
      const when = new Date(b.exportedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
      Alert.alert('Restore backup?', `${nT} team${nT === 1 ? '' : 's'} and ${nL} competition${nL === 1 ? '' : 's'}, saved ${when}. This replaces what you follow now.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Restore', onPress: () => applyBackup(b!) },
      ]);
    } catch (e) {
      fail(e);
    }
  };

  return (
    <Card style={{ marginBottom: 20 }}>
      <Tap onPress={choose} style={styles.row}>
        <View style={styles.rowIcon}>
          <MaterialCommunityIcons name="folder-outline" size={18} color={dir ? C.accent : C.textMute} />
        </View>
        <View style={{ flex: 1 }}>
          <T w="semibold" size={14}>
            {dir ? prettyDir(dir) : 'Choose a backup folder'}
          </T>
          <T size={12} color={C.textMute} style={{ marginTop: 2 }}>
            {dir
              ? `Backs up automatically when you change anything${last ? ` · last ${ago(new Date(last).toISOString()).replace(/^now$/, 'just now').replace(/^(\d+[mhd])$/, '$1 ago')}` : ''}`
              : 'Suggested: Download/Scoreline'}
          </T>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={18} color={C.textMute} />
      </Tap>
      <View style={[styles.div, { marginHorizontal: 14 }]} />
      <View style={{ flexDirection: 'row', gap: 10, padding: 14 }}>
        <Tap haptic disabled={busy} onPress={backup} style={[styles.pill, { backgroundColor: C.accent }]}>
          <MaterialCommunityIcons name="content-save-outline" size={16} color={C.accentInk} />
          <T w="bold" size={13} color={C.accentInk}>
            Back up now
          </T>
        </Tap>
        <Tap haptic onPress={restore} style={[styles.pill, { backgroundColor: C.cardHi, borderWidth: 1, borderColor: C.lineHi }]}>
          <MaterialCommunityIcons name="backup-restore" size={16} color={C.text} />
          <T w="bold" size={13}>
            Restore
          </T>
        </Tap>
      </View>
    </Card>
  );
}

export default function Settings() {
  const insets = useSafeAreaInsets();
  const notif = useFollow((s) => s.notif);
  const setNotif = useFollow((s) => s.setNotif);
  const tracking = useFollow((s) => s.tracking);
  const setTracking = useFollow((s) => s.setTracking);
  const teams = useFollow((s) => s.teams);
  const leagues = useFollow((s) => s.leagues);
  const [status, setStatus] = useState<TrackerStatus | null>(null);
  const briefings = useFollow((s) => s.briefings);
  const setBriefing = useFollow((s) => s.setBriefing);
  const [editing, setEditing] = useState<Picker | null>(null);
  const quiet = useFollow((s) => s.quiet);
  const setQuiet = useFollow((s) => s.setQuiet);

  const refresh = useCallback(() => {
    LiveTracker?.getStatus().then(setStatus).catch(() => setStatus(null));
  }, []);
  useFocusEffect(
    useCallback(() => {
      refresh();
      const t = setInterval(refresh, 4000);
      return () => clearInterval(t);
    }, [refresh]),
  );

  const watched = trackerConfig();
  const alertTeams = Object.values(teams).filter((t) => t.notify).length;
  const alertLeagues = Object.values(leagues).filter((l) => l.notify).length;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: TAB_BAR_SPACE + insets.bottom, paddingHorizontal: 16 }}>
      <View style={{ paddingHorizontal: 4 }}>
        <T w="black" size={30} style={{ letterSpacing: -0.8 }}>
          Settings
        </T>
        <T size={13} color={C.textMute} style={{ marginTop: 2 }}>
          Runs on your phone. No Google services, no account.
        </T>
      </View>

      <View style={{ marginTop: 18 }}>
        <FollowingCard />
      </View>

      <View style={styles.hero}>
        <LinearGradient colors={['rgba(139,124,255,0.35)', 'rgba(184,243,74,0.12)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={styles.heroIcon}>
            {status?.serviceRunning ? <LiveDot size={9} color={C.accent} /> : <MaterialCommunityIcons name="radar" size={22} color={C.text} />}
          </View>
          <View style={{ flex: 1 }}>
            <T w="bold" size={16}>
              {status?.serviceRunning ? `Tracking ${status.liveCount} live game${status.liveCount === 1 ? '' : 's'}` : tracking ? 'Standing by' : 'Alerts off'}
            </T>
            <T size={12.5} color={C.textDim} style={{ marginTop: 2 }}>
              {tracking
                ? `${alertTeams} team${alertTeams === 1 ? '' : 's'} · ${alertLeagues} competition${alertLeagues === 1 ? '' : 's'} for results · ${watched.leagues.length} feeds`
                : 'Turn on to get match alerts'}
            </T>
          </View>
          <Toggle
            value={tracking}
            onChange={(v) => {
              if (v) ensureNotificationPermission();
              setTracking(v);
            }}
          />
        </View>
        {status?.lastPoll ? (
          <T size={11.5} color={C.textMute} style={{ marginTop: 12 }}>
            Last check {ago(new Date(status.lastPoll).toISOString()).replace(/^now$/, 'just now').replace(/^(\d+[mhd])$/, '$1 ago')}{status.lastError ? ` · ${status.lastError}` : ''}
          </T>
        ) : null}
      </View>

      <SectionTitle>Your teams' games</SectionTitle>
      <Card style={{ marginBottom: 10 }}>
        {ROWS.map((r, i) => (
          <View key={r.key} style={[styles.row, i < ROWS.length - 1 && styles.div]}>
            <View style={styles.rowIcon}>
              <MaterialCommunityIcons name={r.icon as any} size={18} color={notif[r.key] ? C.accent : C.textMute} />
            </View>
            <View style={{ flex: 1 }}>
              <T w="semibold" size={14}>
                {r.title}
              </T>
              <T size={12} color={C.textMute} style={{ marginTop: 2 }}>
                {r.body}
              </T>
            </View>
            <Toggle value={notif[r.key] !== false} onChange={(v) => setNotif({ [r.key]: v })} />
          </View>
        ))}
      </Card>
      <T size={12} color={C.textMute} style={{ marginHorizontal: 6, marginBottom: 20, lineHeight: 17 }}>
        Play-by-play is for teams with the bell on. Competitions with the bell on send one results notification per day instead, updated as each game finishes. UFC and F1 send each event's results.
      </T>

      <SectionTitle>Quiet hours</SectionTitle>
      <Card style={{ marginBottom: 10 }}>
        <View style={styles.row}>
          <View style={styles.rowIcon}>
            <MaterialCommunityIcons name="weather-night" size={18} color={quiet.on ? C.accent : C.textMute} />
          </View>
          <View style={{ flex: 1 }}>
            <T w="semibold" size={14}>
              Silent overnight
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
              <Tap onPress={() => setEditing({ id: 'quiet-start', label: 'Quiet hours start', ...hm(quiet.start) })} style={styles.timeChip}>
                <T num size={13} color={quiet.on ? C.text : C.textMute}>
                  {clock(hm(quiet.start).h, hm(quiet.start).m)}
                </T>
                <MaterialCommunityIcons name="chevron-down" size={14} color={C.textMute} />
              </Tap>
              <T size={13} color={C.textMute}>
                to
              </T>
              <Tap onPress={() => setEditing({ id: 'quiet-end', label: 'Quiet hours end', ...hm(quiet.end) })} style={styles.timeChip}>
                <T num size={13} color={quiet.on ? C.text : C.textMute}>
                  {clock(hm(quiet.end).h, hm(quiet.end).m)}
                </T>
                <MaterialCommunityIcons name="chevron-down" size={14} color={C.textMute} />
              </Tap>
            </View>
          </View>
          <Toggle value={quiet.on} onChange={(v) => setQuiet({ on: v })} />
        </View>
      </Card>
      <T size={12} color={C.textMute} style={{ marginHorizontal: 6, marginBottom: 20, lineHeight: 17 }}>
        Alerts in this window arrive without sound or vibration and wait in your notification shade.
      </T>

      <SectionTitle
        right={
          status?.nextBriefing ? (
            <T size={11.5} color={C.textMute}>
              Next {new Date(status.nextBriefing).toLocaleDateString([], { weekday: 'short' })} {new Date(status.nextBriefing).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </T>
          ) : undefined
        }
      >
        Daily briefing
      </SectionTitle>
      <Card style={{ marginBottom: 10 }}>
        {briefings.map((b, i) => (
          <BriefingRow key={b.id} b={b} last={i === briefings.length - 1} onTime={() => setEditing({ id: b.id, label: b.label, h: b.h, m: b.m })} />
        ))}
      </Card>
      <T size={12} color={C.textMute} style={{ marginHorizontal: 6, marginBottom: 10, lineHeight: 17 }}>
        One notification listing today's games for every team and competition you follow, bell or not: what's live, what's next and when, and your teams' results so far.
      </T>
      <Tap haptic onPress={() => ensureNotificationPermission().then(() => LiveTracker?.testBriefing())} style={[styles.test, { marginBottom: 20 }]}>
        <MaterialCommunityIcons name="text-box-outline" size={18} color={C.text} />
        <T w="semibold" size={14}>
          Preview today's briefing
        </T>
      </Tap>
      <TimeSheet
        b={editing}
        onClose={() => setEditing(null)}
        onPick={(h, m) => {
          if (!editing) return;
          if (editing.id === 'quiet-start') setQuiet({ start: h * 60 + m });
          else if (editing.id === 'quiet-end') setQuiet({ end: h * 60 + m });
          else setBriefing(editing.id, { h, m });
        }}
      />

      <SectionTitle>Reliability</SectionTitle>
      <Card style={{ marginBottom: 20 }}>
        <HealthRow
          ok={!!status?.notificationsEnabled}
          title="Notifications allowed"
          body="Android needs permission to show alerts."
          action="Allow"
          onPress={() => ensureNotificationPermission(true).then(refresh)}
        />
        <View style={styles.div} />
        <HealthRow
          ok={!!status?.batteryUnrestricted}
          title="Unrestricted battery"
          body="Optional. Kick-off alarms and briefings work without it, but Android may delay the 15-minute background check that spots newly scheduled games."
          action="Fix"
          onPress={() => LiveTracker?.openBatterySettings()}
        />
        <View style={styles.div} />
        <HealthRow
          ok={!!status?.exactAlarms}
          title="Exact kick-off alarms"
          body="Wakes the tracker right at kick-off instead of up to 15 minutes late."
          action="Fix"
          onPress={() => LiveTracker?.openExactAlarmSettings()}
        />
      </Card>

      <Tap haptic onPress={() => ensureNotificationPermission().then(() => LiveTracker?.testNotification())} style={styles.test}>
        <MaterialCommunityIcons name="bell-plus-outline" size={18} color={C.text} />
        <T w="semibold" size={14}>
          Send a test alert
        </T>
      </Tap>

      <SectionTitle>Backup</SectionTitle>
      <BackupCard />

      <SectionTitle>About</SectionTitle>
      <Card style={{ padding: 16, gap: 8 }}>
        <T size={13} color={C.textDim} style={{ lineHeight: 19 }}>
          Scores, stats, tables and news come from ESPN's public JSON endpoints, transfer gossip from BBC Sport RSS, and highlights from the leagues' public YouTube feeds. All are free and need no key. Nothing you follow leaves this phone.
        </T>
        <Tap onPress={() => WebBrowser.openBrowserAsync('https://www.espn.com')}>
          <T w="semibold" size={12.5} color={C.accent}>
            Data: ESPN · BBC Sport · YouTube
          </T>
        </Tap>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  follow: { borderRadius: R.xl, padding: 16, borderWidth: 1, borderColor: C.lineHi, backgroundColor: C.card },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.accent, borderRadius: R.pill, paddingHorizontal: 12, height: 30 },
  // Many competition logos are dark and vanish on the card colour.
  tile: { width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '48%', backgroundColor: C.cardHi, borderRadius: R.pill, paddingLeft: 5, paddingRight: 10, height: 30 },
  hero: { borderRadius: R.xl, overflow: 'hidden', padding: 18, marginTop: 14, marginBottom: 20, borderWidth: 1, borderColor: C.lineHi, backgroundColor: C.card },
  heroIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  rowIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
  div: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  health: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  fix: { backgroundColor: C.accent, paddingHorizontal: 14, height: 30, borderRadius: R.pill, justifyContent: 'center' },
  brief: { paddingVertical: 12, paddingHorizontal: 14, gap: 10 },
  timeChip: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', marginTop: 3 },
  days: { flexDirection: 'row', gap: 6, paddingLeft: 48 },
  day: { flex: 1, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent', backgroundColor: C.cardHi },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, padding: 22, paddingBottom: 34, borderWidth: 1, borderColor: C.lineHi },
  ampm: { flexDirection: 'row', gap: 8, marginTop: 14 },
  ampmBtn: { paddingHorizontal: 18, height: 34, borderRadius: R.pill, backgroundColor: C.cardHi, justifyContent: 'center' },
  hours: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  hour: { width: '22.5%', height: 44, borderRadius: 14, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
  minute: { width: '22.5%', height: 38, borderRadius: 12, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' },
  done: { marginTop: 18, height: 48, borderRadius: R.pill, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  pill: { flex: 1, flexDirection: 'row', gap: 6, height: 42, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center' },
  test: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: R.pill, backgroundColor: C.card, borderWidth: 1, borderColor: C.lineHi, marginBottom: 22 },
});
