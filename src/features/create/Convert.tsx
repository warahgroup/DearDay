import { Bell, BookOpen, CalendarPlus, ListPlus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from '@/app/ui';
import { Sheet } from '@/components/ui';
import { EventSheet } from '@/features/calendar/EventSheet';
import { newEntry } from '@/features/diary/NewEntry';
import { ReminderSheet, TaskSheet } from '@/features/plan/TaskSheet';

export interface Idea { title: string; text: string }
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** The first line becomes the title when an idea has no title of its own. */
export const ideaFrom = (text: string): Idea => {
  const [first = '', ...rest] = text.trim().split('\n');
  return { title: first.slice(0, 120), text: rest.join('\n').trim() || (first.length > 120 ? first : '') };
};

/** Copies an idea somewhere useful. The original stays, and nothing is made until the person confirms. */
export function Convert({ idea, onClose }: { idea: Idea; onClose: () => void }) {
  const [to, setTo] = useState<'event' | 'task' | 'reminder' | null>(null);
  const go = useNavigate();
  const made = (what: string, path: string) => () => toast(`${what} added.`, { action: { label: 'Open', run: () => void go(path) } });
  const page = async () => {
    const html = idea.text.split('\n').map((l) => `<p>${escape(l)}</p>`).join('');
    const e = await newEntry({ title: idea.title, html, text: idea.text });
    void go(`/diary/${e.id}/edit`);
  };
  if (to === 'event') return <EventSheet title={idea.title} notes={idea.text} onClose={onClose} onSaved={(id) => made('Event', `/event/${id}`)()} />;
  if (to === 'task') return <TaskSheet title={idea.title} notes={idea.text} onClose={onClose} onSaved={made('Task', '/plan')} />;
  if (to === 'reminder') return <ReminderSheet title={idea.title} notes={idea.text} onClose={onClose} onSaved={made('Reminder', '/plan?tab=reminders')} />;
  const row = 'menu-item min-h-14';
  return (
    <Sheet title="Copy this idea to…" onClose={onClose} width={420}>
      <p className="mb-3 truncate rounded-control bg-wash px-3 py-2 font-medium">{idea.title || 'Untitled idea'}</p>
      <button type="button" className={row} onClick={() => void page()}><BookOpen size={20} />A diary page</button>
      <button type="button" className={row} onClick={() => setTo('event')}><CalendarPlus size={20} />A calendar event</button>
      <button type="button" className={row} onClick={() => setTo('task')}><ListPlus size={20} />A task</button>
      <button type="button" className={row} onClick={() => setTo('reminder')}><Bell size={20} />A reminder</button>
      <p className="mt-3 text-sm text-muted">You can check the details before anything is added. The idea stays here too.</p>
    </Sheet>
  );
}
