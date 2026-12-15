import { Bell, Plus, Repeat } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button, cx, Empty, PageHead, Segmented, Skeletons } from '@/components/ui';
import { useAll } from '@/db/hooks';
import { patch } from '@/db/repo';
import type { Reminder, Task } from '@/db/types';
import { art } from '@/lib/artwork';
import { addDays, fmtDateTime, fmtTime, fmtWeekdayShort, localDateOf, localTime, toInstant, today } from '@/lib/dates';
import { describeRepeat, nextOccurrence, taskDoneOn, taskIsOn } from '@/lib/recurrence';
import { TaskRow } from './TaskRow';
import { ReminderSheet, TaskSheet } from './TaskSheet';

type Tab = 'tasks' | 'routines' | 'reminders' | 'done';
const weight = { high: 0, normal: 1, low: 2 };
const byImportance = (a: Task, b: Task) => (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9') || weight[a.priority] - weight[b.priority] || a.createdAt.localeCompare(b.createdAt);

export function Plan() {
  const tasks = useAll('tasks');
  const reminders = useAll('reminders');
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'tasks';
  const [category, setCategory] = useState<string | null>(null);
  const [adding, setAdding] = useState<'task' | 'routine' | 'reminder' | null>(null);
  if (!tasks || !reminders) return <Skeletons n={4} h={56} />;

  const now = today();
  const open = tasks.filter((t) => !t.repeat && !t.doneAt && (!category || t.category === category)).sort(byImportance);
  const groups: [string, Task[]][] = [
    ['Overdue', open.filter((t) => t.dueDate && t.dueDate < now)], ['Today', open.filter((t) => t.dueDate === now)],
    ['Next 7 days', open.filter((t) => t.dueDate && t.dueDate > now && t.dueDate <= addDays(now, 7))],
    ['Later', open.filter((t) => t.dueDate && t.dueDate > addDays(now, 7))], ['No date', open.filter((t) => !t.dueDate)],
  ];
  const routines = tasks.filter((t) => t.repeat);
  const done = tasks.filter((t) => !t.repeat && t.doneAt).sort((a, b) => b.doneAt!.localeCompare(a.doneAt!));
  const categories = [...new Set(tasks.filter((t) => !t.repeat && !t.doneAt).map((t) => t.category))];
  const add = tab === 'routines' ? 'routine' : tab === 'reminders' ? 'reminder' : 'task';
  const addLabel = { task: 'Task', routine: 'Routine', reminder: 'Reminder' }[add];

  return (
    <div className="mx-auto max-w-[820px]">
      <PageHead title="Tasks and reminders" sub="What needs doing, and what can wait"><Button onClick={() => setAdding(add)}><Plus size={18} />{addLabel}</Button></PageHead>
      <Segmented label="Section" className="mb-6" value={tab} onChange={(t) => setParams(t === 'tasks' ? {} : { tab: t }, { replace: true })} options={[{ id: 'tasks', label: 'To do' }, { id: 'routines', label: 'Routines' }, { id: 'reminders', label: 'Reminders' }, { id: 'done', label: 'Done' }]} />

      {tab === 'tasks' && (
        <>
          {categories.length > 1 && <div className="mb-5 flex flex-wrap gap-1.5">{categories.map((c) => <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>{c}</button>)}</div>}
          {open.length === 0 ? <Empty picture={art('stems/mum')} title="Nothing on the list" action={<Button onClick={() => setAdding('task')}>Add a task</Button>}>Enjoy it, or write down the next thing.</Empty>
            : <div className="pad">{groups.filter(([, l]) => l.length).map(([name, list]) => (
              <section key={name} className="mb-6 last:mb-1"><h2 className={cx('mb-1 text-[1.4rem]', name === 'Overdue' ? 'text-danger' : 'text-primary-ink')}>{name}</h2><div>{list.map((t) => <TaskRow key={t.id} task={t} showDue />)}</div></section>
            ))}</div>}
        </>
      )}
      {tab === 'routines' && (routines.length === 0
        ? <Empty picture={art('stems/daffodil')} title="Build a daily checklist" action={<Button onClick={() => setAdding('routine')}>Add a routine</Button>}>Water the plants, stretch, call home. Routines come back on the days you choose.</Empty>
        : <div className="grid gap-3">{routines.map((t) => <Routine key={t.id} task={t} />)}</div>)}
      {tab === 'reminders' && <Reminders list={reminders} onAdd={() => setAdding('reminder')} />}
      {tab === 'done' && (done.length === 0 ? <Empty picture={art('stems/wheat')} title="No finished tasks yet">Things you tick off are kept here.</Empty> : <div className="pad">{done.map((t) => <TaskRow key={t.id} task={t} showDue />)}</div>)}

      {(adding === 'task' || adding === 'routine') && <TaskSheet routine={adding === 'routine'} onClose={() => setAdding(null)} />}
      {adding === 'reminder' && <ReminderSheet onClose={() => setAdding(null)} />}
    </div>
  );
}

function Routine({ task }: { task: Task }) {
  const week = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6));
  return (
    <div className="card px-3 py-2">
      <div className="flex items-center">
        <div className="min-w-0 flex-1">{taskIsOn(task, today()) ? <TaskRow task={task} /> : <Resting task={task} />}</div>
        <div className="hidden gap-1.5 sm:flex" aria-label="Last seven days">
          {week.map((d) => {
            const on = taskIsOn(task, d);
            const ok = taskDoneOn(task, d);
            return <span key={d} title={`${fmtWeekdayShort(d)}: ${ok ? 'done' : on ? 'not done' : 'rest day'}`} className={cx('grid size-7 place-items-center rounded-full font-heading text-sm', ok ? 'bg-button text-on-button' : on ? 'border border-muted text-muted' : 'text-muted opacity-40')}>{fmtWeekdayShort(d)[0]}</span>;
          })}
        </div>
      </div>
      <p className="pb-1 pl-12 text-sm text-muted">{describeRepeat(task.repeat)}</p>
    </div>
  );
}
function Resting({ task }: { task: Task }) {
  const [edit, setEdit] = useState(false);
  return <><button type="button" className="flex min-h-11 items-center gap-3 pl-3 text-left font-medium" onClick={() => setEdit(true)}><Repeat size={18} className="text-muted" />{task.title}</button>{edit && <TaskSheet task={task} onClose={() => setEdit(false)} />}</>;
}

export const nextAt = (r: Reminder) => {
  if (!r.repeat) return r.at;
  const time = localTime(r.at);
  const passed = toInstant(today(), time) < new Date().toISOString();
  const d = nextOccurrence(localDateOf(r.at), r.repeat, passed ? addDays(today(), 1) : today());
  return d ? toInstant(d, time) : r.at;
};

function Reminders({ list, onAdd }: { list: Reminder[]; onAdd: () => void }) {
  const [edit, setEdit] = useState<Reminder | null>(null);
  const active = list.filter((r) => !r.doneAt).map((r) => ({ r, at: nextAt(r) })).sort((a, b) => a.at.localeCompare(b.at));
  if (!active.length) return <Empty picture={art('stems/violet')} title="No reminders set" action={<Button onClick={onAdd}>Add a reminder</Button>}>For the small things that are easy to forget.</Empty>;
  return (
    <div className="grid gap-2.5">
      {active.map(({ r, at }) => {
        const late = !r.repeat && at < new Date().toISOString();
        return (
          <div key={r.id} className="card flex items-center gap-3 py-2 pr-3 pl-4">
            <Bell size={19} className={late ? 'text-danger' : 'text-primary-ink'} />
            <button type="button" className="min-w-0 flex-1 py-1 text-left" onClick={() => setEdit(r)}>
              <span className="block truncate font-semibold">{r.title}</span>
              <span className={cx('text-sm', late ? 'font-semibold text-danger' : 'text-muted')}>{late && 'Missed, '}{r.repeat ? `${describeRepeat(r.repeat)} at ${fmtTime(at)}` : fmtDateTime(at)}</span>
            </button>
            {!r.repeat && <Button small variant="soft" onClick={() => void patch('reminders', r.id, { doneAt: new Date().toISOString() })}>Done</Button>}
          </div>
        );
      })}
      {edit && <ReminderSheet reminder={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
