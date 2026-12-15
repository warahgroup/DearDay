import { Check, Plus } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Button, ColorPicker, Field, Input, Sheet } from '@/components/ui';
import { SWATCHES } from '@/db/defaults';
import { useAll } from '@/db/hooks';
import { create, patch } from '@/db/repo';
import type { Collection, CollectionItem } from '@/db/types';
import { Sticker } from '@/features/stickers/library';
import { StickerPicker } from '@/features/stickers/StickerPicker';

export function AddToCollection({ item, onClose }: { item: CollectionItem; onClose: () => void }) {
  const collections = useAll('collections');
  const [making, setMaking] = useState(false);
  const has = (c: Collection) => c.items.some((i) => i.type === item.type && i.id === item.id);
  const toggle = (c: Collection) => patch('collections', c.id, { items: has(c) ? c.items.filter((i) => !(i.type === item.type && i.id === item.id)) : [...c.items, item] });
  if (making) return <CollectionSheet onClose={() => setMaking(false)} items={[item]} />;
  return (
    <Sheet title="Add to a collection" onClose={onClose} width={420} footer={<Button onClick={onClose}>Done</Button>}>
      <div className="grid gap-1">
        {(collections ?? []).map((c) => (
          <button key={c.id} type="button" role="checkbox" aria-checked={has(c)} className="menu-item min-h-13" onClick={() => void toggle(c)}>
            <span className="grid size-9 place-items-center rounded-[3px]" style={{ background: `color-mix(in srgb, ${c.color} 30%, var(--page))` }}>{c.stickerId && <Sticker id={c.stickerId} size={32} alt="" />}</span>
            <span className="flex-1 truncate font-semibold">{c.name}</span>
            {has(c) && <Check size={20} className="text-primary-ink" />}
          </button>
        ))}
        {collections?.length === 0 && <p className="py-3 text-muted">You have no collections yet. Try one for family, travel or your best days.</p>}
        <Button variant="line" className="mt-2" onClick={() => setMaking(true)}><Plus size={18} />New collection</Button>
      </div>
    </Sheet>
  );
}

const IDEAS = ['Best memories', 'Family', 'Friends', 'Travel', 'Celebrations', 'Important moments'];

export function CollectionSheet({ collection, items = [], onClose }: { collection?: Collection; items?: CollectionItem[]; onClose: () => void }) {
  const [name, setName] = useState(collection?.name ?? '');
  const [color, setColor] = useState(collection?.color ?? SWATCHES[5]);
  const [stickerId, setSticker] = useState<string | null>(collection?.stickerId ?? 'free:polaroid');
  const [picking, setPicking] = useState(false);
  const submit = async () => {
    const v = { name: name.trim(), color, stickerId };
    if (collection) await patch('collections', collection.id, v);
    else await create('collections', { ...v, items });
    onClose();
  };
  return (
    <Sheet title={collection ? 'Edit collection' : 'New collection'} onClose={onClose} width={460}>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="flex items-end gap-3">
          <button type="button" aria-label="Choose a cover sticker" className="w-28 shrink-0 transition-transform active:scale-[0.98]" onClick={() => setPicking(true)}><span className="keepsake" style={{ '--ink': color } as CSSProperties}><span className="plate !grid-rows-1 !p-2">{stickerId ? <Sticker id={stickerId} size="" className="size-full" alt="" /> : 'Sticker'}</span></span></button>
          <Field label="Name" className="flex-1">{(id) => <Input id={id} required autoFocus maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        </div>
        {!collection && <div className="flex flex-wrap gap-1.5">{IDEAS.map((i) => <button key={i} type="button" className="chip" onClick={() => setName(i)}>{i}</button>)}</div>}
        <ColorPicker value={color} onChange={(c) => c && setColor(c)} />
        <Button type="submit" className="justify-self-end">{collection ? 'Save' : 'Create collection'}</Button>
      </form>
      {picking && <StickerPicker title="Cover sticker" onPick={setSticker} onClose={() => setPicking(false)} />}
    </Sheet>
  );
}
