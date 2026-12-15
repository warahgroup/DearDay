import DOMPurify from 'dompurify';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { db } from '@/db/db';
import { moodName } from '@/db/defaults';
import type { Entry, Media, Settings } from '@/db/types';
import { fmtLong } from '@/lib/dates';
import { ALL_WRITING_FONTS, diarySize, fontCss } from '@/lib/theme';
import { MusicCard, PhotoGrid, VoiceCard } from '../Attachments';
import { MoodIcon } from '../Mood';

/** Everything on a page sits on 32px lines, so writing, rules and page breaks always agree. */
export const RULE = 32;
export const PAD = { x: 43, top: 62, bottom: 46 };
export interface Geo { w: number; lines: number; h: number }

export const writingStyle = (entry: Pick<Entry, 'font'>, fonts: Settings['fonts']): CSSProperties => {
  const font = entry.font ?? fonts.diary;
  return { '--entry-font': fontCss(ALL_WRITING_FONTS, font), '--entry-size': diarySize(font) } as CSSProperties;
};
export const cleanHtml = (html: string) => DOMPurify.sanitize(html, { FORBID_TAGS: ['img', 'style', 'form', 'input'] });

/** Photos, players and cards are never cut in half: one that would cross a page edge starts the next page. */
export function settle(root: HTMLElement, pageHeight: number) {
  const top = root.getBoundingClientRect().top, scale = root.offsetWidth ? root.getBoundingClientRect().width / root.offsetWidth : 1;
  for (const el of root.querySelectorAll<HTMLElement>('[data-keep]')) {
    el.style.marginTop = '';
    const into = ((el.getBoundingClientRect().top - top) / scale) % pageHeight, h = el.offsetHeight + 10;
    // The extra room keeps tape and tilted corners on the same page as their photo.
    if (h + 14 <= pageHeight && into > 14 && into + h > pageHeight) el.style.marginTop = `${pageHeight - into + 14 + (parseFloat(getComputedStyle(el).marginTop) || 0)}px`;
  }
}

/** One entry laid out as a single tall strip. A page shows a window onto it. */
export function EntryFlow({ entry, media, geo }: { entry: Entry; media: Media[]; geo: Geo }) {
  const ref = useRef<HTMLDivElement>(null);
  const html = useMemo(() => cleanHtml(entry.html), [entry.html]);
  useLayoutEffect(() => { settle(ref.current!, geo.lines * RULE); });
  const pictures = media.filter((m) => m.kind !== 'audio');
  const voices = media.filter((m) => m.kind === 'audio');
  return (
    <div ref={ref}>
      <EntryDate date={entry.date} mood={entry.mood} draft={entry.isDraft} />
      <h1 className="mb-8 text-[1.95rem] leading-8 text-primary-ink">{entry.title || 'Untitled page'}</h1>
      <div className="ink" dangerouslySetInnerHTML={{ __html: html }} />
      {pictures.length > 0 && <div className="pt-8"><PhotoGrid media={pictures} /></div>}
      {voices.map((m) => <div key={m.id} data-keep className="pt-4"><VoiceCard media={m} /></div>)}
      {entry.music.map((l) => <div key={l.id} data-keep className="pt-4"><MusicCard link={l} /></div>)}
    </div>
  );
}
export function EntryDate({ date, mood, draft }: { date: string; mood: string | null; draft?: boolean }) {
  return (
    <p className="flex h-8 items-center gap-2 font-heading text-[1.06rem] text-accent-ink italic">
      <span className="truncate">{fmtLong(date)}</span>
      {mood && <span className="-my-1 shrink-0" title={`Feeling ${moodName(mood).toLowerCase()}`}><MoodIcon mood={mood} size={32} /></span>}
      {draft && <span className="tag not-italic">Draft</span>}
    </p>
  );
}

/** Heights already worked out, kept for as long as the app is open. */
const known = new Map<string, number>();
const keyOf = (e: Entry, m: Media[], geo: Geo, font: string) => [e.id, e.updatedAt, m.map((x) => x.updatedAt).join(), geo.w, geo.lines, e.font ?? font].join('|');

/** Lays entries out of sight, a dozen at a time, to learn how many pages each one needs. */
export function useHeights(entries: Entry[], media: Map<string, Media[]>, geo: Geo | null, fonts: Settings['fonts']) {
  const [, bump] = useState(0);
  const [fontsReady, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const families = useMemo(() => [...new Set([fontCss(ALL_WRITING_FONTS, fonts.diary), ...entries.map((e) => fontCss(ALL_WRITING_FONTS, e.font ?? fonts.diary))])], [entries, fonts.diary]);
  useLayoutEffect(() => {
    let live = true;
    void Promise.all([...families, 'var(--font-heading)'].map((f) => document.fonts.load(`20px ${f.startsWith('var') ? getComputedStyle(document.documentElement).getPropertyValue('--font-heading') : f}`).catch(() => []))).then(() => live && setReady(true));
    return () => { live = false; };
  }, [families]);
  const waiting = geo && fontsReady ? entries.filter((e) => !known.has(keyOf(e, media.get(e.id) ?? [], geo, fonts.diary))).slice(0, 12) : [];
  useLayoutEffect(() => {
    if (!geo || !waiting.length || !box.current) return;
    waiting.forEach((e, i) => known.set(keyOf(e, media.get(e.id) ?? [], geo, fonts.diary), (box.current!.children[i] as HTMLElement).offsetHeight));
    bump((n) => n + 1);
  });
  const ready = !!geo && fontsReady && waiting.length === 0;
  return {
    ready,
    height: (e: Entry) => (geo ? known.get(keyOf(e, media.get(e.id) ?? [], geo, fonts.diary)) ?? 0 : 0),
    measurer: geo && waiting.length > 0 && (
      <div aria-hidden inert ref={box} className="pg pointer-events-none !fixed !inset-auto !top-0 !left-0 -z-10 !block opacity-0" style={{ width: geo.w - PAD.x * 2 }}>
        {waiting.map((e) => <div key={e.id} style={writingStyle(e, fonts)} className="flow-root"><EntryFlow entry={e} media={media.get(e.id) ?? []} geo={geo} /></div>)}
      </div>
    ),
  };
}
export const mediaByOwner = async (ids: string[]) => {
  const map = new Map<string, Media[]>();
  for (const m of await db().media.where('ownerId').anyOf(ids).toArray()) if (!m.deletedAt) map.set(m.ownerId, [...(map.get(m.ownerId) ?? []), m]);
  for (const l of map.values()) l.sort((a, b) => a.order - b.order);
  return map;
};
