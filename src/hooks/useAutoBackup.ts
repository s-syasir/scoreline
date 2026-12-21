import { useEffect } from 'react';
import { useFollow } from '../store/follow';
import { backupDir, backupNow } from '../lib/backup';

export function useAutoBackup() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = useFollow.subscribe((s, p) => {
      if (s.leagues === p.leagues && s.teams === p.teams && s.notif === p.notif && s.quiet === p.quiet && s.tracking === p.tracking && s.briefings === p.briefings) return;
      if (!backupDir()) return;
      clearTimeout(timer);
      timer = setTimeout(() => backupNow().catch((e) => console.warn('auto backup failed', e)), 3000);
    });
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, []);
}
