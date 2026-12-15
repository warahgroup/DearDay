import { useLiveQuery } from 'dexie-react-hooks';
import { Bookmark, ChevronLeft, ChevronRight, ListTree, PenLine, Volume2, VolumeX } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { toast } from '@/app/ui';
import { cx, IconButton } from '@/components/ui';
import { db } from '@/db/db';
import { setSettings, useAll, useSettings } from '@/db/hooks';
import type { Book, Entry } from '@/db/types';
import { fmtDayMonth, fmtMonth } from '@/lib/dates';
import { CoverFace, LOOSE } from './covers';
import { mediaByOwner, PAD, RULE, useHeights, type Geo } from './flow';
import { Sheet, type P, type Row } from './pages';
import { easeOut, easeTurn, glide, makeLeaf, pageSound, type Leaf } from './turning';

/** Where the diary was standing when it was taken off the shelf. */
let takenFrom: DOMRect | null = null;
export const takeFromShelf = (r: DOMRect) => { takenFrom = r; };

const oldestFirst = (a: Entry, b: Entry) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);

/** How big a page may be here: two facing pages when there is room, one when there is not. */
export function measure(el: { clientWidth: number; clientHeight: number }): { single: boolean; geo: Geo; scale: number } {
  const w = el.clientWidth, h = el.clientHeight;
  if (w < 900 || w < h * 1.02) {
    const roomy = w > 640, scale = roomy ? Math.min(1.35, (w - 90) / 560) : 1, pw = roomy ? 560 : w - 14;
    const lines = Math.max(10, Math.floor((h / scale - 18 - PAD.top - PAD.bottom) / RULE));
    return { single: true, scale, geo: { w: pw, lines, h: PAD.top + PAD.bottom + lines * RULE } };
  }
  const geo = { w: 540, lines: 20, h: PAD.top + PAD.bottom + 20 * RULE };
  return { single: false, geo, scale: Math.min(1.2, (h - 40) / geo.h, (w - 170) / (geo.w * 2)) };
}

export function OpenBook() {
  const { bookId, id } = useParams();
  const entry = useLiveQuery(async () => (id ? ((await db().entries.get(id)) ?? null) : undefined), [id]);
  const books = useAll('books');
  const entries = useAll('entries');
  if (!books || !entries || (id && entry === undefined)) return <div className="reading" aria-busy="true" />;
  if (id && (!entry || entry.deletedAt)) return <Navigate to="/diary" replace />;
  const book = books.find((b) => b.id === (id ? entry!.bookId : bookId)) ?? null;
  if (!id && !book && bookId !== 'loose') return <Navigate to="/diary" replace />;
  const inside = entries.filter((e) => (book ? e.bookId === book.id : !e.bookId || !books.some((b) => b.id === e.bookId))).sort(oldestFirst);
  return <Reader key={`${book?.id ?? 'loose'}/${id ?? ''}`} book={book} entries={inside} start={id ?? null} />;
}

interface Turn { from: number; to: number; ms: number; drag?: boolean }
interface Motion { finish: () => void; cancel: () => void }

function Reader({ book, entries, start }: { book: Book | null; entries: Entry[]; start: string | null }) {
  const settings = useSettings();
  const go = useNavigate();
  const still = useReducedMotion();
  const look = book ?? LOOSE;
  const bookKey = book?.id ?? 'loose';
  const media = useLiveQuery(() => mediaByOwner(entries.map((e) => e.id)), [entries.map((e) => e.id).join()]);
  const stage = useRef<HTMLDivElement>(null);
  const bk = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  const slots = useRef(new Map<number, HTMLElement>());
  const [size, setSize] = useState<ReturnType<typeof measure> | null>(null);
  useLayoutEffect(() => {
    const read = () => setSize((old) => { const next = measure(stage.current!); return JSON.stringify(old) === JSON.stringify(next) ? old : next; });
    read();
    const o = new ResizeObserver(read);
    o.observe(stage.current!);
    return () => o.disconnect();
  }, []);
  const geo = size?.geo ?? null;
  const single = !!size?.single;
  const heights = useHeights(media ? entries : [], media ?? new Map(), media ? geo : null, settings.fonts);
  const ready = heights.ready && !!media;

  const { pages, firstOf } = useMemo(() => {
    const first = new Map<string, number>();
    if (!geo || !ready) return { pages: [{ k: 'end' }, { k: 'title' }] as P[], firstOf: first };
    const room = geo.lines * RULE, cap = geo.lines - 3;
    const counts = entries.map((e) => Math.max(1, Math.ceil((heights.height(e) - 6) / room), ...e.stickers.map((s) => Math.floor((s.y + (s.size * geo.w) / 2 - PAD.top) / room) + 1)));
    const months = [...new Set(entries.map((e) => e.date.slice(0, 7)))];
    const byMonth = entries.length > cap * 2;
    const contents = entries.length ? Math.ceil((byMonth ? months.length : entries.length) / cap) : 0;
    let n = 2 + contents;
    const list: P[] = [];
    entries.forEach((e, x) => { first.set(e.id, n); for (let i = 0; i < counts[x]; i++) list.push({ k: 'entry', e, i, n: counts[x] }); n += counts[x]; });
    const rows: Row[] = byMonth
      ? months.map((m) => ({ label: fmtMonth(`${m}-01`), to: first.get(entries.find((e) => e.date.startsWith(m))!.id)! }))
      : entries.map((e) => ({ label: e.title || 'Untitled page', sub: fmtDayMonth(e.date), to: first.get(e.id)! }));
    const all: P[] = [{ k: 'end' }, { k: 'title' }, ...Array.from({ length: contents }, (_, i): P => ({ k: 'contents', first: i === 0, rows: rows.slice(i * cap, (i + 1) * cap) })), ...list, { k: 'write' }];
    if (all.length % 2 === 0) all.push({ k: 'blank' });
    all.push({ k: 'end' });
    return { pages: all, firstOf: first };
    // Heights are ready exactly when every one is known, so `ready` stands for them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, geo, ready, media]);

  const [ribbonAt, setRibbon] = useState(() => localStorage.getItem(`dearday.ribbon.${bookKey}`));
  const last = single ? pages.findLastIndex((p) => p.k === 'write' || p.k === 'title') : pages.length - 1;
  const norm = useCallback((p: number) => (single ? Math.min(Math.max(p, 1), last) : Math.min(Math.max(p, 0), last) & ~1), [single, last]);

  const [closedStart] = useState(!start && !still);
  const [at, setAt] = useState(1);
  const [shut, setShut] = useState(closedStart);
  const [settled, setSettled] = useState(false);
  const here = norm(at);
  const [turn, setTurn] = useState<Turn | null>(null);
  const leaf = useRef<Leaf | null>(null);
  const move = useRef<Motion | null>(null);
  const progress = useRef(0);
  const queued = useRef<0 | 1 | -1>(0);
  const skip = useRef<(() => void) | null>(null);
  const skipped = useRef(false);

  const wanted = useMemo(() => {
    for (const id of [start, ribbonAt, entries.at(-1)?.id]) if (id && firstOf.has(id)) return firstOf.get(id)!;
    return pages.findIndex((p) => p.k === 'write');
  }, [start, firstOf, ribbonAt, entries, pages]);

  const sound = useCallback((ms: number) => { if (settings.pageSound) pageSound(ms); }, [settings.pageSound]);
  const turnTo = useCallback((target: number, ms = 820) => {
    const to = norm(target);
    if (to === here || turn) return;
    if (still) setAt(to); else setTurn({ from: here, to, ms });
  }, [norm, here, turn, still]);
  const step = useCallback((by: 1 | -1, ms?: number) => {
    if (turn) { queued.current = by; move.current?.finish(); } else turnTo(here + by * (single ? 1 : 2), ms);
  }, [turn, turnTo, here, single]);

  // Build the leaf from the pages that are already on screen, then let it fall.
  useLayoutEffect(() => {
    if (!turn || !geo) return;
    const lo = Math.min(turn.from, turn.to), hi = Math.max(turn.from, turn.to), forward = turn.to > turn.from;
    const front = slots.current.get(single ? lo : lo + 1) ?? null, back = single ? null : slots.current.get(hi) ?? null;
    const l = makeLeaf(host.current!, { front, back }, geo.w, geo.h, single ? 0 : geo.w);
    leaf.current = l;
    progress.current = forward ? 0 : 1;
    l.set(progress.current);
    if (!turn.drag) {
      sound(turn.ms);
      move.current = glide(turn.ms, (p) => l.set(forward ? easeTurn(p) : 1 - easeTurn(p)), () => { setAt(turn.to); setTurn(null); });
    }
    return () => { move.current?.cancel(); move.current = null; l.remove(); leaf.current = null; };
    // The leaf is made once for each turn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);
  useEffect(() => {
    if (turn || !queued.current) return;
    const by = queued.current;
    queued.current = 0;
    step(by, 420);
  }, [turn, step]);

  /* ---- taking the book off the shelf and opening it ---- */
  useLayoutEffect(() => {
    if (!size || settled) return;
    const el = bk.current!, s = size.scale, w = size.geo.w, rest = `translate(0px, 0px) scale(${s})`;
    if (!closedStart) {
      if (!ready) return;
      setAt(wanted);
      setSettled(true);
      if (!still) el.animate([{ opacity: 0, transform: `translate(0px, 12px) scale(${s * 0.98})` }, { opacity: 1, transform: rest }], { duration: 340, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      return;
    }
    if (!shut || skip.current) return;
    const closed = single ? 0 : (-w / 2) * s, r = takenFrom, box = stage.current!.getBoundingClientRect();
    takenFrom = null;
    const s0 = r ? r.width / w : s * 0.92;
    const from = r
      ? { x: r.left + r.width / 2 - (box.left + box.width / 2) - (single ? 0 : (w / 2) * s0), y: r.top + r.height / 2 - (box.top + box.height / 2), a: 22 }
      : { x: closed, y: 22, a: 0 };
    const place = (p: number) => {
      el.style.transform = `translate(${from.x + (closed - from.x) * p}px, ${from.y * (1 - p)}px) scale(${s0 + (s - s0) * p}) rotateY(${from.a * (1 - p)}deg)`;
      if (!r) el.style.opacity = String(Math.min(1, p * 2));
    };
    let now: Motion;
    const opened = () => { el.style.transform = rest; el.style.opacity = ''; setShut(false); skip.current = null; };
    const lift = () => {
      sound(700);
      now = glide(1000, (p) => {
        const t = easeTurn(p);
        if (cover.current) cover.current.style.transform = `rotateY(${-180 * t}deg)`;
        el.style.transform = `translate(${closed * (1 - t)}px, 0px) scale(${s})`;
      }, opened);
    };
    place(0);
    now = glide(r ? 600 : 400, (p) => place(easeOut(p)), lift);
    skip.current = () => { now.cancel(); opened(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, ready, shut, settled]);
  useEffect(() => {
    if (!closedStart || shut || settled || !ready) return;
    setSettled(true);
    if (skipped.current) setAt(wanted); else turnTo(wanted, 760);
  }, [closedStart, shut, settled, ready, wanted, turnTo]);
  useEffect(() => {
    if (!shut) return;
    const hurry = () => { skipped.current = true; skip.current?.(); };
    window.addEventListener('keydown', hurry);
    window.addEventListener('pointerdown', hurry);
    return () => { window.removeEventListener('keydown', hurry); window.removeEventListener('pointerdown', hurry); };
  }, [shut]);
  useEffect(() => () => skip.current?.(), []);

  const closing = useRef(false);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (still || !size || shut) return void go('/diary');
    setTurn(null);
    setShut(true);
    let left = false;
    const leave = () => { if (!left) { left = true; skip.current = null; void go('/diary'); } };
    skip.current = leave;
    const el = bk.current!, w = size.geo.w, s = size.scale;
    glide(520, (p) => {
      const t = easeTurn(p);
      if (cover.current) cover.current.style.transform = `rotateY(${-180 * (1 - t)}deg)`;
      el.style.transform = `translate(${single ? 0 : (-w / 2) * s * t}px, 0px) scale(${s})`;
    }, leave);
  };

  /* ---- keys, dragging and swiping ---- */
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (shut || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]') || (e.target as HTMLElement).closest?.('input, textarea, select, audio, [role=menu]')) return;
      const map: Record<string, () => void> = { ArrowRight: () => step(1, 440), PageDown: () => step(1, 440), ArrowLeft: () => step(-1, 440), PageUp: () => step(-1, 440), Home: () => turnTo(1, 440), End: () => turnTo(last, 440) };
      if (map[e.key]) { e.preventDefault(); map[e.key](); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [shut, step, turnTo, last]);

  const drag = useRef<{ id: number; x: number; y: number; dir: 0 | 1 | -1; corner: 0 | 1 | -1; v: number; lx: number; lt: number; to: number } | null>(null);
  const down = (e: PointerEvent) => {
    if (shut || turn || still || e.button > 0 || drag.current) return;
    const on = e.target as HTMLElement, corner = on.closest('.corner-lift');
    // A mouse turns pages from the corners, so words can still be selected. A finger can swipe anywhere.
    if (!corner && (e.pointerType === 'mouse' || on.closest('audio, input'))) return;
    if (corner) e.preventDefault(); // Otherwise the words on the next page are selected on the way past.
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dir: 0, corner: corner ? (corner.classList.contains('l') ? -1 : 1) : 0, v: 0, lx: e.clientX, lt: performance.now(), to: here };
  };
  const moving = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !geo || !size) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.dir) {
      if (Math.abs(dx) < 8) return;
      if (!d.corner && Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; }
      const dir = dx < 0 ? 1 : -1, to = norm(here + dir * (single ? 1 : 2));
      if (to === here) { drag.current = null; return; }
      d.dir = dir;
      d.to = to;
      stage.current!.setPointerCapture(e.pointerId);
      setTurn({ from: here, to, ms: 0, drag: true });
    }
    const now = performance.now();
    d.v = (e.clientX - d.lx) / Math.max(1, now - d.lt);
    d.lx = e.clientX;
    d.lt = now;
    const p = Math.min(1, Math.max(0, (-dx * d.dir) / (geo.w * size.scale * (single ? 1.05 : 1.75))));
    progress.current = d.dir > 0 ? p : 1 - p;
    leaf.current?.set(progress.current);
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.dir) { if (d.corner && e.type === 'pointerup') step(d.corner); return; }
    const l = leaf.current;
    if (!l) return setTurn(null);
    const from = progress.current, done = d.dir > 0 ? from : 1 - from;
    const keep = e.type === 'pointerup' && (done > 0.36 || d.v * -d.dir > 0.35), end = keep === d.dir > 0 ? 1 : 0;
    if (keep) sound(360);
    move.current = glide(Math.max(200, 620 * Math.abs(end - from)), (p) => l.set(from + (end - from) * easeOut(p)), () => { if (keep) setAt(d.to); setTurn(null); });
  };

  /* ---- what is showing ---- */
  const span = (p: number) => (single ? [p] : [p, p + 1]);
  const lo = turn ? Math.min(turn.from, turn.to) : here, hi = turn ? Math.max(turn.from, turn.to) : here;
  const showing = new Set(turn ? (single ? [hi] : [lo, hi + 1]) : span(here));
  const by = single ? 1 : 2;
  const mounted = new Set([...span(here), ...span(norm(here + by)), ...span(norm(here - by)), ...(turn ? [...span(turn.from), ...span(turn.to)] : [])]);
  const current = span(here).map((i) => pages[i]).findLast((p) => p?.k === 'entry') as Extract<P, { k: 'entry' }> | undefined;
  const currentId = current?.e.id;
  useEffect(() => {
    if (!settled) return;
    // Keeps the address right for a reload, or for coming back from the editor, without another screen change.
    window.history.replaceState(window.history.state, '', currentId ? `/diary/${currentId}` : `/diary/book/${bookKey}`);
  }, [currentId, bookKey, settled]);
  const mark = () => {
    if (!currentId) return;
    const next = ribbonAt === currentId ? null : currentId;
    setRibbon(next);
    if (next) localStorage.setItem(`dearday.ribbon.${bookKey}`, next); else localStorage.removeItem(`dearday.ribbon.${bookKey}`);
    toast(next ? 'The ribbon is here now. This diary will open at this page.' : 'Ribbon taken out. This diary will open at the newest page.');
  };
  const ribbonPage = ribbonAt ? firstOf.get(ribbonAt) : undefined;
  const contentsAt = pages.findIndex((p) => p.k === 'contents');
  const total = pages.findLastIndex((p) => p.k === 'write') - 1;
  const thick = (share: number) => ({ '--n': `${1 + Math.round(share * Math.min(8, 2 + pages.length / 7))}px` }) as CSSProperties;
  const read = here / Math.max(2, last);
  const canBack = here > (single ? 1 : 0), canNext = here < last - (single ? 0 : 1);

  return (
    <div className="reading">
      <header className="reading-bar">
        <IconButton label="Back to the shelf" onClick={close}><ChevronLeft size={22} /></IconButton>
        <p className="min-w-0 flex-1 truncate px-1 font-heading text-xl">{look.name}</p>
        <IconButton label={settings.pageSound ? 'Turn page sound off' : 'Turn page sound on'} aria-pressed={settings.pageSound} onClick={() => void setSettings({ pageSound: !settings.pageSound })}>{settings.pageSound ? <Volume2 size={19} /> : <VolumeX size={19} />}</IconButton>
        {currentId && <IconButton label={ribbonAt === currentId ? 'Take the ribbon out' : 'Mark this page with the ribbon'} aria-pressed={ribbonAt === currentId} onClick={mark}><Bookmark size={19} className={ribbonAt === currentId ? 'fill-accent' : ''} /></IconButton>}
        <Link to={`/diary/new${book ? `?book=${book.id}` : ''}`} className="btn btn-solid btn-sm ml-1"><PenLine size={16} />Write</Link>
      </header>

      <div ref={stage} className="stage" onPointerDown={down} onPointerMove={moving} onPointerUp={up} onPointerCancel={up}>
        {geo && size && (
          <div
            ref={bk} className={cx('bk', single && 'single')} data-shut={shut || undefined}
            style={{ width: single ? geo.w : geo.w * 2, height: geo.h, transform: shut ? undefined : `translate(0px, 0px) scale(${size.scale})`, '--c': look.color, '--rb': look.ribbon ?? 'var(--accent)' } as CSSProperties}
          >
            {!single && <span className="bk-board l" />}<span className="bk-board r" />
            {!single && <span className="bk-edge l" style={thick(read)} />}<span className="bk-edge r" style={thick(1 - read)} />
            {[...mounted].sort((a, b) => a - b).map((i) => pages[i] && (
              <div
                key={i} className="bk-slot" data-off={!showing.has(i) || (shut && !single && i % 2 === 0) ? '' : undefined} inert={!showing.has(i) || undefined}
                style={{ left: single || i % 2 === 0 ? 0 : geo.w, width: geo.w, height: geo.h }}
              >
                <div ref={(n) => { if (n) slots.current.set(i, n); else slots.current.delete(i); }} className="absolute inset-0">
                  <Sheet p={pages[i]} index={i} side={single || i % 2 ? 'right' : 'left'} geo={geo} book={look} bookId={book?.id ?? null} entries={entries} media={media} jump={(n) => turnTo(n, 700)} />
                </div>
              </div>
            ))}
            {ribbonPage !== undefined && !shut && (
              <button
                type="button" aria-label="Go to the ribbon" className="ribbon" onClick={() => turnTo(ribbonPage)}
                style={norm(ribbonPage) === here && !turn ? { left: single ? 10 : geo.w + 10, top: -4, height: geo.h + 34 } : { left: single ? 10 : geo.w + (ribbonPage > here ? 10 : -23), top: geo.h + 3, height: 30 }}
              />
            )}
            <div ref={host} className="pointer-events-none absolute inset-0" style={{ transformStyle: 'preserve-3d' }} />
            {!turn && !shut && settled && canNext && <div className="corner-lift r" aria-hidden />}
            {!turn && !shut && settled && canBack && !single && <div className="corner-lift l" aria-hidden />}
            {shut && (
              <div ref={cover} className="cover-leaf" style={{ left: single ? -2 : geo.w, width: geo.w + 9, transform: closing.current ? 'rotateY(-180deg)' : undefined }} aria-hidden>
                <div><CoverFace book={look} /></div>
                <div className="in"><div className="endpaper relative size-full" /></div>
              </div>
            )}
          </div>
        )}
      </div>

      <footer className="reading-foot">
        <IconButton label="Previous page" disabled={shut || !canBack} onClick={() => step(-1)}><ChevronLeft size={22} /></IconButton>
        <IconButton label="Contents" disabled={contentsAt < 0 || shut} onClick={() => turnTo(contentsAt)}><ListTree size={19} /></IconButton>
        <p role="status" className="tnum min-w-32 text-center font-heading text-lg">{ready && !shut ? (here <= 1 ? 'First page' : `Page ${Math.min(here - 1 || 1, total)} of ${total}`) : ''}</p>
        <IconButton label="Next page" disabled={shut || !canNext} onClick={() => step(1)}><ChevronRight size={22} /></IconButton>
      </footer>
      {heights.measurer}
    </div>
  );
}
