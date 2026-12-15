import { create as createStore } from 'zustand';
import { backend, OfflineError, SignedOutError, type PushChange } from '@/backend';
import { db, dbOrNull, userId } from './db';
import { newId, save, whenQueued } from './repo';
import type { Base, Conflict, CustomSticker, Media, OutboxItem, Profile, SyncTable } from './types';

export type SyncPhase = 'idle' | 'syncing' | 'offline' | 'error' | 'signed-out';
interface SyncState { phase: SyncPhase; message: string; lastSync: string | null }
export const useSync = createStore<SyncState>(() => ({ phase: 'idle', message: '', lastSync: null }));
const set = (s: Partial<SyncState>) => useSync.setState(s);

/**
 * For these, the newest edit wins. They are single choices, not writing, and
 * asking people to merge a colour palette would be worse than losing one.
 */
const NEWEST_WINS = new Set<SyncTable>(['settings', 'moods', 'profiles', 'links']);
const BATCH = 25;
const MAX_ATTEMPTS = 8;

let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

export function scheduleSync(delay = 1500) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = run().finally(() => {
    running = null;
    if (again) {
      again = false;
      scheduleSync(300);
    }
  });
  return running;
}

async function run() {
  if (!dbOrNull()) return;
  if (!navigator.onLine) return set({ phase: 'offline', message: '' });
  set({ phase: 'syncing', message: '' });
  const owner = userId();
  const stillHere = () => dbOrNull() && userId() === owner;
  try {
    await pullAll(stillHere);
    await pushAll(stillHere);
    if (!stillHere()) return;
    const lastSync = new Date().toISOString();
    await db().kv.put({ key: 'lastSync', value: lastSync });
    const stuck = await db().outbox.filter((o) => !!o.error && !o.blocked).count();
    set(stuck ? { phase: 'error', message: `${stuck} change${stuck > 1 ? 's' : ''} could not be backed up yet.`, lastSync } : { phase: 'idle', message: '', lastSync });
  } catch (e) {
    if (e instanceof OfflineError) set({ phase: 'offline', message: e.message });
    else if (e instanceof SignedOutError) set({ phase: 'signed-out', message: e.message });
    else {
      set({ phase: 'error', message: e instanceof Error ? e.message : 'Backup failed.' });
      scheduleSync(60_000);
    }
  }
}

async function pullAll(ok: () => unknown) {
  const d = db();
  for (let more = true; more; ) {
    const cursor = ((await d.kv.get('cursor'))?.value as string | undefined) ?? null;
    const page = await backend().pull(cursor);
    if (!ok()) return;
    for (const { table, record } of page.rows) await receive(table, record as unknown as Base);
    await d.kv.put({ key: 'cursor', value: page.cursor });
    more = page.more;
  }
}

/** Applies one cloud record without ever replacing unsent local work. */
export async function receive(table: SyncTable, remote: Base) {
  const d = db();
  const key = `${table}/${remote.id}`;
  await d.transaction('rw', d.table(table), d.outbox, d.conflicts, async () => {
    const local = (await d.table(table).get(remote.id)) as Base | undefined;
    if (local && remote.version <= local.version) return;
    const waiting = await d.outbox.get(key);
    if (!waiting || !local) {
      await d.table(table).put(remote);
      return;
    }
    if (sameContent(local, remote)) {
      await d.table(table).put({ ...local, version: remote.version });
      await d.outbox.delete(key);
      return;
    }
    if (NEWEST_WINS.has(table)) {
      if (remote.updatedAt > local.updatedAt) {
        await d.table(table).put(remote);
        await d.outbox.delete(key);
      } else await d.table(table).put({ ...local, version: remote.version });
      return;
    }
    await d.conflicts.put({ key, table, recordId: remote.id, remote: remote as unknown as Record<string, unknown>, remoteVersion: remote.version, detectedAt: new Date().toISOString() });
    await d.outbox.update(key, { blocked: true });
  });
}

const IGNORED = new Set(['version', 'updatedAt', 'createdAt', 'uploaded', 'avatarUploaded']);
export function sameContent(a: object, b: object) {
  const clean = (o: object) => JSON.stringify(Object.entries(o).filter(([k]) => !IGNORED.has(k)).sort(([x], [y]) => x.localeCompare(y)), (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x.localeCompare(y))) : v);
  return clean(a) === clean(b);
}

async function pushAll(ok: () => unknown) {
  const d = db();
  const tried = new Set<string>();
  const secondChance = new Set<string>();
  for (;;) {
    const items = (await d.outbox.orderBy('queuedAt').filter((o) => !o.blocked && !tried.has(o.key + o.stamp) && o.attempts < MAX_ATTEMPTS).limit(BATCH).toArray());
    if (!items.length) return;
    const changes: PushChange[] = [];
    const sent: OutboxItem[] = [];
    for (const item of items) {
      tried.add(item.key + item.stamp);
      let record = (await d.table(item.table).get(item.recordId)) as Base | undefined;
      if (!record) { await d.outbox.delete(item.key); continue; }
      if (record.deletedAt && record.version === 0) { await d.outbox.delete(item.key); continue; }
      try {
        record = await uploadFiles(item.table, record);
      } catch (e) {
        if (e instanceof OfflineError || e instanceof SignedOutError) throw e;
        await noteFailure(item, e instanceof Error ? e.message : 'The file could not be uploaded.');
        continue;
      }
      changes.push({ table: item.table, id: item.recordId, baseVersion: record.version, record: record as unknown as Record<string, unknown> });
      sent.push(item);
    }
    if (!changes.length) continue;
    const results = await backend().push(changes);
    if (!ok()) return;
    for (const [i, r] of results.entries()) {
      const item = sent[i];
      if (r.status === 'ok') {
        await d.transaction('rw', d.table(item.table), d.outbox, async () => {
          await d.table(item.table).update(item.recordId, { version: r.version });
          // Only clear the queue if nothing changed while the request was in the air.
          if ((await d.outbox.get(item.key))?.stamp === item.stamp) await d.outbox.delete(item.key);
        });
      } else if (r.status === 'conflict') {
        await receive(item.table, { ...(r.remote as unknown as Base), version: r.version });
        if (NEWEST_WINS.has(item.table) && !secondChance.has(item.key)) {
          secondChance.add(item.key);
          tried.delete(item.key + item.stamp);
        }
      } else await noteFailure(item, r.reason ?? 'The cloud would not accept this change.');
    }
  }
}

const noteFailure = (item: OutboxItem, error: string) => db().outbox.update(item.key, { attempts: item.attempts + 1, error });

/** Files go up before the record that mentions them, so a record never points at nothing. */
async function uploadFiles(table: SyncTable, record: Base): Promise<Base> {
  if (record.deletedAt) return record;
  if (table === 'media' || table === 'customStickers') {
    const m = record as Media | CustomSticker;
    if (m.uploaded) return m;
    for (const id of [m.id, `${m.id}:t`]) {
      const b = await db().blobs.get(id);
      if (b) await backend().uploadBlob(id, b.blob);
    }
    await db().table(table).update(m.id, { uploaded: true });
    const sent: Media | CustomSticker = { ...m, uploaded: true };
    return sent;
  }
  if (table === 'profiles') {
    const p = record as Profile;
    if (!p.avatarBlob || p.avatarUploaded) return p;
    const b = await db().blobs.get(p.avatarBlob);
    if (b) await backend().uploadBlob(p.avatarBlob, b.blob);
    await db().profiles.update(p.id, { avatarUploaded: true });
    return { ...p, avatarUploaded: true } as Base;
  }
  return record;
}

/* ---------- conflicts ---------- */
export type Resolution = 'mine' | 'theirs' | 'both';

export async function resolveConflict(c: Conflict, choice: Resolution) {
  const d = db();
  const local = (await d.table(c.table).get(c.recordId)) as Base | undefined;
  const remote = { ...(c.remote as unknown as Base), version: c.remoteVersion };
  if (choice === 'mine' && local) {
    await d.transaction('rw', d.table(c.table), d.outbox, d.conflicts, async () => {
      await d.table(c.table).put({ ...local, version: c.remoteVersion, updatedAt: new Date().toISOString() });
      await d.outbox.update(c.key, { blocked: false, stamp: newId(), attempts: 0, error: null });
      await d.conflicts.delete(c.key);
    });
  } else {
    await d.transaction('rw', d.table(c.table), d.outbox, d.conflicts, async () => {
      await d.table(c.table).put(remote);
      await d.outbox.delete(c.key);
      await d.conflicts.delete(c.key);
    });
    if (choice === 'both' && local && !local.deletedAt) {
      const copy = { ...local, id: newId(), version: 0, createdAt: new Date().toISOString() } as Base & { title?: string; name?: string };
      if (typeof copy.title === 'string') copy.title = `${copy.title || 'Untitled'} (this device)`;
      else if (typeof copy.name === 'string') copy.name = `${copy.name} (this device)`;
      await save(c.table, copy as never);
    }
  }
  scheduleSync(100);
}

/* ---------- wiring ---------- */
export async function startSync() {
  const last = (await db().kv.get('lastSync'))?.value as string | undefined;
  set({ phase: navigator.onLine ? 'idle' : 'offline', message: '', lastSync: last ?? null });
  whenQueued(() => scheduleSync());
  const online = () => scheduleSync(200);
  const offline = () => set({ phase: 'offline', message: '' });
  const visible = () => document.visibilityState === 'visible' && scheduleSync(500);
  window.addEventListener('online', online);
  window.addEventListener('offline', offline);
  document.addEventListener('visibilitychange', visible);
  const every = setInterval(() => scheduleSync(0), 5 * 60_000);
  scheduleSync(300);
  return () => {
    whenQueued(() => {});
    window.removeEventListener('online', online);
    window.removeEventListener('offline', offline);
    document.removeEventListener('visibilitychange', visible);
    clearInterval(every);
    clearTimeout(timer);
  };
}

/** Tries failed changes again from scratch. */
export async function retryFailed() {
  await db().outbox.filter((o) => !!o.error).modify({ attempts: 0, error: null });
  await syncNow();
}
