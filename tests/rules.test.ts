import { describe, expect, it } from 'vitest';
import { defaultSettings } from '@/db/defaults';
import type { Entry, Memory, Reminder, Task } from '@/db/types';
import { onThisDay, summarise } from '@/features/memories/summary';
import { branch, tidy } from '@/features/create/mindLayout';
import { assistantNotes } from '@/lib/assistant';
import { addDays, toInstant } from '@/lib/dates';
import { parseMusicLink } from '@/lib/music';
import { alertsBetween } from '@/lib/reminders';
import { contrast, PALETTES, paletteVars, resolveBinding, toDark } from '@/lib/theme';
import { existsSync } from 'node:fs';
import { COVERS } from '@/features/diary/book/covers';
import { FREE_ART, PREMIUM_PACKS, TRIM_ART } from '@/features/stickers/art';
import { BUILT_IN_PREMIUM_PACKS } from '../server/catalog';
import { event } from './helpers';

const base = { createdAt: '2020-01-01T00:00:00.000Z', updatedAt: '2020-01-01T00:00:00.000Z', deletedAt: null, version: 0 };
const task = (t: Partial<Task>): Task => ({ ...base, id: 't', title: 'Task', notes: '', dueDate: null, dueTime: null, priority: 'normal', category: 'Home', repeat: null, remind: false, doneAt: null, doneDates: [], ...t });
const entry = (e: Partial<Entry>): Entry => ({ ...base, id: 'p', bookId: null, title: '', html: '', text: '', date: '2026-12-15', mood: null, tags: [], isFavorite: false, isDraft: false, font: null, paper: null, border: null, stickers: [], music: [], ...e });
const TODAY = '2026-12-15';

describe('margin notes', () => {
  const run = (x: Partial<Parameters<typeof assistantNotes>[0]>) => assistantNotes({ events: [], tasks: [], reminders: [], entries: [], links: [], today: TODAY, ...x });
  it('counts overdue tasks and tomorrow', () => {
    const n = run({ tasks: [task({ id: 'a', dueDate: '2026-12-10' }), task({ id: 'b', dueDate: '2026-12-11' })], events: [event({ startDate: addDays(TODAY, 1), title: 'Dentist' })] });
    expect(n.map((x) => x.text)).toEqual(['You have two overdue tasks.', 'You have “Dentist” tomorrow.']);
  });
  it('asks about yesterday until a page is linked', () => {
    const e = event({ id: 'trip', startDate: '2026-12-14', title: 'Picnic' });
    expect(run({ events: [e] })[0].action?.to).toBe('/diary/new?event=trip&date=2026-12-14');
    expect(run({ events: [e], links: [{ ...base, id: 'l', entryId: 'p', eventId: 'trip', occurrenceDate: '2026-12-14' }] })).toEqual([]);
  });
});

describe('reminders', () => {
  const prefs = { ...defaultSettings('u').notifications, enabled: true };
  const at = (d: string, t: string) => Date.parse(toInstant(d, t));
  it('fires before an event, for each repeat', () => {
    const e = event({ allDay: false, startDate: TODAY, startAt: toInstant(TODAY, '18:00'), repeat: { freq: 'daily', interval: 1, until: null }, reminders: [30] });
    const a = alertsBetween({ events: [e], tasks: [], reminders: [], prefs }, at(TODAY, '17:00'), at(addDays(TODAY, 1), '18:00'));
    expect(a.map((x) => x.at)).toEqual([at(TODAY, '17:30'), at(addDays(TODAY, 1), '17:30')]);
  });
  it('a day-before reminder works for an all-day birthday', () => expect(alertsBetween({ events: [event({ category: 'birthday', startDate: '2026-12-16', reminders: [1440] })], tasks: [], reminders: [], prefs }, at(TODAY, '08:00'), at(TODAY, '10:00'))).toHaveLength(1));
  it('stays quiet when a kind is turned off or done', () => {
    const r: Reminder = { ...base, id: 'r', title: 'Water plants', notes: '', at: toInstant(TODAY, '09:30'), category: '', repeat: null, doneAt: null };
    const win = [at(TODAY, '09:00'), at(TODAY, '10:00')] as const;
    expect(alertsBetween({ events: [], tasks: [], reminders: [r], prefs }, ...win)).toHaveLength(1);
    expect(alertsBetween({ events: [], tasks: [], reminders: [r], prefs: { ...prefs, reminders: false } }, ...win)).toHaveLength(0);
    expect(alertsBetween({ events: [], tasks: [], reminders: [{ ...r, doneAt: r.at }], prefs }, ...win)).toHaveLength(0);
  });
});

describe('memories', () => {
  it('brings back the same day in earlier years only', () => {
    const entries = [entry({ id: '1', date: '2025-12-15', title: 'Last year' }), entry({ id: '2', date: '2024-12-15', title: 'Before' }), entry({ id: '3', date: '2025-12-14' }), entry({ id: '4', date: '2025-12-15', isDraft: true })];
    expect(onThisDay({ entries, events: [], memories: [] }, TODAY).map((d) => [d.label, d.items.map((i) => i.title)])).toEqual([['A year ago', ['Last year']], ['2 years ago', ['Before']]]);
  });
  it('copes with 29 February', () => expect(() => onThisDay({ entries: [entry({ date: '2023-02-28' })], events: [], memories: [] }, '2024-02-29')).not.toThrow());
  it('adds up a month', () => {
    const s = summarise({ entries: [entry({ text: 'one two three', tags: ['home'], mood: 'good' }), entry({ id: 'x', date: '2026-11-30', text: 'no' })], events: [], memories: [] as Memory[], media: [], moods: [{ ...base, id: TODAY, mood: 'great', stickers: [] }] }, '2026-12-01', '2026-12-31');
    expect(s).toMatchObject({ pages: 1, words: 3, tags: ['home'], moods: [{ mood: 'great', count: 1 }] });
  });
});

describe('look', () => {
  for (const p of PALETTES)
    for (const [name, c] of [['light', p.colors], ['dark', toDark(p.colors)]] as const)
      it(`${p.name} is readable in ${name}`, () => {
        const v = paletteVars(c);
        expect(contrast(v['--text'], v['--page'])).toBeGreaterThanOrEqual(7);
        for (const bg of ['--page', '--wash', '--page-deep']) expect(contrast(v['--muted'], v[bg])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(v['--on-button'], v['--button'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(v['--primary-ink'], v['--page'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(v['--accent-ink'], v['--page'])).toBeGreaterThanOrEqual(4.5);
        // Today's date and chosen chips set the inks on their own washes.
        expect(contrast(v['--accent-ink'], v['--wash-accent'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(v['--primary-ink'], v['--wash-primary'])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(v['--on-bg'], v['--bg'])).toBeGreaterThanOrEqual(4.5);
      });
});

describe('stickers', () => {
  const all = [...FREE_ART.map((x) => ({ ...x, at: `free/${x.id}` })), ...TRIM_ART.map((x) => ({ ...x, at: `trim/${x.id}` })), ...PREMIUM_PACKS.flatMap((p) => p.stickers.map((x) => ({ ...x, at: `${p.id}/${x.id}` })))];
  it('has at least 50 of our own, 30 of them free', () => { expect(FREE_ART).toHaveLength(30); expect(all.length).toBeGreaterThanOrEqual(50); });
  it('never repeats an id or a name within a drawer', () => { expect(new Set(all.map((x) => x.at)).size).toBe(all.length); for (const p of PREMIUM_PACKS) expect(new Set(p.stickers.map((x) => x.name)).size).toBe(p.stickers.length); });
  it('has a painted picture for every sticker', () => expect(all.filter((x) => !existsSync(`src/assets/art/stickers/${x.at}.webp`)).map((x) => x.at)).toEqual([]));
  it('every premium pack exists on the server', () => expect(PREMIUM_PACKS.map((p) => p.id).sort()).toEqual([...BUILT_IN_PREMIUM_PACKS].sort()));
});

describe('stationery', () => {
  it.each(PALETTES)('$name has its own flowers, endpapers and readable lettering', (p) => {
    for (const kind of ['corners', 'endpapers', 'garlands', 'wreaths']) expect(existsSync(`src/assets/art/${kind}/${p.id}.webp`)).toBe(true);
    for (const appearance of ['light', 'dark'] as const) { const b = resolveBinding({ paletteId: p.id, customPalette: null, appearance }, false); expect(contrast(b.foil, b.cloth)).toBeGreaterThanOrEqual(4.5); }
  });
  it('has a stamp for every cover', () => expect(COVERS.filter((c) => !existsSync(`src/assets/art/covers/${c.id}.webp`))).toEqual([]));
});

describe('mind map', () => {
  const node = (id: string, parentId: string | null) => ({ id, parentId, text: id, x: 0, y: 0, color: '#000000' });
  const doc = { nodes: [node('r', null), ...['a', 'b', 'c', 'd'].map((x) => node(x, 'r')), node('a1', 'a'), node('a2', 'a')], links: [] };
  it('tidies without overlaps', () => { const n = tidy(doc).nodes; for (const a of n) for (const b of n) if (a !== b) expect(Math.abs(a.x - b.x) > 150 || Math.abs(a.y - b.y) >= 60).toBe(true); });
  it('finds a whole branch', () => expect([...branch(doc.nodes, 'a')].sort()).toEqual(['a', 'a1', 'a2']));
});

describe('music links', () => {
  it('knows the services and refuses unsafe links', () => {
    expect(parseMusicLink('https://open.spotify.com/track/abc')?.service).toBe('spotify');
    expect(parseMusicLink('https://music.youtube.com/watch?v=abc')?.service).toBe('youtube-music');
    expect(parseMusicLink('javascript:alert(1)')).toBeNull();
    expect(parseMusicLink('hello')).toBeNull();
  });
});
