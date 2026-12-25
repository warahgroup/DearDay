import { ArrowLeft, Bell, ChevronRight, HardDrive, Palette, ShieldCheck, Sticker as StickerIcon, Store, User } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { signIn, useSession } from '@/app/session';
import { toast, toastError } from '@/app/ui';
import { isPractice } from '@/backend';
import { Button, cx } from '@/components/ui';
import { useMotif } from '@/app/ThemeRoot';
import { useAll, useProfile } from '@/db/hooks';
import { syncNow, useSync } from '@/db/sync';
import { Appearance } from './Appearance';
import { Avatar } from './Avatar';
import { Notifications, Privacy, Profile, Stickers } from './Sections';
import { Storage } from './Storage';
import { Studio } from './Studio';

const SECTIONS: { id: string; name: string; hint: string; icon: typeof User; body: () => ReactNode; owner?: boolean }[] = [
  { id: 'profile', name: 'Profile', hint: 'Name, picture and phone', icon: User, body: Profile },
  { id: 'appearance', name: 'Appearance', hint: 'Stationery, handwriting and paper', icon: Palette, body: Appearance },
  { id: 'stickers', name: 'Sticker collection', hint: 'Yours, free and bought', icon: StickerIcon, body: Stickers },
  { id: 'storage', name: 'Storage and backup', hint: 'Sync, export and offline use', icon: HardDrive, body: Storage },
  { id: 'notifications', name: 'Notifications', hint: 'What to be reminded about', icon: Bell, body: Notifications },
  { id: 'privacy', name: 'Privacy and security', hint: 'Sign out, delete account', icon: ShieldCheck, body: Privacy },
  { id: 'studio', name: 'Shop studio', hint: 'Make and price sticker packs', icon: Store, body: Studio, owner: true },
];

export function Space() {
  const { section } = useParams();
  const { account, name } = useProfile();
  const motif = useMotif();
  const pages = useAll('entries')?.length ?? 0, books = useAll('books')?.length ?? 0;
  const list = SECTIONS.filter((s) => !s.owner || account?.isOwner);
  const open = list.find((s) => s.id === section);
  if (section && !open) return <Navigate to="/space" replace />;
  const shown = open ?? list[0];
  return (
    <div className="grid grid-cols-1 gap-x-12 lg:grid-cols-[278px_minmax(0,1fr)]">
      <div className={cx(open && 'max-lg:hidden')}>
        <header className="bookplate mb-6">
          <p className="aside text-lg">This diary belongs to</p>
          <div className="wreathed"><img src={motif.wreath} alt="" /><Avatar size={84} /></div>
          {open ? <p className="max-w-full truncate font-heading text-[2.1rem] leading-tight text-primary-ink">{name}</p> : <h1 className="max-w-full truncate text-[2.1rem] leading-tight text-primary-ink">{name}</h1>}
          <p className="max-w-full truncate text-muted">{account?.email}</p>
          <p className="aside mt-2">{pages} {pages === 1 ? 'page' : 'pages'} in {books} {books === 1 ? 'diary' : 'diaries'}</p>
        </header>
        <SignInAgain />
        <nav aria-label="My Space" className="drawers">
          {list.map((s) => (
            <Link key={s.id} to={`/space/${s.id}`} aria-current={shown.id === s.id ? 'page' : undefined} className="drawer">
              <s.icon size={22} className="shrink-0" />
              <span className="min-w-0 flex-1"><span className="name">{s.name}</span><span className="block text-muted lg:hidden">{s.hint}</span></span>
              <ChevronRight size={18} className="lg:hidden" />
            </Link>
          ))}
        </nav>
      </div>
      <section className={cx('min-w-0', !open && 'max-lg:hidden')}>
        <header className="mb-8 flex items-center gap-2"><Link to="/space" className="icon-btn -ml-2 lg:hidden" aria-label="Back to My Space"><ArrowLeft size={20} /></Link><div>{open && <h1 className="sr-only">My Space</h1>}<h2 className="text-[2.35rem] leading-tight text-primary-ink lg:text-[3.1rem]">{shown.name}</h2><p className="aside text-lg">{shown.hint}</p></div></header>
        <shown.body />
      </section>
    </div>
  );
}

/** Shown when the server ended the session. Nothing on the device is lost. */
function SignInAgain() {
  const { expired, account } = useSession();
  const { phase } = useSync();
  const [busy, setBusy] = useState(false);
  if (!account || (!expired && phase !== 'signed-out')) return null;
  const again = async () => {
    setBusy(true);
    try {
      await signIn(isPractice() ? { name: account.name, email: account.email } : undefined);
      await syncNow();
      toast('Signed in. Your changes are backing up.');
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  return <div className="slip mb-6 !pb-5"><p className="mb-3">Your sign-in has ended. Everything is still on this device, but backups are paused.</p><Button small busy={busy} onClick={() => void again()}>{isPractice() ? 'Sign in again (practice)' : 'Sign in with Google'}</Button></div>;
}
