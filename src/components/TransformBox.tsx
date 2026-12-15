import { Trash2 } from 'lucide-react';
import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { cx } from './ui';

export interface Box { x: number; y: number; w: number; h: number; r: number }

interface Props {
  box: Box;
  label: string;
  /** Screen pixels per unit, for boards that zoom. */
  zoom?: number;
  selected: boolean;
  onSelect: () => void;
  /** Called while moving with done = false, then once with done = true. */
  onChange: (box: Box, done: boolean) => void;
  onDelete: () => void;
  onOpen?: () => void;
  /** Keeps the proportions when resizing. */
  uniform?: boolean;
  min?: number;
  locked?: boolean;
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
}

/** Anything that can be picked up, moved, sized and turned: diary stickers and board items. */
export function TransformBox({ box, label, zoom = 1, selected, onSelect, onChange, onDelete, onOpen, uniform, min = 24, locked, children, style, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const live = useRef(box);
  const busy = useRef(false);

  const track = (e: PointerEvent, move: (ev: globalThis.PointerEvent, start: Box) => Box) => {
    if (busy.current || e.button > 0) return;
    e.preventDefault();
    e.stopPropagation();
    busy.current = true;
    const start = box;
    const el = e.currentTarget as HTMLElement;
    const id = e.pointerId;
    let moved = false;
    el.setPointerCapture(id);
    const onMove = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== id) return;
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 3) return;
      moved = true;
      live.current = move(ev, start);
      onChange(live.current, false);
    };
    const onEnd = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== id) return;
      busy.current = false;
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onEnd);
      el.removeEventListener('pointercancel', onEnd);
      if (moved) onChange(live.current, true);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onEnd);
    el.addEventListener('pointercancel', onEnd);
  };
  const centre = () => {
    const r = ref.current!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  const drag = (e: PointerEvent) => {
    onSelect();
    ref.current?.focus({ preventScroll: true });
    track(e, (ev, s) => ({ ...s, x: s.x + (ev.clientX - e.clientX) / zoom, y: s.y + (ev.clientY - e.clientY) / zoom }));
  };
  const resize = (e: PointerEvent) => {
    const c = centre();
    const from = Math.hypot(e.clientX - c.x, e.clientY - c.y) || 1;
    track(e, (ev, s) => {
      let w: number;
      let h: number;
      if (uniform) {
        const k = Math.max(min / Math.min(s.w, s.h), Math.hypot(ev.clientX - c.x, ev.clientY - c.y) / from);
        w = s.w * k;
        h = s.h * k;
      } else {
        const a = (-s.r * Math.PI) / 180;
        const dx = (ev.clientX - c.x) / zoom;
        const dy = (ev.clientY - c.y) / zoom;
        w = Math.max(min, Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) * 2);
        h = Math.max(min, Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) * 2);
      }
      return { ...s, w, h, x: s.x + (s.w - w) / 2, y: s.y + (s.h - h) / 2 };
    });
  };
  const turn = (e: PointerEvent) => {
    const c = centre();
    track(e, (ev, s) => {
      const deg = (Math.atan2(ev.clientY - c.y, ev.clientX - c.x) * 180) / Math.PI + 90;
      const snapped = Math.abs(deg % 45) < 3 || Math.abs(deg % 45) > 42 ? Math.round(deg / 45) * 45 : deg;
      return { ...s, r: Math.round(snapped) };
    });
  };
  const key = (e: KeyboardEvent) => {
    if (e.target !== ref.current || locked) return;
    const step = e.shiftKey ? 20 : 4;
    const grow = (k: number) => ({ ...box, w: box.w * k, h: box.h * k, x: box.x - (box.w * (k - 1)) / 2, y: box.y - (box.h * (k - 1)) / 2 });
    const next: Record<string, () => Box> = {
      ArrowLeft: () => ({ ...box, x: box.x - step }), ArrowRight: () => ({ ...box, x: box.x + step }),
      ArrowUp: () => ({ ...box, y: box.y - step }), ArrowDown: () => ({ ...box, y: box.y + step }),
      '[': () => ({ ...box, r: box.r - 5 }), ']': () => ({ ...box, r: box.r + 5 }),
      '+': () => grow(1.08), '=': () => grow(1.08), '-': () => (Math.min(box.w, box.h) > min ? grow(0.93) : box),
    };
    if (next[e.key]) { e.preventDefault(); e.stopPropagation(); onChange(next[e.key](), true); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); onDelete(); }
    else if (e.key === 'Enter' && onOpen) { e.preventDefault(); onOpen(); }
  };

  const k = 1 / zoom;
  const handle = 'absolute grid size-7 place-items-center rounded-full border-2 border-page bg-button text-on-button shadow-(--sh-1) touch-none';
  return (
    <div
      ref={ref} tabIndex={locked ? -1 : 0} role="group" aria-label={`${label}. Arrow keys move, plus and minus resize, brackets turn, Delete removes.`}
      className={cx('absolute touch-none outline-none', !locked && 'pointer-events-auto cursor-grab active:cursor-grabbing', className)}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h, rotate: `${box.r}deg`, ...style }}
      onPointerDown={locked ? undefined : drag} onFocus={(e) => { if (e.target === ref.current && !locked) onSelect(); }} onKeyDown={key} onDoubleClick={onOpen}
    >
      {children}
      {selected && !locked && (
        <>
          <span aria-hidden className="pointer-events-none absolute rounded-[3px]" style={{ inset: -5 * k, outline: `${2 * k}px solid var(--accent-ink)` }} />
          <button type="button" aria-label="Remove" className={cx(handle, 'bg-danger text-page')} style={{ left: 0, top: 0, transform: `translate(-65%, -65%) scale(${k})` }} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onDelete(); }}><Trash2 size={13} /></button>
          <span aria-hidden className={cx(handle, 'cursor-nwse-resize')} style={{ right: 0, bottom: 0, transform: `translate(65%, 65%) scale(${k})` }} onPointerDown={resize}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M1 1l10 10M11 5v6H5M1 7V1h6" /></svg>
          </span>
          <span aria-hidden className={cx(handle, 'cursor-grab')} style={{ right: 0, top: 0, transform: `translate(65%, -65%) scale(${k})` }} onPointerDown={turn}>
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 7a5 5 0 1 1-1.500-3.500M12 1v3H9" /></svg>
          </span>
        </>
      )}
    </div>
  );
}
