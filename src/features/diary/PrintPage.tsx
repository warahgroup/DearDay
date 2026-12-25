import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { db } from '@/db/db';
import { moodName } from '@/db/defaults';
import { useBlobUrl, useProfile, useSettings } from '@/db/hooks';
import type { Entry, Media } from '@/db/types';
import { fmtDate, fmtLong } from '@/lib/dates';
import { cleanHtml, writingStyle } from './book/flow';

/** Prints one page as a clean sheet, or saves it as a PDF through the browser's print window. */
export const PrintPage = ({ entry, onDone }: { entry: Entry; onDone: () => void }) => <PrintPages entries={[entry]} onDone={onDone} />;

/**
 * Prints several pages, oldest first, each starting on a new sheet. With a title it begins with a title page,
 * which is how a whole diary is printed or saved as one PDF.
 */
export function PrintPages({ entries, title, onDone }: { entries: Entry[]; title?: string; onDone: () => void }) {
  const ids = entries.map((e) => e.id);
  const photos = useLiveQuery(async () => (await db().media.where('ownerId').anyOf(ids).filter((m) => !m.deletedAt && m.kind === 'image').toArray()).sort((a, b) => a.order - b.order), [ids.join()]);
  const sheet = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;
  const { name } = useProfile();
  useEffect(() => {
    const after = () => done.current();
    window.addEventListener('afterprint', after);
    return () => window.removeEventListener('afterprint', after);
  }, []);
  useEffect(() => {
    if (!photos || started.current) return;
    started.current = true;
    // Give photos a moment to come off the device and load, so they are on the paper.
    const loaded = async () => {
      if (photos.length) await new Promise((r) => setTimeout(r, Math.min(3000, 500 + photos.length * 60)));
      const imgs = [...(sheet.current?.querySelectorAll('img') ?? [])];
      await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
    };
    void Promise.race([loaded(), new Promise((r) => setTimeout(r, 6000))]).then(() => requestAnimationFrame(() => window.print()));
  }, [photos]);
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  return createPortal(
    <div ref={sheet} className="print-only" data-testid="print-sheet">
      {title && (
        <div className="print-cover">
          <h1 className="print-title">{title}</h1>
          <p className="print-date">kept by {name}</p>
          {sorted.length > 0 && <p className="print-tags">{fmtDate(sorted[0].date)}{sorted.length > 1 && ` to ${fmtDate(sorted.at(-1)!.date)}`} · {sorted.length} {sorted.length === 1 ? 'page' : 'pages'}</p>}
        </div>
      )}
      {sorted.map((e) => <PrintEntry key={e.id} entry={e} photos={(photos ?? []).filter((m) => m.ownerId === e.id)} />)}
      <p className="print-foot">From my DearDay diary</p>
    </div>,
    document.body,
  );
}

function PrintEntry({ entry, photos }: { entry: Entry; photos: Media[] }) {
  const settings = useSettings();
  return (
    <article className="print-entry" style={writingStyle(entry, settings.fonts)}>
      <p className="print-date">{fmtLong(entry.date)}{entry.mood && ` · ${moodName(entry.mood)}`}</p>
      <h2 className="print-title">{entry.title || 'Untitled page'}</h2>
      <div className="print-body ink" dangerouslySetInnerHTML={{ __html: cleanHtml(entry.html) }} />
      {photos.length > 0 && <div className="print-photos">{photos.map((m) => <PrintPhoto key={m.id} media={m} />)}</div>}
      {entry.tags.length > 0 && <p className="print-tags">{entry.tags.join('  ')}</p>}
    </article>
  );
}

function PrintPhoto({ media }: { media: Media }) {
  const url = useBlobUrl(media.id);
  if (!url) return null;
  return <figure><img src={url} alt={media.caption || media.name} />{media.caption && <figcaption>{media.caption}</figcaption>}</figure>;
}
