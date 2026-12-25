import { BadgeCheck, LogOut, Scissors, ShoppingBag, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { deleteAccount, signOut, updateAccount } from '@/app/session';
import { choose, toast, toastError } from '@/app/ui';
import { isDemo, isPractice } from '@/backend';
import { Button, Field, Input, Sheet, SwitchRow } from '@/components/ui';
import { db } from '@/db/db';
import { setProfile, setSettings, useOnline, useProfile, useSettings } from '@/db/hooks';
import { newId } from '@/db/repo';
import type { NotificationPrefs } from '@/db/types';
import { PhoneForm } from '@/features/auth/PhoneForm';
import { askPermission, permission } from '@/features/plan/notify';
import { Sticker, useMyStickers } from '@/features/stickers/library';
import { fmtDate, localDateOf } from '@/lib/dates';
import { ACCEPT_IMAGES, checkFile } from '@/lib/media';
import { LockSettings } from '@/features/lock/LockSettings';
import { Avatar } from './Avatar';
import { Block } from './parts';

export function Profile() {
  const { profile, account, name } = useProfile();
  const [draft, setDraft] = useState<string | null>(null);
  const [phone, setPhone] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const setPicture = async (f: File | undefined) => {
    if (!f) return;
    const bad = checkFile(f, ['image']);
    if (bad) return toast(bad, { tone: 'error' });
    try {
      const bmp = await createImageBitmap(f);
      const side = Math.min(bmp.width, bmp.height);
      const c = document.createElement('canvas');
      c.width = c.height = 320;
      c.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 320, 320);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.88));
      const id = newId();
      await db().blobs.put({ id, blob: blob! });
      await setProfile({ avatarBlob: id, avatarUploaded: false });
    } catch { toast('That picture could not be opened.', { tone: 'error' }); }
  };
  return (
    <>
      <Block title="You">
        <div className="mb-6 flex flex-wrap items-center gap-4">
          <Avatar size={88} />
          <Button variant="line" onClick={() => file.current?.click()}>Change picture</Button>
          {profile?.avatarBlob && <Button variant="ghost" onClick={() => void setProfile({ avatarBlob: null })}>Remove</Button>}
          <input ref={file} type="file" hidden accept={ACCEPT_IMAGES} onChange={(e) => { void setPicture(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        <form className="flex max-w-md items-end gap-2" onSubmit={(e) => { e.preventDefault(); void setProfile({ displayName: draft!.trim() }).then(() => toast('Name saved.')); setDraft(null); }}>
          <Field label="Display name" className="flex-1">{(id) => <Input id={id} maxLength={40} value={draft ?? name} onChange={(e) => setDraft(e.target.value)} />}</Field>
          <Button type="submit" variant="line" disabled={!draft?.trim()}>Save</Button>
        </form>
      </Block>
      <Block title="Account" hint={isDemo ? 'This is a demo account in this browser. It is not connected to Google.' : isPractice() ? 'This is a practice account on this PC. It is not connected to Google.' : 'Signed in with Google.'}>
        <dl className="grid max-w-md gap-3">
          <div className="flex justify-between gap-4 border-b border-line pb-3"><dt className="text-muted">Email</dt><dd className="truncate font-semibold">{account?.email}</dd></div>
          <div className="flex justify-between gap-4 border-b border-line pb-3"><dt className="text-muted">Joined</dt><dd className="font-semibold">{account && fmtDate(localDateOf(account.createdAt))}</dd></div>
          <div className="flex items-center justify-between gap-4"><dt className="text-muted">Phone</dt><dd className="flex items-center gap-2 font-semibold tabular-nums">{account?.phone}{account?.phoneVerifiedAt && <span className="flex items-center gap-1 text-sm text-primary-ink"><BadgeCheck size={17} />{isPractice() ? 'Practice check' : 'Verified'}</span>}</dd></div>
        </dl>
        <Button small variant="line" className="mt-4" onClick={() => setPhone(true)}>Change phone number</Button>
      </Block>
      {phone && <Sheet title="Change phone number" onClose={() => setPhone(false)} width={420}><PhoneForm onDone={(a) => { updateAccount(a); setPhone(false); toast('Phone number changed.'); }} /></Sheet>}
    </>
  );
}

export function Stickers() {
  const { free, trim, mine, bought } = useMyStickers();
  const rows = [{ name: 'Made by you', list: mine }, ...bought.map((p) => ({ name: p.title, list: p.stickers })), { name: 'DearDay classics', list: free }, { name: 'Tape, bows and labels', list: trim }];
  return (
    <>
      <div className="mb-8 flex flex-wrap gap-2">
        <Link to="/create/stickers/new" className="btn btn-solid"><Scissors size={18} />Make a sticker</Link>
        <Link to="/create/stickers" className="btn btn-line">See all and edit</Link>
        <Link to="/shop" className="btn btn-line"><ShoppingBag size={18} />Shop</Link>
      </div>
      {rows.map((r) => <Block key={r.name} title={r.name} hint={`${r.list.length} ${r.list.length === 1 ? 'sticker' : 'stickers'}`}>{r.list.length > 0 && <div className="backing flex flex-wrap gap-3">{r.list.map((s) => <Sticker key={s.id} id={s.id} size={62} />)}</div>}</Block>)}
    </>
  );
}

export function Notifications() {
  const { notifications: n } = useSettings();
  const [state, setState] = useState(permission());
  const set = (c: Partial<NotificationPrefs>) => void setSettings({ notifications: { ...n, ...c } });
  const turn = async (on: boolean) => {
    if (!on) return set({ enabled: false });
    const ok = await askPermission();
    setState(permission());
    set({ enabled: true });
    if (!ok) toast('Your browser is blocking notifications, so reminders will show inside DearDay only.');
  };
  const kinds: { key: keyof NotificationPrefs; title: string; hint?: string }[] = [
    { key: 'events', title: 'Events', hint: 'At the times you set on each event' }, { key: 'birthdays', title: 'Birthdays and anniversaries', hint: 'At 9 in the morning' },
    { key: 'tasks', title: 'Tasks with a time' }, { key: 'reminders', title: 'Reminders' }, { key: 'routines', title: 'Daily checklist', hint: 'A nudge when something is still open' },
  ];
  return (
    <>
      <div className="quote-note mb-9 max-w-[820px]"><strong>What to expect.</strong> Reminders arrive while DearDay is open in a tab or as an installed app. If it is closed, you will see what you missed the next time you open it. Keep your phone alarm for anything you cannot miss.</div>
      <Block title="Reminders">
        <div className="divide-y divide-line">
          <SwitchRow title="Remind me" hint={state === 'denied' ? 'Blocked in your browser settings. Reminders still show inside DearDay.' : state === 'unsupported' ? 'This browser has no notifications. Reminders still show inside DearDay.' : 'Your browser asks for permission the first time.'} checked={n.enabled} onChange={(v) => void turn(v)} />
          {kinds.map((k) => <SwitchRow key={k.key} title={k.title} hint={k.hint} disabled={!n.enabled} checked={n.enabled && Boolean(n[k.key])} onChange={(v) => set({ [k.key]: v })} />)}
        </div>
        {n.enabled && n.routines && <Field label="Checklist nudge at" className="mt-4 max-w-40">{(id) => <Input id={id} type="time" value={n.routineTime} onChange={(e) => e.target.value && set({ routineTime: e.target.value })} />}</Field>}
        <div className="mt-2 divide-y divide-line border-t border-line">
          <SwitchRow title="Remind me to write" hint="Only on days when you have not written yet. It brings the day's question with it." disabled={!n.enabled} checked={n.enabled && !!n.writing} onChange={(v) => set({ writing: v })} />
        </div>
        {n.enabled && n.writing && <Field label="Writing reminder at" className="mt-4 max-w-40">{(id) => <Input id={id} type="time" value={n.writingTime ?? '21:00'} onChange={(e) => e.target.value && set({ writingTime: e.target.value })} />}</Field>}
      </Block>
    </>
  );
}

export function Privacy() {
  const online = useOnline();
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const leave = async () => {
    const waiting = await db().outbox.count();
    const a = await choose({
      title: 'Sign out?', confirm: '',
      body: isDemo ? 'This demo has no backup. Your diary is only in this browser.' : waiting ? `${waiting} ${waiting === 1 ? 'change has' : 'changes have'} not been backed up yet. Removing this device's copy now would lose them.` : 'Your diary is backed up.',
      choices: [
        { id: 'keep', label: 'Sign out and keep my diary here', hint: 'Signing in again on this device is quick. Best for your own device.' },
        isDemo ? { id: 'remove', label: 'Sign out and erase my diary', hint: 'It cannot be brought back unless you exported it first.' } : { id: 'remove', label: waiting ? 'Sign out and lose what is not backed up' : 'Sign out and remove my diary from this device', hint: 'Best for a shared device. Your backup is not touched.' },
      ],
    });
    if (a) await signOut({ removeLocal: a === 'remove' }).catch(toastError);
  };
  const erase = async () => {
    setBusy(true);
    try { await deleteAccount(); } catch (e) { toastError(e); setBusy(false); }
  };
  return (
    <>
      <Block title="Where your diary lives">
        <ul className="grid list-disc gap-2 pl-5">
          <li>Everything is kept on this device, in your browser's storage, so it opens without the internet.</li>
          <li>{isDemo ? 'This demo has no backup. Clearing this site from your browser erases your diary, so export a copy now and then.' : isPractice() ? 'In practice mode, backups go to a folder on this PC. Nothing is sent to the internet.' : 'A backup is kept in your own area of the cloud database, which other accounts cannot read.'}</li>
          <li>Pages are not end-to-end encrypted. Anyone who can unlock this device and this browser can open your diary, so use a screen lock, or the PIN below.</li>
          <li>DearDay does not read your pages to show ads, and no AI service is connected to it.</li>
        </ul>
      </Block>
      <Block title="Lock with a PIN" hint="Asks for a PIN before anyone can read your diary on this device. It hides your pages; it does not encrypt them."><LockSettings /></Block>
      <Block title="Take your diary with you" hint="Export everything as one file, whenever you like."><Link to="/space/storage" className="btn btn-line">Go to export</Link></Block>
      <Block title="Sign out"><Button variant="line" onClick={() => void leave()}><LogOut size={18} />Sign out</Button></Block>
      <Block title="Delete account" hint="Erases your pages, photos, plans and stickers here and in the backup. This cannot be undone, and bought packs are lost."><Button variant="danger" disabled={!online} onClick={() => setDeleting(true)}><Trash2 size={18} />Delete my account</Button>{!online && <p className="mt-2 text-sm text-muted">This needs the internet.</p>}</Block>
      {deleting && (
        <Sheet title="Delete your account?" onClose={() => setDeleting(false)} width={440}>
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (typed === 'DELETE') void erase(); }}>
            <p>Everything in your diary will be erased for good. Export a copy first if you might want it.</p>
            <Field label="Type DELETE to confirm">{(id) => <Input id={id} autoFocus autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />}</Field>
            <Button type="submit" variant="danger" busy={busy} disabled={typed !== 'DELETE'}>{busy ? 'Deleting…' : 'Delete everything'}</Button>
          </form>
        </Sheet>
      )}
    </>
  );
}
