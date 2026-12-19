import { beforeEach, describe, expect, it } from 'vitest';
import { checkPin, clearLock, readLock, setLockAfter, setPin, validPin, waitAfter } from '@/lib/lock';
import { PROMPTS, promptFor } from '@/lib/prompts';
import { wordCount, writingStreak } from '@/lib/streak';

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k) },
});

const page = (date: string, extra: Partial<{ isDraft: boolean; deletedAt: string | null; text: string; title: string }> = {}) => ({ date, isDraft: false, deletedAt: null, text: 'Hello', title: '', ...extra });

describe('writing streak', () => {
  it('counts days in a row up to today', () => {
    expect(writingStreak([page('2026-12-17'), page('2026-12-18'), page('2026-12-19')], '2026-12-19')).toEqual({ days: 3, today: true });
  });
  it('keeps a run alive until today ends', () => {
    expect(writingStreak([page('2026-12-17'), page('2026-12-18')], '2026-12-19')).toEqual({ days: 2, today: false });
  });
  it('breaks on a missed day and crosses the new year', () => {
    expect(writingStreak([page('2026-12-30'), page('2026-12-31'), page('2027-01-01')], '2027-01-01').days).toBe(3);
    expect(writingStreak([page('2026-12-15'), page('2026-12-17')], '2026-12-17').days).toBe(1);
  });
  it('ignores drafts, deleted and blank pages, and counts two pages on a day once', () => {
    const list = [page('2026-12-18', { isDraft: true }), page('2026-12-18', { deletedAt: 'x' }), page('2026-12-18', { text: '  ' }), page('2026-12-19'), page('2026-12-19')];
    expect(writingStreak(list, '2026-12-19')).toEqual({ days: 1, today: true });
    expect(writingStreak([], '2026-12-19')).toEqual({ days: 0, today: false });
  });
});

describe('word count', () => {
  it('counts English and Tamil words and skips stray marks', () => {
    expect(wordCount('Walked by the lake.\nThe tea stall was open.')).toBe(9);
    expect(wordCount('இன்று மிகவும் நல்ல நாள்')).toBe(4);
    expect(wordCount('  -  … ')).toBe(0);
    expect(wordCount('')).toBe(0);
  });
});

describe('prompts', () => {
  it('gives the same question all day and another tomorrow', () => {
    expect(promptFor('2026-12-19')).toBe(promptFor('2026-12-19'));
    expect(promptFor('2026-12-19')).not.toBe(promptFor('2026-12-20'));
    expect(promptFor('2026-12-19', 1)).not.toBe(promptFor('2026-12-19'));
  });
  it('always lands on a real question, even far ahead or behind', () => {
    for (const d of ['1970-01-01', '2026-02-28', '2099-12-31']) for (const k of [0, 5, 999]) expect(PROMPTS).toContain(promptFor(d, k));
    expect(new Set(PROMPTS).size).toBe(PROMPTS.length);
  });
});

describe('PIN lock', () => {
  beforeEach(() => store.clear());
  it('only accepts 4 to 8 numbers', () => {
    expect(validPin('1234')).toBe(true);
    expect(validPin('12345678')).toBe(true);
    expect(validPin('123')).toBe(false);
    expect(validPin('12a4')).toBe(false);
    expect(validPin('123456789')).toBe(false);
  });
  it('stores a salted hash, never the PIN, and checks it', async () => {
    const rec = await setPin('u1', '2468', 5);
    expect(JSON.stringify(readLock('u1'))).not.toContain('2468');
    expect(await checkPin(rec, '2468')).toBe(true);
    expect(await checkPin(rec, '2469')).toBe(false);
    const again = await setPin('u2', '2468', 5);
    expect(again.hash).not.toBe(rec.hash);
  });
  it('keeps each account separate and can be turned off', async () => {
    await setPin('u1', '1111', 0);
    expect(readLock('u2')).toBeNull();
    setLockAfter('u1', 15);
    expect(readLock('u1')?.after).toBe(15);
    clearLock('u1');
    expect(readLock('u1')).toBeNull();
  });
  it('rejects a PIN that is too short', async () => {
    await expect(setPin('u1', '12', 0)).rejects.toThrow();
  });
  it('makes people wait longer after many wrong tries', () => {
    expect(waitAfter(4)).toBe(0);
    expect(waitAfter(5)).toBe(30);
    expect(waitAfter(8)).toBe(60);
    expect(waitAfter(100)).toBe(300);
  });
});
