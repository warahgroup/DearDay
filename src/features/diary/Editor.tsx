import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { Placeholder } from '@tiptap/extensions';
import { EditorContent, useEditor, useEditorState, type Editor as Tiptap } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlignCenter, AlignLeft, Bold, CalendarHeart, Check, ChevronLeft, Highlighter, ImagePlus, Italic, List, ListOrdered, Lightbulb, Maximize2, Mic, Minimize2, Music, Palette, Quote, Redo2, Star, Sticker as StickerIcon, StickyNote, Underline, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useMotif } from '@/app/ThemeRoot';
import { toast, toastError } from '@/app/ui';
import { Button, cx, Field, IconButton, Input, Menu, Select, Sheet, Skeletons, TagInput } from '@/components/ui';
import { db } from '@/db/db';
import { SWATCHES } from '@/db/defaults';
import { useAll, useMediaFor, useSettings } from '@/db/hooks';
import { alive, newId, one, patch, remove } from '@/db/repo';
import type { Entry } from '@/db/types';
import { StickerDock } from '@/features/stickers/StickerPicker';
import { BorderChoice, PaperChoice } from '@/features/space/LookControls';
import { addDays, daysBetween, fmtDay, fmtTime } from '@/lib/dates';
import { expandEvents } from '@/lib/recurrence';
import { ACCEPT, addFiles } from '@/lib/media';
import { askToKeep } from '@/lib/keep';
import { promptFor } from '@/lib/prompts';
import { PAGE_TEMPLATES, type PageTemplate } from '@/lib/pageTemplates';
import { wordCount } from '@/lib/streak';
import { ALL_WRITING_FONTS } from '@/lib/theme';
import { MusicCard, MusicSheet, PhotoGrid, VoiceCard } from './Attachments';
import { LOOSE } from './book/covers';
import { EntryDate, PAD, RULE, settle, writingStyle } from './book/flow';
import { measure } from './book/OpenBook';
import { discardIfBlank, forget, keepForLater } from './drafts';
import { linkEntry } from './linkEntry';
import { MoodPicker } from './Mood';
import { StickerLayer, stickerDepth } from './StickerLayer';
import { VoiceRecorder } from './VoiceRecorder';

type Content = Pick<Entry, 'title' | 'html' | 'text' | 'date' | 'mood' | 'tags' | 'bookId' | 'isFavorite' | 'isDraft' | 'font' | 'paper' | 'border' | 'stickers' | 'music'>;
const content = (e: Entry): Content => ({ title: e.title, html: e.html, text: e.text, date: e.date, mood: e.mood, tags: e.tags, bookId: e.bookId, isFavorite: e.isFavorite, isDraft: e.isDraft, font: e.font, paper: e.paper, border: e.border, stickers: e.stickers, music: e.music });

export function Editor() {
  const { id } = useParams();
  const entry = useLiveQuery(() => one('entries', id), [id]);
  if (entry === undefined) return <Skeletons n={2} h={220} />;
  if (entry === null) return <Navigate to="/diary" replace />;
  return <EditorInner key={entry.id} entry={entry} />;
}

function EditorInner({ entry }: { entry: Entry }) {
  const go = useNavigate();
  const settings = useSettings();
  const [draft, setDraft] = useState<Content>(() => content(entry));
  const [status, setStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [sheet, setSheet] = useState<'sticker' | 'voice' | 'music' | 'paper' | null>(null);
  // Focus mode keeps only the page. It is remembered for this visit, so the next page opens the same way.
  const [focus, setFocusState] = useState(() => sessionStorage.getItem('dearday.focus') === '1');
  const setFocus = (on: boolean) => { setFocusState(on); if (on) sessionStorage.setItem('dearday.focus', '1'); else sessionStorage.removeItem('dearday.focus'); };
  const latest = useRef(draft);
  const dirty = useRef(false);
  const seen = useRef(entry.updatedAt);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const leaving = useRef(false);
  const saving = useRef(false);
  const page = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [width, setWidth] = useState(window.innerWidth);
  useEffect(() => {
    const read = () => setWidth(document.documentElement.clientWidth);
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (!dirty.current || leaving.current) return;
    dirty.current = false;
    saving.current = true;
    const sent = latest.current;
    try {
      const now = await db().entries.get(entry.id);
      if (now && now.updatedAt !== seen.current && JSON.stringify(content(now)) !== JSON.stringify(sent)) {
        // Another device's edit arrived while typing. Keep both and let the person choose.
        await db().conflicts.put({ key: `entries/${entry.id}`, table: 'entries', recordId: entry.id, remote: now as unknown as Record<string, unknown>, remoteVersion: now.version, detectedAt: new Date().toISOString() });
      }
      await patch('entries', entry.id, sent);
      const saved = await db().entries.get(entry.id);
      if (saved) seen.current = saved.updatedAt;
      if (await db().conflicts.get(`entries/${entry.id}`)) await db().outbox.update(`entries/${entry.id}`, { blocked: true });
      if (!dirty.current) forget(entry.id);
      setStatus(dirty.current ? 'saving' : 'saved');
    } catch (e) {
      dirty.current = true;
      setStatus('error');
      toastError(e);
    }
    saving.current = false;
  }, [entry.id]);

  const change = useCallback((c: Partial<Content>) => {
    latest.current = { ...latest.current, ...c };
    setDraft(latest.current);
    dirty.current = true;
    setStatus('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 450);
  }, [flush]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, code: false, codeBlock: false, link: { openOnClick: false, protocols: ['https', 'http', 'mailto'] } }),
      TextStyleKit, Highlight, TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Placeholder.configure({ placeholder: 'Dear day,' }),
    ],
    content: draft.html,
    editorProps: { attributes: { 'aria-label': 'Diary page', role: 'textbox', 'aria-multiline': 'true', spellcheck: 'true' } },
    onUpdate: ({ editor: ed }) => change({ html: ed.getHTML(), text: ed.getText({ blockSeparator: '\n' }) }),
  });

  // A newer copy can arrive from another device while this page is open.
  useEffect(() => {
    if (entry.updatedAt === seen.current || dirty.current) return;
    seen.current = entry.updatedAt;
    const next = content(entry);
    if (JSON.stringify(next) === JSON.stringify(latest.current)) return;
    latest.current = next;
    setDraft(next);
    if (editor && next.html !== editor.getHTML()) editor.commands.setContent(next.html, { emitUpdate: false });
  }, [entry, editor]);

  useEffect(() => {
    const rescue = () => {
      // A save already on its way can still be cut off, so it counts as unsaved too.
      if (!dirty.current && !saving.current) return;
      keepForLater(entry.id, latest.current);
      void flush();
    };
    const hidden = () => document.visibilityState === 'hidden' && rescue();
    window.addEventListener('pagehide', rescue);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pagehide', rescue);
      document.removeEventListener('visibilitychange', hidden);
      void flush().then(() => discardIfBlank(entry.id));
    };
  }, [entry.id, flush]);

  const media = useMediaFor(entry.id) ?? [];
  const pictures = media.filter((m) => m.kind !== 'audio');
  const voices = media.filter((m) => m.kind === 'audio');

  const attach = async (files: FileList | File[] | null) => {
    if (!files?.length) return;
    const { added, problems } = await addFiles(files, { type: 'entry', id: entry.id, date: draft.date });
    if (problems.length) toast(problems.join(' '), { tone: 'error' });
    else toast(added.length === 1 ? 'Added to the page.' : `${added.length} added to the page.`);
  };
  const stick = (stickerId: string) => {
    // Land where the person is looking, not at the top of a long page.
    const box = page.current!.getBoundingClientRect();
    const y = Math.max(20, window.innerHeight * 0.4 - box.top);
    const n = latest.current.stickers.length;
    change({ stickers: [...latest.current.stickers, { key: newId(), stickerId, x: 0.7 - (n % 4) * 0.06, y: y + (n % 3) * 22, size: 0.18, rotation: [-8, 6, -3, 10][n % 4] }] });
  };
  const doneRef = useRef<() => void>(() => {});
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doneRef.current(); }
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) setFocusState((on) => { if (on) sessionStorage.removeItem('dearday.focus'); return false; });
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, []);
  const done = async () => {
    void askToKeep();
    change({ isDraft: false });
    await flush();
    void go(`/diary/${entry.id}`, { replace: true });
  };

  doneRef.current = () => void done();
  const font = draft.font ?? settings.fonts.diary;
  const flow = useRef<HTMLDivElement>(null);
  const spread = width >= 1150 && !focus;
  const geo = useMemo(() => measure({ clientWidth: spread ? width : Math.min(width, 890), clientHeight: window.innerHeight - 114 }).geo, [width, spread]);
  const room = geo.lines * RULE;
  const [tall, setTall] = useState(room);
  // Photos and cards sit exactly where they will when the diary is read.
  useLayoutEffect(() => { settle(flow.current!, room); });
  useLayoutEffect(() => {
    const el = flow.current!;
    const read = () => setTall(Math.max(1, Math.ceil((el.offsetHeight - 6) / room)) * room);
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, [room]);
  const body = Math.max(tall, Math.ceil((stickerDepth(draft.stickers, geo.w) - PAD.top) / RULE) * RULE);
  const hasExtras = pictures.length > 0 || voices.length > 0 || draft.music.length > 0;
  const tray = sheet === 'sticker' && <StickerDock onClose={() => setSheet(null)} onPick={stick} />;
  const book = useAll('books')?.find((b) => b.id === draft.bookId);
  const words = wordCount(draft.text);
  const useTemplate = (t: PageTemplate) => {
    if (!editor) return;
    editor.chain().setContent(t.html, { emitUpdate: true }).focus('start').run();
    // Put the cursor on the first empty line under the first heading.
    const pos = editor.state.doc.firstChild ? editor.state.doc.firstChild.nodeSize + 1 : 1;
    editor.commands.setTextSelection(pos);
    if (t.title && !latest.current.title) change({ title: t.title });
  };
  const usePrompt = (q: string) => editor?.chain().focus('start').insertContentAt(0, `<blockquote><p>${q.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)}</p></blockquote><p></p>`).focus('end').run();

  return (
    <div className="writing" style={{ '--c': book?.color ?? LOOSE.color } as CSSProperties}>
      <h1 className="sr-only">{draft.title ? `Writing: ${draft.title}` : 'Writing a new page'}</h1>
      <div className="writing-top">
        <div className="reading-bar">
          <IconButton label="Back to diary" onClick={() => go('/diary')}><ChevronLeft size={22} /></IconButton>
          <p role="status" className="min-w-0 flex-1 truncate text-[0.97rem]">{status === 'saved' ? 'Saved on this device' : status === 'saving' ? 'Saving…' : 'Not saved. Keep this page open.'}</p>
          {words > 0 && <p className="shrink-0 text-[0.97rem] text-muted tabular-nums max-sm:hidden" data-testid="word-count">{words} {words === 1 ? 'word' : 'words'}</p>}
          <IconButton label={focus ? 'Leave focus mode (Esc)' : 'Focus mode'} aria-pressed={focus} onClick={() => setFocus(!focus)}>{focus ? <Minimize2 size={19} /> : <Maximize2 size={19} />}</IconButton>
          <IconButton label={draft.isFavorite ? 'Remove from favourites' : 'Add to favourites'} aria-pressed={draft.isFavorite} onClick={() => change({ isFavorite: !draft.isFavorite })}><Star size={20} className={draft.isFavorite ? 'fill-accent text-accent' : ''} /></IconButton>
          <Button className="btn-sm" title="Done (Ctrl+Enter)" onClick={() => void done()}><Check size={18} />Done</Button>
        </div>
        {!focus && <Toolbar
          editor={editor} font={font} onFont={(f) => change({ font: f })}
          tools={[
            { label: 'Stickers', icon: <StickerIcon size={18} />, run: () => setSheet(sheet === 'sticker' ? null : 'sticker'), on: sheet === 'sticker' },
            { label: 'Photos', icon: <ImagePlus size={18} />, run: () => fileInput.current?.click() },
            { label: 'Voice', icon: <Mic size={18} />, run: () => setSheet('voice') },
            { label: 'Music', icon: <Music size={18} />, run: () => setSheet('music') },
            { label: 'Paper', icon: <StickyNote size={18} />, run: () => setSheet('paper') },
          ]}
        />}
        <input ref={fileInput} type="file" multiple hidden accept={ACCEPT} onChange={(e) => { void attach(e.target.files).then(() => { e.target.value = ''; }); }} />
      </div>

      <div className={cx('writing-book', spread && 'two')} style={{ width: spread ? geo.w * 2 : geo.w }}>
        {spread && (
          <div className="pg left-leaf" data-side="left">
            <div className="sticky top-[126px]"><Details entryId={entry.id} draft={draft} change={change} onPrompt={usePrompt} onTemplate={useTemplate} tall={window.innerHeight - 190} /></div>
            {tray && <div className="dock-page">{tray}</div>}
          </div>
        )}
        <div
          ref={page} className="pg right-leaf" data-side="right" data-paper={draft.paper ?? settings.paper}
          style={{ ...writingStyle({ font }, settings.fonts), minHeight: PAD.top + body + PAD.bottom }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void attach(e.dataTransfer.files); } }}
          onPasteCapture={(e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); void attach(f); } }}
        >
          <div className="pg-frame" data-border={draft.border ?? settings.border} />
          <div className="pg-rules" style={{ height: body }} />
          <p className="pg-head">{book?.name ?? 'Loose pages'}</p>
          {Array.from({ length: Math.round(body / room) - 1 }, (_, i) => <span key={i} aria-hidden className="page-break" style={{ top: PAD.top + (i + 1) * room }}>next page</span>)}
          <div className="pg-window grow">
            <div ref={flow} className="flow-root">
              <EntryDate date={draft.date} mood={draft.mood} />
              <textarea
                aria-label="Title" placeholder="Title" value={draft.title} rows={1} maxLength={160} autoFocus={!draft.title}
                onChange={(e) => change({ title: e.target.value.replace(/\n/g, '') })}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); editor?.commands.focus('start'); } }}
                className="field-sizing-content mb-8 block w-full resize-none bg-transparent font-heading text-[1.95rem] leading-8 text-primary-ink outline-none placeholder:text-muted/70"
              />
              <EditorContent editor={editor} className="ink" />
              {hasExtras && (
                <>
                  {pictures.length > 0 && <div className="pt-8"><PhotoGrid media={pictures} edit /></div>}
                  {voices.map((m) => <div key={m.id} data-keep className="pt-4"><VoiceCard media={m} edit /></div>)}
                  {draft.music.map((l) => <div key={l.id} data-keep className="pt-4"><MusicCard link={l} onRemove={() => change({ music: draft.music.filter((x) => x.id !== l.id) })} /></div>)}
                </>
              )}
            </div>
          </div>
          <StickerLayer stickers={draft.stickers} onChange={(stickers) => change({ stickers })} />
        </div>
      </div>
      {!spread && !focus && <div className="writing-book" style={{ width: geo.w }}><div className="pg right-leaf" data-side="right"><Details entryId={entry.id} draft={draft} change={change} onPrompt={usePrompt} onTemplate={useTemplate} /></div></div>}
      {!spread && tray && <div className="dock-sheet">{tray}</div>}

      {sheet === 'voice' && <VoiceRecorder owner={{ type: 'entry', id: entry.id, date: draft.date }} onClose={() => setSheet(null)} />}
      {sheet === 'music' && <MusicSheet onClose={() => setSheet(null)} onAdd={(l) => change({ music: [...latest.current.music, l] })} />}
      {sheet === 'paper' && (
        <Sheet title="Paper and border" onClose={() => setSheet(null)} width={560}>
          <div className="grid gap-6">
            <PaperChoice value={draft.paper ?? settings.paper} onChange={(paper) => change({ paper })} />
            <BorderChoice value={draft.border ?? settings.border} onChange={(border) => change({ border })} />
          </div>
        </Sheet>
      )}
    </div>
  );
}

function Details({ entryId, draft, change, onPrompt, onTemplate, tall }: { entryId: string; draft: Content; change: (c: Partial<Content>) => void; onPrompt: (q: string) => void; onTemplate: (t: PageTemplate) => void; tall?: number }) {
  const [skip, setSkip] = useState(0);
  const question = promptFor(draft.date, skip);
  const books = useAll('books') ?? [];
  const entries = useAll('entries') ?? [];
  const motif = useMotif();
  const tags = [...new Set(entries.flatMap((e) => e.tags))].sort();
  const [link, setLink] = useState(false);
  const events = useAll('events') ?? [];
  const links = useLiveQuery(async () => alive(await db().links.where('entryId').equals(entryId).toArray()), [entryId]) ?? [];
  const head = 'mb-2 font-heading text-[1.2rem] text-primary-ink';
  return (
    <aside className="relative px-7 py-7 sm:px-11" aria-label="About this page" style={{ minHeight: tall }}>
      <h2 className="rubric mb-5">About this page</h2>
      <div className="grid content-start gap-6">
        {!draft.text.trim() && (
          <div className="slip !py-4" data-testid="prompt-card">
            <p className="flex items-center gap-2 font-heading text-[1.1rem] text-primary-ink"><Lightbulb size={18} />Need a place to start?</p>
            <p className="mt-1 font-diary text-[1.2rem] leading-snug">{question}</p>
            <div className="mt-2 -ml-3 flex flex-wrap gap-1">
              <Button small variant="ghost" onClick={() => onPrompt(question)}>Write about this</Button>
              <Button small variant="ghost" className="text-muted" onClick={() => setSkip(skip + 1)}>Another question</Button>
            </div>
            <p className="mt-3 border-t border-line pt-3 font-heading text-[1.05rem] text-primary-ink">Or start from a template</p>
            <div className="mt-2 flex flex-wrap gap-1.5" data-testid="templates">
              {PAGE_TEMPLATES.map((t) => <button key={t.id} type="button" className="chip" onClick={() => onTemplate(t)}>{t.name}</button>)}
            </div>
          </div>
        )}
        <div>
          <p className={head}>How was it?</p>
          <MoodPicker value={draft.mood} onChange={(mood) => change({ mood })} size={42} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Date">{(id) => <Input id={id} type="date" required value={draft.date} onChange={(e) => e.target.value && change({ date: e.target.value })} />}</Field>
          <Field label="Diary">
            {(id) => (
              <Select id={id} value={draft.bookId ?? ''} onChange={(e) => change({ bookId: e.target.value || null })}>
                <option value="">Loose pages</option>
                {books.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            )}
          </Field>
        </div>
        <div>
          <p className={head}>Tags</p>
          <TagInput tags={draft.tags} suggestions={tags} onChange={(t) => change({ tags: t })} />
        </div>
        <div>
          <p className={head}>From the calendar</p>
          <div className="grid justify-items-start gap-2">
            {links.map((l) => {
              const ev = events.find((e) => e.id === l.eventId);
              return ev && (
                <div key={l.id} className="card flex w-full items-center gap-2 py-1 pr-1.5 pl-3">
                  <CalendarHeart size={17} className="shrink-0 text-primary-ink" />
                  <span className="min-w-0 flex-1 truncate font-medium">{ev.title}</span>
                  <Button small variant="ghost" onClick={() => void remove('links', l.id)}>Unlink</Button>
                </div>
              );
            })}
            <Button variant="line" small onClick={() => setLink(true)}><CalendarHeart size={17} />Link an event</Button>
          </div>
        </div>
      </div>
      {tall && tall > 660 && <img src={motif.corner} alt="" className="pointer-events-none absolute right-5 bottom-0 w-44" style={{ rotate: '180deg' }} />}
      {link && <LinkEventSheet date={draft.date} linked={links.map((l) => l.eventId)} onClose={() => setLink(false)} onPick={(eventId, on) => linkEntry(entryId, eventId, on)} />}
    </aside>
  );
}

function LinkEventSheet({ date, linked, onPick, onClose }: { date: string; linked: string[]; onPick: (eventId: string, on: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const events = useAll('events');
  const found = useMemo(() => {
    const list = expandEvents(events ?? [], addDays(date, -120), addDays(date, 60))
      .filter((o) => !linked.includes(o.event.id) && o.event.title.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => Math.abs(daysBetween(date, a.date)) - Math.abs(daysBetween(date, b.date)));
    // The closest time a repeating event happened stands for the whole series.
    const once = new Map(list.reverse().map((o) => [o.event.id, { id: o.event.id, title: o.event.title, on: o.date, startAt: o.startAt }]));
    return [...once.values()].reverse().slice(0, 30);
  }, [events, q, date, linked]);
  return (
    <Sheet title="Link an event" onClose={onClose} width={460}>
      <Input aria-label="Search events" placeholder="Search events" value={q} onChange={(e) => setQ(e.target.value)} className="mb-3" />
      {found.length === 0 ? <p className="py-6 text-center text-muted">No events near this date. Add one in Calendar first.</p> : (
        <ul className="grid gap-1">
          {found.map((f) => (
            <li key={f.id}>
              <button type="button" className="menu-item justify-between" onClick={() => { onPick(f.id, f.on); onClose(); }}>
                <span className="truncate font-semibold">{f.title}</span>
                <span className="shrink-0 text-sm text-muted">{fmtDay(f.on)}{f.startAt && `, ${fmtTime(f.startAt)}`}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

const SIZES = [{ id: '', label: 'Normal' }, { id: '0.85em', label: 'Small' }, { id: '1.25em', label: 'Large' }, { id: '1.6em', label: 'Huge' }];

function Toolbar({ editor, font, onFont, tools }: { editor: Tiptap | null; font: string; onFont: (id: string) => void; tools: { label: string; icon: React.ReactNode; run: () => void; on?: boolean }[] }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => e && {
      bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), mark: e.isActive('highlight'),
      bullet: e.isActive('bulletList'), ordered: e.isActive('orderedList'), quote: e.isActive('blockquote'), centre: e.isActive({ textAlign: 'center' }),
      block: e.isActive('heading', { level: 2 }) ? 'h2' : e.isActive('heading', { level: 3 }) ? 'h3' : 'p',
      size: (e.getAttributes('textStyle').fontSize as string) ?? '', color: (e.getAttributes('textStyle').color as string) ?? '',
      undo: e.can().undo(), redo: e.can().redo(),
    },
  });
  if (!editor || !s) return <div className="h-12" />;
  const c = () => editor.chain().focus();
  const B = ({ label, on, run, off, children }: { label: string; on?: boolean; run: () => void; off?: boolean; children: React.ReactNode }) => (
    <IconButton small label={label} aria-pressed={on} disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={run}>{children}</IconButton>
  );
  const pick = 'h-9 shrink-0 rounded-[3px] bg-transparent px-1 text-[0.94rem] font-medium hover:bg-wash';
  return (
    <div className="writing-tools">
      <div className="flex flex-none gap-0.5 max-sm:grid max-sm:w-full max-sm:grid-cols-5" role="toolbar" aria-label="Add to the page">
        {tools.map((t) => <button key={t.label} type="button" className="add-tool" aria-pressed={t.on} onClick={t.run}>{t.icon}{t.label}</button>)}
      </div>
      <span className="h-6 border-l border-border max-sm:hidden" />
      <div className="no-bar flex min-w-0 items-center gap-0.5 max-[1150px]:overflow-x-auto max-[1150px]:overflow-y-hidden" role="toolbar" aria-label="Text style">
        <select aria-label="Text type" className={cx(pick, 'w-18')} value={s.block} onChange={(e) => (e.target.value === 'p' ? c().setParagraph().run() : c().toggleHeading({ level: e.target.value === 'h2' ? 2 : 3 }).run())}>
          <option value="p">Text</option><option value="h2">Heading</option><option value="h3">Small heading</option>
        </select>
        <select aria-label="Page font" className={cx(pick, 'w-24')} value={font} onChange={(e) => onFont(e.target.value)}>
          {ALL_WRITING_FONTS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <select aria-label="Text size" className={cx(pick, 'w-21')} value={s.size} onChange={(e) => (e.target.value ? c().setFontSize(e.target.value).run() : c().unsetFontSize().run())}>
          {SIZES.map((z) => <option key={z.id} value={z.id}>{z.label}</option>)}
        </select>
        <B label="Bold" on={s.bold} run={() => c().toggleBold().run()}><Bold size={17} /></B>
        <B label="Italic" on={s.italic} run={() => c().toggleItalic().run()}><Italic size={17} /></B>
        <B label="Underline" on={s.underline} run={() => c().toggleUnderline().run()}><Underline size={17} /></B>
        <B label="Highlight" on={s.mark} run={() => c().toggleHighlight().run()}><Highlighter size={17} /></B>
        <Menu align="left" trigger={(p) => <IconButton small label="Text colour" {...p}><Palette size={17} style={{ color: s.color || undefined }} /></IconButton>}>
          {(close) => (
            <div className="grid grid-cols-6 gap-2 p-2">
              {SWATCHES.map((w) => <button key={w} type="button" aria-label={`Colour ${w}`} className="size-8 rounded-full" style={{ background: w }} onClick={() => { c().setColor(w).run(); close(); }} />)}
              <button type="button" className="col-span-6 rounded-[3px] py-1.5 text-sm font-semibold hover:bg-wash" onClick={() => { c().unsetColor().run(); close(); }}>Back to normal</button>
            </div>
          )}
        </Menu>
        <B label="Bulleted list" on={s.bullet} run={() => c().toggleBulletList().run()}><List size={17} /></B>
        <B label="Numbered list" on={s.ordered} run={() => c().toggleOrderedList().run()}><ListOrdered size={17} /></B>
        <B label="Quote" on={s.quote} run={() => c().toggleBlockquote().run()}><Quote size={17} /></B>
        <B label={s.centre ? 'Align left' : 'Centre'} on={s.centre} run={() => c().setTextAlign(s.centre ? 'left' : 'center').run()}>{s.centre ? <AlignLeft size={17} /> : <AlignCenter size={17} />}</B>
        <B label="Undo" off={!s.undo} run={() => c().undo().run()}><Undo2 size={17} /></B>
        <B label="Redo" off={!s.redo} run={() => c().redo().run()}><Redo2 size={17} /></B>
      </div>
    </div>
  );
}
