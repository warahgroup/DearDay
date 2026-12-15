import { confirm, toast } from '@/app/ui';
import { remove, restore } from '@/db/repo';

export async function deleteEntry(id: string) {
  if (!(await confirm({ title: 'Delete this page?', body: 'It leaves your diary on every device. You can undo this for a few seconds.', confirm: 'Delete page', danger: true }))) return false;
  await remove('entries', id);
  toast('Page deleted.', { action: { label: 'Undo', run: () => void restore('entries', id) } });
  return true;
}
