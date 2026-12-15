import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { backend } from '@/backend';
import { useSession } from '@/app/session';
import { db, dbOrNull, userId } from './db';
import { defaultSettings, freshLook, normaliseHome } from './defaults';
import { all, one, save } from './repo';
import type { Media, Settings, SyncedTables, SyncTable } from './types';

/** Live list of everything not deleted. Undefined while the first read is running. */
export const useAll = <K extends SyncTable>(table: K) => useLiveQuery(() => all(table), [table]) as SyncedTables[K][] | undefined;
export const useOne = <K extends SyncTable>(table: K, id: string | undefined | null) =>
  useLiveQuery(() => one(table, id), [table, id]) as SyncedTables[K] | null | undefined;

export function useSettings(): Settings {
  const id = useSession((s) => s.account?.id) ?? '';
  const saved = useLiveQuery(async () => (dbOrNull() ? ((await db().settings.get(id)) ?? null) : null), [id]);
  return useMemo(() => {
    const base = defaultSettings(id);
    if (!saved) return base;
    const row = freshLook(saved);
    return { ...base, ...row, fonts: { ...base.fonts, ...row.fonts }, notifications: { ...base.notifications, ...row.notifications }, homeSections: normaliseHome(row.homeSections ?? []) };
  }, [saved, id]);
}
/** Undefined until the first read finishes, so screens can wait instead of guessing. */
export function useSettingsReady() {
  const id = useSession((s) => s.account?.id) ?? '';
  return useLiveQuery(async () => (dbOrNull() ? ((await db().settings.get(id)) ?? null) : null), [id]);
}
export async function setSettings(changes: Partial<Settings>) {
  const id = userId();
  const current = (await db().settings.get(id)) ?? defaultSettings(id);
  await save('settings', { ...freshLook(current), ...changes });
}

export function useProfile() {
  const account = useSession((s) => s.account);
  const row = useLiveQuery(async () => (account ? ((await db().profiles.get(account.id)) ?? null) : null), [account?.id]);
  return { profile: row ?? null, name: row?.displayName || account?.name.split(' ')[0] || 'friend', account };
}
export async function setProfile(changes: Partial<SyncedTables['profiles']>) {
  const id = userId();
  const t = new Date().toISOString();
  const current = (await db().profiles.get(id)) ?? { id, createdAt: t, updatedAt: t, deletedAt: null, version: 0, displayName: '', avatarBlob: null, avatarUploaded: false };
  await save('profiles', { ...current, ...changes });
}

/** Files come from this device first. Missing ones are fetched from the cloud once and kept. */
export async function loadBlob(id: string): Promise<Blob | null> {
  const local = await db().blobs.get(id);
  if (local) return local.blob;
  try {
    const blob = await backend().downloadBlob(id);
    await db().blobs.put({ id, blob });
    return blob;
  } catch {
    return null;
  }
}

/** undefined: loading. null: not on this device and cannot be fetched now. */
export function useBlobUrl(id: string | null | undefined): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let made: string | null = null;
    let live = true;
    setUrl(undefined);
    if (!id) return setUrl(null);
    const load = () => void loadBlob(id).then((b) => {
      if (!live) return;
      made = b ? URL.createObjectURL(b) : null;
      setUrl(made);
      if (!b) window.addEventListener('online', load, { once: true });
    });
    load();
    return () => {
      live = false;
      window.removeEventListener('online', load);
      if (made) URL.revokeObjectURL(made);
    };
  }, [id]);
  return url;
}

export const useMediaFor = (ownerId: string | undefined | null): Media[] | undefined =>
  useLiveQuery(async () => (ownerId ? (await db().media.where('ownerId').equals(ownerId).toArray()).filter((m) => !m.deletedAt).sort((a, b) => a.order - b.order) : []), [ownerId]);

export function useOnline() {
  const [online, set] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => set(navigator.onLine);
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, []);
  return online;
}
