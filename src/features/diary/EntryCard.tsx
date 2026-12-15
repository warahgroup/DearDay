import { useLiveQuery } from 'dexie-react-hooks';
import { Mic, Music, Star } from 'lucide-react';
import { Link } from 'react-router';
import { db } from '@/db/db';
import type { Entry } from '@/db/types';
import { Sticker } from '@/features/stickers/library';
import { fmtDay } from '@/lib/dates';
import { Thumb } from './Attachments';
import { MoodIcon } from './Mood';

export function EntryCard({ entry, showDate = true }: { entry: Entry; showDate?: boolean }) {
  const media = useLiveQuery(async () => (await db().media.where('ownerId').equals(entry.id).toArray()).filter((m) => !m.deletedAt).sort((a, b) => a.order - b.order), [entry.id]) ?? [];
  const photo = media.find((m) => m.kind !== 'audio');
  return (
    <Link to={entry.isDraft ? `/diary/${entry.id}/edit` : `/diary/${entry.id}`} className="card entry-card group flex items-center">
      <div className="min-w-0 flex-1 px-5 py-4">
        <div className="flex items-center gap-2 font-heading text-[1.02rem] text-accent-ink italic empty:hidden">
          {showDate && <span>{fmtDay(entry.date)}</span>}
          {entry.isDraft && <span className="tag">Draft</span>}
          {entry.isFavorite && <Star size={14} className="fill-accent text-accent" aria-label="Favourite" />}
          {media.some((m) => m.kind === 'audio') && <Mic size={14} aria-label="Has a voice note" />}
          {entry.music.length > 0 && <Music size={14} aria-label="Has music" />}
        </div>
        <h3 className="truncate text-[1.4rem] text-primary-ink">{entry.title || 'Untitled page'}</h3>
        {entry.text && <p className="clamp-2 mt-1 font-diary text-[1.22rem] leading-[1.3]">{entry.text}</p>}
        {(entry.tags.length > 0 || entry.mood) && (
          <div className="mt-2.5 flex h-7 flex-wrap items-center gap-1.5 overflow-hidden">
            {entry.mood && <MoodIcon mood={entry.mood} size={26} />}
            {entry.tags.slice(0, 3).map((t) => <span key={t} className="tag truncate">#{t}</span>)}
          </div>
        )}
      </div>
      {photo ? <span className="polaroid mr-4 w-24 shrink-0 rotate-3 !p-1.5 !pb-4 sm:w-28"><Thumb media={photo} className="aspect-square" /></span> : entry.stickers[0] && <div className="grid w-24 shrink-0 place-items-center"><Sticker id={entry.stickers[0].stickerId} size={68} alt="" /></div>}
    </Link>
  );
}
