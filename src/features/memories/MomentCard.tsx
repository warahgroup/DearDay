import { FolderHeart, MoreHorizontal, Pencil, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { confirm, toast } from '@/app/ui';
import { cx, IconButton, Menu, MenuItem } from '@/components/ui';
import { useMediaFor, useOne } from '@/db/hooks';
import { patch, remove, restore } from '@/db/repo';
import { PhotoGrid, Thumb, VoiceCard } from '@/features/diary/Attachments';
import { MoodIcon } from '@/features/diary/Mood';
import { Sticker } from '@/features/stickers/library';
import { fmtDate } from '@/lib/dates';
import { AddToCollection } from './AddToCollection';
import { MemorySheet } from './MemorySheet';
import type { Moment } from './summary';

const KIND = { moment: 'Moment', milestone: 'Milestone', 'life-event': 'Life event' };

export function MomentCard({ moment: m, showDate }: { moment: Moment; showDate?: boolean }) {
  const media = useMediaFor(m.id) ?? [];
  const [editing, setEditing] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const memory = useOne('memories', m.type === 'memory' ? m.id : null);
  const label = m.type === 'memory' ? KIND[m.kind!] : m.type === 'event' ? 'Event' : 'Diary page';
  const drop = async () => {
    if (!(await confirm({ title: `Delete “${m.title}”?`, confirm: 'Delete', danger: true }))) return;
    await remove('memories', m.id);
    toast('Memory deleted.', { action: { label: 'Undo', run: () => void restore('memories', m.id) } });
  };
  const head = (
    <>
      <span className="aside flex flex-wrap items-center gap-x-2 text-[1.06rem]">{showDate && <span className="text-accent-ink">{fmtDate(m.date)}</span>}<span>{label}</span>{m.favorite && <Star size={14} className="fill-accent text-accent" />}</span>
      <span className="block font-heading text-[1.5rem] leading-tight text-primary-ink">{m.title}</span>
      {m.text && <span className={cx('mt-1 font-diary text-[1.28rem] leading-[1.3] whitespace-pre-line', m.type === 'memory' ? 'block' : 'clamp-3')}>{m.text}</span>}
    </>
  );
  const photos = media.filter((x) => x.kind !== 'audio');
  return (
    <article className="album-page">
      <div className="flex gap-4">
        {m.to ? <Link to={m.to} className="block min-w-0 flex-1">{head}</Link> : <div className="min-w-0 flex-1">{head}</div>}
        {m.mood ? <MoodIcon mood={m.mood} size={48} /> : m.stickerId && <Sticker id={m.stickerId} size={76} alt="" style={{ rotate: '5deg' }} />}
        <div className="-mt-1 -mr-1">
          <Menu trigger={(p) => <IconButton small label={`Options for ${m.title}`} {...p}><MoreHorizontal size={18} /></IconButton>}>
            {(close) => (
              <>
                <MenuItem icon={<FolderHeart size={17} />} onClick={() => { close(); setCollecting(true); }}>Add to a collection</MenuItem>
                {memory && (
                  <>
                    <MenuItem icon={<Star size={17} />} onClick={() => { close(); void patch('memories', m.id, { isFavorite: !m.favorite }); }}>{m.favorite ? 'Remove favourite' : 'Make favourite'}</MenuItem>
                    <MenuItem icon={<Pencil size={17} />} onClick={() => { close(); setEditing(true); }}>Edit</MenuItem>
                    <MenuItem danger icon={<Trash2 size={17} />} onClick={() => { close(); void drop(); }}>Delete</MenuItem>
                  </>
                )}
              </>
            )}
          </Menu>
        </div>
      </div>
      {photos.length > 0 && (m.type === 'memory' ? <div className="mt-5"><PhotoGrid media={photos} /></div> : <Link to={m.to} tabIndex={-1} aria-hidden className="mt-4 flex gap-4 overflow-hidden p-1">{photos.slice(0, 3).map((p) => <span key={p.id} className="mounted w-40 shrink-0"><Thumb media={p} className="aspect-[4/3]" /></span>)}</Link>)}
      {m.type === 'memory' && media.filter((x) => x.kind === 'audio').map((x) => <div key={x.id} className="mt-3"><VoiceCard media={x} /></div>)}
      {editing && memory && <MemorySheet memory={memory} onClose={() => setEditing(false)} />}
      {collecting && <AddToCollection item={{ type: m.type, id: m.id }} onClose={() => setCollecting(false)} />}
    </article>
  );
}
