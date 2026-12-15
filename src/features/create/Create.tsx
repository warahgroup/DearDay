import { MoreHorizontal, Pencil, Scissors, ShoppingBag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { confirm, toast } from '@/app/ui';
import { Button, Field, IconButton, Input, Menu, MenuItem, PageHead, Sheet } from '@/components/ui';
import { useAll, useSettings } from '@/db/hooks';
import { create, newId, patch, remove, restore } from '@/db/repo';
import type { Board, BoardKind, CanvasDoc, MindDoc } from '@/db/types';
import { RenameSheet } from '@/features/diary/Attachments';
import { CoverFace, type Binding } from '@/features/diary/book/covers';
import { Sticker, stickerUrl } from '@/features/stickers/library';
import { relativeDay, localDateOf } from '@/lib/dates';
import { ALL_WRITING_FONTS, fontCss } from '@/lib/theme';
import { BOARD, BOARD_BACKGROUNDS, MOODBOARD_TEMPLATES } from './templates';

const KINDS: { kind: BoardKind; name: string; text: string; tilt: string }[] = [
  { kind: 'canvas', name: 'Canvas', text: 'Sticky notes, drawings and links on an endless page.', tilt: '-0.9deg' },
  { kind: 'mindmap', name: 'Mind map', text: 'Start with one topic and branch out.', tilt: '0.7deg' },
  { kind: 'moodboard', name: 'Moodboard', text: 'Pictures, words and stickers for a trip, a room or a goal.', tilt: '-0.5deg' },
];
/** The notebook on the worktable is bound like a composition book, in the cloth of the chosen theme. */
const useNotebookCover = (): Binding => ({ name: 'Notebook', color: useSettings().customPalette ? '#5a3a32' : '#3b3f52', cover: 'marbled', foil: null, stickerId: null, ribbon: null });
const kindName = { canvas: 'Canvas', moodboard: 'Moodboard', mindmap: 'Mind map' };

export function Create() {
  const boards = useAll('boards') ?? [];
  const notes = useAll('notes') ?? [];
  const cover = useNotebookCover();
  const [making, setMaking] = useState<BoardKind | null>(null);
  const [renaming, setRenaming] = useState<Board | null>(null);
  const drop = async (b: Board) => {
    if (!(await confirm({ title: `Delete “${b.title}”?`, confirm: 'Delete', danger: true }))) return;
    await remove('boards', b.id);
    toast('Deleted.', { action: { label: 'Undo', run: () => void restore('boards', b.id) } });
  };
  return (
    <>
      <PageHead title="Create" sub="Space to think. Everything here works offline and stays yours." />
      <div className="worktable">
        <Link to="/create/notebook" className="work-book">
          <span className="cover"><CoverFace book={cover} /></span>
          <span className="block">
            <span className="block font-heading text-[1.6rem] leading-tight text-primary-ink">Notebook</span>
            <span className="mt-1 block leading-snug">Folders, checklists and tags for ideas that like to be tidy.</span>
            <span className="aside mt-2 block">{notes.length ? `${notes.length} ${notes.length === 1 ? 'note' : 'notes'} inside` : 'Start the first note'}</span>
          </span>
        </Link>
        <div className="work-papers">
          {KINDS.map((k) => (
            <button key={k.kind} type="button" onClick={() => setMaking(k.kind)} className="work-paper" style={{ rotate: k.tilt }}>
              <Scene kind={k.kind} />
              <span className="words"><span className="block font-heading text-[1.4rem] leading-tight text-primary-ink">New {k.name.toLowerCase()}</span><span className="mt-1 block leading-snug text-muted">{k.text}</span></span>
            </button>
          ))}
        </div>
      </div>

      {boards.length > 0 && (
        <section className="mt-10">
          <h2 className="rubric mb-4 min-w-0 flex-1">Your boards</h2>
          <div className="grid grid-cols-2 gap-x-5 gap-y-7 pt-2 md:grid-cols-3 xl:grid-cols-4">
            {[...boards].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((b) => (
              <div key={b.id} className="pinned">
                <span className="tape" />
                <Link to={`/create/board/${b.id}`} className="block">
                  <BoardPreview board={b} />
                  <span className="block truncate px-2 pt-2.5 font-heading text-[1.2rem] text-primary-ink">{b.title}</span>
                  <span className="aside block px-2 pb-3 leading-tight">{kindName[b.kind]}, {relativeDay(localDateOf(b.updatedAt)).toLowerCase()}</span>
                </Link>
                <div className="absolute right-1 bottom-1.5">
                  <Menu trigger={(p) => <IconButton small label={`Options for ${b.title}`} {...p}><MoreHorizontal size={18} /></IconButton>}>
                    {(close) => <><MenuItem icon={<Pencil size={17} />} onClick={() => { close(); setRenaming(b); }}>Rename</MenuItem><MenuItem danger icon={<Trash2 size={17} />} onClick={() => { close(); void drop(b); }}>Delete</MenuItem></>}
                  </Menu>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-12">
        <h2 className="rubric mb-5 min-w-0 flex-1">Stickers</h2>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
          <div className="flex -space-x-3">{['free:camera', 'free:tulip', 'free:mango', 'free:moon'].map((s, i) => <Sticker key={s} id={s} size={78} alt="" style={{ rotate: `${[-8, 4, -3, 9][i]}deg` }} />)}</div>
          <p className="min-w-52 flex-1 text-[1.08rem] leading-snug">Cut one out of a photo, draw your own, or open a new pack.</p>
          <div className="flex flex-wrap gap-2">
            <Link to="/create/stickers/new" className="btn btn-solid"><Scissors size={18} />Make a sticker</Link>
            <Link to="/create/stickers" className="btn btn-line">My stickers</Link>
            <Link to="/shop" className="btn btn-line"><ShoppingBag size={18} />Shop</Link>
          </div>
        </div>
      </section>
      {making && <NewBoard kind={making} onClose={() => setMaking(null)} />}
      {renaming && <RenameSheet title="Rename board" value={renaming.title} onClose={() => setRenaming(null)} onSave={(title) => title && patch('boards', renaming.id, { title })} />}
    </>
  );
}

function NewBoard({ kind, onClose }: { kind: BoardKind; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [template, setTemplate] = useState('blank');
  const go = useNavigate();
  const submit = async () => {
    const name = title.trim() || `My ${kindName[kind].toLowerCase()}`;
    const doc: CanvasDoc | MindDoc = kind === 'mindmap'
      ? { nodes: [{ id: newId(), parentId: null, text: name, x: 0, y: 0, color: '#3d7ea6' }], links: [] }
      : { items: kind === 'moodboard' ? MOODBOARD_TEMPLATES.find((t) => t.id === template)!.items(name) : [] };
    const b = await create('boards', { kind, title: name, background: kind === 'moodboard' ? 'linen' : 'dots', doc });
    void go(`/create/board/${b.id}`);
  };
  return (
    <Sheet title={`New ${kindName[kind].toLowerCase()}`} onClose={onClose} width={460}>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label={kind === 'mindmap' ? 'Central topic' : 'Name'}>{(id) => <Input id={id} autoFocus maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={{ canvas: 'Weekend project', mindmap: 'Trip to the hills', moodboard: 'Our living room' }[kind]} />}</Field>
        {kind === 'moodboard' && (
          <div><p className="mb-2 text-sm font-semibold">Start from</p><div className="flex flex-wrap gap-1.5">{MOODBOARD_TEMPLATES.map((t) => <button key={t.id} type="button" className="chip" aria-pressed={template === t.id} onClick={() => setTemplate(t.id)}>{t.name}</button>)}</div></div>
        )}
        <Button type="submit" className="justify-self-end">Create</Button>
      </form>
    </Sheet>
  );
}

/** A finished corner of each kind of board, so the choice can be made by eye. */
function Scene({ kind }: { kind: BoardKind }) {
  if (kind === 'canvas') return (
    <span className="scene" style={BOARD_BACKGROUNDS[0].css} aria-hidden>
      <svg viewBox="0 0 220 188" className="absolute inset-0 size-full">
        <g transform="rotate(-5 60 60)"><rect x="18" y="24" width="84" height="74" fill="#f2d57a" /><path d="M30 46h56M30 58h60M30 70h36" stroke="#6d5622" strokeWidth="2.2" strokeLinecap="round" /></g>
        <g transform="rotate(4 160 110)"><rect x="124" y="74" width="78" height="70" fill="#e5a694" /><path d="M135 94h54M135 106h46" stroke="#6b3327" strokeWidth="2.2" strokeLinecap="round" /></g>
        <path d="M106 66c16 2 22 8 24 20m-7-6 7 8 5-9" fill="none" stroke="var(--primary-ink)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M30 142c10-16 20-16 26 0s18 14 26-2 18-12 26 2" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" />
      </svg>
    </span>
  );
  if (kind === 'mindmap') return (
    <span className="scene" style={BOARD_BACKGROUNDS[2].css} aria-hidden>
      <svg viewBox="0 0 220 188" className="absolute inset-0 size-full" fill="none" strokeLinecap="round">
        <path d="M105 94C80 92 74 58 52 46M105 94c-26 4-30 38-50 50M105 94c30-6 34-42 62-50M105 94c30 2 38 34 60 46" stroke="var(--secondary)" strokeWidth="3" />
        <path d="M52 46c-10-8-20-8-30-6M167 44c9-8 18-10 30-8M165 140c10 6 20 6 30 2" stroke="var(--secondary)" strokeWidth="2" />
        <ellipse cx="105" cy="94" rx="38" ry="21" fill="var(--primary)" /><ellipse cx="105" cy="94" rx="33" ry="16.500" stroke="var(--page)" strokeOpacity="0.7" />
        {[[52, 46, '#b4503f'], [55, 144, '#c98a1e'], [167, 44, '#1f5a5e'], [165, 140, '#7a569c']].map(([x, y, c]) => <ellipse key={String(x)} cx={x} cy={y} rx="25" ry="13" fill="var(--page)" stroke={String(c)} strokeWidth="2.400" />)}
        <path d="M92 94h26" stroke="var(--on-primary, #fff)" strokeWidth="2.600" /><path d="M42 46h20M45 144h20M157 44h20M155 140h20" stroke="var(--muted)" strokeWidth="2" />
      </svg>
    </span>
  );
  return (
    <span className="scene" style={BOARD_BACKGROUNDS[4].css} aria-hidden>
      <span className="absolute top-5 left-4 block w-[86px] -rotate-6 bg-[#fffdf8] p-1.5 pb-4" style={{ boxShadow: 'var(--sh-2)' }}><span className="block h-16 bg-[linear-gradient(#e9c3a0,#cf8c6a_52%,#3f6a6c_53%,#274b51)]" /></span>
      <span className="absolute top-[86px] left-[92px] block w-[92px] rotate-3 bg-[#fffdf8] p-1.5" style={{ boxShadow: 'var(--sh-2)' }}><span className="block h-14 bg-[linear-gradient(#b9d0cf,#8fb0a4_60%,#5c7a4d_61%,#3f5a38)]" /></span>
      <Sticker id="free:tulip" size={70} alt="" className="absolute top-3 left-[124px]" style={{ rotate: '9deg' }} />
      <Sticker id="trim:wax-seal" size={46} alt="" className="absolute top-[126px] left-7" style={{ rotate: '-8deg' }} />
    </span>
  );
}

/** A tiny drawing of where things sit on the board. */
function BoardPreview({ board }: { board: Board }) {
  const paper = BOARD_BACKGROUNDS.find((b) => b.id === board.background)?.css;
  if (board.kind === 'mindmap') {
    const { nodes } = board.doc as MindDoc;
    return (
      <svg viewBox={frame(nodes.map((n) => ({ x: n.x - 70, y: n.y - 20, w: 140, h: 40 })))} className="block h-36 w-full" style={paper} aria-hidden>
        {nodes.map((n) => { const p = nodes.find((m) => m.id === n.parentId); return p && <line key={n.id} x1={p.x} y1={p.y} x2={n.x} y2={n.y} stroke={n.color} strokeWidth="5" strokeLinecap="round" />; })}
        {nodes.map((n) => <rect key={n.id} x={n.x - 70} y={n.y - 20} width="140" height="40" rx="18" fill={n.parentId ? 'var(--page)' : n.color} stroke={n.color} strokeWidth="5" />)}
      </svg>
    );
  }
  const items = (board.doc as CanvasDoc).items.filter((i) => i.type !== 'link');
  return (
    <svg viewBox={board.kind === 'moodboard' ? `0 0 ${BOARD.w} ${BOARD.h}` : frame(items)} preserveAspectRatio={board.kind === 'moodboard' ? 'xMidYMid slice' : undefined} className="block h-36 w-full" style={paper} aria-hidden>
      {items.map((i) => {
        if (i.type === 'path') return <polyline key={i.id} points={i.points!.map(([x, y]) => `${i.x + x * i.w},${i.y + y * i.h}`).join(' ')} fill="none" stroke={i.color} strokeWidth={(i.stroke ?? 4) * 1.5} strokeLinecap="round" />;
        if (i.type === 'text') return <text key={i.id} x={i.x} y={i.y + (i.size ?? 24)} fontSize={i.size ?? 24} fill={i.color ?? 'var(--text)'} style={{ fontFamily: fontCss(ALL_WRITING_FONTS, i.font) }}>{i.text?.slice(0, 30)}</text>;
        const drawn = i.type === 'sticker' ? stickerUrl(i.stickerId!) : null;
        if (drawn) return <image key={i.id} href={drawn} x={i.x} y={i.y} width={i.w} height={i.h} />;
        return <rect key={i.id} x={i.x} y={i.y} width={i.w} height={i.h} rx="6" fill={i.type === 'image' || i.type === 'sticker' ? 'var(--secondary)' : (i.color ?? 'var(--secondary)')} />;
      })}
    </svg>
  );
}
/** A view around everything on the board, never closer than a comfortable distance. */
function frame(boxes: { x: number; y: number; w: number; h: number }[]) {
  if (!boxes.length) return '0 0 400 200';
  const x0 = Math.min(...boxes.map((b) => b.x)), y0 = Math.min(...boxes.map((b) => b.y));
  const w = Math.max(...boxes.map((b) => b.x + b.w)) - x0, h = Math.max(...boxes.map((b) => b.y + b.h)) - y0;
  const W = Math.max(w + 60, 460), H = Math.max(h + 50, 240);
  return `${x0 + w / 2 - W / 2} ${y0 + h / 2 - H / 2} ${W} ${H}`;
}
