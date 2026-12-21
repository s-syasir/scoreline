import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { C, F, R, withAlpha } from '../theme';
import { LEAGUES, leagueKey, leaguesOf, LeagueDef, SPORTS, SportDef } from '../data/catalog';
import { useFollow } from '../store/follow';
import { Logo, SectionTitle, T, Tap } from '../components/ui';
import { TeamGrid } from '../components/TeamGrid';
import { ensureNotificationPermission } from '../lib/tracker';

type Tri = 'none' | 'some' | 'all';

function Check({ state, onPress, tint = C.accent }: { state: Tri; onPress: () => void; tint?: string }) {
  return (
    <Tap
      scaleTo={0.85}
      hitSlop={8}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      style={[
        styles.check,
        state === 'all' && { backgroundColor: tint, borderColor: tint },
        state === 'some' && { backgroundColor: withAlpha(tint, 0.25), borderColor: tint },
      ]}
    >
      {state !== 'none' && (
        <Animated.View entering={FadeIn.duration(120)}>
          <MaterialCommunityIcons name={state === 'all' ? 'check-bold' : 'minus-thick'} size={14} color={state === 'all' ? C.accentInk : tint} />
        </Animated.View>
      )}
    </Tap>
  );
}

function Chevron({ open }: { open: boolean }) {
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: withSpring(open ? '90deg' : '0deg', { damping: 16 }) }] }));
  return (
    <Animated.View style={st}>
      <MaterialCommunityIcons name="chevron-right" size={22} color={C.textMute} />
    </Animated.View>
  );
}

function Bell({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Tap
      haptic
      scaleTo={0.85}
      hitSlop={6}
      onPress={() => {
        if (!on) ensureNotificationPermission();
        onPress();
      }}
      style={[styles.bell, on && { backgroundColor: C.violetSoft }]}
    >
      <MaterialCommunityIcons name={on ? 'bell-ring' : 'bell-outline'} size={16} color={on ? C.violet : C.textMute} />
    </Tap>
  );
}

function LeagueNode({ l, open, onToggleOpen, filter, last }: { l: LeagueDef; open: boolean; onToggleOpen: () => void; filter: string; last: boolean }) {
  const k = leagueKey(l.sport, l.slug);
  const followed = useFollow((s) => s.leagues[k]);
  const teamCount = useFollow((s) => Object.values(s.teams).filter((t) => t.sport === l.sport && t.league === l.slug).length);
  const toggleLeague = useFollow((s) => s.toggleLeague);
  const setNotify = useFollow((s) => s.setLeagueNotify);
  const canHaveTeams = l.kind === 'team';
  return (
    <Animated.View layout={LinearTransition.springify().damping(20)} style={[!last && styles.leagueDiv]}>
      <Tap scaleTo={0.99} onPress={canHaveTeams ? onToggleOpen : () => router.push({ pathname: '/league/[sport]/[league]', params: { sport: l.sport, league: l.slug } })} style={styles.leagueRow}>
        <View style={styles.treeLine} />
        <Check state={followed ? 'all' : 'none'} onPress={() => toggleLeague(l.sport, l.slug)} />
        <View style={styles.leagueTile}>
          <Logo uri={l.logo} size={22} label={l.short} />
        </View>
        <View style={{ flex: 1 }}>
          <T w="semibold" size={14} numberOfLines={1}>
            {l.name}
          </T>
          <T size={11.5} color={C.textMute} style={{ marginTop: 1 }}>
            {l.region}
            {teamCount > 0 ? `  ·  ${teamCount} team${teamCount > 1 ? 's' : ''}` : ''}
          </T>
        </View>
        {followed && <Bell on={followed.notify} onPress={() => setNotify(l.sport, l.slug, !followed.notify)} />}
        {canHaveTeams ? <Chevron open={open} /> : <MaterialCommunityIcons name="arrow-top-right" size={18} color={C.textMute} />}
      </Tap>
      {open && canHaveTeams && (
        <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} style={styles.teams}>
          <TeamGrid sport={l.sport} league={l.slug} filter={filter} />
          <Tap
            haptic
            onPress={() => router.push({ pathname: '/league/[sport]/[league]', params: { sport: l.sport, league: l.slug } })}
            style={styles.openLeague}
          >
            <T w="semibold" size={12.5} color={C.accent}>
              Open {l.short}
            </T>
            <MaterialCommunityIcons name="arrow-right" size={15} color={C.accent} />
          </Tap>
        </Animated.View>
      )}
    </Animated.View>
  );
}

function SportNode({ s, filter, defaultOpen }: { s: SportDef; filter: string; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [openLeague, setOpenLeague] = useState<string | null>(null);
  const leagues = useFollow((st) => st.leagues);
  const setSport = useFollow((st) => st.setSport);
  const all = leaguesOf(s.id);
  const f = filter.trim().toLowerCase();
  const visible = f ? all.filter((l) => l.name.toLowerCase().includes(f) || l.region.toLowerCase().includes(f) || l.short.toLowerCase().includes(f)) : all;
  const n = all.filter((l) => leagues[leagueKey(l.sport, l.slug)]).length;
  const state: Tri = n === 0 ? 'none' : n === all.length ? 'all' : 'some';
  if (f && !visible.length && !s.name.toLowerCase().includes(f)) return null;
  const isOpen = open || !!f;
  return (
    <Animated.View layout={LinearTransition.springify().damping(20)} style={styles.sportCard}>
      <Tap scaleTo={0.99} onPress={() => setOpen(!open)} style={styles.sportRow}>
        <View style={[styles.sportIcon, { backgroundColor: withAlpha(s.tint, 0.16) }]}>
          <MaterialCommunityIcons name={s.icon as any} size={22} color={s.tint} />
        </View>
        <View style={{ flex: 1 }}>
          <T w="bold" size={16}>
            {s.name}
          </T>
          <T size={12} color={n ? s.tint : C.textMute} style={{ marginTop: 2 }}>
            {n ? `${n} of ${all.length}` : `${all.length}`} competition{all.length === 1 ? '' : 's'}
          </T>
        </View>
        <Check state={state} tint={s.tint} onPress={() => setSport(s.id, state !== 'all')} />
        <Chevron open={isOpen} />
      </Tap>
      {isOpen && (
        <Animated.View entering={FadeIn.duration(200)}>
          {(f ? visible : all).map((l, i, arr) => (
            <LeagueNode
              key={l.slug}
              l={l}
              open={openLeague === l.slug}
              onToggleOpen={() => setOpenLeague(openLeague === l.slug ? null : l.slug)}
              filter=""
              last={i === arr.length - 1}
            />
          ))}
        </Animated.View>
      )}
    </Animated.View>
  );
}

export default function Following() {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const leagues = useFollow((s) => s.leagues);
  const teams = useFollow((s) => s.teams);
  const teamList = useMemo(() => Object.values(teams).sort((a, b) => a.name.localeCompare(b.name)), [teams]);
  const followedSports = useMemo(() => new Set([...Object.keys(leagues), ...teamList.map((t) => `${t.sport}/x`)].map((k) => k.split('/')[0])), [leagues, teamList]);
  const nLeagues = Object.keys(leagues).filter((k) => LEAGUES.some((l) => leagueKey(l.sport, l.slug) === k)).length;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: insets.bottom + 40, paddingHorizontal: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <Tap haptic onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))} style={styles.back}>
        <MaterialCommunityIcons name="arrow-left" size={22} color={C.text} />
      </Tap>
      <View style={{ paddingHorizontal: 4 }}>
        <T w="black" size={30} style={{ letterSpacing: -0.8 }}>
          Following
        </T>
        <T size={13} color={C.textMute} style={{ marginTop: 2 }}>
          {nLeagues} competition{nLeagues === 1 ? '' : 's'} · {teamList.length} team{teamList.length === 1 ? '' : 's'}
        </T>
      </View>

      <View style={styles.search}>
        <MaterialCommunityIcons name="magnify" size={20} color={C.textMute} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search competitions"
          placeholderTextColor={C.textMute}
          style={styles.input}
          selectionColor={C.accent}
        />
        {q.length > 0 && (
          <Tap onPress={() => setQ('')} hitSlop={8}>
            <MaterialCommunityIcons name="close-circle" size={18} color={C.textMute} />
          </Tap>
        )}
      </View>

      {teamList.length > 0 && !q && (
        <View style={{ marginBottom: 18 }}>
          <SectionTitle>Your teams</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 2 }}>
            {teamList.map((t) => (
              <Tap
                key={t.sport + t.id}
                scaleTo={0.92}
                onPress={() => router.push({ pathname: '/team/[sport]/[league]/[id]', params: { sport: t.sport, league: t.league, id: t.id } })}
                style={{ alignItems: 'center', width: 64 }}
              >
                <View style={styles.teamBubble}>
                  <Logo uri={t.logo} size={34} label={t.abbr} color={t.color} />
                  {t.notify && (
                    <View style={styles.bubbleBell}>
                      <MaterialCommunityIcons name="bell" size={9} color="#fff" />
                    </View>
                  )}
                </View>
                <T size={11} color={C.textDim} numberOfLines={1} style={{ marginTop: 6 }}>
                  {t.short}
                </T>
              </Tap>
            ))}
          </ScrollView>
        </View>
      )}

      <SectionTitle
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <MaterialCommunityIcons name="bell-ring" size={12} color={C.violet} />
            <T size={11} color={C.textMute}>
              = alerts for every game
            </T>
          </View>
        }
      >
        Sports
      </SectionTitle>
      <View style={{ gap: 12 }}>
        {SPORTS.map((s) => (
          <SportNode key={s.id} s={s} filter={q} defaultOpen={followedSports.has(s.id)} />
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    borderRadius: R.pill,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
    paddingHorizontal: 16,
    marginTop: 16,
    marginBottom: 18,
  },
  input: { flex: 1, color: C.text, fontFamily: F.medium, fontSize: 14, paddingVertical: 0 },
  sportCard: { backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  sportRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  sportIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  check: { width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, borderColor: C.lineHi, alignItems: 'center', justifyContent: 'center' },
  leagueRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingRight: 14, paddingLeft: 30 },
  treeLine: { position: 'absolute', left: 35, top: 0, bottom: 0, width: 0 },
  leagueDiv: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  leagueTile: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
  bell: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  teams: { paddingHorizontal: 14, paddingBottom: 14, paddingTop: 4, backgroundColor: C.bgRaised },
  openLeague: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end', marginTop: 12, paddingHorizontal: 6, paddingVertical: 4 },
  teamBubble: { width: 58, height: 58, borderRadius: 29, backgroundColor: C.card, borderWidth: 1.5, borderColor: 'rgba(184,243,74,0.5)', alignItems: 'center', justifyContent: 'center' },
  bubbleBell: { position: 'absolute', right: -1, top: -1, width: 18, height: 18, borderRadius: 9, backgroundColor: C.violet, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.bg },
});
