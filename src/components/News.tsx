import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { NewsItem } from '../api/espn';
import { C, R } from '../theme';
import { Card, Logo, Rise, T, Tap } from './ui';
import { ago } from '../lib/format';

export function openArticle(url: string) {
  WebBrowser.openBrowserAsync(url, {
    toolbarColor: C.bg,
    controlsColor: C.accent,
    secondaryToolbarColor: C.bg,
    enableBarCollapsing: true,
    showTitle: true,
  });
}

export function openNews(n: NewsItem) {
  if (n.articleId) router.push({ pathname: '/article/[id]', params: { id: n.articleId, url: n.url } });
  else openArticle(n.url);
}

function Meta({ n, light }: { n: NewsItem; light?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={[styles.src, n.kind === 'gossip' && { backgroundColor: C.violetSoft }, n.kind === 'transaction' && { backgroundColor: C.accentSoft }]}>
        <T w="bold" size={10} color={n.kind === 'gossip' ? C.violet : n.kind === 'transaction' ? C.accent : light ? '#fff' : C.textDim}>
          {n.kind === 'transaction' ? 'TRANSACTION' : n.source.toUpperCase()}
        </T>
      </View>
      {n.video && (
        <View style={[styles.src, { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: C.liveSoft }]}>
          <MaterialCommunityIcons name="play" size={11} color={C.live} />
          <T w="bold" size={10} color={C.live}>
            VIDEO
          </T>
        </View>
      )}
      <T size={11.5} color={light ? 'rgba(255,255,255,0.75)' : C.textMute}>
        {ago(n.published)}
      </T>
      {n.tags[0] && n.kind === 'story' && !/^(news|blog)/i.test(n.tags[0]) && (
        <T size={11.5} color={light ? 'rgba(255,255,255,0.75)' : C.textMute} numberOfLines={1} style={{ flexShrink: 1 }}>
          · {n.tags[0]}
        </T>
      )}
    </View>
  );
}

export function HeroNews({ n }: { n: NewsItem }) {
  return (
    <Tap scaleTo={0.98} onPress={() => openNews(n)} style={styles.hero}>
      {n.image && <Image source={{ uri: n.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />}
      <LinearGradient colors={['transparent', 'rgba(7,8,11,0.55)', 'rgba(7,8,11,0.96)']} locations={[0.2, 0.55, 1]} style={StyleSheet.absoluteFill} />
      <View style={{ position: 'absolute', left: 18, right: 18, bottom: 18 }}>
        <Meta n={n} light />
        <T w="black" size={22} style={{ marginTop: 8, lineHeight: 28, letterSpacing: -0.4 }} numberOfLines={3}>
          {n.headline}
        </T>
        {n.description && n.description !== n.headline && (
          <T size={13} color="rgba(255,255,255,0.78)" numberOfLines={2} style={{ marginTop: 6, lineHeight: 18 }}>
            {n.description}
          </T>
        )}
      </View>
    </Tap>
  );
}

export function NewsRow({ n, index = 0 }: { n: NewsItem; index?: number }) {
  if (n.kind === 'transaction') {
    return (
      <Rise delay={Math.min(index, 8) * 30}>
        <Tap scaleTo={0.985} onPress={() => openNews(n)} style={styles.tx}>
          <View style={styles.txLogo}>
            <Logo uri={n.teamLogo} size={28} label={n.byline} />
          </View>
          <View style={{ flex: 1 }}>
            <T w="semibold" size={13.5} style={{ lineHeight: 19 }}>
              {n.headline}
            </T>
            <View style={{ marginTop: 6 }}>
              <Meta n={n} />
            </View>
          </View>
        </Tap>
      </Rise>
    );
  }
  return (
    <Rise delay={Math.min(index, 8) * 30}>
      <Tap scaleTo={0.985} onPress={() => openNews(n)} style={styles.row}>
        <View style={{ flex: 1 }}>
          <Meta n={n} />
          <T w="bold" size={15} numberOfLines={3} style={{ marginTop: 6, lineHeight: 20 }}>
            {n.headline}
          </T>
          {!n.image && n.description && (
            <T size={12.5} color={C.textDim} numberOfLines={2} style={{ marginTop: 4, lineHeight: 17 }}>
              {n.description}
            </T>
          )}
        </View>
        {n.image ? (
          <View>
            <Image source={{ uri: n.image }} style={styles.thumb} contentFit="cover" transition={200} />
            {n.video && (
              <View style={styles.play}>
                <MaterialCommunityIcons name="play" size={18} color="#fff" />
              </View>
            )}
          </View>
        ) : n.kind === 'gossip' ? (
          <View style={[styles.thumb, { alignItems: 'center', justifyContent: 'center', backgroundColor: C.violetSoft }]}>
            <MaterialCommunityIcons name="swap-horizontal-bold" size={28} color={C.violet} />
          </View>
        ) : null}
      </Tap>
    </Rise>
  );
}

export function NewsList({ items, hero = true }: { items: NewsItem[]; hero?: boolean }) {
  // The big card should open in the reader, so it takes the newest story with a photo, never a video.
  const hi = hero ? items.findIndex((n) => n.image && !n.video && n.kind === 'story') : -1;
  const first = hi >= 0 ? items[hi] : undefined;
  const rest = hi >= 0 ? items.filter((_, i) => i !== hi) : items;
  const showHero = !!first;
  return (
    <View style={{ gap: 10 }}>
      {showHero && <HeroNews n={first} />}
      <Card>
        {(showHero ? rest : items).map((n, i, arr) => (
          <View key={n.id + i} style={i < arr.length - 1 && styles.div}>
            <NewsRow n={n} index={i} />
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  play: { position: 'absolute', top: '50%', left: '50%', marginLeft: -16, marginTop: -16, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  hero: { height: 300, borderRadius: R.xl, overflow: 'hidden', backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  row: { flexDirection: 'row', gap: 14, padding: 14, alignItems: 'center' },
  thumb: { width: 96, height: 72, borderRadius: 14, backgroundColor: C.cardHi },
  src: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.1)' },
  div: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  tx: { flexDirection: 'row', gap: 12, padding: 14, alignItems: 'flex-start' },
  txLogo: { width: 42, height: 42, borderRadius: 13, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
});
