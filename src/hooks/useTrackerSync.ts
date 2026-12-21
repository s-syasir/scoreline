import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useFollow } from '../store/follow';
import { LiveTracker, pushTrackerConfig } from '../lib/tracker';

export function useTrackerSync() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const push = () => {
      clearTimeout(timer);
      timer = setTimeout(pushTrackerConfig, 800);
    };
    push();
    const unsub = useFollow.subscribe((s, p) => {
      if (s.leagues !== p.leagues || s.teams !== p.teams || s.notif !== p.notif || s.quiet !== p.quiet || s.tracking !== p.tracking || s.briefings !== p.briefings) push();
    });
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') LiveTracker?.syncNow();
    });
    LiveTracker?.syncNow();
    return () => {
      clearTimeout(timer);
      unsub();
      sub.remove();
    };
  }, []);
}
