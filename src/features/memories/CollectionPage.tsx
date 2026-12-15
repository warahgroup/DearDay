import { ArrowLeft, MoreHorizontal, Pencil, Trash2, X } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { confirm, toast } from '@/app/ui';
import { Empty, IconButton, Menu, MenuItem, Skeletons } from '@/components/ui';
import { useAll, useOne } from '@/db/hooks';
import { patch, remove, restore } from '@/db/repo';
import { Sticker } from '@/features/stickers/library';
import { art } from '@/lib/artwork';
import { CollectionSheet } from './AddToCollection';
import { MomentCard } from './MomentCard';
import { moments, type Moment } from './summary';

export function CollectionPage() {
  const { id } = useParams();
  const c = useOne('collections', id);
  const entries = useAll('entries');
  const memories = useAll('memories');
  const events = useAll('events');
  const [editing, setEditing] = useState(false);
  const go = useNavigate();
  if (c === undefined || !entries || !memories || !events) return <Skeletons />;
  if (!c) return <Empty title="This collection is gone" action={<Link className="btn btn-solid" to="/memories?tab=collections">Back to collections</Link>} />;
  const find = (type: string, itemId: string): Moment | undefined => {
    if (type === 'entry') return moments({ entries: entries.filter((e) => e.id === itemId), events: [], memories: [] }, '0000', '9999')[0];
    if (type === 'memory') return moments({ entries: [], events: [], memories: memories.filter((m) => m.id === itemId) }, '0000', '9999')[0];
    const e = events.find((x) => x.id === itemId);
    return e && moments({ entries: [], events: [e], memories: [] }, e.startDate, e.startDate)[0];
  };
  const items = c.items.map((i) => ({ i, m: find(i.type, i.id) })).filter((x): x is { i: (typeof c.items)[number]; m: Moment } => !!x.m).sort((a, b) => b.m.date.localeCompare(a.m.date));
  const drop = async () => {
    if (!(await confirm({ title: `Delete “${c.name}”?`, body: 'The pages and memories inside are kept.', confirm: 'Delete collection', danger: true }))) return;
    await remove('collections', c.id);
    toast('Collection deleted.', { action: { label: 'Undo', run: () => void restore('collections', c.id) } });
    void go('/memories?tab=collections');
  };
  return (
    <>
      <header className="mb-8 flex items-center gap-3 md:gap-6">
        <Link to="/memories?tab=collections" className="icon-btn -ml-2" aria-label="Back to collections"><ArrowLeft size={20} /></Link>
        <span className="keepsake !w-28 shrink-0 md:!w-36" style={{ '--ink': c.color } as CSSProperties} aria-hidden><span className="plate !grid-rows-1 !p-2">{c.stickerId && <Sticker id={c.stickerId} size="" className="size-full" alt="" />}</span></span>
        <div className="min-w-0 flex-1"><h1 className="text-[2.1rem] break-words text-primary-ink md:text-[3.1rem]">{c.name}</h1><p className="aside text-lg">{items.length} {items.length === 1 ? 'thing' : 'things'} kept</p></div>
        <Menu trigger={(p) => <IconButton label="Collection options" {...p}><MoreHorizontal size={20} /></IconButton>}>{(close) => <><MenuItem icon={<Pencil size={17} />} onClick={() => { close(); setEditing(true); }}>Edit</MenuItem><MenuItem danger icon={<Trash2 size={17} />} onClick={() => { close(); void drop(); }}>Delete</MenuItem></>}</Menu>
      </header>
      {!items.length ? <Empty picture={art('stems/sweetpea')} title="Nothing in here yet">Open a diary page, event or memory and choose “Add to a collection”.</Empty> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {items.map(({ i, m }) => (
            <div key={m.key} className="relative">
              <MomentCard moment={m} showDate />
              <button type="button" aria-label={`Take ${m.title} out of this collection`} title="Take out of this collection" className="absolute -top-2.5 -right-2.5 grid size-8 place-items-center rounded-full border border-border bg-page text-muted active:scale-95" onClick={() => void patch('collections', c.id, { items: c.items.filter((x) => x !== i) })}><X size={15} /></button>
            </div>
          ))}
        </div>
      )}
      {editing && <CollectionSheet collection={c} onClose={() => setEditing(false)} />}
    </>
  );
}
