import { getJSON } from './espn';

const CONTENT = 'https://content.core.api.espn.com/v1/sports/news';

export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  href?: string;
}

export type Block =
  | { t: 'p' | 'h' | 'li' | 'quote'; runs: Run[] }
  | { t: 'img'; uri: string; caption?: string; ratio: number }
  | { t: 'hr' };

export interface Article {
  id: string;
  headline: string;
  description?: string;
  byline?: string;
  published?: string;
  image?: { uri: string; caption?: string; ratio: number };
  blocks: Block[];
  url?: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '\u2013', mdash: '\u2014', hellip: '…' };

function decode(s: string) {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function attr(attrs: string, name: string) {
  return new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i').exec(attrs)?.[1];
}

// Android blocks cleartext, and ESPN still serves some images over http.
function https(u?: string) {
  return u?.replace(/^(https?:)?\/\//, 'https://');
}

function imageOf(img: any) {
  const uri = https(img?.url);
  if (!uri) return undefined;
  const ratio = img.width && img.height ? img.width / img.height : 16 / 9;
  return { uri, caption: img.caption?.trim() || undefined, ratio };
}

// ESPN story HTML is a small fixed vocabulary plus placeholders like <photo3> that index into images[].
export function parseStory(html: string, images: any[] = []): Block[] {
  const blocks: Block[] = [];
  let runs: Run[] = [];
  let kind: 'p' | 'h' | 'li' | 'quote' = 'p';
  let bold = 0;
  let italic = 0;
  let quote = 0;
  let href: string | undefined;

  const flush = () => {
    const text = runs.map((r) => r.text).join('');
    if (text.trim()) {
      runs[0] = { ...runs[0], text: runs[0].text.replace(/^\s+/, '') };
      const last = runs.length - 1;
      runs[last] = { ...runs[last], text: runs[last].text.replace(/\s+$/, '') };
      blocks.push({ t: quote && kind === 'p' ? 'quote' : kind, runs: runs.filter((r) => r.text) });
    }
    runs = [];
    kind = 'p';
  };
  const push = (text: string) => {
    if (!text) return;
    const prev = runs[runs.length - 1];
    const style = { bold: bold > 0 || kind === 'h' || undefined, italic: italic > 0 || undefined, href };
    if (prev && prev.bold === style.bold && prev.italic === style.italic && prev.href === style.href) prev.text += text;
    else runs.push({ text, ...style });
  };

  const rx = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(html))) {
    if (m[4] !== undefined) {
      // Recaps come as bare text with blank lines instead of <p> tags.
      const parts = decode(m[4]).split(/\n\s*\n/);
      parts.forEach((part, i) => {
        if (i > 0) flush();
        push(part.replace(/\s+/g, ' '));
      });
      continue;
    }
    const close = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrs = m[3];
    switch (tag) {
      case 'p':
      case 'center':
        flush();
        break;
      case 'h1':
      case 'h2':
      case 'h3':
      case 'h4':
      case 'hl2':
        flush();
        if (!close) kind = 'h';
        break;
      case 'li':
        flush();
        if (!close) kind = 'li';
        break;
      case 'blockquote':
        flush();
        quote += close ? -1 : 1;
        break;
      case 'br':
        push('\n');
        break;
      case 'hr':
        flush();
        if (blocks.length && blocks[blocks.length - 1].t !== 'hr') blocks.push({ t: 'hr' });
        break;
      case 'b':
      case 'strong':
        bold += close ? -1 : 1;
        break;
      case 'i':
      case 'em':
        italic += close ? -1 : 1;
        break;
      case 'a':
        href = close ? undefined : attr(attrs, 'href');
        break;
      case 'img': {
        const src = https(attr(attrs, 'src'));
        const w = Number(attr(attrs, 'width') ?? 0);
        // Tiny team logos sit inline in fantasy lists; they'd break the text flow as blocks.
        if (src && /_rule\.png|divider/i.test(src)) {
          flush();
          if (blocks.length && blocks[blocks.length - 1].t !== 'hr') blocks.push({ t: 'hr' });
        } else if (src && (!w || w > 80)) {
          flush();
          blocks.push({ t: 'img', uri: src, caption: attr(attrs, 'alt') || undefined, ratio: 16 / 9 });
        }
        break;
      }
      default: {
        const photo = /^photo(\d+)$/.exec(tag);
        const img = photo ? imageOf(images[Number(photo[1]) - 1]) : undefined;
        if (img) {
          flush();
          blocks.push({ t: 'img', ...img });
        }
      }
    }
  }
  flush();
  while (blocks[blocks.length - 1]?.t === 'hr') blocks.pop();
  while (blocks[0]?.t === 'hr') blocks.shift();
  return blocks;
}

export async function getArticle(id: string): Promise<Article> {
  const data = await getJSON(`${CONTENT}/${id}`);
  const h = data.headlines?.[0];
  if (!h?.story) throw new Error('No article text');
  const images = (h.images ?? []).filter((i: any) => i.type !== 'Media');
  const blocks = parseStory(h.story, h.images ?? []);
  const lead = imageOf(images[0]);
  // Most stories open with <photo1>, which is the same picture as the header.
  if (lead && blocks[0]?.t === 'img' && blocks[0].uri === lead.uri) blocks.shift();
  return {
    id,
    headline: decode(h.headline ?? h.title ?? ''),
    description: h.description ? decode(h.description).replace(/^[\s\u2013\u2014-]+/, '') || undefined : undefined,
    byline: h.byline,
    published: h.published ?? h.lastModified,
    image: lead,
    blocks,
    url: h.links?.web?.href ?? h.links?.mobile?.href,
  };
}

export function storyIdFromUrl(url: string) {
  return /espn\.[a-z.]+\/.*story(?:\/_\/id\/|\?(?:.*&)?id=)(\d+)/i.exec(url)?.[1];
}
