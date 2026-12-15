import { Flag } from 'lucide-react';
import { useState } from 'react';
import { cx } from '@/components/ui';
import { patch } from '@/db/repo';
import type { Task } from '@/db/types';
import { fmtTime, relativeDay, toInstant, today } from '@/lib/dates';
import { isOverdue, taskDoneOn } from '@/lib/recurrence';
import { TaskSheet } from './TaskSheet';

export const toggleTask = (t: Task, date: string) =>
  t.repeat
    ? patch('tasks', t.id, { doneDates: t.doneDates.includes(date) ? t.doneDates.filter((d) => d !== date) : [...t.doneDates, date] })
    : patch('tasks', t.id, { doneAt: t.doneAt ? null : new Date().toISOString() });

export function TaskRow({ task, date = today(), showDue }: { task: Task; date?: string; showDue?: boolean }) {
  const [edit, setEdit] = useState(false);
  const done = taskDoneOn(task, date);
  const late = isOverdue(task, today());
  const when = [showDue && task.dueDate && !task.repeat && relativeDay(task.dueDate), task.dueTime && fmtTime(toInstant(date, task.dueTime)), showDue && task.category].filter(Boolean).join(', ');
  return (
    <div className="task flex items-center gap-1">
      <button type="button" role="checkbox" aria-checked={done} aria-label={`Mark ${task.title} ${done ? 'not done' : 'done'}`} onClick={() => void toggleTask(task, date)} className="grid size-11 shrink-0 place-items-center">
        <span className="tick" data-on={done || undefined}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 14l5 5L21 4" /></svg></span>
      </button>
      <button type="button" className="min-w-0 flex-1 py-2 text-left" onClick={() => setEdit(true)}>
        <span className={cx('block text-[1.06rem] font-medium break-words', done && 'text-muted line-through')}>{task.title}</span>
        {when && <span className={cx('block text-sm', late ? 'font-semibold text-danger' : 'text-muted')}>{late && 'Overdue, '}{when}</span>}
      </button>
      {task.priority === 'high' && !done && <Flag size={16} className="mr-2 shrink-0 fill-accent text-accent" aria-label="High priority" />}
      {edit && <TaskSheet task={task} onClose={() => setEdit(false)} />}
    </div>
  );
}
