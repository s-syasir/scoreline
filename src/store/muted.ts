import { ToastAndroid } from 'react-native';
import * as Haptics from 'expo-haptics';
import { create } from 'zustand';
import type { MutedEvent } from '../../modules/live-tracker';
import type { Match } from '../api/espn';
import { LiveTracker } from '../lib/tracker';

// The source of truth is the tracker's SharedPreferences; this mirrors it for the UI.
interface MutedState {
  items: MutedEvent[];
  load: () => Promise<void>;
  toggle: (m: Match) => Promise<void>;
  unmute: (key: string) => Promise<void>;
}

export const muteKey = (sport: string, id: string) => `${sport}/${id}`;

// Same label format the tracker writes when muting from a notification.
function label(m: Match) {
  if (m.title) return m.title;
  return m.sport === 'soccer' ? `${m.home.short} vs ${m.away.short}` : `${m.away.short} at ${m.home.short}`;
}

export const useMuted = create<MutedState>()((set, get) => ({
  items: [],
  load: async () => {
    const items = await LiveTracker?.getMuted().catch(() => null);
    if (items) set({ items });
  },
  toggle: async (m) => {
    if (!LiveTracker) return;
    const key = muteKey(m.sport, m.id);
    const was = get().items.some((x) => x.key === key);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      if (was) await LiveTracker.unmute(key);
      else await LiveTracker.mute(m.sport, m.league, m.id, label(m), Date.parse(m.date) || Date.now());
      ToastAndroid.show(was ? `Unmuted ${label(m)}` : `Muted ${label(m)}: no more alerts`, ToastAndroid.SHORT);
    } finally {
      await get().load();
    }
  },
  unmute: async (key) => {
    set((s) => ({ items: s.items.filter((x) => x.key !== key) }));
    await LiveTracker?.unmute(key).catch(() => {});
    LiveTracker?.syncNow().catch(() => {});
    await get().load();
  },
}));

export function useIsMuted(sport: string, id: string) {
  return useMuted((s) => s.items.some((x) => x.key === muteKey(sport, id)));
}
