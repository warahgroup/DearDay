import { useLiveQuery } from 'dexie-react-hooks';
import { CloudOff, PenLine, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { isDemo, isPractice } from '@/backend';
import { CalendarIcon, CreateIcon, DiaryIcon, HomeIcon, SpaceIcon } from '@/components/NavIcons';
import { cx, Ornament } from '@/components/ui';
import { db } from '@/db/db';
import { useOnline, useProfile, useSettings } from '@/db/hooks';
import { startSync, useSync } from '@/db/sync';
import { sweepBlankPages } from '@/features/diary/drafts';
import { Avatar } from '@/features/space/Avatar';
import { sweepBlobs } from '@/lib/media';
import { useSession } from './session';

const TABS = [
  { to: '/', label: 'Home', icon: HomeIcon, match: (p: string) => p === '/' || p.startsWith('/plan') },
  { to: '/diary', label: 'Diary', icon: DiaryIcon, match: (p: string) => p.startsWith('/diary') || p.startsWith('/memories') },
  { to: '/calendar', label: 'Calendar', icon: CalendarIcon, match: (p: string) => p.startsWith('/calendar') || p.startsWith('/event') },
  { to: '/create', label: 'Create', icon: CreateIcon, match: (p: string) => p.startsWith('/create') || p.startsWith('/shop') },
  { to: '/space', label: 'My Space', icon: SpaceIcon, match: (p: string) => p.startsWith('/space') },
];
export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { texture } = useSettings();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    void startSync().then((s) => (gone ? s() : (stop = s)));
    void sweepBlankPages().then(sweepBlobs);
    return () => { gone = true; stop?.(); };
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (first.current) first.current = false;
    else main.current?.focus({ preventScroll: true });
  }, [pathname]);
  const full = pathname.startsWith('/create/board/');
  // An open diary fills the desk. Nothing else competes with it.
  const open = /^\/diary\/(?!new$)./.test(pathname);

  return (
    <div className={cx('desk', texture && 'textured')}>
      <a href="#main" className="btn btn-solid fixed top-2 left-2 z-50 -translate-y-20 focus:translate-y-0">Skip to page</a>
      {open ? (
        <main ref={main} id="main" tabIndex={-1} className="outline-none"><StatusStrip />{children}</main>
      ) : (
        <div className="shell">
          <aside className="spine cloth">
            <Link to="/" className="foil block px-4 pt-7 pb-5 text-center font-heading text-[2.35rem] leading-none">DearDay</Link>
            <Ornament width={104} className="mx-auto mb-5 !text-foil" />
            <div className="band" />
            <nav aria-label="Main" className="my-4 grid">
              {TABS.map((t) => (
                <Link key={t.to} to={t.to} aria-current={t.match(pathname) ? 'page' : undefined} className="spine-link"><t.icon />{t.label}</Link>
              ))}
            </nav>
            <div className="band" />
            <Link to="/diary/new" className="btn btn-foil mx-6 mt-6"><PenLine size={18} />Write</Link>
            <div className="mt-auto">
              <div className="band" />
              <div className="px-5 py-5"><AccountCorner /></div>
            </div>
          </aside>
          <div className="book" data-full={full || undefined}>
            <div className="gutter" />
            <StatusStrip />
            <main ref={main} id="main" tabIndex={-1} className={cx('outline-none', !full && 'mx-auto max-w-[1280px] px-5 pt-6 sm:px-8 lg:px-14 lg:pt-12')}>
              <div key={pathname.split('/').slice(0, 3).join('/')} className="page-in">{children}</div>
            </main>
          </div>
        </div>
      )}
      {!open && (
        <nav aria-label="Main" className="bottom-nav cloth lg:hidden">
          {TABS.map((t) => (
            <Link key={t.to} to={t.to} aria-current={t.match(pathname) ? 'page' : undefined}><t.icon size={26} />{t.label}</Link>
          ))}
        </nav>
      )}
    </div>
  );
}

function AccountCorner() {
  const { name } = useProfile();
  const pending = useLiveQuery(() => db().outbox.count(), []) ?? 0;
  const { phase } = useSync();
  const online = useOnline();
  const text = !online ? (pending ? `Offline, ${pending} waiting` : 'Offline')
    : phase === 'syncing' ? (isDemo ? 'Saving…' : 'Backing up…')
    : phase === 'error' ? 'Backup needs a look'
    : pending ? `${pending} to back up`
    : isDemo ? 'Saved in this browser' : isPractice() ? 'Saved on this PC' : 'Backed up';
  return (
    <Link to="/space/storage" className="flex items-center gap-3 text-foil">
      <Avatar size={40} />
      <span className="min-w-0">
        <span className="block truncate font-heading text-lg leading-tight">{name}</span>
        <span className="block truncate text-sm">{text}</span>
      </span>
    </Link>
  );
}

/** Only appears when something needs saying. */
function StatusStrip() {
  const online = useOnline();
  const go = useNavigate();
  const expired = useSession((s) => s.expired);
  const { phase, message } = useSync();
  const conflicts = useLiveQuery(() => db().conflicts.count(), []) ?? 0;
  const line = 'strip flex h-9 w-full items-center justify-center gap-2 overflow-hidden px-3 text-xs font-medium whitespace-nowrap sm:text-sm lg:rounded-tr-[7px]';
  if (conflicts)
    return <button type="button" onClick={() => go('/space/storage')} className={cx(line, 'bg-wash-accent')}><TriangleAlert size={16} className="shrink-0" />{conflicts === 1 ? 'One item was' : `${conflicts} items were`} changed in two places. Choose what to keep.</button>;
  if (expired || phase === 'signed-out')
    return <button type="button" onClick={() => go('/space')} className={cx(line, 'bg-wash-accent')}><TriangleAlert size={16} className="shrink-0" />Your sign-in ended. Sign in again to back up.</button>;
  if (!online) return <p className={cx(line, 'bg-wash')}><CloudOff size={16} className="shrink-0" />You are offline. Everything you write is saved on this device.</p>;
  if (phase === 'error')
    return <button type="button" onClick={() => go('/space/storage')} className={cx(line, 'bg-wash-accent')}><RefreshCw size={16} className="shrink-0" />{message || 'Some changes are not backed up yet.'}</button>;
  return null;
}
