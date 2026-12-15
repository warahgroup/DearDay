import { ArrowLeft, Download, MoreHorizontal, Pencil, Scissors, ShoppingBag, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { confirm, toast } from '@/app/ui';
import { art } from '@/lib/artwork';
import { Button, Empty, Field, IconButton, Input, Menu, MenuItem, Sheet } from '@/components/ui';
import { STICKER_CATEGORIES } from '@/db/defaults';
import { loadBlob, setSettings, useAll, useSettings } from '@/db/hooks';
import { patch, remove, restore } from '@/db/repo';
import type { CustomSticker } from '@/db/types';
import { Sticker, useMyStickers, type StickerInfo } from './library';

export function MyStickers() {
  const made = useAll('customStickers') ?? [];
  const { free, trim, bought } = useMyStickers();
  const [editing, setEditing] = useState<CustomSticker | null>(null);
  const drop = async (s: CustomSticker) => {
    if (!(await confirm({ title: `Delete “${s.name}”?`, body: 'Pages that use this sticker will show an empty space.', confirm: 'Delete', danger: true }))) return;
    await remove('customStickers', s.id);
    toast('Sticker deleted.', { action: { label: 'Undo', run: () => void restore('customStickers', s.id) } });
  };
  const download = async (s: CustomSticker) => {
    const b = await loadBlob(s.id);
    if (!b) return toast('This sticker is not on this device yet.', { tone: 'error' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `${s.name}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><Link to="/create" className="icon-btn -ml-2" aria-label="Back to Create"><ArrowLeft size={20} /></Link><h1 className="text-[2.35rem] text-primary-ink md:text-[3.1rem]">My stickers</h1></div>
        <div className="flex gap-2"><Link to="/shop" className="btn btn-line"><ShoppingBag size={18} />Shop</Link><Link to="/create/stickers/new" className="btn btn-solid"><Scissors size={18} />Make a sticker</Link></div>
      </header>
      <section className="mb-9">
        <h2 className="rubric mb-4">Made by you</h2>
        {made.length === 0 ? <Empty picture={art('stickers/free/pencil')} title="No stickers of your own yet" action={<Link to="/create/stickers/new" className="btn btn-solid">Make the first one</Link>}>Cut one out of a photo, draw it, or write it.</Empty> : [...new Set(made.map((s) => s.category))].sort().map((c) => (
          <div key={c} className="mb-6">
            <h3 className="mb-2 text-[1.3rem] text-primary-ink">{c}</h3>
            <div className="backing grid grid-cols-3 gap-4 sm:grid-cols-5 lg:grid-cols-7">
              {made.filter((s) => s.category === c).map((s) => (
                <div key={s.id} className="relative text-center">
                  <Sticker id={`mine:${s.id}`} size="100%" className="aspect-square" />
                  <div className="mt-1 flex items-center justify-between gap-1"><p className="min-w-0 truncate">{s.name}</p>
                    <Menu trigger={(p) => <IconButton small label={`Options for ${s.name}`} {...p}><MoreHorizontal size={17} /></IconButton>}>
                      {(close) => <div className="text-text"><MenuItem icon={<Pencil size={17} />} onClick={() => { close(); setEditing(s); }}>Name and collection</MenuItem><MenuItem icon={<Download size={17} />} onClick={() => { close(); void download(s); }}>Download picture</MenuItem><MenuItem danger icon={<Trash2 size={17} />} onClick={() => { close(); void drop(s); }}>Delete</MenuItem></div>}
                    </Menu>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
      {bought.map((p) => <Group key={p.id} title={p.title} stickers={p.stickers} />)}
      <Group title="DearDay classics" stickers={free} />
      <Group title="Tape, bows and labels" stickers={trim} />
      {editing && <EditSheet sticker={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function Group({ title, stickers }: { title: string; stickers: StickerInfo[] }) {
  const { favoriteStickers: fav } = useSettings();
  return (
    <section className="mb-9">
      <h2 className="rubric">{title}</h2>
      <p className="aside mb-3">{stickers.length} stickers. Tap one to add it to your favourites.</p>
      <div className="backing grid grid-cols-5 gap-1.5 sm:grid-cols-8 lg:grid-cols-10">
        {stickers.map((s) => {
          const on = fav.includes(s.id);
          return <button key={s.id} type="button" title={s.name} aria-label={`${s.name}, favourite`} aria-pressed={on} className="sticker-btn relative" onClick={() => void setSettings({ favoriteStickers: on ? fav.filter((x) => x !== s.id) : [...fav, s.id] })}><Sticker id={s.id} size="100%" alt="" />{on && <Star size={15} className="absolute top-0 right-0 fill-[#b4503f] text-[#b4503f]" />}</button>;
        })}
      </div>
    </section>
  );
}

function EditSheet({ sticker, onClose }: { sticker: CustomSticker; onClose: () => void }) {
  const [name, setName] = useState(sticker.name);
  const [category, setCategory] = useState(sticker.category);
  return (
    <Sheet title="Edit sticker" onClose={onClose} width={400}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void patch('customStickers', sticker.id, { name: name.trim(), category: category.trim() || 'Decorative' }); onClose(); }}>
        <Field label="Name">{(id) => <Input id={id} required maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <CollectionField value={category} onChange={setCategory} />
        <Button type="submit" disabled={!name.trim()} className="justify-self-end">Save</Button>
      </form>
    </Sheet>
  );
}

/** Type a new name to start a collection, or pick one already there. */
export function CollectionField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const made = useAll('customStickers') ?? [];
  const names = [...new Set([...made.map((s) => s.category), ...STICKER_CATEGORIES])];
  return (
    <Field label="Collection" hint="Choose one, or type a new name.">
      {(id) => <><Input id={id} list={`${id}-names`} maxLength={30} value={value} onChange={(e) => onChange(e.target.value)} /><datalist id={`${id}-names`}>{names.map((n) => <option key={n} value={n} />)}</datalist></>}
    </Field>
  );
}
