import Dexie, { type Table } from 'dexie';
import type { Conflict, Fired, OutboxItem, OwnerPack, Purchase, StoredBlob, SyncedTables } from './types';

/** One database per account, so two people sharing a browser never share a diary. */
export class DearDayDB extends Dexie {
  profiles!: Table<SyncedTables['profiles'], string>;
  settings!: Table<SyncedTables['settings'], string>;
  books!: Table<SyncedTables['books'], string>;
  entries!: Table<SyncedTables['entries'], string>;
  media!: Table<SyncedTables['media'], string>;
  events!: Table<SyncedTables['events'], string>;
  links!: Table<SyncedTables['links'], string>;
  tasks!: Table<SyncedTables['tasks'], string>;
  reminders!: Table<SyncedTables['reminders'], string>;
  moods!: Table<SyncedTables['moods'], string>;
  folders!: Table<SyncedTables['folders'], string>;
  notes!: Table<SyncedTables['notes'], string>;
  boards!: Table<SyncedTables['boards'], string>;
  customStickers!: Table<SyncedTables['customStickers'], string>;
  collections!: Table<SyncedTables['collections'], string>;
  memories!: Table<SyncedTables['memories'], string>;

  blobs!: Table<StoredBlob, string>;
  outbox!: Table<OutboxItem, string>;
  conflicts!: Table<Conflict, string>;
  fired!: Table<Fired, string>;
  purchases!: Table<Purchase, string>;
  packs!: Table<OwnerPack, string>;
  kv!: Table<{ key: string; value: unknown }, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      profiles: 'id', settings: 'id', books: 'id',
      entries: 'id, date, bookId, updatedAt',
      media: 'id, ownerId, kind, date',
      events: 'id, startDate, seriesId',
      links: 'id, entryId, eventId',
      tasks: 'id, dueDate', reminders: 'id, at', moods: 'id',
      folders: 'id', notes: 'id, folderId, updatedAt', boards: 'id, kind, updatedAt',
      customStickers: 'id', collections: 'id', memories: 'id, date',
      blobs: 'id', outbox: 'key, queuedAt', conflicts: 'key', fired: 'key', purchases: 'packId', packs: 'id', kv: 'key',
    });
  }
}

let current: DearDayDB | null = null;
let currentUser = '';

export const dbName = (userId: string) => `dearday-${userId}`;

export async function openDb(userId: string) {
  if (current && currentUser === userId) return current;
  current?.close();
  current = new DearDayDB(dbName(userId));
  currentUser = userId;
  await current.open();
  return current;
}

export function closeDb() {
  current?.close();
  current = null;
  currentUser = '';
}

export function db(): DearDayDB {
  if (!current) throw new Error('No diary is open.');
  return current;
}
export const dbOrNull = () => current;
export const userId = () => currentUser;
