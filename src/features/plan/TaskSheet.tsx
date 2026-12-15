import { Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from '@/app/ui';
import { Button, Field, Input, Segmented, Sheet, SwitchRow, Textarea } from '@/components/ui';
import { TASK_CATEGORIES } from '@/db/defaults';
import { create, patch, remove, restore } from '@/db/repo';
import type { Reminder, Task } from '@/db/types';
import { RepeatField } from '@/features/calendar/RepeatField';
import { localDateOf, localTime, toInstant, today } from '@/lib/dates';

const undoable = (table: 'tasks' | 'reminders', id: string, text: string) => {
  void remove(table, id);
  toast(text, { action: { label: 'Undo', run: () => void restore(table, id) } });
};

export function TaskSheet({ task, title: t0, notes: n0, routine, onClose, onSaved }: { task?: Task; title?: string; notes?: string; routine?: boolean; onClose: () => void; onSaved?: () => void }) {
  const [title, setTitle] = useState(task?.title ?? t0 ?? '');
  const [notes, setNotes] = useState(task?.notes ?? n0 ?? '');
  const [dueDate, setDueDate] = useState(task ? (task.dueDate ?? '') : today());
  const [dueTime, setDueTime] = useState(task?.dueTime ?? '');
  const [priority, setPriority] = useState(task?.priority ?? 'normal');
  const [category, setCategory] = useState(task?.category ?? 'Personal');
  const [repeat, setRepeat] = useState(task?.repeat ?? (routine ? { freq: 'daily' as const, interval: 1, until: null } : null));
  const [remind, setRemind] = useState(task?.remind ?? false);
  const listId = useId();
  const submit = async () => {
    const v = { title: title.trim(), notes, dueDate: dueDate || (repeat ? today() : null), dueTime: dueTime || null, priority, category: category.trim() || 'Personal', repeat, remind: remind && !!(dueDate || repeat) };
    if (task) await patch('tasks', task.id, v);
    else await create('tasks', { ...v, doneAt: null, doneDates: [] });
    onSaved?.();
    onClose();
  };
  return (
    <Sheet title={task ? 'Edit task' : routine ? 'New routine' : 'New task'} onClose={onClose} footer={
      <>
        {task && <Button variant="ghost" className="mr-auto text-danger" onClick={() => { undoable('tasks', task.id, 'Task deleted.'); onClose(); }}><Trash2 size={17} />Delete</Button>}
        <Button disabled={!title.trim()} onClick={() => void submit()}>{task ? 'Save changes' : 'Add'}</Button>
      </>
    }>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (title.trim()) void submit(); }}>
        <Field label={routine ? 'What do you do?' : 'What needs doing?'}>{(id) => <Input id={id} autoFocus={!task} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={repeat ? 'Starting' : 'Due date'}>{(id) => <Input id={id} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />}</Field>
          <Field label="Time (optional)">{(id) => <Input id={id} type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} />}</Field>
        </div>
        <RepeatField value={repeat} start={dueDate || today()} onChange={setRepeat} />
        <div>
          <p className="mb-1.5 text-sm font-semibold">Priority</p>
          <Segmented label="Priority" value={priority} onChange={setPriority} options={[{ id: 'low', label: 'Low' }, { id: 'normal', label: 'Normal' }, { id: 'high', label: 'High' }]} />
        </div>
        <Field label="Category" hint="Pick one or type your own.">{(id) => <><Input id={id} list={listId} maxLength={30} value={category} onChange={(e) => setCategory(e.target.value)} /><datalist id={listId}>{TASK_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist></>}</Field>
        <Field label="Details">{(id) => <Textarea id={id} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
        <SwitchRow title="Remind me" hint={dueTime ? 'At the time above.' : 'At 9 in the morning on the day.'} checked={remind} onChange={setRemind} disabled={!dueDate && !repeat} />
      </form>
    </Sheet>
  );
}

export function ReminderSheet({ reminder, title: t0, notes: n0, onClose, onSaved }: { reminder?: Reminder; title?: string; notes?: string; onClose: () => void; onSaved?: () => void }) {
  const soon = new Date(Date.now() + 3_600_000);
  soon.setMinutes(0, 0, 0);
  const [title, setTitle] = useState(reminder?.title ?? t0 ?? '');
  const [notes, setNotes] = useState(reminder?.notes ?? n0 ?? '');
  const [date, setDate] = useState(localDateOf(reminder?.at ?? soon.toISOString()));
  const [time, setTime] = useState(localTime(reminder?.at ?? soon.toISOString()));
  const [category, setCategory] = useState(reminder?.category ?? 'Personal');
  const [repeat, setRepeat] = useState(reminder?.repeat ?? null);
  const at = toInstant(date, time);
  const past = !repeat && at < new Date().toISOString();
  const submit = async () => {
    const v = { title: title.trim(), notes, at, category, repeat, doneAt: null };
    if (reminder) await patch('reminders', reminder.id, v);
    else await create('reminders', v);
    onSaved?.();
    onClose();
  };
  return (
    <Sheet title={reminder ? 'Edit reminder' : 'New reminder'} onClose={onClose} footer={
      <>
        {reminder && <Button variant="ghost" className="mr-auto text-danger" onClick={() => { undoable('reminders', reminder.id, 'Reminder deleted.'); onClose(); }}><Trash2 size={17} />Delete</Button>}
        <Button disabled={!title.trim() || past} onClick={() => void submit()}>{reminder ? 'Save changes' : 'Add reminder'}</Button>
      </>
    }>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (title.trim() && !past) void submit(); }}>
        <Field label="Remind me to">{(id) => <Input id={id} autoFocus={!reminder} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">{(id) => <Input id={id} type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />}</Field>
          <Field label="Time">{(id) => <Input id={id} type="time" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} />}</Field>
        </div>
        {past && <p role="alert" className="text-sm font-medium text-danger">That time has already passed.</p>}
        <RepeatField value={repeat} start={date} onChange={setRepeat} />
        <Field label="Category">{(id) => <Input id={id} maxLength={30} value={category} onChange={(e) => setCategory(e.target.value)} />}</Field>
        <Field label="Details">{(id) => <Textarea id={id} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
        <p className="text-sm text-muted">Reminders show while DearDay is open. A browser app cannot promise an exact alarm once it is closed, so use your phone’s alarm for anything you must not miss.</p>
      </form>
    </Sheet>
  );
}
