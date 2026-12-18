import type { Match } from '../api/espn';

export function kickoff(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function dayLabel(d: Date, today = new Date()) {
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const b = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.round((+a - +b) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  return d.toLocaleDateString([], { weekday: 'short' });
}

export function longDate(iso: string) {
  return new Date(iso).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

export function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function ago(iso: string) {
  const s = (Date.now() - +new Date(iso)) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return shortDate(iso);
}

export function liveLabel(m: Match) {
  if (m.sport === 'soccer') {
    if (/HALF/i.test(m.statusName)) return 'HT';
    return m.clock && m.clock !== "0'" ? m.clock : m.short;
  }
  return m.short.replace(/ - /g, ' ');
}

export function statusLabel(m: Match) {
  if (m.state === 'in') return liveLabel(m);
  if (m.state === 'post') {
    if (/POSTPONED|CANCELED|CANCELLED|ABANDONED/i.test(m.statusName)) return m.short || 'PPD';
    if (m.sport === 'soccer') return m.short === 'FT' ? 'FT' : m.short.replace('Final', 'FT');
    return m.short.replace('Final', 'Final');
  }
  if (/POSTPONED|CANCELED|DELAYED|TBD/i.test(m.statusName)) return m.short;
  return kickoff(m.date);
}

export function countdown(iso: string, now = Date.now()) {
  let s = Math.max(0, Math.floor((+new Date(iso) - now) / 1000));
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}
