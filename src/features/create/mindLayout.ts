import type { MindDoc, MindNode } from '@/db/types';

export const childrenOf = (nodes: MindNode[], id: string) => nodes.filter((n) => n.parentId === id);
/** A node and everything that grows from it. */
export function branch(nodes: MindNode[], id: string): Set<string> {
  const out = new Set([id]);
  for (const c of childrenOf(nodes, id)) for (const x of branch(nodes, c.id)) out.add(x);
  return out;
}
export const nodeWidth = (n: MindNode) => Math.min(230, Math.max(90, n.text.length * 8.6 + 44));
const ROW = 66;

/** Puts the topic in the middle, with branches balanced on the right and left. */
export function tidy(doc: MindDoc): MindDoc {
  const root = doc.nodes.find((n) => !n.parentId);
  if (!root) return doc;
  const at = new Map<string, { x: number; y: number }>([[root.id, { x: 0, y: 0 }]]);
  const height = (id: string): number => Math.max(ROW, childrenOf(doc.nodes, id).reduce((s, c) => s + height(c.id), 0));
  const lay = (list: MindNode[], x: number, dir: 1 | -1) => {
    let y = -list.reduce((s, c) => s + height(c.id), 0) / 2;
    const place = (n: MindNode, px: number, top: number) => {
      const h = height(n.id);
      at.set(n.id, { x: px, y: top + h / 2 });
      const kids = childrenOf(doc.nodes, n.id);
      let t = top + (h - kids.reduce((s, c) => s + height(c.id), 0)) / 2;
      for (const k of kids) { place(k, px + dir * 250, t); t += height(k.id); }
    };
    for (const n of list) { place(n, x, y); y += height(n.id); }
  };
  const top = childrenOf(doc.nodes, root.id);
  const total = top.reduce((s, c) => s + height(c.id), 0);
  const right: MindNode[] = [];
  const left: MindNode[] = [];
  let used = 0;
  for (const n of top) { if (top.length < 3 || used < total / 2) { right.push(n); used += height(n.id); } else left.push(n); }
  lay(right, 260, 1);
  lay(left.reverse(), -260, -1);
  return { ...doc, nodes: doc.nodes.map((n) => ({ ...n, ...at.get(n.id) })) };
}

/** Where a new branch goes without covering its siblings. */
export function spotFor(doc: MindDoc, parent: MindNode): { x: number; y: number } {
  const grand = doc.nodes.find((n) => n.id === parent.parentId);
  const kids = childrenOf(doc.nodes, parent.id);
  const dir = grand ? (parent.x >= grand.x ? 1 : -1) : kids.filter((k) => k.x > parent.x).length <= kids.filter((k) => k.x < parent.x).length ? 1 : -1;
  const x = parent.x + dir * 250;
  for (let i = 0; i < 200; i++) {
    const y = parent.y + Math.ceil(i / 2) * ROW * (i % 2 ? 1 : -1);
    if (!doc.nodes.some((n) => Math.abs(n.x - x) < 190 && Math.abs(n.y - y) < ROW - 8)) return { x, y };
  }
  return { x, y: parent.y };
}
