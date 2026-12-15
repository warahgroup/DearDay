import { BringToFront, Copy, Eraser, Hand, Image as ImageIcon, Maximize, Minus, MousePointer2, PaintBucket, Pencil, PenLine, Plus, Redo2, Send, SendToBack, Shapes, Spline, Sticker as StickerIcon, StickyNote, Trash2, Type, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { toast } from '@/app/ui';
import { ColorPicker, cx, IconButton, Menu } from '@/components/ui';
import { TransformBox } from '@/components/TransformBox';
import { useBlobUrl } from '@/db/hooks';
import { newId, patch } from '@/db/repo';
import type { Board, CanvasDoc, CanvasItem, ShapeId } from '@/db/types';
import { Sticker } from '@/features/stickers/library';
import { StickerPicker } from '@/features/stickers/StickerPicker';
import { ACCEPT_IMAGES, addFiles } from '@/lib/media';
import { SHAPES } from '@/lib/shapes';
import { ALL_WRITING_FONTS, fontCss, inkOn } from '@/lib/theme';
import { useDoc, usePanZoom } from './boardState';
import { Convert, ideaFrom } from './Convert';
import { BOARD, BOARD_BACKGROUNDS } from './templates';

type Tool = 'select' | 'hand' | 'pen' | 'erase' | 'link';
const NOTE_COLORS = ['#f2d782', '#efc0a8', '#b7cb92', '#a8cdd8', '#cdb9dc', '#ebb3b5', '#fffdf6'];
const centreOf = (i: CanvasItem) => ({ x: i.x + i.w / 2, y: i.y + i.h / 2 });
const isWords = (i: CanvasItem) => i.type === 'note' || i.type === 'text';

export function CanvasBoard({ board }: { board: Board }) {
  const bounded = board.kind === 'moodboard';
  const area = useRef<HTMLDivElement>(null);
  const { doc, live, change, undo, redo, canUndo, canRedo, status } = useDoc<CanvasDoc>(board);
  const { view, zoomAt, pan, toWorld, centre, fit } = usePanZoom(area);
  const [tool, setTool] = useState<Tool>('select');
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [pen, setPen] = useState({ color: '#3d7ea6', width: 5 });
  const [stroke, setStroke] = useState<[number, number][] | null>(null);
  const [picking, setPicking] = useState(false);
  const [converting, setConverting] = useState<CanvasItem | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const item = doc.items.find((i) => i.id === selected);
  const byId = new Map(doc.items.map((i) => [i.id, i]));
  const bg = BOARD_BACKGROUNDS.find((b) => b.id === board.background) ?? BOARD_BACKGROUNDS[0];

  const frame = () => {
    if (bounded) return fit({ x: 0, y: 0, ...BOARD });
    const things = live.current.items.filter((i) => i.type !== 'link');
    if (!things.length) return fit(null);
    const x = Math.min(...things.map((i) => i.x));
    const y = Math.min(...things.map((i) => i.y));
    fit({ x, y, w: Math.max(...things.map((i) => i.x + i.w)) - x, h: Math.max(...things.map((i) => i.y + i.h)) - y });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(frame, []);

  const update = (id: string, c: Partial<CanvasItem>, done = true) => change((d) => ({ items: d.items.map((i) => (i.id === id ? { ...i, ...c } : i)) }), done);
  const drop = (id: string) => {
    change((d) => ({ items: d.items.filter((i) => i.id !== id && i.from !== id && i.to !== id) }));
    setSelected(null);
    setEditing(null);
  };
  const place = (make: Partial<CanvasItem> & Pick<CanvasItem, 'type' | 'w' | 'h'>, edit = false) => {
    const c = centre();
    const n = live.current.items.length % 6;
    const it: CanvasItem = { id: newId(), r: 0, x: c.x - make.w / 2 + n * 16 - 40, y: c.y - make.h / 2 + n * 14 - 35, ...make };
    if (bounded) { it.x = Math.min(BOARD.w - it.w, Math.max(0, it.x)); it.y = Math.min(BOARD.h - it.h, Math.max(0, it.y)); }
    change((d) => ({ items: [...d.items, it] }));
    setTool('select');
    setSelected(it.id);
    setEditing(edit ? it.id : null);
  };
  const addPictures = async (files: Iterable<File>) => {
    const { added, problems } = await addFiles(files, { type: 'board', id: board.id }, ['image']);
    for (const m of added) {
      const k = 300 / Math.max(m.width ?? 300, m.height ?? 300);
      place({ type: 'image', mediaId: m.id, w: (m.width ?? 300) * k, h: (m.height ?? 300) * k, frame: bounded ? 'tape' : 'none' });
    }
    if (problems.length) toast(problems.join(' '), { tone: 'error' });
  };

  const eraseAt = (x: number, y: number) => {
    const reach = 12 / view.z;
    const hit = live.current.items.find((i) => i.type === 'path' && i.points!.some(([px, py], n) => {
      const a = { x: i.x + px * i.w, y: i.y + py * i.h };
      const next = i.points![n + 1];
      if (!next) return Math.hypot(a.x - x, a.y - y) < reach;
      const b = { x: i.x + next[0] * i.w, y: i.y + next[1] * i.h };
      const len = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / len));
      return Math.hypot(a.x + t * (b.x - a.x) - x, a.y + t * (b.y - a.y) - y) < reach + (i.stroke ?? 4) / 2;
    }));
    if (hit) change((d) => ({ items: d.items.filter((i) => i !== hit) }));
  };
  const drawing = useRef(false);
  const draw = {
    onPointerDown: (e: PointerEvent) => {
      if (!e.isPrimary) return;
      drawing.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      const p = toWorld(e.clientX, e.clientY);
      if (tool === 'pen') setStroke([[p.x, p.y]]);
      else eraseAt(p.x, p.y);
    },
    onPointerMove: (e: PointerEvent) => {
      if (!drawing.current || !e.isPrimary) return;
      const points = (e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]).map((c) => toWorld(c.clientX, c.clientY));
      if (tool === 'pen') setStroke((s) => [...(s ?? []), ...points.map((p) => [p.x, p.y] as [number, number])]);
      else points.forEach((p) => eraseAt(p.x, p.y));
    },
    onPointerUp: () => {
      drawing.current = false;
      if (tool !== 'pen' || !stroke) return;
      const xs = stroke.map((p) => p[0]);
      const ys = stroke.map((p) => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys);
      const w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
      const thin = stroke.filter((_, i) => i % 2 === 0 || i === stroke.length - 1);
      change((d) => ({ items: [...d.items, { id: newId(), type: 'path', x, y, w, h, r: 0, color: pen.color, stroke: pen.width, points: thin.map(([a, b]) => [+((a - x) / w).toFixed(4), +((b - y) / h).toFixed(4)]) }] }));
      setStroke(null);
    },
  };
  const tapItem = (id: string) => {
    if (tool !== 'link') { setSelected(id); if (editing !== id) setEditing(null); return; }
    if (!linkFrom) return setLinkFrom(id);
    if (linkFrom !== id && !doc.items.some((i) => i.type === 'link' && ((i.from === linkFrom && i.to === id) || (i.from === id && i.to === linkFrom))))
      change((d) => ({ items: [...d.items, { id: newId(), type: 'link', from: linkFrom, to: id, x: 0, y: 0, w: 0, h: 0, r: 0 }] }));
    setLinkFrom(null);
  };
  const reorder = (id: string, front: boolean) => change((d) => { const it = d.items.find((i) => i.id === id)!; const rest = d.items.filter((i) => i.id !== id); return { items: front ? [...rest, it] : [it, ...rest] }; });
  const inkMode = tool === 'pen' || tool === 'erase';
  const surface = inkMode ? draw : { ...pan, onPointerDown: (e: PointerEvent) => { setSelected(null); setEditing(null); pan.onPointerDown(e); } };
  const linkInk = board.background === 'chalk' ? '#e8e6da' : 'var(--primary-ink)';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={area} className="relative min-h-0 flex-1 touch-none overflow-hidden" style={bounded ? { background: 'var(--page-deep)' } : { ...bg.css, backgroundPosition: `${view.x}px ${view.y}px` }}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void addPictures(e.dataTransfer.files); }}
      >
        <div data-testid="surface" className={cx('absolute inset-0', inkMode ? 'z-10 cursor-crosshair' : 'cursor-grab active:cursor-grabbing')} {...surface} />
        <div className="pointer-events-none absolute top-0 left-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
          {bounded && <div className="absolute rounded-[3px]" style={{ width: BOARD.w, height: BOARD.h, ...bg.css, boxShadow: 'var(--sh-3)' }} />}
          <svg className="absolute overflow-visible" width="1" height="1">
            {doc.items.filter((i) => i.type === 'link').map((l) => {
              const a = byId.get(l.from!), b = byId.get(l.to!);
              if (!a || !b) return null;
              const p = centreOf(a), q = centreOf(b);
              const d = `M${p.x} ${p.y}Q${(p.x + q.x) / 2} ${(p.y + q.y) / 2 + Math.abs(p.x - q.x) * 0.08} ${q.x} ${q.y}`;
              return (
                <g key={l.id}>
                  <path d={d} fill="none" stroke={linkInk} strokeWidth={selected === l.id ? 5 : 3} strokeDasharray="1 9" strokeLinecap="round" />
                  <path d={d} fill="none" stroke="transparent" strokeWidth={22} className={cx(tool === 'select' && 'pointer-events-auto cursor-pointer')} onPointerDown={(e) => { e.stopPropagation(); setSelected(l.id); }} />
                </g>
              );
            })}
          </svg>
          {doc.items.filter((i) => i.type !== 'link').map((i) => (
            <TransformBox
              key={i.id} box={i} zoom={view.z} uniform={i.type === 'image' || i.type === 'sticker'} min={i.type === 'path' ? 4 : 30} label={i.text ? `${i.type}: ${i.text.slice(0, 40)}` : i.type}
              selected={selected === i.id && tool === 'select' && editing !== i.id} locked={inkMode || tool === 'hand' || editing === i.id}
              className={cx(editing === i.id && 'pointer-events-auto', linkFrom === i.id && 'rounded-[3px] outline-4 outline-accent')}
              onSelect={() => { if (tool === 'select') { setSelected(i.id); if (editing !== i.id) setEditing(null); } }}
              onChange={(b, done) => tool !== 'link' && update(i.id, b, done)} onDelete={() => drop(i.id)} onOpen={isWords(i) ? () => setEditing(i.id) : undefined}
            >
              {tool === 'link' && <button type="button" aria-label={`Connect ${i.text?.slice(0, 30) || i.type}`} className="absolute inset-0 z-10" onPointerDown={(e) => e.stopPropagation()} onClick={() => tapItem(i.id)} />}
              <ItemBody item={i} editing={editing === i.id} onText={(text) => update(i.id, { text }, false)} onDone={() => { change((d) => d); setEditing(null); if (i.type === 'text' && !live.current.items.find((x) => x.id === i.id)?.text?.trim()) drop(i.id); }} />
            </TransformBox>
          ))}
          {stroke && <svg className="absolute overflow-visible" width="1" height="1"><polyline points={stroke.map((p) => p.join(',')).join(' ')} fill="none" stroke={pen.color} strokeWidth={pen.width} strokeLinecap="round" strokeLinejoin="round" /></svg>}
        </div>

        {doc.items.length === 0 && !stroke && <p data-hint className="pointer-events-none absolute inset-x-6 top-1/3 text-center font-diary text-2xl" style={{ color: board.background === 'chalk' ? '#e8e6da' : undefined }}>Drop in a note, a picture or a scribble.</p>}
        {tool === 'link' && <Hint>{linkFrom ? 'Now tap the idea it connects to.' : 'Tap the first idea to connect.'}</Hint>}
        <p role="status" className="board-status">{status === 'saved' ? 'Saved' : 'Saving…'}</p>
        <div className="absolute bottom-3 left-3 board-panel flex items-center">
          <IconButton small label="Zoom out" onClick={() => zoomAt(0.8)}><Minus size={16} /></IconButton>
          <button type="button" className="tnum w-12 text-sm font-semibold" aria-label="Actual size" onClick={() => zoomAt(1 / view.z)}>{Math.round(view.z * 100)}%</button>
          <IconButton small label="Zoom in" onClick={() => zoomAt(1.25)}><Plus size={16} /></IconButton>
          <IconButton small label="Fit everything" onClick={frame}><Maximize size={15} /></IconButton>
        </div>

        {item && tool === 'select' && !editing && (
          <div role="toolbar" aria-label="Selected item" className="no-bar absolute top-3 left-3 flex max-w-[calc(100%-110px)] items-center gap-0.5 board-panel p-1" style={{ boxShadow: 'var(--sh-2)' }}>
            {isWords(item) && <IconButton small label="Edit text" onClick={() => setEditing(item.id)}><Pencil size={17} /></IconButton>}
            {item.type === 'note' && NOTE_COLORS.map((c) => <button key={c} type="button" aria-label={`Note colour ${c}`} aria-pressed={item.color === c} className="mx-0.5 size-6 shrink-0 rounded-full border border-black/15 max-sm:hidden" style={{ background: c, outline: item.color === c ? '2px solid var(--primary-ink)' : undefined, outlineOffset: 1 }} onClick={() => update(item.id, { color: c })} />)}
            {(item.type === 'note' || item.type === 'text' || item.type === 'shape' || item.type === 'path') && (
              <Menu align="left" trigger={(p) => <IconButton small label="Colour" {...p}><PaintBucket size={17} /></IconButton>}>{(close) => <div className="w-60 p-2"><ColorPicker value={item.color ?? null} onChange={(c) => { if (c) update(item.id, { color: c }); close(); }} /></div>}</Menu>
            )}
            {item.type === 'text' && (
              <>
                <select aria-label="Font" className="h-8 max-w-28 rounded-[3px] bg-transparent text-sm font-semibold" value={item.font} onChange={(e) => update(item.id, { font: e.target.value })}>{ALL_WRITING_FONTS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
                <IconButton small label="Smaller text" onClick={() => update(item.id, { size: Math.max(12, (item.size ?? 32) * 0.85) })}><Minus size={16} /></IconButton>
                <IconButton small label="Larger text" onClick={() => update(item.id, { size: Math.min(160, (item.size ?? 32) * 1.18) })}><Plus size={16} /></IconButton>
              </>
            )}
            {item.type === 'image' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => update(item.id, { frame: item.frame === 'none' ? 'polaroid' : item.frame === 'polaroid' ? 'tape' : 'none' })}>Frame</button>}
            {item.type !== 'link' && (
              <>
                <IconButton small label="Bring to front" onClick={() => reorder(item.id, true)}><BringToFront size={17} /></IconButton>
                <IconButton small label="Send to back" onClick={() => reorder(item.id, false)}><SendToBack size={17} /></IconButton>
                <IconButton small label="Duplicate" onClick={() => { const copy = { ...item, id: newId(), x: item.x + 24, y: item.y + 24 }; change((d) => ({ items: [...d.items, copy] })); setSelected(copy.id); }}><Copy size={17} /></IconButton>
              </>
            )}
            {isWords(item) && !!item.text?.trim() && <IconButton small label="Copy to diary, calendar or tasks" onClick={() => setConverting(item)}><Send size={17} /></IconButton>}
            <IconButton small label="Delete" onClick={() => drop(item.id)}><Trash2 size={17} /></IconButton>
          </div>
        )}
        {inkMode && (
          <div className="absolute top-3 left-3 z-20 flex items-center gap-2 board-panel p-2" style={{ boxShadow: 'var(--sh-2)' }}>
            {tool === 'pen' ? (
              <>
                {['#2b2a33', '#c2553f', '#d98a2b', '#5d7a34', '#3d7ea6', '#7a569c', '#fffdf6'].map((c) => <button key={c} type="button" aria-label={`Pen colour ${c}`} aria-pressed={pen.color === c} className="size-7 rounded-full border border-black/20" style={{ background: c, outline: pen.color === c ? '2.5px solid var(--primary-ink)' : undefined, outlineOffset: 1 }} onClick={() => setPen({ ...pen, color: c })} />)}
                <input type="range" aria-label="Pen width" min={2} max={28} value={pen.width} onChange={(e) => setPen({ ...pen, width: Number(e.target.value) })} className="!w-20" />
              </>
            ) : <span className="px-2 text-sm font-semibold">Drag over a drawing to erase it</span>}
          </div>
        )}
      </div>

      <div role="toolbar" aria-label="Board tools" className="no-bar flex shrink-0 items-center gap-0.5 overflow-x-auto border-t border-border bg-page px-2 py-1 lg:justify-center lg:rounded-br-[8px]">
        <ToolButton label="Select" on={tool === 'select'} onClick={() => { setTool('select'); setLinkFrom(null); }}><MousePointer2 /></ToolButton>
        <ToolButton label="Move" on={tool === 'hand'} onClick={() => { setTool('hand'); setSelected(null); }}><Hand /></ToolButton>
        <Divider />
        <ToolButton label="Note" onClick={() => place({ type: 'note', w: 220, h: 180, text: '', color: NOTE_COLORS[doc.items.filter((i) => i.type === 'note').length % 6] }, true)}><StickyNote /></ToolButton>
        <ToolButton label="Text" onClick={() => place({ type: 'text', w: 340, h: 60, text: '', size: 36, font: 'fell', color: board.background === 'chalk' ? '#fffdf6' : ['linen', 'cork', 'kraft'].includes(board.background) ? '#2b2a33' : 'var(--text)' }, true)}><Type /></ToolButton>
        <ToolButton label="Picture" onClick={() => file.current?.click()}><ImageIcon /></ToolButton>
        <ToolButton label="Sticker" onClick={() => setPicking(true)}><StickerIcon /></ToolButton>
        <ShapeMenu onPick={(shape) => place({ type: 'shape', shape, w: 170, h: 170, color: pen.color })} />
        <Divider />
        <ToolButton label="Pen" on={tool === 'pen'} onClick={() => { setTool('pen'); setSelected(null); }}><PenLine /></ToolButton>
        <ToolButton label="Erase" on={tool === 'erase'} onClick={() => { setTool('erase'); setSelected(null); }}><Eraser /></ToolButton>
        <ToolButton label="Connect" on={tool === 'link'} onClick={() => { setTool('link'); setSelected(null); setLinkFrom(null); }}><Spline /></ToolButton>
        <Divider />
        <ToolButton label="Undo" disabled={!canUndo} onClick={undo}><Undo2 /></ToolButton>
        <ToolButton label="Redo" disabled={!canRedo} onClick={redo}><Redo2 /></ToolButton>
      </div>
      <input ref={file} type="file" hidden multiple accept={ACCEPT_IMAGES} onChange={(e) => { void addPictures([...(e.target.files ?? [])]); e.target.value = ''; }} />
      {picking && <StickerPicker onPick={(stickerId) => place({ type: 'sticker', stickerId, w: 150, h: 150 })} onClose={() => setPicking(false)} />}
      {converting && <Convert idea={ideaFrom(converting.text ?? '')} onClose={() => setConverting(null)} />}
    </div>
  );
}

export const Hint = ({ children }: { children: ReactNode }) => <p role="status" className="absolute top-3 left-1/2 z-10 -translate-x-1/2 cloth rounded-[3px] px-5 py-2 font-heading text-lg whitespace-nowrap italic">{children}</p>;
const Divider = () => <span aria-hidden className="mx-1 h-8 w-px shrink-0 bg-border" />;
export function ToolButton({ label, on, children, ...p }: { label: string; on?: boolean; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-pressed={on} {...p} className="tool-btn">{children}{label}</button>
  );
}
function ShapeMenu({ onPick }: { onPick: (s: ShapeId) => void }) {
  const [at, setAt] = useState<DOMRect | null>(null);
  // Fixed to the screen, because the toolbar scrolls sideways and would cut a normal menu off.
  useEffect(() => {
    if (!at) return;
    const close = (e: globalThis.PointerEvent) => { if (!(e.target as HTMLElement).closest('[data-shapes]')) setAt(null); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [at]);
  return (
    <span data-shapes>
      <button type="button" aria-expanded={!!at} aria-haspopup="menu" onClick={(e) => setAt(at ? null : e.currentTarget.getBoundingClientRect())} className="tool-btn"><Shapes size={19} />Shape</button>
      {at && (
        <span role="menu" className="menu !fixed grid grid-cols-3 gap-1" style={{ left: Math.min(at.left - 60, window.innerWidth - 190), bottom: window.innerHeight - at.top + 8, minWidth: 180, '--origin': 'bottom center' } as React.CSSProperties}>
          {SHAPES.map((s) => <button key={s.id} type="button" role="menuitem" aria-label={s.name} title={s.name} className="grid h-13 place-items-center rounded-[3px] hover:bg-wash" onClick={() => { onPick(s.id); setAt(null); }}><svg viewBox="0 0 100 100" className="size-7" fill="var(--primary-ink)"><path d={s.d} /></svg></button>)}
        </span>
      )}
    </span>
  );
}

function ItemBody({ item: i, editing, onText, onDone }: { item: CanvasItem; editing: boolean; onText: (t: string) => void; onDone: () => void }) {
  const type = (style: React.CSSProperties, hint: string) => editing
    ? <textarea autoFocus aria-label="Text" value={i.text} placeholder={hint} className="size-full resize-none bg-transparent outline-none" style={style} onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)} onChange={(e) => onText(e.target.value)} onBlur={onDone} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') e.currentTarget.blur(); }} onPointerDown={(e) => e.stopPropagation()} />
    : <p className="size-full overflow-hidden whitespace-pre-wrap" style={style}>{i.text || <span className="opacity-50">{hint}</span>}</p>;
  switch (i.type) {
    case 'note': return <div className="sticky-note" style={{ backgroundColor: i.color, color: inkOn(i.color!) }}><span className="tape -top-2.5 left-1/2 -translate-x-1/2" />{type({ fontFamily: 'var(--font-diary)', fontSize: 24, lineHeight: 1.25 }, 'Write an idea')}</div>;
    case 'text': return type({ fontFamily: fontCss(ALL_WRITING_FONTS, i.font), fontSize: i.size, lineHeight: 1.25, color: i.color, overflow: 'visible' }, 'Type here');
    case 'image': return <Picture item={i} />;
    case 'sticker': return <Sticker id={i.stickerId!} size="100%" />;
    case 'shape': return <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible"><path d={SHAPES.find((s) => s.id === i.shape)!.d} fill={i.color} strokeLinejoin="round" stroke={i.color} strokeWidth="3" /></svg>;
    case 'path': return <svg viewBox={`0 0 ${i.w} ${i.h}`} className="size-full overflow-visible">{i.points!.length < 3 ? <circle cx={i.points![0][0] * i.w} cy={i.points![0][1] * i.h} r={(i.stroke ?? 4) / 1.6} fill={i.color} /> : <polyline points={i.points!.map(([x, y]) => `${x * i.w},${y * i.h}`).join(' ')} fill="none" stroke={i.color} strokeWidth={i.stroke} strokeLinecap="round" strokeLinejoin="round" />}</svg>;
  }
  return null;
}
function Picture({ item: i }: { item: CanvasItem }) {
  const url = useBlobUrl(`${i.mediaId}:t`);
  const img = url ? <img src={url} alt="" draggable={false} className="size-full object-cover" /> : <span className="block size-full bg-wash" />;
  if (i.frame === 'polaroid') return <div className="size-full bg-[#fffdf8] p-[4%] pb-[13%]" style={{ boxShadow: 'var(--sh-2)' }}>{img}</div>;
  return <div className="relative size-full" style={{ boxShadow: 'var(--sh-2)' }}>{img}{i.frame === 'tape' && <span className="tape -top-2.5 left-1/2 -translate-x-1/2 -rotate-2" />}</div>;
}

export function BackgroundMenu({ board }: { board: Board }) {
  return (
    <Menu trigger={(p) => <IconButton label="Background" {...p}><PaintBucket size={19} /></IconButton>}>
      {(close) => <div className="grid w-64 grid-cols-4 gap-2 p-2">{BOARD_BACKGROUNDS.map((b) => <button key={b.id} type="button" className="text-center text-xs font-medium" aria-pressed={board.background === b.id} onClick={() => { void patch('boards', board.id, { background: b.id }); close(); }}><span className="mb-1 block h-11 rounded-[3px] border border-border" style={{ ...b.css, outline: board.background === b.id ? '2.5px solid var(--primary-ink)' : undefined }} />{b.name}</button>)}</div>}
    </Menu>
  );
}
