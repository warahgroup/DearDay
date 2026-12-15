import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button, Segmented, Sheet } from '@/components/ui';
import { crop, lasso } from './stickerCanvas';

type Pt = [number, number];
const FULL = { x: 0, y: 0, w: 1, h: 1 };

/** Crop to a rectangle, or draw around the part to keep. Cutting is done by hand, nothing is guessed. */
export function CutSheet({ picture, onDone, onClose }: { picture: HTMLCanvasElement; onDone: (c: HTMLCanvasElement) => void; onClose: () => void }) {
  const [mode, setMode] = useState<'crop' | 'cut'>('crop');
  const [rect, setRect] = useState(FULL);
  const [line, setLine] = useState<Pt[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const grab = useRef<{ kind: 'move' | 'corner'; ox: number; oy: number } | null>(null);
  useEffect(() => {
    const c = view.current!;
    c.width = picture.width;
    c.height = picture.height;
    c.getContext('2d')!.drawImage(picture, 0, 0);
  }, [picture]);
  const at = (e: PointerEvent): Pt => {
    const r = box.current!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const down = (e: PointerEvent) => {
    if (!e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = at(e);
    if (mode === 'cut') { grab.current = { kind: 'move', ox: 0, oy: 0 }; return setLine([[x, y]]); }
    const r = box.current!.getBoundingClientRect();
    const corner = [[rect.x, rect.y], [rect.x + rect.w, rect.y], [rect.x, rect.y + rect.h], [rect.x + rect.w, rect.y + rect.h]].findIndex(([cx, cy]) => Math.hypot((cx - x) * r.width, (cy - y) * r.height) < 34);
    // The opposite corner stays put while this one moves.
    if (corner >= 0) grab.current = { kind: 'corner', ox: corner % 2 ? rect.x : rect.x + rect.w, oy: corner > 1 ? rect.y : rect.y + rect.h };
    else if (x > rect.x && x < rect.x + rect.w && y > rect.y && y < rect.y + rect.h) grab.current = { kind: 'move', ox: x - rect.x, oy: y - rect.y };
    else grab.current = { kind: 'corner', ox: x, oy: y };
  };
  const move = (e: PointerEvent) => {
    const g = grab.current;
    if (!g) return;
    const [x, y] = at(e);
    if (mode === 'cut') return setLine((l) => [...l, [x, y]]);
    if (g.kind === 'move') return setRect((r) => ({ ...r, x: Math.min(1 - r.w, Math.max(0, x - g.ox)), y: Math.min(1 - r.h, Math.max(0, y - g.oy)) }));
    setRect({ x: Math.min(x, g.ox), y: Math.min(y, g.oy), w: Math.max(0.04, Math.abs(x - g.ox)), h: Math.max(0.04, Math.abs(y - g.oy)) });
  };
  const square = () => {
    const px = Math.min(picture.width, picture.height);
    const w = px / picture.width;
    const h = px / picture.height;
    setRect({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
  };
  const drawn = line.length > 12;
  const d = mode === 'crop' ? `M${rect.x} ${rect.y}h${rect.w}v${rect.h}h${-rect.w}Z` : drawn ? `M${line.map((p) => p.join(' ')).join('L')}Z` : '';
  return (
    <Sheet
      title="Trim picture" onClose={onClose} width={620}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={mode === 'cut' && !drawn} onClick={() => { onDone(mode === 'crop' ? crop(picture, rect) : lasso(picture, line)); onClose(); }}>{mode === 'crop' ? 'Crop' : 'Cut it out'}</Button></>}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented label="How to trim" value={mode} onChange={setMode} options={[{ id: 'crop', label: 'Crop' }, { id: 'cut', label: 'Cut out by hand' }]} />
        {mode === 'crop' ? <div><Button small variant="ghost" onClick={square}>Square</Button><Button small variant="ghost" onClick={() => setRect(FULL)}>Whole picture</Button></div> : drawn && <Button small variant="ghost" onClick={() => setLine([])}>Start again</Button>}
      </div>
      <p className="mb-3 text-sm text-muted">{mode === 'crop' ? 'Drag a corner, or drag inside to move the frame.' : drawn ? 'Happy with the line? Cut it out, or draw it again.' : 'Draw one line all the way around what you want to keep.'}</p>
      <div ref={box} data-testid="cut-area" className="relative mx-auto w-fit cursor-crosshair touch-none overflow-hidden rounded-[3px] bg-wash select-none" onPointerDown={down} onPointerMove={move} onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}>
        <canvas ref={view} className="block max-h-[52vh] max-w-full" />
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
          {d && <path d={`M0 0H1V1H0Z${d}`} fillRule="evenodd" fill="#0009" />}
          <path d={d || (line.length ? `M${line.map((p) => p.join(' ')).join('L')}` : '')} fill="none" stroke="#fff" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        </svg>
        {mode === 'crop' && [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => <span key={`${i}${j}`} aria-hidden className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-3 border-white bg-button" style={{ left: `${(rect.x + i * rect.w) * 100}%`, top: `${(rect.y + j * rect.h) * 100}%` }} />)}
      </div>
    </Sheet>
  );
}
