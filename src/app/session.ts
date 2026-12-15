import Dexie from 'dexie';
import { create } from 'zustand';
import { backend, loadBackend, type Account } from '@/backend';
import { closeDb, db, dbName, openDb } from '@/db/db';
import { recoverWords } from '@/features/diary/drafts';
import { syncNow, useSync } from '@/db/sync';

const CACHE = 'dearday.account';

interface SessionState {
  status: 'loading' | 'signed-out' | 'ready';
  account: Account | null;
  /** True when the server has ended the session but this device still holds unsent work. */
  expired: boolean;
}
export const useSession = create<SessionState>(() => ({ status: 'loading', account: null, expired: false }));
const set = (s: Partial<SessionState>) => useSession.setState(s);

const cached = (): Account | null => {
  try {
    return JSON.parse(localStorage.getItem(CACHE) ?? 'null');
  } catch {
    return null;
  }
};
const remember = (a: Account | null) => (a ? localStorage.setItem(CACHE, JSON.stringify(a)) : localStorage.removeItem(CACHE));

async function enter(account: Account) {
  remember(account);
  await openDb(account.id);
  await recoverWords();
  // Someone returning on a new device should find their settings, not onboarding.
  if (!(await db().settings.get(account.id))) await syncNow();
  await refreshShop();
  set({ status: 'ready', account, expired: false });
}

export async function boot() {
  await loadBackend();
  const known = cached();
  if (known) {
    // Open straight from this device, then check the session quietly. This is what makes offline opening work.
    await openDb(known.id);
    await recoverWords();
    set({ status: 'ready', account: known });
    try {
      const fresh = await backend().currentAccount();
      if (fresh && fresh.id === known.id) {
        remember(fresh);
        set({ account: fresh, expired: false });
      } else if (fresh) await enter(fresh);
      else set({ expired: true });
      void refreshShop();
    } catch {
      /* Offline. The cached account stays open. */
    }
    return;
  }
  try {
    const account = await backend().currentAccount();
    if (account) return await enter(account);
  } catch {
    /* Offline and never signed in here. */
  }
  set({ status: 'signed-out', account: null });
}

export async function signIn(practice?: { name: string; email: string }) {
  const account = await backend().signInWithGoogle(practice);
  if (account) await enter(account);
}

export function updateAccount(account: Account) {
  remember(account);
  set({ account });
}

export async function signOut({ removeLocal = false } = {}) {
  const id = useSession.getState().account?.id;
  await backend().signOut();
  remember(null);
  set({ status: 'signed-out', account: null, expired: false });
  useSync.setState({ phase: 'idle', message: '', lastSync: null });
  closeDb();
  if (removeLocal && id) await Dexie.delete(dbName(id));
}

export async function deleteAccount() {
  const id = useSession.getState().account?.id;
  await backend().deleteAccount();
  remember(null);
  set({ status: 'signed-out', account: null, expired: false });
  closeDb();
  if (id) await Dexie.delete(dbName(id));
}

/** Copies purchases and owner packs onto the device so they keep working offline. */
export async function refreshShop() {
  try {
    const [purchases, packs] = await Promise.all([backend().entitlements(), backend().ownerPacks()]);
    const d = db();
    await d.transaction('rw', d.purchases, d.packs, async () => {
      await d.purchases.clear();
      await d.purchases.bulkPut(purchases);
      await d.packs.clear();
      await d.packs.bulkPut(packs);
    });
    return true;
  } catch {
    return false;
  }
}
