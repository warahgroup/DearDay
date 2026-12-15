import { admin, caller, serve } from '../_shared/mod.ts';

/** Removes the person's files, then their account. The database rows go with the account. */
serve(async (req) => {
  const user = await caller(req);
  const db = admin();
  const bucket = db.storage.from('diary-media');
  for (;;) {
    const { data, error } = await bucket.list(user.id, { limit: 500 });
    if (error) throw error;
    if (!data.length) break;
    const gone = await bucket.remove(data.map((f) => `${user.id}/${f.name}`));
    if (gone.error) throw gone.error;
  }
  const { error } = await db.auth.admin.deleteUser(user.id);
  if (error) throw error;
  return { ok: true };
});
