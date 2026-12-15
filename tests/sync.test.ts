import 'fake-indexeddb/auto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPracticeBackend } from '../server/practiceBackend';
import { OfflineError, setBackend, type Backend, type PushChange } from '@/backend';
import { closeDb, db, openDb } from '@/db/db';
import { all, create, one, patch, remove } from '@/db/repo';
import { resolveConflict, syncNow, useSync } from '@/db/sync';
import type { Entry } from '@/db/types';

/** Two devices with their own databases, signed in to one account on one server. */
let dir: string;
let online: boolean;
let loseReply = false;
const uploads: string[] = [];
const blobs = new Map<string, Blob>();
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'dearday-sync-'));
  online = true;
  loseReply = false;
  uploads.length = 0;
  vi.stubGlobal('navigator', { get onLine() { return online; } });
  const api = createPracticeBackend(dir, [], () => {});
  const call = async (method: string, path: string, body: unknown = {}, token?: string) => { const u = new URL(path, 'http://x'); return structuredClone(await api.route({ method, path: u.pathname, query: u.searchParams, token, body: structuredClone(body) } as never)) as never; };
  const { token } = (await call('POST', '/auth/practice-google', { name: 'A', email: 'a@dearday.test' })) as { token: string };
  setBackend({
    mode: 'practice',
    push: async (changes: PushChange[]) => { const r = ((await call('POST', '/sync/push', { changes }, token)) as { results: never }).results; if (loseReply) { loseReply = false; throw new OfflineError(); } return r; },
    pull: async (c: string | null) => { const p = (await call('GET', `/sync/pull?since=${c ?? 0}`, {}, token)) as { rows: never; cursor: number; more: boolean }; return { ...p, cursor: String(p.cursor) }; },
    uploadBlob: async (id: string, b: Blob) => { uploads.push(id); blobs.set(id, b); },
    downloadBlob: async (id: string) => blobs.get(id)!,
  } as unknown as Backend);
});
afterEach(async () => { closeDb(); for (const n of await Dexie.getDatabaseNames()) await Dexie.delete(n); rmSync(dir, { recursive: true, force: true }); vi.unstubAllGlobals(); });

const on = (device: 'phone' | 'laptop') => openDb(device);
const page = (title: string, text = ''): Promise<Entry> => create('entries', { bookId: null, title, html: text, text, date: '2026-12-15', mood: null, tags: [], isFavorite: false, isDraft: false, font: null, paper: null, border: null, stickers: [], music: [] });
const titles = async () => (await all('entries')).map((e) => e.title).sort();

describe('sync', () => {
  it('work done offline arrives on another device later', async () => {
    await on('phone');
    online = false;
    await page('Written on a train');
    await syncNow();
    expect(await db().outbox.count()).toBe(1);
    expect(useSync.getState().phase).toBe('offline');
    online = true;
    await syncNow();
    expect(await db().outbox.count()).toBe(0);
    await on('laptop');
    await syncNow();
    expect(await titles()).toEqual(['Written on a train']);
  });
  it('a lost reply does not make a second copy or a false conflict', async () => {
    await on('phone');
    await page('Once');
    loseReply = true;
    await syncNow();
    expect(await db().outbox.count()).toBe(1);
    await syncNow();
    expect(await db().outbox.count()).toBe(0);
    expect(await db().conflicts.count()).toBe(0);
    expect(await titles()).toEqual(['Once']);
  });
  it('deleting on one device deletes on the other', async () => {
    await on('phone');
    const e = await page('Bye');
    await syncNow();
    await on('laptop');
    await syncNow();
    await remove('entries', e.id);
    await syncNow();
    await on('phone');
    await syncNow();
    expect(await titles()).toEqual([]);
  });

  async function clash() {
    await on('phone');
    const e = await page('Trip', 'start');
    await syncNow();
    await on('laptop');
    await syncNow();
    await patch('entries', e.id, { text: 'laptop words' });
    await syncNow();
    await on('phone');
    await patch('entries', e.id, { text: 'phone words' });
    await syncNow();
    const c = await db().conflicts.toArray();
    expect(c).toHaveLength(1);
    expect((await one('entries', e.id))!.text).toBe('phone words'); // Nothing is replaced until the person chooses.
    return { e, c: c[0] };
  }
  it('two edits to one page wait for a choice: keep mine', async () => {
    const { e, c } = await clash();
    await resolveConflict(c, 'mine');
    await syncNow();
    await on('laptop');
    await syncNow();
    expect((await one('entries', e.id))!.text).toBe('phone words');
  });
  it('keep theirs', async () => { const { e, c } = await clash(); await resolveConflict(c, 'theirs'); await syncNow(); expect((await one('entries', e.id))!.text).toBe('laptop words'); expect(await db().outbox.count()).toBe(0); });
  it('keep both', async () => {
    const { c } = await clash();
    await resolveConflict(c, 'both');
    await syncNow();
    await on('laptop');
    await syncNow();
    expect((await all('entries')).map((x) => x.text).sort()).toEqual(['laptop words', 'phone words']);
  });
  it('the newest mood wins without asking', async () => {
    const mood = (m: string) => create('moods', { id: '2026-12-15', mood: m, stickers: [] });
    await on('phone');
    await mood('low');
    await on('laptop');
    await new Promise((r) => setTimeout(r, 5));
    await mood('great');
    await syncNow();
    await on('phone');
    await syncNow();
    expect((await one('moods', '2026-12-15'))!.mood).toBe('great');
    expect(await db().conflicts.count()).toBe(0);
  });
  it('uploads a file before the record that uses it, and only once', async () => {
    await on('phone');
    await db().blobs.put({ id: 'm', blob: new Blob(['x'], { type: 'image/png' }) });
    await create('media', { id: 'm', ownerType: 'entry', ownerId: 'p', kind: 'image', name: 'x', caption: '', mime: 'image/png', size: 1, order: 0, duration: null, width: 1, height: 1, date: '2026-12-15', uploaded: false });
    await syncNow();
    await patch('media', 'm', { caption: 'hi' });
    await syncNow();
    expect(uploads).toEqual(['m']);
    await on('laptop');
    await syncNow();
    expect((await one('media', 'm'))!).toMatchObject({ uploaded: true, caption: 'hi' });
  });
  it('sends hundreds of changes', async () => {
    await on('phone');
    for (let i = 0; i < 230; i++) await page(`Page ${i}`);
    await syncNow();
    await on('laptop');
    await syncNow();
    expect(await db().entries.count()).toBe(230);
  }, 30_000);
});
