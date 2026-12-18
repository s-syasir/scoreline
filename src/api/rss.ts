import { XMLParser } from 'fast-xml-parser';
import type { NewsItem } from './espn';

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@' });

export const FEEDS = {
  gossip: { url: 'https://feeds.bbci.co.uk/sport/football/gossip/rss.xml', source: 'BBC Gossip' },
  football: { url: 'https://feeds.bbci.co.uk/sport/football/rss.xml', source: 'BBC Sport' },
};

export async function getFeed(key: keyof typeof FEEDS): Promise<NewsItem[]> {
  const { url, source } = FEEDS[key];
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = parser.parse(await res.text());
  const items: any[] = [].concat(xml?.rss?.channel?.item ?? []);
  return items.map((it) => {
    const thumb = it['media:thumbnail']?.['@url'];
    return {
      id: String(it.guid?.['#text'] ?? it.guid ?? it.link),
      headline: String(it.title ?? ''),
      description: it.description ? String(it.description) : undefined,
      image: thumb ? String(thumb).replace('/240/', '/800/') : undefined,
      url: String(it.link),
      published: it.pubDate ? new Date(it.pubDate).toISOString() : new Date().toISOString(),
      source,
      tags: [],
      teamIds: [],
      kind: key === 'gossip' ? ('gossip' as const) : ('story' as const),
    };
  });
}
