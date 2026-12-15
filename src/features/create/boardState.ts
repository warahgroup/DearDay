import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { toastError } from '@/app/ui';
import { patch } from '@/db/repo';
import type { Board } from '@/db/types';

/** Holds a board's contents with undo, and saves to this device shortly after each change. */
export function useDoc<T extends Board['doc']>(board: Board) {
  const [doc, setDoc] = useState(board.doc as T);
  const [status, setStatus] = useState<'saved' | 'saving'>('saved');
  const live = useRef(doc);
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const before = useRef<T | null>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    try {
      await patch('boards', board.id, { doc: live.current });
      if (!dirty.current) setStatus('saved');
    } catch (e) {
      dirty.current = true;
      toastError(e);
    }
  }, [board.id]);
  const show = useCallback((next: T) => {
    live.current = next;
    setDoc(next);
    dirty.current = true;
    setStatus('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 400);
  }, [flush]);
  /** done = false while something is still being dragged, so one drag is one undo step. */
  const change = useCallback((make: (d: T) => T, done = true) => {
    before.current ??= live.current;
    const next = make(live.current);
    if (done) {
      if (before.current !== next) { past.current = [...past.current.slice(-60), before.current]; future.current = []; }
      before.current = null;
    }
    show(next);
  }, [show]);
  const undo = useCallback(() => {
    const p = past.current.pop();
    if (p) { future.current.push(live.current); show(p); }
  }, [show]);
  const redo = useCallback(() => {
    const f = future.current.pop();
    if (f) { past.current.push(live.current); show(f); }
  }, [show]);

  // A newer copy from another device replaces this one only when nothing here is unsaved.
  useEffect(() => {
    if (dirty.current || JSON.stringify(board.doc) === JSON.stringify(live.current)) return;
    live.current = board.doc as T;
    setDoc(live.current);
  }, [board.doc]);
  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && void flush();
    const keys = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest('input, textarea, [contenteditable=true]')) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('keydown', keys);
    return () => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('keydown', keys); void flush(); };
  }, [flush, undo, redo]);
  return { doc, live, change, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0, status };
}

export interface ViewBox { x: number; y: number; z: number }
const clampZoom = (z: number) => Math.min(3, Math.max(0.2, z));

/** Drag to pan, pinch or Ctrl and scroll to zoom. */
export function usePanZoom(ref: RefObject<HTMLDivElement | null>, start: ViewBox = { x: 0, y: 0, z: 1 }) {
  const [view, setView] = useState(start);
  const now = useRef(view);
  now.current = view;
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    const r = ref.current!.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - r.left;
    const py = (cy ?? r.top + r.height / 2) - r.top;
    setView((v) => { const z = clampZoom(v.z * factor); return { z, x: px - ((px - v.x) / v.z) * z, y: py - ((py - v.y) / v.z) * z }; });
  }, [ref]);
  useEffect(() => {
    const el = ref.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.008), e.clientX, e.clientY);
      else setView((v) => ({ ...v, x: v.x - (e.shiftKey ? e.deltaY : e.deltaX), y: v.y - (e.shiftKey ? 0 : e.deltaY) }));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [ref, zoomAt]);

  const pan = {
    onPointerDown: (e: PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); },
    onPointerMove: (e: PointerEvent) => {
      const f = fingers.current;
      const old = f.get(e.pointerId);
      if (!old) return;
      const other = [...f].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const was = Math.hypot(old.x - other.x, old.y - other.y) || 1;
        zoomAt(Math.hypot(e.clientX - other.x, e.clientY - other.y) / was, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
      } else setView((v) => ({ ...v, x: v.x + e.clientX - old.x, y: v.y + e.clientY - old.y }));
      f.set(e.pointerId, { x: e.clientX, y: e.clientY });
    },
    onPointerUp: (e: PointerEvent) => void fingers.current.delete(e.pointerId),
    onPointerCancel: (e: PointerEvent) => void fingers.current.delete(e.pointerId),
  };
  const toWorld = (clientX: number, clientY: number) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: (clientX - r.left - now.current.x) / now.current.z, y: (clientY - r.top - now.current.y) / now.current.z };
  };
  const centre = () => { const r = ref.current!.getBoundingClientRect(); return toWorld(r.left + r.width / 2, r.top + r.height / 2); };
  const fit = (box: { x: number; y: number; w: number; h: number } | null) => {
    const r = ref.current!.getBoundingClientRect();
    if (!box || !box.w) return setView({ x: r.width / 2, y: r.height / 2, z: 1 });
    const z = clampZoom(Math.min(1.2, (r.width - 70) / box.w, (r.height - 110) / box.h));
    setView({ z, x: r.width / 2 - (box.x + box.w / 2) * z, y: r.height / 2 - (box.y + box.h / 2) * z });
  };
  return { view, setView, zoomAt, pan, toWorld, centre, fit };
}
