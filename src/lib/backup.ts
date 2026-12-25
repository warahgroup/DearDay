import { db, userId } from '@/db/db';
import { loadBlob } from '@/db/hooks';
import { save } from '@/db/repo';
import { moodName } from '@/db/defaults';
import { SYNC_TABLES, type Base, type Book, type Entry, type SyncTable } from '@/db/types';
import { fmtLong } from './dates';

const toBase64 = (b: Blob) => new Promise<string>((done, fail) => {
  const r = new FileReader();
  r.onload = () => done((r.result as string).split(',')[1] ?? '');
  r.onerror = () => fail(r.error);
  r.readAsDataURL(b);
});

/** One file with everything: writing, plans, boards and (if asked) every photo, video and voice note. */
export async function exportAll(withFiles: boolean, onStep: (done: number, of: number) => void): Promise<{ blob: Blob; missing: number }> {
  const tables: Record<string, Base[]> = {};
  for (const t of SYNC_TABLES) tables[t] = ((await db().table(t).toArray()) as Base[]).filter((r) => !r.deletedAt);
  const ids = withFiles ? [
    ...tables.media.flatMap((m) => [m.id, `${m.id}:t`]), ...tables.customStickers.map((s) => s.id),
    ...(tables.profiles as (Base & { avatarBlob?: string | null })[]).flatMap((p) => (p.avatarBlob ? [p.avatarBlob] : [])),
  ] : [];
  const parts: string[] = [`{"app":"DearDay","format":1,"exportedAt":${JSON.stringify(new Date().toISOString())},"tables":${JSON.stringify(tables)},"files":{`];
  let wrote = 0;
  let missing = 0;
  for (const [i, id] of ids.entries()) {
    onStep(i, ids.length);
    const b = await loadBlob(id);
    if (!b) { if (!id.endsWith(':t')) missing++; continue; }
    parts.push(`${wrote++ ? ',' : ''}${JSON.stringify(id)}:{"type":${JSON.stringify(b.type)},"data":"${await toBase64(b)}"}`);
  }
  parts.push('}}');
  return { blob: new Blob(parts, { type: 'application/json' }), missing };
}

/**
 * Adds a backup to this diary. Newer pages already here are kept, so nothing is overwritten by an older copy.
 */
export async function importAll(file: File): Promise<{ added: number; kept: number }> {
  let data: { app?: string; format?: number; tables?: Record<string, unknown>; files?: Record<string, { type: string; data: string }> };
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('That file could not be read. Choose a DearDay backup file.');
  }
  if (data?.app !== 'DearDay' || data.format !== 1 || !data.tables) throw new Error('That is not a DearDay backup file.');
  for (const [id, f] of Object.entries(data.files ?? {})) {
    if (await db().blobs.get(id)) continue;
    const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
    await db().blobs.put({ id, blob: new Blob([bytes], { type: f.type }) });
  }
  let added = 0;
  let kept = 0;
  for (const t of SYNC_TABLES) {
    const rows = data.tables[t];
    if (!Array.isArray(rows)) continue;
    for (const r of rows as Base[]) {
      if (typeof r?.id !== 'string' || typeof r.updatedAt !== 'string') continue;
      // These two belong to the person, so they take the id of whoever is signed in now.
      const id = t === 'settings' || t === 'profiles' ? userId() : r.id;
      const here = (await db().table(t).get(id)) as Base | undefined;
      if (here && !here.deletedAt && here.updatedAt >= r.updatedAt) { kept++; continue; }
      const again = t === 'media' || t === 'customStickers' ? { uploaded: false } : t === 'profiles' ? { avatarUploaded: false } : {};
      await save(t as SyncTable, { ...r, ...again, id, deletedAt: null, version: here?.version ?? 0 } as never);
      added++;
    }
  }
  return { added, kept };
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/**
 * Every written page as plain text that any phone or computer can open, grouped by diary, oldest first.
 * It is for reading and keeping; importing needs the full backup file.
 */
export function diaryAsText(books: Book[], entries: Entry[], owner: string) {
  const pages = entries.filter((e) => !e.deletedAt && !e.isDraft).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const groups = [...books.filter((b) => !b.deletedAt).sort((a, b) => a.order - b.order).map((b) => ({ name: b.name, list: pages.filter((e) => e.bookId === b.id) })),
    { name: 'Loose pages', list: pages.filter((e) => !books.some((b) => b.id === e.bookId && !b.deletedAt)) }].filter((g) => g.list.length);
  const out = [`DearDay diary of ${owner}`, `${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`, ''];
  for (const g of groups) {
    out.push('', `# ${g.name}`, '');
    for (const e of g.list) {
      out.push(`## ${fmtLong(e.date)}${e.title ? ` · ${e.title}` : ''}`);
      const about = [e.mood && `Mood: ${moodName(e.mood)}`, e.tags.length && `Tags: ${e.tags.map((t) => `#${t}`).join(' ')}`, e.isFavorite && 'Favourite'].filter(Boolean).join(' · ');
      if (about) out.push(about);
      out.push('', e.text.trim(), '');
    }
  }
  return new Blob([out.join('\n').replace(/\n{3,}/g, '\n\n') + '\n'], { type: 'text/plain;charset=utf-8' });
}
