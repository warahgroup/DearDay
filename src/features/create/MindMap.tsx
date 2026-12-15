import { GitBranch, Link2, Maximize, Minus, Network, Pencil, Plus, Redo2, Send, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { CSSProperties } from 'react';
import { toast } from '@/app/ui';
import { cx, IconButton } from '@/components/ui';
import { SWATCHES } from '@/db/defaults';
import { newId } from '@/db/repo';
import type { Board, MindDoc, MindNode } from '@/db/types';
import { inkOn } from '@/lib/theme';
import { useDoc, usePanZoom } from './boardState';
import { Hint, ToolButton } from './CanvasBoard';
import { Convert, ideaFrom } from './Convert';
import { branch, childrenOf, nodeWidth, spotFor, tidy } from './mindLayout';
import { BOARD_BACKGROUNDS } from './templates';

const BRANCH_COLORS = ['#c2553f', '#d98a2b', '#5d7a34', '#2c7f74', '#4c5fa8', '#7a569c', '#a8466b'];

export function MindMap({ board }: { board: Board }) {
  const area = useRef<HTMLDivElement>(null);
  const { doc, live, change, undo, redo, canUndo, canRedo, status } = useDoc<MindDoc>(board);
  const { view, zoomAt, pan, fit } = usePanZoom(area);
  const root = doc.nodes.find((n) => !n.parentId);
  const [selected, setSelected] = useState<string | null>(root?.id ?? null);
  const [editing, setEditing] = useState<string | null>(null);
  const [linking, setLinking] = useState<string | null>(null);
  const [converting, setConverting] = useState<MindNode | null>(null);
  const node = doc.nodes.find((n) => n.id === selected);
  const link = doc.links.find((l) => l.id === selected);
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const bg = BOARD_BACKGROUNDS.find((b) => b.id === board.background) ?? BOARD_BACKGROUNDS[0];
  const chalk = board.background === 'chalk';

  const frame = () => {
    const ns = live.current.nodes;
    if (ns.length < 2) return fit(null);
    const x = Math.min(...ns.map((n) => n.x - nodeWidth(n) / 2));
    const y = Math.min(...ns.map((n) => n.y - 30));
    fit({ x, y, w: Math.max(...ns.map((n) => n.x + nodeWidth(n) / 2)) - x, h: Math.max(...ns.map((n) => n.y + 30)) - y });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(frame, []);
  useEffect(() => {
    if (selected && !editing) document.getElementById(`mind-${selected}`)?.focus({ preventScroll: true });
  }, [selected, editing]);

  const addChild = (parentId: string) => {
    const d = live.current;
    const parent = d.nodes.find((n) => n.id === parentId)!;
    const n: MindNode = { id: newId(), parentId, text: '', ...spotFor(d, parent), color: parent.parentId ? parent.color : BRANCH_COLORS[childrenOf(d.nodes, parentId).length % BRANCH_COLORS.length] };
    change((x) => ({ ...x, nodes: [...x.nodes, n] }));
    setSelected(n.id);
    setEditing(n.id);
  };
  const addNext = (n: MindNode) => addChild(n.parentId ?? n.id);
  const drop = (id: string) => {
    if (id === root?.id) return toast('The central topic stays. Delete the whole map from its menu.');
    const gone = branch(live.current.nodes, id);
    const parent = byId.get(id)?.parentId ?? null;
    change((d) => ({ nodes: d.nodes.filter((n) => !gone.has(n.id)), links: d.links.filter((l) => l.id !== id && !gone.has(l.from) && !gone.has(l.to)) }));
    if (gone.size > 1) toast(`Deleted this idea and ${gone.size - 1} below it.`, { action: { label: 'Undo', run: undo } });
    setSelected(parent);
  };
  const finish = (id: string) => {
    setEditing(null);
    const n = live.current.nodes.find((x) => x.id === id);
    if (n && !n.text.trim() && n.parentId && !childrenOf(live.current.nodes, id).length) {
      change((d) => ({ ...d, nodes: d.nodes.filter((x) => x.id !== id) }));
      setSelected(n.parentId);
    } else change((d) => d);
  };
  const tap = (id: string) => {
    if (!linking) return setSelected(id);
    if (linking !== id && !doc.links.some((l) => (l.from === linking && l.to === id) || (l.from === id && l.to === linking))) change((d) => ({ ...d, links: [...d.links, { id: newId(), from: linking, to: id }] }));
    setLinking(null);
  };
  const drag = (e: PointerEvent, id: string) => {
    e.stopPropagation();
    if (editing === id || e.button > 0) return;
    tap(id);
    if (linking) return;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const moving = branch(live.current.nodes, id);
    let last = { x: e.clientX, y: e.clientY };
    let moved = false;
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== e.pointerId || (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4)) return;
      moved = true;
      const dx = (ev.clientX - last.x) / view.z;
      const dy = (ev.clientY - last.y) / view.z;
      last = { x: ev.clientX, y: ev.clientY };
      change((d) => ({ ...d, nodes: d.nodes.map((n) => (moving.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n)) }), false);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      if (moved) change((d) => d);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };
  const keys = (e: KeyboardEvent, n: MindNode) => {
    if (editing || e.target !== e.currentTarget) return;
    const done = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Enter' && e.ctrlKey) { done(); addChild(n.id); }
    else if (e.key === 'Enter' && e.shiftKey) { done(); addNext(n); }
    else if (e.key === 'Enter' || e.key === 'F2') { done(); setEditing(n.id); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { done(); drop(n.id); }
    else if (e.key.startsWith('Arrow')) {
      const step = e.shiftKey ? 24 : 6;
      const by = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, number[]>)[e.key];
      done();
      const moving = branch(live.current.nodes, n.id);
      change((d) => ({ ...d, nodes: d.nodes.map((m) => (moving.has(m.id) ? { ...m, x: m.x + by[0], y: m.y + by[1] } : m)) }));
    }
  };
  const recolor = (color: string) => {
    if (!node) return;
    const set = node.parentId ? branch(doc.nodes, node.id) : new Set([node.id]);
    change((d) => ({ ...d, nodes: d.nodes.map((n) => (set.has(n.id) ? { ...n, color } : n)) }));
  };
  const removeSelected = () => {
    if (link) { change((d) => ({ ...d, links: d.links.filter((l) => l.id !== link.id) })); setSelected(null); } else if (node) drop(node.id);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={area} className="relative min-h-0 flex-1 touch-none overflow-hidden" style={{ ...bg.css, backgroundPosition: `${view.x}px ${view.y}px` }}>
        <div className="absolute inset-0 cursor-grab active:cursor-grabbing" {...pan} onPointerDown={(e) => { setSelected(null); setLinking(null); pan.onPointerDown(e); }} />
        <div className="pointer-events-none absolute top-0 left-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
          <svg className="absolute overflow-visible" width="1" height="1">
            {doc.nodes.map((n) => {
              const p = byId.get(n.parentId ?? '');
              if (!p) return null;
              const m = (p.x + n.x) / 2;
              return <path key={n.id} d={`M${p.x} ${p.y}C${m} ${p.y} ${m} ${n.y} ${n.x} ${n.y}`} fill="none" stroke={n.color} strokeWidth={p.parentId ? 3 : 4.5} strokeLinecap="round" />;
            })}
            {doc.links.map((l) => {
              const a = byId.get(l.from);
              const b = byId.get(l.to);
              if (!a || !b) return null;
              const d = `M${a.x} ${a.y}Q${(a.x + b.x) / 2 + (b.y - a.y) * 0.25} ${(a.y + b.y) / 2 - (b.x - a.x) * 0.25} ${b.x} ${b.y}`;
              return (
                <g key={l.id}>
                  <path d={d} fill="none" stroke={chalk ? '#e8e6da' : 'var(--muted)'} strokeWidth={selected === l.id ? 4 : 2.5} strokeDasharray="2 8" strokeLinecap="round" />
                  <path d={d} fill="none" stroke="transparent" strokeWidth={20} className="pointer-events-auto cursor-pointer" onPointerDown={(e) => { e.stopPropagation(); setSelected(l.id); }} />
                </g>
              );
            })}
          </svg>
          {doc.nodes.map((n) => {
            const central = !n.parentId;
            return (
              <div
                key={n.id} id={`mind-${n.id}`} role="button" tabIndex={0} aria-pressed={selected === n.id} aria-label={`${central ? 'Central topic' : 'Idea'}: ${n.text || 'empty'}. Enter edits, Control and Enter adds a branch.`}
                className={cx('pointer-events-auto absolute flex max-w-[260px] min-w-[84px] -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center text-center outline-none select-none', 'idea', central && 'central')}
                style={{ left: n.x, top: n.y, width: 'max-content', '--ink': n.color, color: central ? inkOn(n.color) : undefined, ...((linking === n.id || selected === n.id) && { outline: `${linking === n.id ? 4 : 2.5}px solid var(--accent-ink)`, outlineOffset: 5 }) } as CSSProperties}
                onPointerDown={(e) => drag(e, n.id)} onDoubleClick={() => setEditing(n.id)} onKeyDown={(e) => keys(e, n)}
              >
                {editing === n.id ? (
                  <input
                    autoFocus aria-label="Idea" maxLength={140} value={n.text} className="field-sizing-content max-w-[220px] min-w-[70px] bg-transparent text-center outline-none"
                    onPointerDown={(e) => e.stopPropagation()} onBlur={() => finish(n.id)}
                    onChange={(e) => change((d) => ({ ...d, nodes: d.nodes.map((x) => (x.id === n.id ? { ...x, text: e.target.value } : x)) }), false)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.currentTarget.blur(); }
                      if (e.key === 'Tab' && n.text.trim()) { e.preventDefault(); e.currentTarget.blur(); addChild(n.id); }
                    }}
                  />
                ) : <span className="break-words">{n.text || 'New idea'}</span>}
                {selected === n.id && !editing && !linking && (
                  <button type="button" tabIndex={-1} aria-label="Add a branch" className="absolute top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-button text-on-button active:scale-95" style={root && n.x < root.x ? { left: -48 } : { right: -48 }} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); addChild(n.id); }}><Plus size={19} /></button>
                )}
              </div>
            );
          })}
        </div>
        {linking && <Hint>Tap the idea to connect to.</Hint>}
        <p role="status" className="board-status">{status === 'saved' ? 'Saved' : 'Saving…'}</p>
        <div className="absolute bottom-3 left-3 board-panel flex items-center">
          <IconButton small label="Zoom out" onClick={() => zoomAt(0.8)}><Minus size={16} /></IconButton>
          <button type="button" className="tnum w-12 text-sm font-semibold" aria-label="Actual size" onClick={() => zoomAt(1 / view.z)}>{Math.round(view.z * 100)}%</button>
          <IconButton small label="Zoom in" onClick={() => zoomAt(1.25)}><Plus size={16} /></IconButton>
          <IconButton small label="Fit everything" onClick={frame}><Maximize size={15} /></IconButton>
        </div>
        {node && !editing && !linking && (
          <div role="group" aria-label="Branch colour" className="no-bar absolute top-3 left-3 flex max-w-[calc(100%-110px)] gap-1.5 overflow-x-auto board-panel p-2" style={{ boxShadow: 'var(--sh-2)' }}>
            {SWATCHES.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={node.color === c} className="size-6 shrink-0 rounded-full" style={{ background: c, outline: node.color === c ? '2px solid var(--primary-ink)' : undefined, outlineOffset: 1 }} onClick={() => recolor(c)} />)}
          </div>
        )}
      </div>
      <div role="toolbar" aria-label="Mind map tools" className="no-bar flex shrink-0 items-center gap-0.5 overflow-x-auto border-t border-border bg-page px-2 py-1 lg:justify-center lg:rounded-br-[8px]">
        <ToolButton label="Branch" disabled={!node} onClick={() => node && addChild(node.id)}><GitBranch /></ToolButton>
        <ToolButton label="Beside" disabled={!node?.parentId} onClick={() => node && addNext(node)}><Plus /></ToolButton>
        <ToolButton label="Edit" disabled={!node} onClick={() => node && setEditing(node.id)}><Pencil /></ToolButton>
        <ToolButton label="Connect" disabled={!node} on={!!linking} onClick={() => setLinking(linking ? null : node!.id)}><Link2 /></ToolButton>
        <ToolButton label="Copy to" disabled={!node?.text.trim()} onClick={() => node && setConverting(node)}><Send /></ToolButton>
        <ToolButton label="Delete" disabled={!link && !node?.parentId} onClick={removeSelected}><Trash2 /></ToolButton>
        <span aria-hidden className="mx-1 h-8 w-px shrink-0 bg-border" />
        <ToolButton label="Tidy" onClick={() => { change(tidy); requestAnimationFrame(frame); }}><Network /></ToolButton>
        <ToolButton label="Undo" disabled={!canUndo} onClick={undo}><Undo2 /></ToolButton>
        <ToolButton label="Redo" disabled={!canRedo} onClick={redo}><Redo2 /></ToolButton>
      </div>
      {converting && <Convert idea={{ ...ideaFrom(converting.text), text: childrenOf(doc.nodes, converting.id).map((c) => c.text).filter(Boolean).join('\n') }} onClose={() => setConverting(null)} />}
    </div>
  );
}
