import { useEffect } from 'react';
import { create } from 'zustand';
import { useSession } from '@/app/session';
import { readLock } from '@/lib/lock';

/** `owner` is the account the state was worked out for. Until then a set PIN means locked, so a fresh open never shows a page first. */
export const useLock = create<{ locked: boolean; owner: string | null }>(() => ({ locked: false, owner: null }));
export const useLocked = () => {
  const id = useSession((s) => s.account?.id) ?? '';
  return useLock((s) => (s.owner === id ? s.locked : !!readLock(id)));
};
export const lockNow = () => useLock.setState({ locked: true });
export const unlock = () => useLock.setState({ locked: false });

/** Locks at open, and again after the chosen time away from the app. */
export function useAutoLock() {
  const id = useSession((s) => s.account?.id);
  useEffect(() => {
    if (!id) return;
    useLock.setState({ locked: !!readLock(id), owner: id });
    let leftAt = 0;
    const seen = () => {
      const rec = readLock(id);
      if (!rec) return;
      if (document.visibilityState === 'hidden') leftAt = Date.now();
      else if (leftAt && Date.now() - leftAt >= rec.after * 60_000) lockNow();
    };
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, [id]);
}
