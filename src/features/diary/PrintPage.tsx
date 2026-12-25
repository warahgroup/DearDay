import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { db } from '@/db/db';
import { moodName } from '@/db/defaults';
import { useBlobUrl, useSettings } from '@/db/hooks';
import type { Entry, Media } from '@/db/types';
import { fmtLong } from '@/lib/dates';
import { cleanHtml, writingStyle } from './book/flow';

/** Prints one page as a clean sheet, or saves it as a PDF through the browser's print window. */
export function PrintPage({ entry, onDone }: { entry: Entry; onDone: () => void }) {
  const settings = useSettings();
  const photos = useLiveQuery(() => db().media.where('ownerId').equals(entry.id).filter((m) => !m.deletedAt && m.kind === 'image').sortBy('order'), [entry.id]);
  const sheet = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;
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
      if (photos.length) await new Promise((r) => setTimeout(r, 700));
      const imgs = [...(sheet.current?.querySelectorAll('img') ?? [])];
      await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
    };
    void Promise.race([loaded(), new Promise((r) => setTimeout(r, 3000))]).then(() => requestAnimationFrame(() => window.print()));
  }, [photos]);
  return createPortal(
    <div ref={sheet} className="print-only" style={writingStyle(entry, settings.fonts)} data-testid="print-sheet">
      <p className="print-date">{fmtLong(entry.date)}{entry.mood && ` · ${moodName(entry.mood)}`}</p>
      <h1 className="print-title">{entry.title || 'Untitled page'}</h1>
      <div className="print-body ink" dangerouslySetInnerHTML={{ __html: cleanHtml(entry.html) }} />
      {photos && photos.length > 0 && <div className="print-photos">{photos.map((m) => <PrintPhoto key={m.id} media={m} />)}</div>}
      {entry.tags.length > 0 && <p className="print-tags">{entry.tags.join('  ')}</p>}
      <p className="print-foot">From my DearDay diary</p>
    </div>,
    document.body,
  );
}

function PrintPhoto({ media }: { media: Media }) {
  const url = useBlobUrl(media.id);
  if (!url) return null;
  return <figure><img src={url} alt={media.caption || media.name} />{media.caption && <figcaption>{media.caption}</figcaption>}</figure>;
}
