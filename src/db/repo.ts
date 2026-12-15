import { db } from './db';
import type { Base, SyncedTables, SyncTable } from './types';

export const newId = () => crypto.randomUUID();
const now = () => new Date().toISOString();

type Draft<T> = Omit<T, keyof Base> & Partial<Pick<Base, 'id' | 'createdAt'>>;

let onQueued: () => void = () => {};
/** The sync engine listens here; the data layer does not know it exists. */
export const whenQueued = (fn: () => void) => { onQueued = fn; };

async function queue(table: SyncTable, recordId: string) {
  const key = `${table}/${recordId}`;
  const existing = await db().outbox.get(key);
  await db().outbox.put({
    key, table, recordId, stamp: newId(), queuedAt: existing?.queuedAt ?? now(),
    attempts: 0, error: null, blocked: existing?.blocked ?? false,
  });
}

/** Writes the record and its place in the sync queue together, or not at all. */
export async function save<K extends SyncTable>(table: K, record: SyncedTables[K]): Promise<SyncedTables[K]> {
  const next = { ...record, updatedAt: now() };
  const d = db();
  await d.transaction('rw', d.table(table), d.outbox, async () => {
    await d.table(table).put(next);
    await queue(table, next.id);
  });
  onQueued();
  return next;
}

export async function create<K extends SyncTable>(table: K, draft: Draft<SyncedTables[K]>): Promise<SyncedTables[K]> {
  const t = now();
  return save(table, { id: newId(), createdAt: t, updatedAt: t, deletedAt: null, version: 0, ...draft } as unknown as SyncedTables[K]);
}

export async function patch<K extends SyncTable>(table: K, id: string, changes: Partial<SyncedTables[K]>) {
  const d = db();
  await d.transaction('rw', d.table(table), d.outbox, async () => {
    const found = await d.table(table).get(id);
    if (!found) return;
    await d.table(table).put({ ...found, ...changes, updatedAt: now() });
    await queue(table, id);
  });
  onQueued();
}

/** Soft delete: the record stays as a marker so other devices learn it was removed. */
export const remove = (table: SyncTable, id: string) => patch(table, id, { deletedAt: now() } as never);
export const restore = (table: SyncTable, id: string) => patch(table, id, { deletedAt: null } as never);

export const alive = <T extends Base>(rows: T[]) => rows.filter((r) => !r.deletedAt);

export async function all<K extends SyncTable>(table: K): Promise<SyncedTables[K][]> {
  return alive((await db().table(table).toArray()) as SyncedTables[K][]);
}
export async function one<K extends SyncTable>(table: K, id: string | undefined | null): Promise<SyncedTables[K] | null> {
  if (!id) return null;
  const r = (await db().table(table).get(id)) as SyncedTables[K] | undefined;
  return r && !r.deletedAt ? r : null;
}
