import React from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Block, getArticle, Run, storyIdFromUrl } from '../../api/article';
import { openArticle } from '../../components/News';
import { Button, Empty, Skeleton, T, Tap } from '../../components/ui';
import { C, F, R } from '../../theme';
import { ago, longDate } from '../../lib/format';

const BODY = '#DCE0EA';

function when(iso: string) {
  const rel = ago(iso);
  return /^(now|\d+[mhd])$/.test(rel) ? `${longDate(iso)} · ${rel}` : longDate(iso);
}

function onLink(href: string) {
  const id = storyIdFromUrl(href);
  if (id) router.push({ pathname: '/article/[id]', params: { id, url: href } });
  else openArticle(href);
}

function Runs({ runs, size = 16.5, line = 26, color = BODY, w = 'regular' }: { runs: Run[]; size?: number; line?: number; color?: string; w?: keyof typeof F }) {
  return (
    <Text selectable style={{ fontFamily: F[w], fontSize: size, lineHeight: line, color, includeFontPadding: false }}>
      {runs.map((r, i) => (
        <Text
          key={i}
          onPress={r.href ? () => onLink(r.href!) : undefined}
          style={[
            r.bold && { fontFamily: F.bold, color: C.text },
            r.italic && { fontStyle: 'italic' },
            r.href && { color: C.accent },
          ]}
        >
          {r.text}
        </Text>
      ))}
    </Text>
  );
}

function BlockView({ b }: { b: Block }) {
  switch (b.t) {
    case 'h':
      return (
        <View style={{ marginTop: 14 }}>
          <Runs runs={b.runs} size={19} line={25} color={C.text} w="black" />
        </View>
      );
    case 'li':
      return (
        <View style={{ flexDirection: 'row', gap: 10, paddingLeft: 4 }}>
          <View style={styles.bullet} />
          <View style={{ flex: 1 }}>
            <Runs runs={b.runs} />
          </View>
        </View>
      );
    case 'quote':
      return (
        <View style={styles.quote}>
          <Runs runs={b.runs} color={C.textDim} />
        </View>
      );
    case 'img':
      return (
        <View style={{ marginVertical: 6 }}>
          <Image source={{ uri: b.uri }} style={[styles.inlineImg, { aspectRatio: b.ratio }]} contentFit="cover" transition={200} />
          {b.caption && (
            <T size={12} color={C.textMute} style={{ marginTop: 8, lineHeight: 17 }}>
              {b.caption}
            </T>
          )}
        </View>
      );
    case 'hr':
      return <View style={styles.hr} />;
    default:
      return <Runs runs={b.runs} />;
  }
}

function TopButton({ icon, onPress }: { icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; onPress: () => void }) {
  return (
    <Tap haptic onPress={onPress} style={styles.topBtn}>
      <MaterialCommunityIcons name={icon} size={22} color={C.text} />
    </Tap>
  );
}

export default function ArticleScreen() {
  const { id, url } = useLocalSearchParams<{ id: string; url?: string }>();
  const insets = useSafeAreaInsets();
  const q = useQuery({ queryKey: ['article', id], queryFn: () => getArticle(id), staleTime: 30 * 60_000 });
  const a = q.data;
  const web = a?.url ?? url;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        {a?.image ? (
          <View style={{ width: '100%', aspectRatio: Math.max(a.image.ratio, 1.2) }}>
            <Image source={{ uri: a.image.uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
            <LinearGradient colors={['rgba(7,8,11,0.55)', 'transparent', 'transparent', C.bg]} locations={[0, 0.3, 0.6, 1]} style={StyleSheet.absoluteFill} />
          </View>
        ) : (
          <View style={{ height: insets.top + 64 }} />
        )}

        <View style={styles.body}>
          {q.isLoading ? (
            <View style={{ gap: 12, paddingTop: insets.top + 20 }}>
              <Skeleton w="90%" h={26} />
              <Skeleton w="70%" h={26} />
              <Skeleton w="40%" h={14} style={{ marginTop: 6 }} />
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} w="100%" h={60} style={{ marginTop: 8 }} />
              ))}
            </View>
          ) : !a ? (
            <View style={{ paddingTop: 40 }}>
              <Empty
                icon={<MaterialCommunityIcons name="newspaper-variant-outline" size={34} color={C.textMute} />}
                title="Couldn't load this story"
                body="It may be a video or a page ESPN doesn't share as text."
                action={web ? <Button label="Open on ESPN" onPress={() => openArticle(web)} /> : undefined}
              />
            </View>
          ) : (
            <>
              <T w="black" size={26} style={{ lineHeight: 32, letterSpacing: -0.5 }} selectable>
                {a.headline}
              </T>
              {a.description && a.description !== a.headline && (
                <T size={15} color={C.textDim} style={{ marginTop: 10, lineHeight: 22 }}>
                  {a.description}
                </T>
              )}
              <View style={styles.meta}>
                <View style={styles.src}>
                  <T w="bold" size={10} color={C.textDim}>
                    ESPN
                  </T>
                </View>
                <T size={12} color={C.textMute} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {[a.byline, a.published && when(a.published)].filter(Boolean).join(' · ')}
                </T>
              </View>
              {a.image?.caption && (
                <T size={12} color={C.textMute} style={{ marginTop: 10, lineHeight: 17 }}>
                  {a.image.caption}
                </T>
              )}
              <View style={styles.hr} />
              <View style={{ gap: 16 }}>
                {a.blocks.map((b, i) => (
                  <BlockView key={i} b={b} />
                ))}
              </View>
              {web && (
                <Tap onPress={() => openArticle(web)} style={styles.web}>
                  <MaterialCommunityIcons name="open-in-new" size={16} color={C.textDim} />
                  <T w="semibold" size={13} color={C.textDim}>
                    Open on ESPN
                  </T>
                </Tap>
              )}
            </>
          )}
        </View>
      </ScrollView>

      <LinearGradient colors={[C.bg, 'rgba(7,8,11,0.85)', 'transparent']} locations={[0, 0.55, 1]} style={[styles.scrim, { height: insets.top + 64 }]} pointerEvents="none" />
      <View style={[styles.top, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
        <TopButton icon="arrow-left" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        {web && <TopButton icon="share-variant-outline" onPress={() => Share.share({ message: a ? `${a.headline}\n${web}` : web })} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', left: 0, right: 0, top: 0 },
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12 },
  topBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 20, marginTop: -8 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  src: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.1)' },
  hr: { height: StyleSheet.hairlineWidth, backgroundColor: C.lineHi, marginVertical: 20 },
  bullet: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.accent, marginTop: 11 },
  quote: { borderLeftWidth: 3, borderLeftColor: C.violet, paddingLeft: 14, paddingVertical: 2 },
  inlineImg: { width: '100%', borderRadius: R.md, backgroundColor: C.card },
  web: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 32, height: 44, borderRadius: R.pill, borderWidth: 1, borderColor: C.lineHi },
});
