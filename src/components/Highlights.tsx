import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { Match } from '../api/espn';
import { LiveTracker } from '../lib/tracker';
import { ago } from '../lib/format';
import { C, R } from '../theme';
import { Button, Card, SectionTitle, Skeleton, T, Tap } from './ui';

export interface HlVideo {
  id: string;
  title: string;
  published: number;
  duration: string;
  kind: 'full' | 'clip';
  channel: string;
}

interface HlEntry {
  status: 'pending' | 'found' | 'none' | 'unsupported';
  checked?: number;
  videos?: HlVideo[];
  error?: string;
}

let supported: Set<string> | null = null;
export function hasHighlights(sport: string, league: string) {
  if (!supported) {
    try {
      supported = new Set(LiveTracker?.highlightLeagues() ?? []);
    } catch {
      supported = new Set();
    }
  }
  return supported.has(`${sport}/${league}`);
}

const CHANNEL: Record<string, string> = {
  'soccer/eng.1': 'NBC Sports',
  'soccer/uefa.champions': 'CBS Sports Golazo',
  'soccer/usa.1': 'MLS',
  'soccer/fifa.world': 'FOX Soccer',
};

function gameJson(m: Match) {
  const names = (s: Match['home']) => [s.name, s.short].filter((n, i, a) => n && n !== 'TBD' && a.indexOf(n) === i);
  const label = m.title || (m.sport === 'soccer' ? `${m.home.short} ${m.home.score ?? ''}–${m.away.score ?? ''} ${m.away.short}` : `${m.away.short} ${m.away.score ?? ''}–${m.home.score ?? ''} ${m.home.short}`);
  return JSON.stringify({
    sport: m.sport,
    league: m.league,
    id: m.id,
    date: Date.parse(m.date),
    home: names(m.home),
    away: names(m.away),
    title: m.title ?? '',
    label,
  });
}

function open(v: HlVideo) {
  // A plain VIEW intent, not the in-app browser, so Android hands it to whatever handles YouTube links.
  Linking.openURL(`https://www.youtube.com/watch?v=${v.id}`);
}

function thumb(id: string, hq?: boolean) {
  return `https://i.ytimg.com/vi/${id}/${hq ? 'hqdefault' : 'mqdefault'}.jpg`;
}

function FullCard({ v }: { v: HlVideo }) {
  return (
    <Tap scaleTo={0.98} onPress={() => open(v)} style={styles.full}>
      <View style={styles.fullThumb}>
        <Image source={{ uri: thumb(v.id, true) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        <View style={styles.play}>
          <MaterialCommunityIcons name="play" size={30} color={C.accentInk} />
        </View>
        {v.duration ? (
          <View style={styles.dur}>
            <T w="bold" size={11} num>
              {v.duration}
            </T>
          </View>
        ) : null}
      </View>
      <View style={{ padding: 14, gap: 6 }}>
        <T w="bold" size={15} style={{ lineHeight: 20 }} numberOfLines={3}>
          {v.title}
        </T>
        <T size={12} color={C.textMute}>
          {v.channel} · {ago(new Date(v.published).toISOString())}
        </T>
      </View>
    </Tap>
  );
}

function ClipRow({ v, last }: { v: HlVideo; last: boolean }) {
  return (
    <Tap scaleTo={0.985} onPress={() => open(v)} style={[styles.clip, !last && styles.div]}>
      <View style={styles.clipThumb}>
        <Image source={{ uri: thumb(v.id) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        {v.duration ? (
          <View style={[styles.dur, { right: 4, bottom: 4 }]}>
            <T w="bold" size={10} num>
              {v.duration}
            </T>
          </View>
        ) : null}
      </View>
      <T w="semibold" size={13.5} style={{ flex: 1, lineHeight: 18 }} numberOfLines={3}>
        {v.title}
      </T>
    </Tap>
  );
}

export function HighlightsTab({ m, refreshKey }: { m: Match; refreshKey: number }) {
  const key = `${m.sport}/${m.id}`;
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['highlights', key],
    queryFn: async (): Promise<HlEntry | null> => {
      const s = await LiveTracker?.getHighlights(key);
      return s ? JSON.parse(s) : null;
    },
  });
  const find = useMutation({
    mutationFn: async () => JSON.parse((await LiveTracker!.findHighlights(gameJson(m))) || '{}') as HlEntry,
    onSuccess: (e) => qc.setQueryData(['highlights', key], e),
  });

  const auto = useRef(false);
  useEffect(() => {
    if (auto.current || q.isLoading || find.isPending) return;
    if (!q.data?.videos?.length) {
      auto.current = true;
      find.mutate();
    }
  }, [q.isLoading, q.data]);

  const first = useRef(refreshKey);
  useEffect(() => {
    if (refreshKey !== first.current && !find.isPending) find.mutate();
  }, [refreshKey]);

  const e = find.data ?? q.data;
  const vids = e?.videos ?? [];
  const full = vids.filter((v) => v.kind === 'full');
  const clips = vids.filter((v) => v.kind === 'clip');
  const channel = vids[0]?.channel ?? CHANNEL[`${m.sport}/${m.league}`] ?? m.leagueName;
  const busy = find.isPending;

  const footer = (
    <View style={styles.footer}>
      <T size={12} color={C.textMute}>
        {busy ? `Searching ${channel}…` : e?.checked ? `Checked ${ago(new Date(e.checked).toISOString())} ago`.replace('now ago', 'just now') : ''}
      </T>
      <Tap haptic disabled={busy} onPress={() => find.mutate()} style={[styles.again, busy && { opacity: 0.4 }]}>
        <MaterialCommunityIcons name="refresh" size={15} color={C.accent} />
        <T w="bold" size={12} color={C.accent}>
          Search again
        </T>
      </Tap>
    </View>
  );

  if (!vids.length) {
    const pending = m.state === 'in' || e?.status === 'pending';
    return (
      <View style={{ gap: 12 }}>
        {busy ? (
          <>
            <Skeleton w="100%" h={250} r={22} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center', paddingVertical: 6 }}>
              <ActivityIndicator color={C.accent} size="small" />
              <T size={13} color={C.textDim}>
                Searching {channel}…
              </T>
            </View>
          </>
        ) : (
          <Card style={{ padding: 22, alignItems: 'center' }}>
            <MaterialCommunityIcons name={pending ? 'timer-sand' : 'youtube'} size={34} color={C.textMute} />
            <T w="bold" size={17} style={{ marginTop: 12, textAlign: 'center' }}>
              {pending ? 'Highlights aren’t up yet' : 'No highlights found'}
            </T>
            <T size={13.5} color={C.textDim} style={{ marginTop: 6, textAlign: 'center', lineHeight: 19 }}>
              {pending
                ? `${channel} usually posts them 30 to 60 minutes after the final whistle. You’ll get a notification when they’re up.`
                : `Nothing on ${channel}’s YouTube channel matched this game.`}
            </T>
            <View style={{ marginTop: 16 }}>
              <Button label="Search again" onPress={() => find.mutate()} icon={<MaterialCommunityIcons name="refresh" size={16} color={C.accentInk} />} />
            </View>
            {e?.error ? (
              <T size={11.5} color={C.textMute} style={{ marginTop: 10, textAlign: 'center' }}>
                Couldn’t reach YouTube: {e.error}
              </T>
            ) : null}
          </Card>
        )}
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      {full.map((v) => (
        <FullCard key={v.id} v={v} />
      ))}
      {clips.length > 0 && (
        <>
          <SectionTitle>{m.sport === 'soccer' ? 'Goals and moments' : 'Clips'}</SectionTitle>
          <Card>
            {clips.map((v, i) => (
              <ClipRow key={v.id} v={v} last={i === clips.length - 1} />
            ))}
          </Card>
        </>
      )}
      {full.length === 0 && (
        <Card style={{ padding: 16 }}>
          <T size={13} color={C.textDim} style={{ lineHeight: 19 }}>
            Full highlights aren’t up yet. You’ll get a notification when {channel} posts them.
          </T>
        </Card>
      )}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  full: { borderRadius: R.xl, overflow: 'hidden', backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  fullThumb: { width: '100%', aspectRatio: 16 / 9, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
  play: { width: 58, height: 58, borderRadius: 29, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', paddingLeft: 3 },
  dur: { position: 'absolute', right: 10, bottom: 10, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: 'rgba(0,0,0,0.75)' },
  clip: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  clipThumb: { width: 120, height: 68, borderRadius: 12, overflow: 'hidden', backgroundColor: C.cardHi },
  div: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, paddingTop: 2 },
  again: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, height: 32, borderRadius: R.pill, backgroundColor: C.accentSoft },
});
