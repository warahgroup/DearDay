import { db } from '@/db/db';
import { create, save } from '@/db/repo';

export async function linkEntry(entryId: string, eventId: string, occurrenceDate: string | null) {
  const id = `${entryId}_${eventId}`;
  const old = await db().links.get(id);
  if (old) await save('links', { ...old, deletedAt: null, occurrenceDate });
  else await create('links', { id, entryId, eventId, occurrenceDate });
}
