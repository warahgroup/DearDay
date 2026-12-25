import { useLiveQuery } from 'dexie-react-hooks';
import { Download, FileText, RefreshCw, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { install, useInstall } from '@/app/install';
import { toast, toastError } from '@/app/ui';
import { isDemo, isPractice } from '@/backend';
import { Button } from '@/components/ui';
import { db } from '@/db/db';
import { useOnline, useProfile } from '@/db/hooks';
import { all } from '@/db/repo';
import { resolveConflict, retryFailed, useSync, type Resolution } from '@/db/sync';
import type { Base, Conflict, SyncTable } from '@/db/types';
import { diaryAsText, download, exportAll, importAll } from '@/lib/backup';
import { lastExported, markExported } from '@/lib/keep';
import { fmtBytes, fmtDateTime, today } from '@/lib/dates';
import { Block } from './parts';

const WHAT: Record<SyncTable, string> = { profiles: 'Profile', settings: 'Settings', books: 'Diary book', entries: 'Diary page', media: 'Photo or recording', events: 'Event', links: 'Link', tasks: 'Task', reminders: 'Reminder', moods: 'Mood', folders: 'Folder', notes: 'Note', boards: 'Board', customStickers: 'Sticker', collections: 'Collection', memories: 'Memory' };

export function Storage() {
  const online = useOnline();
  const { phase, message, lastSync } = useSync();
  const waiting = useLiveQuery(() => db().outbox.toArray(), []) ?? [];
  const conflicts = useLiveQuery(() => db().conflicts.toArray(), []) ?? [];
  const failed = waiting.filter((o) => o.error && !o.blocked);
  const [use, setUse] = useState<{ usage?: number; quota?: number }>({});
  const [kept, setKept] = useState<boolean | null>(null);
  const [step, setStep] = useState('');
  const { offer, installed } = useInstall();
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void navigator.storage?.estimate?.().then(setUse);
    void navigator.storage?.persisted?.().then(setKept);
  }, []);
  const protect = async () => {
    const ok = await navigator.storage.persist();
    setKept(ok);
    toast(ok ? 'Your browser will keep your diary even when space runs low.' : 'Your browser did not agree this time. Installing DearDay or using it more often usually helps.');
  };
  const save = async (withFiles: boolean) => {
    setStep('Getting ready…');
    try {
      const { blob, missing } = await exportAll(withFiles, (i, n) => setStep(`Packing file ${i + 1} of ${n}…`));
      download(blob, `dearday-${today()}.json`);
      markExported();
      toast(missing ? `Exported, but ${missing} ${missing === 1 ? 'file is' : 'files are'} not on this device and could not be fetched.` : 'Exported. Check your downloads.');
    } catch (e) { toastError(e); } finally { setStep(''); }
  };
  const { name } = useProfile();
  const saveText = async () => {
    try {
      download(diaryAsText(await all('books'), await all('entries'), name), `dearday-pages-${today()}.txt`);
      toast('Saved your pages as a text file. Check your downloads.');
    } catch (e) { toastError(e); }
  };
  const load = async (f: File | undefined) => {
    if (!f) return;
    setStep('Reading your backup…');
    try {
      const { added, kept: same } = await importAll(f);
      toast(`Added ${added} ${added === 1 ? 'item' : 'items'}.${same ? ` ${same} were already here.` : ''}`);
    } catch (e) { toastError(e); } finally { setStep(''); }
  };
  const status = isDemo ? (waiting.length ? 'Saving…' : 'Saved in this browser.') : !online ? 'You are offline. Changes wait here and back up when you reconnect.'
    : phase === 'syncing' ? 'Backing up…'
    : phase === 'signed-out' ? 'Paused, because your sign-in has ended.'
    : phase === 'error' ? message || 'Some changes could not be backed up.'
    : waiting.length ? `${waiting.length} ${waiting.length === 1 ? 'change is' : 'changes are'} waiting.` : 'Everything is backed up.';
  return (
    <>
      {conflicts.length > 0 && <Block title="Choose what to keep" hint="These were changed on two devices before they could sync. Nothing has been thrown away."><div className="grid gap-4">{conflicts.map((c) => <ConflictCard key={c.key} conflict={c} />)}</div></Block>}
      <Block title={isDemo ? 'Your diary' : 'Backup'} hint={isDemo ? 'This demo has no backup. Clearing this site from your browser erases your diary, so export a copy now and then.' : isPractice() ? 'Practice mode: backups are kept in the .dearday-dev folder on this PC, not on the internet.' : 'Your diary is copied to your private cloud area.'}>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[3px] border border-border p-5 shadow-(--sh-1)">
          <div><p role="status" className="font-heading text-[1.3rem] leading-tight text-primary-ink">{status}</p>{!isDemo && <p className="text-sm text-muted">{lastSync ? `Last backed up ${fmtDateTime(lastSync)}` : 'Not backed up yet'}</p>}</div>
          {!isDemo && <Button disabled={!online || phase === 'syncing'} onClick={() => void retryFailed()}><RefreshCw size={17} />Back up now</Button>}
        </div>
        {failed.length > 0 && <ul className="mt-3 grid gap-1 text-sm">{failed.slice(0, 5).map((o) => <li key={o.key}><strong>{WHAT[o.table]}:</strong> {o.error}</li>)}</ul>}
      </Block>
      <Block title="This device">
        <p>{use.usage !== undefined ? `DearDay is using ${fmtBytes(use.usage)}${use.quota ? ` of about ${fmtBytes(use.quota)} your browser allows` : ''}.` : 'This browser does not say how much space is used.'}</p>
        {kept ? <p className="mt-1 text-muted">Your browser has agreed not to clear it when space runs low.</p> : kept === false && <><p className="mt-1 text-muted">Browsers can clear a site's storage when space runs low. You can ask yours not to.</p><Button small variant="line" className="mt-3" onClick={() => void protect()}>Protect my diary on this device</Button></>}
      </Block>
      <Block title="Export and import" hint="One file with every page, plan, board and setting. It is not locked, so keep it somewhere private.">
        <div className="flex flex-wrap gap-2">
          <Button busy={!!step} onClick={() => void save(true)}><Download size={18} />Export everything</Button>
          <Button variant="line" busy={!!step} onClick={() => void save(false)}>Export without photos</Button>
          <Button variant="line" busy={!!step} onClick={() => file.current?.click()}><Upload size={18} />Import a backup</Button>
        </div>
        <div className="mt-5 border-t border-line pt-4">
          <p className="mb-2">Want to read your pages anywhere? Save them as a plain text file. It opens on any phone or computer, but it cannot be imported back.</p>
          <Button variant="line" onClick={() => void saveText()}><FileText size={18} />Save pages as text</Button>
        </div>
        {lastExported() && !step && <p className="mt-3 text-sm text-muted">Last exported {fmtDateTime(lastExported()!)}.</p>}
        {step && <p role="status" className="mt-3 text-sm font-semibold">{step}</p>}
        <input ref={file} type="file" hidden accept="application/json,.json" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ''; }} />
      </Block>
      <Block title="Install DearDay">
        {installed ? <p>DearDay is installed on this device.</p> : offer ? <Button variant="line" onClick={() => void install()}>Install on this device</Button> : (
          <ul className="grid list-disc gap-1.5 pl-5">
            <li>On a computer, use the install icon in the address bar of Chrome or Edge.</li>
            <li>On Android, open the browser menu and choose Install app.</li>
            <li>On iPhone or iPad, tap Share in Safari, then Add to Home Screen.</li>
          </ul>
        )}
      </Block>
    </>
  );
}

const describe = (r: Record<string, unknown> | undefined | null) => {
  if (!r) return { title: 'Nothing', text: '' };
  if (r.deletedAt) return { title: 'Deleted', text: 'This copy was deleted.' };
  const text = [r.text, r.body, r.description, r.notes, r.note, r.caption].find((x): x is string => typeof x === 'string' && !!x) ?? '';
  return { title: String(r.title || r.name || 'Untitled'), text };
};

function ConflictCard({ conflict: c }: { conflict: Conflict }) {
  const local = useLiveQuery(async () => (await db().table(c.table).get(c.recordId)) as Base | undefined, [c.table, c.recordId]);
  const [busy, setBusy] = useState(false);
  const pick = async (r: Resolution) => {
    setBusy(true);
    try { await resolveConflict(c, r); toast(r === 'both' ? 'Both copies kept.' : 'Done.'); } catch (e) { toastError(e); setBusy(false); }
  };
  const sides = [{ id: 'mine' as const, name: 'On this device', r: local as Record<string, unknown> | undefined }, { id: 'theirs' as const, name: 'From your other device', r: c.remote }];
  const bothAlive = !local?.deletedAt && !c.remote.deletedAt;
  return (
    <div className="card p-4">
      <p className="mb-3 font-semibold">{WHAT[c.table]}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {sides.map((s) => {
          const d = describe(s.r);
          return <div key={s.id} className="flex flex-col rounded-control bg-wash p-3"><p className="text-sm text-muted">{s.name}{typeof s.r?.updatedAt === 'string' && `, ${fmtDateTime(s.r.updatedAt)}`}</p><p className="mt-1 font-heading text-lg">{d.title}</p>{d.text && <p className="mt-1 max-h-36 overflow-y-auto text-sm whitespace-pre-line">{d.text}</p>}<Button small variant="line" busy={busy} className="mt-3 self-start" onClick={() => void pick(s.id)}>Keep this one</Button></div>;
        })}
      </div>
      {bothAlive && <Button small variant="ghost" busy={busy} className="mt-3" onClick={() => void pick('both')}>Keep both as separate copies</Button>}
    </div>
  );
}
