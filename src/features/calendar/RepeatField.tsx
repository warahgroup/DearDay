import { Field, Input, Select } from '@/components/ui';
import type { RepeatRule } from '@/db/types';
import { fromISODate } from '@/lib/dates';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function RepeatField({ value, start, onChange }: { value: RepeatRule | null; start: string; onChange: (r: RepeatRule | null) => void }) {
  const day = fromISODate(start).getDay();
  const set = (c: Partial<RepeatRule>) => value && onChange({ ...value, ...c });
  return (
    <div className="grid gap-3">
      <Field label="Repeat">
        {(id) => (
          <Select id={id} value={value?.freq ?? ''} onChange={(e) => onChange(e.target.value ? { freq: e.target.value as RepeatRule['freq'], interval: 1, until: null, ...(e.target.value === 'weekly' && { weekdays: [day] }) } : null)}>
            <option value="">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="monthly">Every month</option><option value="yearly">Every year</option>
          </Select>
        )}
      </Field>
      {value && (
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Every how many ${{ daily: 'days', weekly: 'weeks', monthly: 'months', yearly: 'years' }[value.freq]}`}>{(id) => <Input id={id} type="number" min={1} max={99} value={value.interval} onChange={(e) => set({ interval: Math.min(99, Math.max(1, Number(e.target.value) || 1)) })} />}</Field>
          <Field label="Until (optional)">{(id) => <Input id={id} type="date" min={start} value={value.until ?? ''} onChange={(e) => set({ until: e.target.value || null })} />}</Field>
        </div>
      )}
      {value?.freq === 'weekly' && (
        <div role="group" aria-label="On these days" className="flex gap-1.5">
          {DAYS.map((d, i) => {
            const on = value.weekdays?.includes(i) ?? false;
            return <button key={i} type="button" aria-label={NAMES[i]} aria-pressed={on} className="chip size-10 justify-center rounded-full p-0" onClick={() => { const next = on ? value.weekdays!.filter((x) => x !== i) : [...(value.weekdays ?? []), i]; if (next.length) set({ weekdays: next }); }}>{d}</button>;
          })}
        </div>
      )}
    </div>
  );
}
