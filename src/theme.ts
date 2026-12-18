export const C = {
  bg: '#07080B',
  bgRaised: '#0D0F14',
  card: '#12151C',
  cardHi: '#191D26',
  line: 'rgba(255,255,255,0.06)',
  lineHi: 'rgba(255,255,255,0.12)',
  text: '#F3F5FA',
  textDim: '#A3A9B8',
  textMute: '#666D7E',
  accent: '#B8F34A',
  accentInk: '#0B1200',
  accentSoft: 'rgba(184,243,74,0.14)',
  violet: '#8B7CFF',
  violetSoft: 'rgba(139,124,255,0.16)',
  live: '#FF3D5E',
  liveSoft: 'rgba(255,61,94,0.16)',
  win: '#3BE6A4',
  draw: '#F5C04A',
  loss: '#FF5D6E',
  yellow: '#FFD12E',
  red: '#FF3B3B',
  pitch: '#0E2A1B',
  pitchLine: 'rgba(255,255,255,0.14)',
};

export const F = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  black: 'Inter_800ExtraBold',
  num: 'SpaceGrotesk_600SemiBold',
  numBold: 'SpaceGrotesk_700Bold',
};

export const R = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };

export function hex(c?: string, fallback = '#3A4152') {
  if (!c) return fallback;
  return c.startsWith('#') ? c : `#${c}`;
}

export function withAlpha(color: string, a: number) {
  const h = hex(color).slice(1);
  const full = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6);
  const v = Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');
  return `#${full}${v}`;
}

// Team colors like pure black or white vanish on the dark UI, so nudge them.
export function visibleColor(c?: string) {
  const h = hex(c).slice(1, 7);
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (Number.isNaN(lum)) return '#5A6275';
  if (lum < 0.12) return '#4A5266';
  if (lum > 0.92) return '#C9CED9';
  return `#${h}`;
}
