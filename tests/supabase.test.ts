import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { fromRow, SQL_TABLE, toRow } from '@/backend/supabase';
import { defaultSettings } from '@/db/defaults';
import type { SyncedTables, SyncTable } from '@/db/types';

/** Runs the real migration in a real Postgres, with small stand-ins for the parts Supabase provides. */
const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
let pg: PGlite;
const as = async <T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) => {
  await pg.exec(`reset role; select set_config('app.uid', '${user ?? ''}', false); set role ${user ? 'authenticated' : 'anon'};`);
  try { return (await pg.query<T>(sql, params)).rows; } finally { await pg.exec('reset role'); }
};
beforeAll(async () => {
  pg = await PGlite.create({ extensions: { pgcrypto } });
  await pg.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key, email text, phone text, phone_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
    create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    grant usage on schema auth, storage, public to anon, authenticated, service_role; grant all on storage.objects to authenticated;
    insert into auth.users values ('${A}', 'a@x.test', null, null), ('${B}', 'b@x.test', null, null);`);
  for (const f of ['0001_dearday', '0002_bookshelf']) await pg.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'));
}, 60_000);

const t = '2026-12-15T10:00:00.000Z';
const base = { createdAt: t, updatedAt: t, deletedAt: null, version: 0 };
const SAMPLES: { [K in SyncTable]: SyncedTables[K] } = {
  profiles: { ...base, id: A, displayName: 'A', avatarBlob: null, avatarUploaded: false },
  settings: { ...defaultSettings(A), createdAt: t, updatedAt: t, onboardedAt: t },
  books: { ...base, id: 'b', name: 'My diary', color: '#fff', stickerId: null, order: 0, cover: 'moon', foil: '#e2c587', ribbon: null },
  entries: { ...base, id: 'e', bookId: 'b', title: 'T', html: '<p>x</p>', text: 'x', date: '2026-12-15', mood: 'good', tags: ['a'], isFavorite: true, isDraft: false, font: null, paper: 'grid', border: null, stickers: [{ key: 'k', stickerId: 'free:sun', x: 0.1, y: 20, size: 0.2, rotation: 4 }], music: [{ id: 'm', url: 'https://x.test', title: 'S', service: 'other' }] },
  media: { ...base, id: 'm', ownerType: 'entry', ownerId: 'e', kind: 'video', name: 'v', caption: '', mime: 'video/mp4', size: 10, order: 1, duration: 2.5, width: 3, height: 4, date: '2026-12-15', uploaded: true },
  events: { ...base, id: 'v', title: 'E', description: '', notes: '', location: '', category: 'birthday', color: null, allDay: false, startDate: '2026-12-15', endDate: '2026-12-15', startAt: t, endAt: t, repeat: { freq: 'weekly', interval: 1, until: null, weekdays: [1] }, exdates: ['2026-12-22'], seriesId: null, reminders: [30], stickerId: 'free:cake' },
  links: { ...base, id: 'l', entryId: 'e', eventId: 'v', occurrenceDate: '2026-12-15' },
  tasks: { ...base, id: 't', title: 'T', notes: '', dueDate: '2026-12-15', dueTime: '09:30', priority: 'high', category: 'Home', repeat: null, remind: true, doneAt: null, doneDates: [] },
  reminders: { ...base, id: 'r', title: 'R', notes: '', at: t, category: '', repeat: null, doneAt: null },
  moods: { ...base, id: '2026-12-15', mood: 'good', stickers: ['free:sun'] },
  folders: { ...base, id: 'f', name: 'F', color: '#000' },
  notes: { ...base, id: 'n', folderId: 'f', title: 'N', body: '', tags: [], checklist: [{ id: 'c', text: 'x', done: false }], isFavorite: false, color: null },
  boards: { ...base, id: 'd', kind: 'mindmap', title: 'M', background: 'dots', doc: { nodes: [{ id: 'q', parentId: null, text: 'Q', x: 1, y: 2, color: '#111111' }], links: [] } },
  customStickers: { ...base, id: 's', name: 'S', category: 'Nature', uploaded: true },
  collections: { ...base, id: 'c', name: 'C', color: '#000', stickerId: null, items: [{ type: 'entry', id: 'e' }] },
  memories: { ...base, id: 'y', title: 'Y', note: '', date: '2026-12-15', kind: 'milestone', stickerId: null, isFavorite: false },
};

async function insert(user: string, table: SyncTable, record: object, owner = user) {
  const row = toRow(record as Record<string, unknown>, owner);
  delete row.version;
  const keys = Object.keys(row);
  return as(user, `insert into public.${SQL_TABLE[table]} (${keys.map((k) => `"${k}"`).join(',')}) select ${keys.map((k) => `"${k}"`).join(',')} from jsonb_populate_record(null::public.${SQL_TABLE[table]}, $1) returning version`, [JSON.stringify(row)]);
}

describe('database', () => {
  for (const table of Object.keys(SAMPLES) as SyncTable[])
    it(`stores and returns ${table} unchanged`, async () => {
      expect(await insert(A, table, SAMPLES[table])).toEqual([{ version: 1 }]);
      const [{ j }] = await as<{ j: Record<string, unknown> }>(A, `select to_jsonb(x) j from public.${SQL_TABLE[table]} x`);
      expect(fromRow(j)).toEqual({ ...SAMPLES[table], version: 1 });
      expect(await as(B, `select * from public.${SQL_TABLE[table]}`)).toEqual([]);
      await expect(as(null, `select * from public.${SQL_TABLE[table]}`)).rejects.toThrow(/permission/);
    });
  it('nobody can write into another diary', async () => {
    await expect(insert(B, 'folders', { ...SAMPLES.folders, id: 'x' }, A)).rejects.toThrow(/row-level security/);
    expect(await as(B, `update public.diary_entries set title = 'hacked' returning id`)).toEqual([]);
    await expect(as(A, `update public.diary_entries set user_id = '${B}'`)).rejects.toThrow();
    await expect(as(A, `delete from public.diary_entries`)).rejects.toThrow(/permission/);
  });
  it('raises the version on every save, whatever the browser sends', async () => expect(await as(A, `update public.diary_entries set title = 'new', version = 99 where version = 1 returning version`)).toEqual([{ version: 2 }]));
  it('the browser cannot claim a verified phone', async () => {
    await as(A, `update public.profiles set phone_number = '+911', phone_verified_at = now()`);
    expect(await as(A, `select phone_number, phone_verified_at from public.profiles`)).toEqual([{ phone_number: null, phone_verified_at: null }]);
    await pg.query(`update auth.users set phone = '919876543210', phone_confirmed_at = now() where id = $1`, [A]);
    expect((await as(A, `select phone_number from public.profiles`))[0].phone_number).toBe('919876543210');
  });
});

describe('shop rules', () => {
  it('only the owner can add packs, and only buyers get the full pictures', async () => {
    const add = `insert into public.sticker_packs (id, title, price, published) values ('p1', 'Pack', 8900, true)`;
    await expect(as(A, add)).rejects.toThrow(/row-level security/);
    await pg.query(`insert into public.shop_owners values ($1)`, [A]);
    await as(A, add);
    await as(A, `insert into public.stickers (id, pack_id, name, image_data) values ('s1', 'p1', 'S', 'data:image/png;base64,AAAA')`);
    expect(await as(B, `select id from public.sticker_packs where id = 'p1'`)).toHaveLength(1);
    expect(await as(B, `select id from public.stickers`)).toHaveLength(0);
    await expect(as(B, `insert into public.sticker_purchases (user_id, sticker_pack_id, order_reference, amount, payment_status) values ('${B}', 'p1', 'fake', 1, 'paid')`)).rejects.toThrow(/permission/);
    await pg.query(`insert into public.sticker_purchases (user_id, sticker_pack_id, order_reference, amount, payment_status) values ($1, 'p1', 'o1', 8900, 'paid')`, [B]);
    expect(await as(B, `select id from public.stickers`)).toHaveLength(1);
    expect(await as(A, `select * from public.sticker_purchases`)).toHaveLength(0);
  });
  it('nobody can make themselves the owner', async () => { await expect(as(B, `insert into public.shop_owners values ('${B}')`)).rejects.toThrow(/permission/); expect(await as(B, `select public.is_owner() o`)).toEqual([{ o: false }]); });
  it('files stay in your own folder', async () => {
    const put = (u: string, f: string) => as(u, `insert into storage.objects (bucket_id, name) values ('diary-media', '${f}')`);
    await put(A, `${A}/one`);
    await expect(put(B, `${A}/two`)).rejects.toThrow(/row-level security/);
    expect(await as(B, `select * from storage.objects`)).toHaveLength(0);
  });
  it('deleting an account removes the diary but keeps the receipt', async () => {
    await pg.query(`delete from auth.users where id = $1`, [B]);
    expect((await pg.query(`select user_id from public.sticker_purchases`)).rows).toEqual([{ user_id: null }]);
    await pg.query(`delete from auth.users where id = $1`, [A]);
    expect((await pg.query(`select * from public.diary_entries`)).rows).toEqual([]);
  });
});
