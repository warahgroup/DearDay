import { ArrowLeft, ArrowUp, FolderPlus, ImagePlus, ListChecks, MoreHorizontal, Pencil, Plus, Search, Send, Star, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router';
import { confirm, toast, toastError } from '@/app/ui';
import { Button, ColorPicker, cx, Empty, Field, IconButton, Input, Menu, MenuItem, Select, Sheet, Skeletons, TagInput } from '@/components/ui';
import { SWATCHES } from '@/db/defaults';
import { useAll, useMediaFor } from '@/db/hooks';
import { create, newId, patch, remove, restore } from '@/db/repo';
import type { Folder, Note } from '@/db/types';
import { PhotoGrid } from '@/features/diary/Attachments';
import { art } from '@/lib/artwork';
import { localDateOf, relativeDay } from '@/lib/dates';
import { ACCEPT_IMAGES, addFiles } from '@/lib/media';
import { Convert } from './Convert';

export function Notebook() {
  const notes = useAll('notes');
  const folders = useAll('folders') ?? [];
  const [params, setParams] = useSearchParams();
  const openId = params.get('note');
  const [place, setPlace] = useState('all');
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [folder, setFolder] = useState<Folder | 'new' | null>(null);
  const tags = useMemo(() => [...new Set((notes ?? []).flatMap((n) => n.tags))].sort(), [notes]);
  const open = (id: string | null) => setParams(id ? { note: id } : {}, { replace: !!openId });
  const shown = (notes ?? [])
    .filter((n) => (place === 'all' ? true : place === 'fav' ? n.isFavorite : n.folderId === place) && (!tag || n.tags.includes(tag)))
    .filter((n) => !q || `${n.title} ${n.body} ${n.tags.join(' ')} ${n.checklist.map((c) => c.text).join(' ')}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const note = notes?.find((n) => n.id === openId);
  const add = async () => {
    const n = await create('notes', { folderId: folders.some((f) => f.id === place) ? place : null, title: '', body: '', tags: tag ? [tag] : [], checklist: [], isFavorite: place === 'fav', color: null });
    open(n.id);
  };
  const dropFolder = async (f: Folder) => {
    const inside = (notes ?? []).filter((n) => n.folderId === f.id);
    if (!(await confirm({ title: `Delete the folder “${f.name}”?`, body: inside.length ? 'The notes inside are kept and move to All notes.' : undefined, confirm: 'Delete folder', danger: true }))) return;
    for (const n of inside) await patch('notes', n.id, { folderId: null });
    await remove('folders', f.id);
    setPlace('all');
  };
  const current = folders.find((f) => f.id === place);
  return (
    <>
      <header className={cx('mb-5 flex flex-wrap items-center justify-between gap-3', note && 'max-xl:hidden')}>
        <div className="flex items-center gap-2">
          <Link to="/create" className="icon-btn -ml-2" aria-label="Back to Create"><ArrowLeft size={20} /></Link>
          <h1 className="text-[2.35rem] text-primary-ink md:text-[3.1rem]">Notebook</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="line" onClick={() => setFolder('new')}><FolderPlus size={18} />Folder</Button>
          <Button onClick={() => void add()}><Plus size={18} />New note</Button>
        </div>
      </header>
      <div className={cx('grid gap-6', note && 'xl:grid-cols-[minmax(0,320px)_minmax(0,1fr)]')}>
        <div className={cx(note && 'max-xl:hidden')}>
          <label className="relative mb-3 block">
            <Search size={17} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
            <Input aria-label="Search notes" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" />
          </label>
          <div role="group" aria-label="Folders" className="mb-2 flex flex-wrap gap-1.5">
            <button type="button" className="chip" aria-pressed={place === 'all'} onClick={() => setPlace('all')}>All notes</button>
            <button type="button" className="chip" aria-pressed={place === 'fav'} onClick={() => setPlace('fav')}><Star size={14} />Favourites</button>
            {folders.map((f) => <button key={f.id} type="button" className="chip" aria-pressed={place === f.id} onClick={() => setPlace(f.id)}><span className="size-2.5 rounded-full" style={{ background: f.color }} />{f.name}</button>)}
          </div>
          {tags.length > 0 && (
            <Select aria-label="Filter by tag" className="mb-2 !w-auto text-sm" value={tag} onChange={(e) => setTag(e.target.value)}>
              <option value="">Any tag</option>
              {tags.map((t) => <option key={t} value={t}>#{t}</option>)}
            </Select>
          )}
          {current && (
            <div className="mb-3 flex items-center gap-1">
              <Button small variant="ghost" onClick={() => setFolder(current)}><Pencil size={15} />Edit folder</Button>
              <Button small variant="ghost" onClick={() => void dropFolder(current)}><Trash2 size={15} />Delete folder</Button>
            </div>
          )}
          {!notes ? <Skeletons /> : shown.length === 0 ? (
            <Empty picture={art(`stems/${q || tag ? 'fern' : 'cosmos'}`)} title={q || tag ? 'No notes match' : 'Nothing here yet'} action={!q && !tag && <Button onClick={() => void add()}>Write a note</Button>}>
              {q || tag ? 'Try another word or tag.' : 'Jot down a half-formed idea. You can tidy it later.'}
            </Empty>
          ) : (
            <div className={cx('mt-4 grid gap-3', !note && 'sm:grid-cols-2 xl:grid-cols-3')}>
              {shown.map((n) => <NoteCard key={n.id} note={n} color={n.color ?? folders.find((f) => f.id === n.folderId)?.color} open={n.id === openId} onOpen={() => open(n.id)} />)}
            </div>
          )}
        </div>
        {note && <NotePage key={note.id} note={note} folders={folders} tags={tags} onClose={() => open(null)} />}
      </div>
      {folder && <FolderSheet folder={folder === 'new' ? null : folder} onClose={() => setFolder(null)} onMade={setPlace} />}
    </>
  );
}

function NoteCard({ note: n, color, open, onOpen }: { note: Note; color?: string; open: boolean; onOpen: () => void }) {
  const left = n.checklist.filter((c) => !c.done).length;
  return (
    <button type="button" onClick={onOpen} aria-current={open || undefined} className="index-card" style={color ? ({ '--ink': color } as CSSProperties) : undefined}>
      <span className="flex h-7 items-center gap-2 pr-8">
        <span className="min-w-0 flex-1 truncate font-heading text-[1.3rem] text-primary-ink">{n.title || n.body.split('\n')[0] || 'Untitled note'}</span>
        {n.isFavorite && <Star size={15} className="fill-accent text-accent" aria-label="Favourite" />}
      </span>
      <span className="clamp-2 mt-3.5 min-h-[2.6em] leading-[1.3]">{(n.title && n.body) || n.checklist.map((c) => c.text).join(', ')}</span>
      <span className="aside mt-2 flex flex-wrap items-center gap-x-3">
        <span>{relativeDay(localDateOf(n.updatedAt))}</span>
        {n.checklist.length > 0 && <span>{left ? `${left} left to do` : 'All done'}</span>}
        {n.tags.slice(0, 2).map((t) => <span key={t}>#{t}</span>)}
      </span>
    </button>
  );
}

function NotePage({ note, folders, tags, onClose }: { note: Note; folders: Folder[]; tags: string[]; onClose: () => void }) {
  const [v, setV] = useState(note);
  const live = useRef(v);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [saved, setSaved] = useState(true);
  const [converting, setConverting] = useState(false);
  const [item, setItem] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const media = useMediaFor(note.id) ?? [];

  const flush = async () => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    const { title, body, tags: t, checklist, color, folderId, isFavorite } = live.current;
    try {
      await patch('notes', note.id, { title, body, tags: t, checklist, color, folderId, isFavorite });
      if (!dirty.current) setSaved(true);
    } catch (e) {
      dirty.current = true;
      toastError(e);
    }
  };
  const set = (c: Partial<Note>) => {
    live.current = { ...live.current, ...c };
    setV(live.current);
    dirty.current = true;
    setSaved(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 450);
  };
  const latest = useRef(flush);
  latest.current = flush;
  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && void latest.current();
    document.addEventListener('visibilitychange', hide);
    return () => { document.removeEventListener('visibilitychange', hide); void latest.current(); };
  }, []);
  useEffect(() => { if (!dirty.current) { live.current = note; setV(note); } }, [note]);

  const drop = async () => {
    if (!(await confirm({ title: 'Delete this note?', confirm: 'Delete', danger: true }))) return;
    dirty.current = false;
    clearTimeout(timer.current);
    await remove('notes', note.id);
    onClose();
    toast('Note deleted.', { action: { label: 'Undo', run: () => void restore('notes', note.id) } });
  };
  const list = v.checklist;
  const setList = (checklist: Note['checklist']) => set({ checklist });
  const addItem = () => { if (item.trim()) setList([...list, { id: newId(), text: item.trim(), done: false }]); setItem(''); };
  const up = (i: number) => { const l = [...list]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; setList(l); };
  const asText = list.map((c) => `${c.done ? '✓' : '•'} ${c.text}`).join('\n');
  const [firstLine, ...otherLines] = v.body.split('\n');
  return (
    <article className="note-page" style={{ '--ink': v.color ?? folders.find((x) => x.id === v.folderId)?.color } as CSSProperties} aria-label="Note">
      <div className="p-4 sm:p-6">
        <div className="mb-3 flex items-center gap-0.5">
          <IconButton label="Close note" onClick={onClose}><ArrowLeft size={20} className="xl:hidden" /><X size={20} className="max-xl:hidden" /></IconButton>
          <p role="status" className="flex-1 px-1 text-sm text-muted">{saved ? 'Saved on this device' : 'Saving…'}</p>
          <IconButton label={v.isFavorite ? 'Remove from favourites' : 'Add to favourites'} aria-pressed={v.isFavorite} onClick={() => set({ isFavorite: !v.isFavorite })}><Star size={20} className={cx(v.isFavorite && 'fill-accent text-accent')} /></IconButton>
          <IconButton label="Add pictures" onClick={() => file.current?.click()}><ImagePlus size={20} /></IconButton>
          <IconButton label="Copy to diary, calendar or tasks" disabled={!v.title.trim() && !v.body.trim() && !list.length} onClick={() => setConverting(true)}><Send size={19} /></IconButton>
          <Menu trigger={(p) => <IconButton label="Note options" {...p}><MoreHorizontal size={20} /></IconButton>}>
            {(close) => (
              <>
                <div className="w-60 p-2"><ColorPicker allowNone value={v.color} onChange={(color) => set({ color })} /></div>
                <MenuItem danger icon={<Trash2 size={17} />} onClick={() => { close(); void drop(); }}>Delete note</MenuItem>
              </>
            )}
          </Menu>
        </div>
        <input aria-label="Note title" placeholder="Title" autoFocus={!note.title && !note.body} maxLength={160} value={v.title} onChange={(e) => set({ title: e.target.value })} className="w-full bg-transparent font-heading text-[2.2rem] text-primary-ink outline-none placeholder:text-muted" />
        <textarea aria-label="Note text" placeholder="What are you thinking about?" value={v.body} onChange={(e) => set({ body: e.target.value })} className="field-sizing-content mt-3 min-h-36 w-full resize-none bg-transparent text-[1.08rem] leading-relaxed outline-none placeholder:text-muted" />
        <section className="mt-4" aria-label="Checklist">
          <h3 className="mb-1 flex items-center gap-2 text-xl text-primary-ink"><ListChecks size={18} />Checklist</h3>
          <ul>
            {list.map((c, i) => (
              <li key={c.id} className="flex items-center gap-3 border-b border-line">
                <input type="checkbox" aria-label={c.text} checked={c.done} className="size-5" onChange={() => setList(list.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)))} />
                <input aria-label={`Item ${i + 1}`} value={c.text} className={cx('min-h-11 min-w-0 flex-1 bg-transparent outline-none', c.done && 'text-muted line-through')} onChange={(e) => setList(list.map((x) => (x.id === c.id ? { ...x, text: e.target.value } : x)))} />
                {i > 0 && <IconButton small label={`Move ${c.text} up`} onClick={() => up(i)}><ArrowUp size={15} /></IconButton>}
                <IconButton small label={`Remove ${c.text}`} onClick={() => setList(list.filter((x) => x.id !== c.id))}><X size={16} /></IconButton>
              </li>
            ))}
          </ul>
          <form className="flex items-center gap-3" onSubmit={(e) => { e.preventDefault(); addItem(); }}>
            <Plus size={20} className="text-muted" />
            <input aria-label="New checklist item" placeholder="Add an item" value={item} onChange={(e) => setItem(e.target.value)} onBlur={addItem} className="min-h-11 flex-1 bg-transparent outline-none placeholder:text-muted" />
          </form>
        </section>
        {media.length > 0 && <div className="mt-6"><PhotoGrid media={media} edit /></div>}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-2">
          <Field label="Folder">
            {(id) => <Select id={id} value={v.folderId ?? ''} onChange={(e) => set({ folderId: e.target.value || null })}><option value="">No folder</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select>}
          </Field>
          <div className="grid content-start gap-1.5"><p className="text-sm font-semibold">Tags</p><TagInput tags={v.tags} suggestions={tags} onChange={(t) => set({ tags: t })} /></div>
        </div>
      </div>
      <input
        ref={file} type="file" hidden multiple accept={ACCEPT_IMAGES}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          void addFiles(files, { type: 'note', id: note.id }, ['image']).then(({ problems }) => problems.length && toast(problems.join(' '), { tone: 'error' }));
        }}
      />
      {converting && <Convert idea={{ title: v.title || firstLine.slice(0, 120), text: [v.title ? v.body : otherLines.join('\n'), asText].filter((x) => x.trim()).join('\n\n') }} onClose={() => setConverting(false)} />}
    </article>
  );
}

function FolderSheet({ folder, onClose, onMade }: { folder: Folder | null; onClose: () => void; onMade: (id: string) => void }) {
  const [name, setName] = useState(folder?.name ?? '');
  const [color, setColor] = useState(folder?.color ?? SWATCHES[3]);
  const submit = async () => {
    if (folder) await patch('folders', folder.id, { name: name.trim(), color });
    else onMade((await create('folders', { name: name.trim(), color })).id);
    onClose();
  };
  return (
    <Sheet title={folder ? 'Edit folder' : 'New folder'} onClose={onClose} width={420}>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label="Name">{(id) => <Input id={id} autoFocus required maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <ColorPicker value={color} onChange={(c) => c && setColor(c)} />
        <Button type="submit" disabled={!name.trim()} className="justify-self-end">{folder ? 'Save' : 'Create folder'}</Button>
      </form>
    </Sheet>
  );
}
