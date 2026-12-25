import { useLiveQuery } from 'dexie-react-hooks';
import { BellRing } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui';
import { db } from '@/db/db';
import { useSettings } from '@/db/hooks';
import { all, patch } from '@/db/repo';
import type { Fired } from '@/db/types';
import { alertsBetween } from '@/lib/reminders';
import { showNotification } from './notify';

const LOOK_BACK = 12 * 3_600_000;

/** Checks for due reminders while DearDay is open, and catches up on recent ones when it reopens. */
export function ReminderHost() {
  const { notifications } = useSettings();
  const prefs = useRef(notifications);
  prefs.current = notifications;
  const go = useNavigate();
  const showing = useLiveQuery(() => db().fired.filter((f) => f.state === 'shown').toArray(), []) ?? [];

  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (stopped) return;
      const d = db();
      const now = Date.now();
      const [events, tasks, reminders, entries] = await Promise.all([all('events'), all('tasks'), all('reminders'), all('entries')]);
      const written = new Set(entries.filter((e) => !e.isDraft && (e.text.trim() || e.title.trim())).map((e) => e.date));
      const due = alertsBetween({ events, tasks, reminders, prefs: prefs.current, written }, now - LOOK_BACK, now);
      for (const a of due) {
        if (await d.fired.get(a.key)) continue;
        await d.fired.put({ key: a.key, firedAt: new Date().toISOString(), state: 'shown', until: null, title: a.title, body: a.body, url: a.url });
        if (prefs.current.enabled) void showNotification(a.title, a.body, a.url, a.key);
      }
      const awake = await d.fired.filter((f) => f.state === 'snoozed' && !!f.until && f.until <= new Date(now).toISOString()).toArray();
      for (const f of awake) {
        await d.fired.update(f.key, { state: 'shown', until: null });
        if (prefs.current.enabled) void showNotification(f.title, f.body, f.url, f.key);
      }
      const old = new Date(now - 40 * 86_400_000).toISOString();
      await d.fired.filter((f) => f.state === 'dismissed' && f.firedAt < old).delete();
    };
    const run = () => void check().catch(() => {});
    run();
    const t = setInterval(run, 10_000);
    return () => { stopped = true; clearInterval(t); };
  }, []);

  const dismiss = async (f: Fired) => {
    await db().fired.update(f.key, { state: 'dismissed' });
    const [type, id] = f.key.split(':');
    if (type !== 'reminder') return;
    const r = await db().reminders.get(id);
    if (r && !r.repeat) await patch('reminders', id, { doneAt: new Date().toISOString() });
  };
  const snooze = (f: Fired) => db().fired.update(f.key, { state: 'snoozed', until: new Date(Date.now() + 10 * 60_000).toISOString() });

  if (!showing.length) return null;
  return (
    <section aria-label="Reminders" className="fixed inset-x-3 top-3 z-40 grid gap-2 sm:left-auto sm:w-[360px]">
      {showing.slice(0, 3).map((f) => (
        <div key={f.key} role="alert" className="toast !block !bg-page !text-text" style={{ border: '1px solid var(--border)' }}>
          <button type="button" className="flex w-full items-start gap-3 text-left" onClick={() => { void dismiss(f); void go(f.url); }}>
            <BellRing size={20} className="mt-0.5 shrink-0 text-accent-ink" />
            <span className="min-w-0"><span className="block font-semibold">{f.title}</span><span className="block text-sm text-muted">{f.body}</span></span>
          </button>
          <div className="mt-2.5 flex justify-end gap-1.5">
            <Button small variant="ghost" onClick={() => void snooze(f)}>Snooze 10 min</Button>
            <Button small onClick={() => void dismiss(f)}>Dismiss</Button>
          </div>
        </div>
      ))}
      {showing.length > 3 && <p className="text-right text-sm font-semibold">{showing.length - 3} more</p>}
    </section>
  );
}
