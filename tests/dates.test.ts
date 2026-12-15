import { describe, expect, it } from 'vitest';
import type { RepeatRule, Task } from '@/db/types';
import { addDays, addMonths, daysBetween, localTime, monthGrid, toInstant } from '@/lib/dates';
import { describeRepeat, expandEvents, nextOccurrence, occurrenceDates, taskDoneOn, taskIsOn } from '@/lib/recurrence';
import { event } from './helpers';

const rule = (freq: RepeatRule['freq'], extra: Partial<RepeatRule> = {}): RepeatRule => ({ freq, interval: 1, until: null, ...extra });

describe('dates', () => {
  it('moves across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(daysBetween('2026-02-27', '2026-03-01')).toBe(2);
  });
  it('builds whole weeks that contain the month', () => {
    const g = monthGrid('2026-12-15', 1);
    expect(g.length % 7).toBe(0);
    expect(g).toContain('2026-12-01');
    expect(g).toContain('2026-12-31');
    expect(g[0]).toBe('2026-11-30');
  });
  it('keeps a local time through an instant and back', () => {
    expect(localTime(toInstant('2026-06-10', '09:05'))).toBe('09:05');
    expect(localTime(toInstant('2026-06-10', '9:5'))).toBe('09:05');
  });
});

describe('repeats', () => {
  it('weekly on chosen days', () => expect(occurrenceDates('2026-12-01', rule('weekly', { weekdays: [1, 3] }), '2026-12-01', '2026-12-14')).toEqual(['2026-12-02', '2026-12-07', '2026-12-09', '2026-12-14']));
  it('every second week stays in step far from the start', () => expect(occurrenceDates('2026-01-05', rule('weekly', { interval: 2 }), '2026-06-01', '2026-06-30')).toEqual(['2026-06-08', '2026-06-22']));
  it('the 31st returns after a short month', () => expect(occurrenceDates('2026-01-31', rule('monthly'), '2026-01-01', '2026-03-31')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']));
  it('a 29 February birthday happens every year', () => expect(occurrenceDates('2024-02-29', rule('yearly'), '2025-01-01', '2028-12-31')).toEqual(['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']));
  it('stops at the end date and skips removed days', () => expect(occurrenceDates('2026-12-01', rule('daily', { until: '2026-12-05' }), '2026-12-01', '2026-12-31', ['2026-12-03'])).toEqual(['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05']));
  it('finds the next one', () => {
    expect(nextOccurrence('2020-05-20', rule('yearly'), '2026-12-15')).toBe('2027-05-20');
    expect(nextOccurrence('2026-12-20', null, '2026-12-15')).toBe('2026-12-20');
    expect(nextOccurrence('2026-12-10', null, '2026-12-15')).toBeNull();
  });
  it('shows a multi-day event that began before the range', () => expect(expandEvents([event({ startDate: '2026-11-29', endDate: '2026-12-02' })], '2026-12-01', '2026-12-31')).toHaveLength(1));
  it('describes itself in words', () => expect(describeRepeat(rule('weekly')).toLowerCase()).toContain('week'));
});

describe('routines', () => {
  const t = { repeat: rule('daily'), dueDate: '2026-12-01', doneDates: ['2026-12-02'], doneAt: null, createdAt: '2026-12-01T00:00:00Z', deletedAt: null } as unknown as Task;
  it('is ticked per day', () => {
    expect(taskIsOn(t, '2026-12-03')).toBe(true);
    expect(taskDoneOn(t, '2026-12-02')).toBe(true);
    expect(taskDoneOn(t, '2026-12-03')).toBe(false);
  });
});
