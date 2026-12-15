import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { refreshShop } from '@/app/session';
import { confirm, toast, toastError } from '@/app/ui';
import { backend } from '@/backend';
import { Button, cx, Empty, Field, IconButton, Input, Select, Sheet, SwitchRow, Textarea } from '@/components/ui';
import { db } from '@/db/db';
import { STICKER_CATEGORIES } from '@/db/defaults';
import { loadBlob, useAll, useOnline } from '@/db/hooks';
import { newId } from '@/db/repo';
import type { OwnerPack, PackSticker } from '@/db/types';
import { rupees, Sticker } from '@/features/stickers/library';
import { ACCEPT_IMAGES, checkFile } from '@/lib/media';
import { useLiveQuery } from 'dexie-react-hooks';

/** Only the shop owner gets here, and the server checks that again on every save. */
export function Studio() {
  const packs = useLiveQuery(() => db().packs.toArray(), []);
  const online = useOnline();
  const [open, setOpen] = useState<OwnerPack | 'new' | null>(null);
  return (
    <>
      <p className="quote-note mb-6 max-w-2xl">Packs you publish here appear in everyone's shop. Only upload art you made or have the rights to sell.</p>
      <Button disabled={!online} onClick={() => setOpen('new')}><Plus size={18} />New pack</Button>
      {packs?.length === 0 && <Empty title="No packs of your own yet">Upload a set of stickers, set a price and publish when it is ready.</Empty>}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {packs?.map((p) => (
          <button key={p.id} type="button" disabled={!online} onClick={() => setOpen(p)} className="card flex items-center gap-4 p-4 text-left transition-transform active:scale-[0.99]">
            <span className="grid size-20 shrink-0 place-items-center rounded-control bg-wash">{(p.cover ?? p.stickers[0]?.data) && <img src={p.cover ?? p.stickers[0].data} alt="" className="size-16 object-contain" />}</span>
            <span className="min-w-0"><span className="block truncate font-heading text-xl">{p.title}</span><span className="block text-sm text-muted">{p.stickers.length} {p.stickers.length === 1 ? 'sticker' : 'stickers'}, {rupees(p.price)}</span><span className={cx('tag mt-1', p.published && '!bg-wash-primary')}>{p.published ? 'Published' : 'Draft'}</span></span>
          </button>
        ))}
      </div>
      {open && <PackSheet pack={open === 'new' ? null : open} onClose={() => setOpen(null)} />}
    </>
  );
}

async function toData(file: Blob): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/webp', 0.92);
}

function PackSheet({ pack, onClose }: { pack: OwnerPack | null; onClose: () => void }) {
  const [p, setP] = useState(pack ?? { id: `owner-${newId()}`, title: '', description: '', category: STICKER_CATEGORIES[0], price: 8900, published: false, cover: null as string | null, stickers: [] as PackSticker[] });
  const [price, setPrice] = useState(String(p.price / 100));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mine, setMine] = useState(false);
  const own = useAll('customStickers') ?? [];
  const file = useRef<HTMLInputElement>(null);
  const set = (c: Partial<typeof p>) => setP((x) => ({ ...x, ...c }));
  const addOne = async (blob: Blob, name: string, category = p.category) => {
    const data = await toData(blob);
    setP((x) => ({ ...x, stickers: [...x.stickers, { id: newId(), name, category, data }] }));
  };
  const addFiles = async (files: File[]) => {
    for (const f of files) {
      const bad = checkFile(f, ['image']);
      if (bad) { toast(bad, { tone: 'error' }); continue; }
      await addOne(f, f.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').slice(0, 50)).catch(() => toast(`${f.name} could not be opened.`, { tone: 'error' }));
    }
  };
  const submit = async () => {
    const amount = Math.round(Number(price) * 100);
    if (!p.title.trim()) return setError('Give the pack a title.');
    if (!Number.isFinite(amount) || amount < 100) return setError('Set a price of at least ₹1.');
    if (p.published && !p.stickers.length) return setError('Add at least one sticker before publishing.');
    setBusy(true);
    setError('');
    try {
      const { id, title, description, category, published, cover, stickers } = p;
      await backend().saveOwnerPack({ id, title, description, category, published, cover, stickers, price: amount });
      await refreshShop();
      toast(published ? 'Saved and on sale.' : 'Saved as a draft.');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the pack.');
      setBusy(false);
    }
  };
  const drop = async () => {
    if (!(await confirm({ title: `Delete “${p.title}”?`, body: 'It disappears from the shop.', confirm: 'Delete pack', danger: true }))) return;
    try { await backend().deleteOwnerPack(p.id); await refreshShop(); onClose(); } catch (e) { toastError(e); }
  };
  return (
    <Sheet title={pack ? 'Edit pack' : 'New pack'} onClose={onClose} width={660} footer={<>{pack && <Button variant="ghost" className="mr-auto text-danger" onClick={() => void drop()}>Delete pack</Button>}<Button busy={busy} onClick={() => void submit()}>{busy ? 'Saving…' : 'Save pack'}</Button></>}>
      <div className="grid gap-4">
        {error && <p role="alert" className="rounded-control bg-wash-accent px-4 py-3 font-medium">{error}</p>}
        <Field label="Title">{(id) => <Input id={id} maxLength={60} value={p.title} onChange={(e) => set({ title: e.target.value })} />}</Field>
        <Field label="Description">{(id) => <Textarea id={id} rows={2} maxLength={300} value={p.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">{(id) => <Select id={id} value={p.category} onChange={(e) => set({ category: e.target.value })}>{STICKER_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
          <Field label="Price in rupees">{(id) => <Input id={id} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />}</Field>
        </div>
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">Stickers, {p.stickers.length} in this pack</p><div className="flex gap-2"><Button small variant="line" onClick={() => file.current?.click()}><ImagePlus size={16} />Upload</Button>{own.length > 0 && <Button small variant="line" onClick={() => setMine(!mine)}>Add one I made</Button>}</div></div>
          {mine && <div className="mb-3 flex flex-wrap gap-2 rounded-card bg-wash p-3">{own.map((s) => <button key={s.id} type="button" aria-label={`Add ${s.name}`} className="active:scale-95" onClick={() => void loadBlob(s.id).then((b) => b && addOne(b, s.name, s.category))}><Sticker id={`mine:${s.id}`} size={56} alt="" /></button>)}</div>}
          {p.stickers.length > 0 && (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {p.stickers.map((s) => (
                <li key={s.id} className="relative rounded-control bg-wash p-2 text-center">
                  <button type="button" title="Use as cover" aria-label={`Use ${s.name} as the cover`} aria-pressed={p.cover === s.data} onClick={() => set({ cover: s.data })} className={cx('mx-auto block rounded-[3px] p-1', p.cover === s.data && 'outline-2 outline-primary-ink')}><img src={s.data} alt="" className="size-20 object-contain" /></button>
                  <input aria-label="Sticker name" maxLength={50} value={s.name} onChange={(e) => set({ stickers: p.stickers.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)) })} className="mt-1 w-full rounded bg-transparent text-center text-sm font-semibold outline-none focus:bg-page" />
                  <IconButton small label={`Remove ${s.name}`} className="!absolute top-0.5 right-0.5" onClick={() => set({ stickers: p.stickers.filter((x) => x.id !== s.id), cover: p.cover === s.data ? null : p.cover })}><Trash2 size={15} /></IconButton>
                </li>
              ))}
            </ul>
          )}
          {p.stickers.length > 0 && <p className="mt-2 text-sm text-muted">Tap a picture to make it the cover.</p>}
        </div>
        <SwitchRow title="Published" hint="Turn off to hide it from the shop. People who bought it keep it." checked={p.published} onChange={(published) => set({ published })} />
      </div>
      <input ref={file} type="file" hidden multiple accept={ACCEPT_IMAGES} onChange={(e) => { void addFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </Sheet>
  );
}
