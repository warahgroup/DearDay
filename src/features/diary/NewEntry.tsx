import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { toastError } from '@/app/ui';
import { Skeletons } from '@/components/ui';
import { create, one } from '@/db/repo';
import type { Entry } from '@/db/types';
import { today } from '@/lib/dates';
import { linkEntry } from './linkEntry';

export async function newEntry(extra: Partial<Entry> = {}) {
  const book = (await one('books', 'my-diary'))?.id ?? null;
  return create('entries', {
    bookId: book, title: '', html: '', text: '', date: today(), mood: null, tags: [], isFavorite: false, isDraft: true,
    font: null, paper: null, border: null, stickers: [], music: [], ...extra,
  });
}

/** /diary/new makes a page and opens it. It can start from a date, a book or an event. */
export function NewEntry() {
  const [params] = useSearchParams();
  const go = useNavigate();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        const event = await one('events', params.get('event'));
        const date = params.get('date') ?? today();
        const e = await newEntry({ date, ...(event && { title: event.title }), ...(params.get('book') && { bookId: params.get('book') }) });
        if (event) await linkEntry(e.id, event.id, date);
        void go(`/diary/${e.id}/edit`, { replace: true });
      } catch (err) {
        toastError(err);
        void go('/diary', { replace: true });
      }
    })();
  }, [go, params]);
  return <Skeletons n={2} h={200} />;
}
