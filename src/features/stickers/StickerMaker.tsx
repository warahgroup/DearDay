import { ArrowLeft, BringToFront, Crop, Eraser, Flower2, ImagePlus, MousePointer2, PenLine, SendToBack, Shapes, Trash2, Type, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { Link, useNavigate } from 'react-router';
import { confirm, toast, toastError } from '@/app/ui';
import { Button, ColorPicker, cx, Field, IconButton, Input, Select, Sheet, Textarea } from '@/components/ui';
import { TransformBox, type Box } from '@/components/TransformBox';
import { db } from '@/db/db';
import { loadBlob } from '@/db/hooks';
import { create, newId } from '@/db/repo';
import { ACCEPT_IMAGES, checkFile } from '@/lib/media';
import { CUTS, STICKER_SHAPES } from '@/lib/shapes';
import { ALL_WRITING_FONTS, fontCss } from '@/lib/theme';
import { CutSheet } from './CutSheet';
import { stickerUrl } from './library';
import { CollectionField } from './MyStickers';
import { StickerPicker } from './StickerPicker';
import { EDGES, EMOJI_FONT, exportSticker, measure, openPicture, render, SIZE, toLocal, type EdgeStyle, type Layer, type Pictures, type Sticker, type Stroke } from './stickerCanvas';

type Tool = 'select' | 'pen' | 'erase';


export function StickerMaker() {
  const [s, setS] = useState<Sticker>({ layers: [], outline: { width: 12, color: '#ffffff' } });
  const now = useRef(s);
  const past = useRef<Sticker[]>([]);
  const before = useRef<Sticker | null>(null);
  const pictures = useRef<Pictures>(new Map());
  const [tool, setTool] = useState<Tool>('select');
  const [selected, setSelected] = useState<string | null>(null);
  const [pen, setPen] = useState({ color: '#b4503f', width: 14 });
  const [eraser, setEraser] = useState(36);
  const [ink, setInk] = useState<Stroke[]>([]);
  const [live, setLive] = useState<Stroke | null>(null);
  const [sheet, setSheet] = useState<'text' | 'art' | 'shape' | 'cut' | 'save' | null>(null);
  const [scale, setScale] = useState(1);
  const [fontsReady, setFontsReady] = useState(0);
  const saved = useRef(false);
  const board = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const go = useNavigate();
  const layer = s.layers.find((l) => l.id === selected);

  /** done = false while dragging, so one drag is one undo step. */
  const change = (make: (s: Sticker) => Sticker, done = true) => {
    before.current ??= now.current;
    now.current = make(now.current);
    if (done) { past.current = [...past.current.slice(-40), before.current]; before.current = null; }
    setS(now.current);
  };
  const undo = () => {
    if (ink.length) return setInk(ink.slice(0, -1));
    const p = past.current.pop();
    if (p) { now.current = p; setS(p); }
  };
  const edit = (id: string, c: Partial<Layer>, done = true) => change((x) => ({ ...x, layers: x.layers.map((l) => (l.id === id ? { ...l, ...c } : l)) }), done);
  const drop = (id: string) => { change((x) => ({ ...x, layers: x.layers.filter((l) => l.id !== id) })); setSelected(null); };
  const add = (l: Omit<Layer, 'id' | 'x' | 'y' | 'r' | 'erased'>) => {
    const made: Layer = { id: newId(), x: (SIZE - l.w) / 2, y: (SIZE - l.h) / 2, r: 0, erased: [], ...l };
    change((x) => ({ ...x, layers: [...x.layers, made] }));
    setTool('select');
    setSelected(made.id);
  };

  useEffect(() => {
    const el = board.current!;
    const o = new ResizeObserver(() => setScale(el.clientWidth / SIZE));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    const loose: Layer[] = live || ink.length ? [{ id: 'ink', type: 'draw', x: 0, y: 0, w: SIZE, h: SIZE, r: 0, erased: [], strokes: [...ink, ...(live && tool === 'pen' ? [live] : [])] }] : [];
    const layers = s.layers.map((l) => (live && tool === 'erase' && l.id === target()?.id ? { ...l, erased: [...l.erased, live] } : l));
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.drawImage(render({ ...s, layers: [...layers, ...loose.filter((l) => l.strokes!.length)] }, pictures.current), 0, 0);
  });
  // Handwriting fonts load on demand. Draw again once they are here.
  useEffect(() => {
    for (const l of s.layers) if (l.type === 'text') void document.fonts.load(`40px ${l.font}`, l.text).then((f) => f.length && setFontsReady((n) => n + 1));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.layers.map((l) => l.font).join()]);
  useEffect(() => {
    if (!fontsReady) return;
    now.current = { ...now.current, layers: now.current.layers.map((l) => { if (l.type !== 'text') return l; const m = measure(l.text!, l.font!); return { ...l, w: (l.h * m.w) / m.h }; }) };
    setS(now.current);
  }, [fontsReady]);

  useAskBeforeLeaving(s.layers.length > 0 || ink.length > 0, saved);

  /** Pen lines become one layer when the pen is put down. */
  const settle = () => {
    if (!ink.length) return s;
    const all = ink.flatMap((k) => k.points.map(([x, y]) => [x * SIZE, y * SIZE]));
    const x = Math.min(...all.map((p) => p[0])), y = Math.min(...all.map((p) => p[1]));
    const w = Math.max(8, Math.max(...all.map((p) => p[0])) - x), h = Math.max(8, Math.max(...all.map((p) => p[1])) - y);
    const l: Layer = { id: newId(), type: 'draw', x, y, w, h, r: 0, erased: [], strokes: ink.map((k) => ({ ...k, points: k.points.map(([a, b]) => [(a * SIZE - x) / w, (b * SIZE - y) / h]) })) };
    const next = { ...s, layers: [...s.layers, l] };
    change(() => next);
    setInk([]);
    setSelected(l.id);
    return next;
  };
  const pick = (t: Tool) => { settle(); setTool(t); if (t === 'pen') setSelected(null); };
  function target() { return layer ?? s.layers.at(-1); }

  const point = (e: { clientX: number; clientY: number }) => {
    const r = board.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * SIZE, ((e.clientY - r.top) / r.height) * SIZE] as const;
  };
  const spot = (e: { clientX: number; clientY: number }): [number, number] => {
    const [x, y] = point(e);
    const t = target();
    return tool === 'erase' && t ? toLocal(t, x, y) : [x / SIZE, y / SIZE];
  };
  const draw = {
    onPointerDown: (e: PointerEvent) => {
      if (!e.isPrimary || (tool === 'erase' && !target())) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setLive({ points: [spot(e)], width: tool === 'erase' ? eraser : pen.width, color: pen.color });
    },
    onPointerMove: (e: PointerEvent) => {
      if (!live || !e.isPrimary) return;
      const more = (e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]).map(spot);
      setLive((l) => l && { ...l, points: [...l.points, ...more] });
    },
    onPointerUp: () => {
      if (!live) return;
      if (tool === 'pen') setInk([...ink, live]);
      else edit(target()!.id, { erased: [...target()!.erased, live] });
      setLive(null);
    },
  };

  const addPicture = async (f: File | undefined) => {
    if (!f) return;
    const bad = checkFile(f, ['image']);
    if (bad) return toast(bad, { tone: 'error' });
    try {
      const pic = await openPicture(f);
      const id = newId();
      pictures.current.set(id, pic);
      const k = 400 / Math.max(pic.width, pic.height);
      add({ type: 'image', image: id, w: pic.width * k, h: pic.height * k, cut: null, frame: null });
    } catch {
      toast('That picture could not be opened.', { tone: 'error' });
    }
  };
  /** A painted piece from the person's own drawers becomes a layer like any other. */
  const addArt = async (stickerId: string) => {
    try {
      const url = stickerUrl(stickerId);
      const blob = url ? await (await fetch(url)).blob() : await loadBlob(stickerId.replace(/^mine:/, ''));
      if (!blob) throw new Error();
      const pic = await openPicture(blob);
      const id = newId();
      pictures.current.set(id, pic);
      add({ type: 'image', image: id, w: 250, h: (250 * pic.height) / pic.width, cut: null, frame: null });
    } catch {
      toast('That piece could not be opened.', { tone: 'error' });
    }
  };
  const addWords = (text: string, font: string, color: string, type: 'text' | 'emoji') => {
    const m = measure(text, font);
    const k = Math.min(400 / m.w, (type === 'emoji' ? 240 : 150) / m.h);
    add({ type, text, font, color, w: m.w * k, h: m.h * k });
  };
  const setCut = (cut: string | null) => {
    if (!layer) return;
    const pic = pictures.current.get(layer.image!)!;
    // A shape looks best square. Going back to "whole" brings back the picture's own proportions.
    const side = Math.max(layer.w, layer.h);
    const box = cut ? { w: side, h: side } : pic.width > pic.height ? { w: side, h: (side * pic.height) / pic.width } : { h: side, w: (side * pic.width) / pic.height };
    edit(layer.id, { cut, ...box, x: layer.x + (layer.w - box.w) / 2, y: layer.y + (layer.h - box.h) / 2 });
  };
  const reorder = (front: boolean) => layer && change((x) => { const rest = x.layers.filter((l) => l !== layer); return { ...x, layers: front ? [...rest, layer] : [layer, ...rest] }; });
  const empty = !s.layers.length && !ink.length;

  return (
    <div className="mx-auto max-w-[1120px]">
      <header className="mb-5 flex items-center gap-2">
        <Link to="/create/stickers" className="icon-btn -ml-2" aria-label="Back to my stickers"><ArrowLeft size={20} /></Link>
        <h1 className="flex-1 text-[1.55rem] text-primary-ink sm:text-[2.35rem]">Sticker studio</h1>
        <IconButton label="Undo" disabled={!past.current.length && !ink.length} onClick={undo}><Undo2 size={20} /></IconButton>
        <Button disabled={empty} onClick={() => { settle(); setTool('select'); setSheet('save'); }}>Save sticker</Button>
      </header>
      <div className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1fr)_320px]">
        <div className="mat-wrap">
          <div ref={board} className="mat relative mx-auto aspect-square w-full max-w-[580px] touch-none" onPointerDown={() => setSelected(null)}>
            <canvas ref={canvas} width={SIZE} height={SIZE} className="pointer-events-none absolute inset-0 size-full" />
            {empty && <p className="pointer-events-none absolute inset-0 grid place-items-center mat-hint p-10 text-center font-diary text-[1.9rem] leading-snug">Lay a photo, some words<br />or a drawing on the mat.</p>}
            <div className="pointer-events-none absolute top-0 left-0 origin-top-left" style={{ width: SIZE, height: SIZE, transform: `scale(${scale})` }}>
              {tool === 'select' && s.layers.map((l) => (
                <TransformBox key={l.id} box={l} zoom={scale} uniform={l.type !== 'shape'} min={24} label={l.text ?? l.type} selected={selected === l.id} onSelect={() => setSelected(l.id)} onChange={(b: Box, done) => edit(l.id, b, done)} onDelete={() => drop(l.id)}><span /></TransformBox>
              ))}
            </div>
            {tool !== 'select' && <div data-testid="ink" className="absolute inset-0 cursor-crosshair touch-none" {...draw} />}
          </div>
          <div role="toolbar" aria-label="Sticker tools" className="studio-tools mx-auto mt-6 max-w-[580px]">
            <Tool label="Move" on={tool === 'select'} onClick={() => pick('select')}><MousePointer2 /></Tool>
            <Tool label="Photo" onClick={() => { pick('select'); file.current?.click(); }}><ImagePlus /></Tool>
            <Tool label="Words" onClick={() => { pick('select'); setSheet('text'); }}><Type /></Tool>
            <Tool label="Artwork" onClick={() => { pick('select'); setSheet('art'); }}><Flower2 /></Tool>
            <Tool label="Shape" onClick={() => { pick('select'); setSheet('shape'); }}><Shapes /></Tool>
            <Tool label="Pen" on={tool === 'pen'} onClick={() => pick('pen')}><PenLine /></Tool>
            <Tool label="Eraser" on={tool === 'erase'} onClick={() => pick('erase')}><Eraser /></Tool>
          </div>
        </div>

        <div className="grid content-start gap-6">
          {tool === 'pen' && <Panel title="Pen"><ColorPicker value={pen.color} onChange={(c) => c && setPen({ ...pen, color: c })} /><Range label="Thickness" min={3} max={60} value={pen.width} onChange={(width) => setPen({ ...pen, width })} /></Panel>}
          {tool === 'erase' && <Panel title="Eraser"><p className="text-sm text-muted">{target() ? 'Rubs out the selected piece, or the top one when nothing is selected.' : 'Add something first, then rub out the parts you do not want.'}</p><Range label="Size" min={8} max={110} value={eraser} onChange={setEraser} /></Panel>}
          {tool === 'select' && layer && (
            <Panel title={{ image: 'Photo', text: 'Words', emoji: 'Emoji', shape: 'Shape', draw: 'Drawing' }[layer.type]}>
              {layer.type === 'image' && (
                <>
                  <Button variant="line" onClick={() => setSheet('cut')}><Crop size={18} />Crop or cut out</Button>
                  <div>
                    <p className="mb-2 text-sm font-semibold">Cut to a shape</p>
                    <div className="grid grid-cols-5 gap-1.5">
                      <button type="button" aria-pressed={!layer.cut} onClick={() => setCut(null)} className={cx('h-12 rounded-[3px] text-xs font-semibold', !layer.cut ? 'bg-wash-primary outline-2 outline-primary-ink' : 'bg-wash')}>Whole</button>
                      {CUTS.map((c) => <ShapeButton key={c.id} shape={c} on={layer.cut === c.id} onClick={() => setCut(c.id)} />)}
                    </div>
                  </div>
                </>
              )}
              {layer.type === 'text' && (
                <>
                  <Textarea aria-label="Words" rows={2} className="!min-h-0" maxLength={120} value={layer.text} onChange={(e) => { const text = e.target.value || ' '; const m = measure(text, layer.font!); const h = (layer.h / layer.text!.split('\n').length) * text.split('\n').length; edit(layer.id, { text, h, w: (h * m.w) / m.h }); }} />
                  <Select aria-label="Font" value={ALL_WRITING_FONTS.find((f) => f.css === layer.font)?.id} onChange={(e) => { const font = fontCss(ALL_WRITING_FONTS, e.target.value); const m = measure(layer.text!, font); edit(layer.id, { font, w: (layer.h * m.w) / m.h }); }}>{ALL_WRITING_FONTS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select>
                </>
              )}
              {(layer.type === 'text' || layer.type === 'shape') && <ColorPicker value={layer.color!} onChange={(c) => c && edit(layer.id, { color: c })} />}
              {layer.type !== 'draw' && layer.type !== 'emoji' && (
                <>
                  <Range label="Border" min={0} max={26} value={layer.frame?.width ?? 0} onChange={(width) => edit(layer.id, { frame: width ? { color: layer.frame?.color ?? '#ffffff', width } : null })} />
                  {layer.frame && <ColorPicker label="Border colour" value={layer.frame.color} onChange={(color) => color && edit(layer.id, { frame: { ...layer.frame!, color } })} />}
                </>
              )}
              <div className="-ml-1 flex">
                <IconButton label="Bring to front" onClick={() => reorder(true)}><BringToFront size={19} /></IconButton>
                <IconButton label="Send to back" onClick={() => reorder(false)}><SendToBack size={19} /></IconButton>
                <IconButton label="Delete this piece" onClick={() => drop(layer.id)}><Trash2 size={19} /></IconButton>
              </div>
            </Panel>
          )}
          <Panel title="Sticker edge">
            <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Edge style">{EDGES.map((e) => <button key={e.id} type="button" className="edge-style" aria-pressed={(s.outline.style ?? 'plain') === e.id} onClick={() => change((x) => ({ ...x, outline: { ...x.outline, style: e.id, width: x.outline.width || 12 } }))}><EdgeIcon style={e.id} />{e.name}</button>)}</div>
            <Range label="Outline" min={0} max={30} value={s.outline.width} onChange={(width) => change((x) => ({ ...x, outline: { ...x.outline, width } }))} />
            {s.outline.width > 0 && <div className="flex flex-wrap items-center gap-2"><button type="button" className="chip" aria-pressed={s.outline.color === '#ffffff'} onClick={() => change((x) => ({ ...x, outline: { ...x.outline, color: '#ffffff' } }))}>White</button><label className="chip relative cursor-pointer"><span className="size-4 rounded-full border border-border" style={{ background: s.outline.color }} />Other colour<input type="color" className="absolute inset-0 cursor-pointer opacity-0" aria-label="Outline colour" value={s.outline.color} onChange={(e) => { const color = e.target.value; change((x) => ({ ...x, outline: { ...x.outline, color } })); }} /></label>
              {(s.outline.style === 'double' || s.outline.style === 'stitched') && <label className="chip relative cursor-pointer"><span className="size-4 rounded-full border border-border" style={{ background: s.outline.accent ?? '#b4503f' }} />{s.outline.style === 'double' ? 'Rim' : 'Thread'}<input type="color" className="absolute inset-0 cursor-pointer opacity-0" aria-label={s.outline.style === 'double' ? 'Rim colour' : 'Thread colour'} value={s.outline.accent ?? '#b4503f'} onChange={(e) => { const accent = e.target.value; change((x) => ({ ...x, outline: { ...x.outline, accent } })); }} /></label>}
            </div>}
          </Panel>
        </div>
      </div>
      <input ref={file} type="file" hidden accept={ACCEPT_IMAGES} onChange={(e) => { void addPicture(e.target.files?.[0]); e.target.value = ''; }} />
      {sheet === 'text' && <WordsSheet onAdd={(t, f, c) => addWords(t, f, c, 'text')} onClose={() => setSheet(null)} />}
      {sheet === 'art' && (
        <StickerPicker title="Add artwork" onClose={() => setSheet(null)} onPick={(id) => void addArt(id)}>
          <details className="border-t border-line pt-3"><summary className="aside cursor-pointer text-lg">Or use an emoji</summary>
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('emoji')).trim(); if (v) { addWords(v, EMOJI_FONT, '#000', 'emoji'); setSheet(null); } }}><Input name="emoji" aria-label="Any emoji" placeholder="Type or paste one" maxLength={16} /><Button type="submit">Add</Button></form>
          </details>
        </StickerPicker>
      )}
      {sheet === 'shape' && <Sheet title="Add a shape" onClose={() => setSheet(null)} width={420}><div className="grid grid-cols-4 gap-2">{STICKER_SHAPES.map((x) => <ShapeButton key={x.id} tall shape={x} onClick={() => { add({ type: 'shape', cut: x.id, color: pen.color, w: 260, h: 260 }); setSheet(null); }} />)}</div></Sheet>}
      {sheet === 'cut' && layer?.image && <CutSheet picture={pictures.current.get(layer.image)!} onClose={() => setSheet(null)} onDone={(pic) => { const id = newId(); const old = pictures.current.get(layer.image!)!; const k = Math.max(layer.w / old.width, layer.h / old.height); const side = Math.max(160, Math.max(pic.width, pic.height) * k) / Math.max(pic.width, pic.height); pictures.current.set(id, pic); edit(layer.id, { image: id, cut: null, erased: [], w: pic.width * side, h: pic.height * side }); }} />}
      {sheet === 'save' && <SaveSheet sticker={s} pictures={pictures.current} onClose={() => setSheet(null)} onSaved={() => { saved.current = true; void go('/create/stickers'); }} />}
    </div>
  );
}

/** Asks before a half-made sticker is lost, whether by closing the tab or by tapping another section. */
function useAskBeforeLeaving(unsaved: boolean, saved: RefObject<boolean>) {
  const go = useNavigate();
  useEffect(() => {
    if (!unsaved) return;
    const closing = (e: BeforeUnloadEvent) => { if (!saved.current) e.preventDefault(); };
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a[href]');
      if (!a || saved.current || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      void confirm({ title: 'Leave this sticker?', body: 'It has not been saved yet, so it will be lost.', confirm: 'Leave', danger: true }).then((yes) => yes && go(a.getAttribute('href')!));
    };
    window.addEventListener('beforeunload', closing);
    document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', closing); document.removeEventListener('click', click, true); };
  }, [unsaved, saved, go]);
}

const Panel = ({ title, children }: { title: string; children: ReactNode }) => <section className="grid gap-3.5"><h2 className="rubric">{title}</h2>{children}</section>;
const Range = ({ label, value, onChange, min, max }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number }) => <label className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-2 font-medium">{label}<input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>;
const Tool = ({ label, on, onClick, children }: { label: string; on?: boolean; onClick: () => void; children: ReactNode }) => <button type="button" aria-pressed={on} onClick={onClick} className="tool-btn">{children}{label}</button>;
/** A corner of a sticker, showing how its edge is finished. */
const EdgeIcon = ({ style }: { style: EdgeStyle }) => (
  <svg viewBox="0 0 48 40" className="h-9 w-12" fill="none" aria-hidden>
    <rect width="48" height="40" rx="3" fill="color-mix(in srgb, var(--primary) 62%, #35564c)" />
    {style === 'double' && <circle cx="24" cy="20" r="16.500" fill="var(--accent)" />}
    {style === 'scalloped' && Array.from({ length: 14 }, (_, i) => <circle key={i} cx={24 + 14 * Math.cos((i / 14) * 6.283)} cy={20 + 14 * Math.sin((i / 14) * 6.283)} r="3.300" fill="#fff" />)}
    <circle cx="24" cy="20" r="14" fill="#fff" />
    {style === 'stitched' && <circle cx="24" cy="20" r="11.500" stroke="var(--accent)" strokeWidth="1.500" strokeDasharray="3 2.400" />}
    <circle cx="24" cy="20" r={style === 'stitched' ? 8.5 : 10} fill="#dfae4e" />
  </svg>
);
const ShapeButton = ({ shape, on, tall, onClick }: { shape: { name: string; d: string }; on?: boolean; tall?: boolean; onClick: () => void }) => <button type="button" aria-label={shape.name} title={shape.name} aria-pressed={on} onClick={onClick} className={cx('grid place-items-center rounded-[3px] active:scale-95', tall ? 'h-20' : 'h-12', on ? 'bg-wash-primary outline-2 outline-primary-ink' : 'bg-wash')}><svg viewBox="0 0 100 100" className={tall ? 'size-12' : 'size-7'} fill="var(--primary-ink)"><path d={shape.d} /></svg></button>;

function WordsSheet({ onAdd, onClose }: { onAdd: (t: string, font: string, color: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [font, setFont] = useState('pacifico');
  const [color, setColor] = useState('#8a3b4c');
  return (
    <Sheet title="Add words" onClose={onClose} width={480}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const css = fontCss(ALL_WRITING_FONTS, font); void document.fonts.load(`40px ${css}`, text).finally(() => { onAdd(text.trim(), css, color); onClose(); }); }}>
        <Textarea autoFocus aria-label="Words" rows={2} maxLength={120} value={text} placeholder="Good day" className="!text-2xl" style={{ fontFamily: fontCss(ALL_WRITING_FONTS, font), color }} onChange={(e) => setText(e.target.value)} />
        <div className="flex flex-wrap gap-1.5">{ALL_WRITING_FONTS.map((f) => <button key={f.id} type="button" className="chip" aria-pressed={font === f.id} style={{ fontFamily: f.css }} onClick={() => setFont(f.id)}>{f.name}</button>)}</div>
        <ColorPicker value={color} onChange={(c) => c && setColor(c)} />
        <Button type="submit" disabled={!text.trim()} className="justify-self-end">Add</Button>
      </form>
    </Sheet>
  );
}

function SaveSheet({ sticker, pictures, onClose, onSaved }: { sticker: Sticker; pictures: Pictures; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Decorative');
  const [blob, setBlob] = useState<Blob | null>();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { void exportSticker(sticker, pictures).then(setBlob); }, [sticker, pictures]);
  useEffect(() => {
    if (!blob) return;
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  const submit = async () => {
    if (!blob) return;
    setBusy(true);
    try {
      const id = newId();
      await db().blobs.put({ id, blob });
      await create('customStickers', { id, name: name.trim(), category: category.trim() || 'Decorative', uploaded: false });
      toast('Sticker saved. It is in your sticker tray now.');
      onSaved();
    } catch (e) {
      toastError(e);
      setBusy(false);
    }
  };
  return (
    <Sheet title="Save sticker" onClose={onClose} width={440}>
      {blob === null ? <p className="pb-4">There is nothing visible on this sticker yet. Add something first.</p> : (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div className="mat mx-3 my-3 grid place-items-center p-5">{url && <img src={url} alt="Your sticker" className="size-44 object-contain" style={{ filter: 'drop-shadow(0 2px 3px #0004)' }} />}</div>
          <Field label="Name">{(id) => <Input id={id} autoFocus required maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <CollectionField value={category} onChange={setCategory} />
          <Button type="submit" busy={busy} disabled={!name.trim() || !blob} className="justify-self-end">Save sticker</Button>
        </form>
      )}
    </Sheet>
  );
}
