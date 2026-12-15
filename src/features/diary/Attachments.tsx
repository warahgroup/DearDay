import { ArrowLeft, ArrowRight, ExternalLink, ImageOff, MoreHorizontal, Music, Pencil, Play, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { confirm, toast, toastError } from '@/app/ui';
import { Button, cx, Field, IconButton, Input, Menu, MenuItem, Sheet } from '@/components/ui';
import { useBlobUrl } from '@/db/hooks';
import { patch } from '@/db/repo';
import type { Media, MusicLink } from '@/db/types';
import { fmtDuration } from '@/lib/dates';
import { removeMedia } from '@/lib/media';
import { fetchMusicTitle, parseMusicLink, serviceName } from '@/lib/music';

/** Loads the small preview only when it is about to be seen. */
export function Thumb({ media, className }: { media: Media; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); o.disconnect(); } }, { rootMargin: '300px' });
    if (ref.current) o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  const url = useBlobUrl(near ? `${media.id}:t` : undefined);
  return (
    <div ref={ref} className={cx('relative overflow-hidden bg-wash', className)}>
      {url ? <img src={url} alt={media.caption || media.name} className="size-full object-cover" draggable={false} />
        : near && url === null ? <span className="grid size-full min-h-20 place-items-center text-muted" title="Not on this device yet"><ImageOff size={22} /></span> : null}
      {media.kind === 'video' && <span className="absolute inset-0 grid place-items-center"><span className="grid size-11 place-items-center rounded-full bg-black/60 text-white"><Play size={20} className="ml-0.5 fill-white" /></span></span>}
    </div>
  );
}

const TILT = [-1.6, 1.2, -0.7, 1.8, -1.1, 0.8];

/** Rows of two on a diary page, so a row can move to the next page whole. Three where there is more room. */
export function PhotoGrid({ media, edit, cols = 2 }: { media: Media[]; edit?: boolean; cols?: 2 | 3 }) {
  const rows = cols === 3 ? [media] : Array.from({ length: Math.ceil(media.length / 2) }, (_, i) => media.slice(i * 2, i * 2 + 2));
  const [open, setOpen] = useState<number | null>(null);
  const [caption, setCaption] = useState<Media | null>(null);
  const move = async (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= media.length) return;
    await patch('media', media[i].id, { order: media[j].order });
    await patch('media', media[j].id, { order: media[i].order });
  };
  const drop = async (m: Media) => {
    if (await confirm({ title: 'Remove this from the page?', body: 'The photo or video will be deleted from DearDay. The original on your device is not touched.', confirm: 'Remove', danger: true })) await removeMedia(m);
  };
  if (!media.length) return null;
  return (
    <>
      <div className="grid gap-5">
        {rows.map((row, r) => (
          <div key={r} data-keep className={cx('grid gap-5', media.length === 1 ? 'mx-auto w-full max-w-[21rem] grid-cols-1' : cols === 3 ? 'grid-cols-2 md:grid-cols-3' : 'grid-cols-2')}>
            {row.map((m, k) => {
              const i = r * cols + k;
              return (
                <figure key={m.id} className={cx('polaroid relative self-start', row.length === 1 && media.length > 1 && cols === 2 && 'col-span-2 mx-auto w-[calc(50%-10px)]')} style={{ rotate: `${TILT[i % TILT.length]}deg` }}>
                  <span className="tape -top-2 left-1/2 -translate-x-1/2" style={{ rotate: `${TILT[(i + 2) % 6]}deg` }} />
                  <button type="button" className="block w-full" aria-label={`Open ${m.caption || m.name}`} onClick={() => setOpen(i)}>
                    <Thumb media={m} className={media.length === 1 ? 'aspect-[4/3]' : 'aspect-square'} />
                  </button>
                  <figcaption className="min-h-7 pt-1.5 text-center font-diary text-[1.15rem] leading-tight">{m.caption}</figcaption>
                  {edit && (
                    <div className="absolute top-3 right-3">
                      <Menu trigger={(p) => <button type="button" aria-label={`Options for ${m.name}`} className="grid size-9 place-items-center rounded-full bg-black/60 text-white" {...p}><MoreHorizontal size={19} /></button>}>
                        {(close) => (
                          <div className="text-text">
                            <MenuItem icon={<Pencil size={17} />} onClick={() => { close(); setCaption(m); }}>{m.caption ? 'Edit caption' : 'Add a caption'}</MenuItem>
                            {i > 0 && <MenuItem icon={<ArrowLeft size={17} />} onClick={() => { close(); void move(i, -1); }}>Move earlier</MenuItem>}
                            {i < media.length - 1 && <MenuItem icon={<ArrowRight size={17} />} onClick={() => { close(); void move(i, 1); }}>Move later</MenuItem>}
                            <MenuItem danger icon={<Trash2 size={17} />} onClick={() => { close(); void drop(m); }}>Remove</MenuItem>
                          </div>
                        )}
                      </Menu>
                    </div>
                  )}
                </figure>
              );
            })}
          </div>
        ))}
      </div>
      {open !== null && <Lightbox media={media} index={open} onClose={() => setOpen(null)} />}
      {caption && <RenameSheet title="Caption" value={caption.caption} onClose={() => setCaption(null)} onSave={(v) => patch('media', caption.id, { caption: v })} />}
    </>
  );
}

export function RenameSheet({ title, value, onSave, onClose }: { title: string; value: string; onSave: (v: string) => unknown; onClose: () => void }) {
  const [v, setV] = useState(value);
  return (
    <Sheet title={title} onClose={onClose} width={420}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void onSave(v.trim()); onClose(); }}>
        <Input autoFocus aria-label={title} value={v} maxLength={160} onChange={(e) => setV(e.target.value)} />
        <Button type="submit" className="justify-self-end">Save</Button>
      </form>
    </Sheet>
  );
}

export function Lightbox({ media, index, onClose }: { media: Media[]; index: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(index);
  const m = media[i];
  const url = useBlobUrl(m?.id);
  const touch = useRef(0);
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);
  const go = (by: number) => setI((x) => (x + by + media.length) % media.length);
  if (!m) return null;
  return (
    <dialog
      ref={ref} aria-label="Photo viewer" className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-0 text-white"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); }}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - touch.current; if (media.length > 1 && Math.abs(d) > 60) go(d > 0 ? -1 : 1); }}
    >
      <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
        <div className="flex items-center justify-between p-3">
          <span className="tnum px-2 text-sm">{i + 1} of {media.length}</span>
          <button type="button" aria-label="Close" className="grid size-11 place-items-center rounded-full hover:bg-white/15" onClick={onClose}><X /></button>
        </div>
        <div className="grid min-h-0 place-items-center px-3">
          {url === undefined ? <p>Opening…</p> : url === null ? <p>This file is not on this device yet. Connect to the internet to fetch it.</p>
            : m.kind === 'video' ? <video key={m.id} src={url} controls autoPlay playsInline className="max-h-full" /> : <img src={url} alt={m.caption || m.name} className="max-h-full object-contain" />}
        </div>
        <div className="flex items-center justify-center gap-4 p-4">
          {media.length > 1 && <button type="button" aria-label="Previous" className="grid size-11 place-items-center rounded-full hover:bg-white/15" onClick={() => go(-1)}><ArrowLeft /></button>}
          <p className="min-w-0 truncate text-center">{m.caption}</p>
          {media.length > 1 && <button type="button" aria-label="Next" className="grid size-11 place-items-center rounded-full hover:bg-white/15" onClick={() => go(1)}><ArrowRight /></button>}
        </div>
      </div>
    </dialog>
  );
}

export function VoiceCard({ media, edit }: { media: Media; edit?: boolean }) {
  const url = useBlobUrl(media.id);
  const [rename, setRename] = useState(false);
  return (
    <div className="card px-3.5 py-3 text-text">
      <div className="mb-2 flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate font-semibold">{media.name}</p>
        <span className="tnum text-sm text-muted">{fmtDuration(media.duration)}</span>
        {edit && <IconButton small label="Rename voice note" onClick={() => setRename(true)}><Pencil size={16} /></IconButton>}
        {edit && <IconButton small label="Delete voice note" onClick={async () => { if (await confirm({ title: 'Delete this voice note?', body: 'This cannot be undone.', confirm: 'Delete', danger: true })) void removeMedia(media); }}><Trash2 size={16} /></IconButton>}
      </div>
      {url ? <audio controls preload="metadata" src={url} className="h-10 w-full" /> : <p className="h-10 overflow-hidden text-sm text-muted">{url === null ? 'This recording is not on this device yet. Connect to the internet to fetch it.' : 'Opening…'}</p>}
      {rename && <RenameSheet title="Rename voice note" value={media.name} onClose={() => setRename(false)} onSave={(name) => name && patch('media', media.id, { name })} />}
    </div>
  );
}

export function MusicCard({ link, onRemove }: { link: MusicLink; onRemove?: () => void }) {
  return (
    <div className="card flex items-center gap-3 p-3 text-text">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-button text-on-button"><Music size={20} /></span>
      <a href={link.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{link.title || 'Open this song'}</span>
        <span className="flex items-center gap-1 text-sm text-muted">{serviceName[link.service]}<ExternalLink size={13} /></span>
      </a>
      {onRemove && <IconButton small label="Remove music" onClick={onRemove}><X size={17} /></IconButton>}
    </div>
  );
}

export function MusicSheet({ onAdd, onClose }: { onAdd: (l: MusicLink) => void; onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const link = parseMusicLink(url);
    if (!link) return setError('Paste a full link, such as one from Spotify or YouTube Music.');
    setBusy(true);
    const found = title.trim() || (await fetchMusicTitle(link));
    if (!found) toast('The title could not be looked up, so only the link is shown.');
    onAdd({ ...link, title: found ?? '' });
    onClose();
  };
  return (
    <Sheet title="Add music" onClose={onClose} width={440}>
      <form className="grid gap-4" noValidate onSubmit={(e) => { e.preventDefault(); submit().catch(toastError); }}>
        <Field label="Link" error={error} hint="From Spotify, YouTube Music or YouTube. DearDay saves the link, not the song.">{(id) => <Input id={id} autoFocus inputMode="url" value={url} onChange={(e) => { setUrl(e.target.value); setError(''); }} aria-invalid={!!error} />}</Field>
        <Field label="Title (optional)" hint="Leave empty to look it up when you are online.">{(id) => <Input id={id} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Button type="submit" busy={busy} className="justify-self-end">{busy ? 'Looking it up…' : 'Add music'}</Button>
      </form>
    </Sheet>
  );
}
