import { ImagePlus } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast, toastError } from '@/app/ui';
import { Button, Field, Input, Select, Sheet, Textarea } from '@/components/ui';
import { useMediaFor } from '@/db/hooks';
import { create, newId, patch } from '@/db/repo';
import type { Memory } from '@/db/types';
import { PhotoGrid } from '@/features/diary/Attachments';
import { Sticker } from '@/features/stickers/library';
import { StickerPicker } from '@/features/stickers/StickerPicker';
import { today } from '@/lib/dates';
import { ACCEPT, addFiles } from '@/lib/media';

export function MemorySheet({ memory, onClose }: { memory?: Memory; onClose: () => void }) {
  const [id] = useState(memory?.id ?? newId());
  const [title, setTitle] = useState(memory?.title ?? '');
  const [note, setNote] = useState(memory?.note ?? '');
  const [date, setDate] = useState(memory?.date ?? today());
  const [kind, setKind] = useState(memory?.kind ?? 'moment');
  const [stickerId, setSticker] = useState(memory?.stickerId ?? null);
  const [files, setFiles] = useState<File[]>([]);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const media = useMediaFor(id) ?? [];
  const submit = async () => {
    setBusy(true);
    try {
      const v = { title: title.trim(), note, date, kind, stickerId };
      if (memory) await patch('memories', id, v);
      else await create('memories', { ...v, id, isFavorite: false });
      const { problems } = await addFiles(files, { type: 'memory', id, date });
      if (problems.length) toast(problems.join(' '), { tone: 'error' });
      else toast(memory ? 'Memory updated.' : 'Memory kept.');
      onClose();
    } catch (e) {
      toastError(e);
      setBusy(false);
    }
  };
  return (
    <Sheet title={memory ? 'Edit memory' : 'Keep a memory'} onClose={onClose} footer={<Button busy={busy} disabled={!title.trim()} onClick={() => void submit()}>{busy ? 'Saving…' : memory ? 'Save changes' : 'Keep it'}</Button>}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (title.trim()) void submit(); }}>
        <div className="flex items-end gap-3">
          <button type="button" aria-label="Choose a sticker" onClick={() => setPicking(true)} className="grid size-[68px] shrink-0 place-items-center rounded-card bg-wash text-sm font-semibold text-muted active:scale-95">{stickerId ? <Sticker id={stickerId} size={56} alt="" /> : 'Sticker'}</button>
          <Field label="What happened?" className="flex-1">{(fid) => <Input id={fid} autoFocus={!memory} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="When">{(fid) => <Input id={fid} type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />}</Field>
          <Field label="Type">{(fid) => <Select id={fid} value={kind} onChange={(e) => setKind(e.target.value as Memory['kind'])}><option value="moment">A moment</option><option value="milestone">A milestone</option><option value="life-event">A life event</option></Select>}</Field>
        </div>
        <Field label="The story">{(fid) => <Textarea id={fid} rows={3} className="font-diary !text-lg" value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <PhotoGrid media={media} edit />
        <div>
          <Button variant="line" onClick={() => input.current?.click()}><ImagePlus size={18} />{files.length ? `${files.length} chosen` : 'Add photos or videos'}</Button>
          <input ref={input} type="file" hidden multiple accept={ACCEPT} onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </div>
      </form>
      {picking && <StickerPicker onPick={setSticker} onClose={() => setPicking(false)} />}
    </Sheet>
  );
}
