import { Component, lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { Button, ConfirmHost, Empty, Skeletons, Toasts } from '@/components/ui';
import { defaultSettings } from '@/db/defaults';
import { useSettings, useSettingsReady } from '@/db/hooks';
import { Onboarding } from '@/features/auth/Onboarding';
import { Welcome } from '@/features/auth/Welcome';
import { Home } from '@/features/home/Home';
import { LockScreen } from '@/features/lock/LockScreen';
import { useAutoLock, useLocked } from '@/features/lock/useLock';
import { ReminderHost } from '@/features/plan/ReminderHost';
import { Shell } from './Shell';
import { useSession } from './session';
import { useApplyTheme, useCoverPalette } from './ThemeRoot';
import { UpdatePrompt } from './UpdatePrompt';

const page = <K extends string>(load: () => Promise<Record<K, () => ReactNode>>, name: K) => lazy(async () => ({ default: (await load())[name] }));
// The phone check is seen once per account and carries a large phone-number library, so it loads only when needed.
const PhoneStep = page(() => import('@/features/auth/PhoneStep'), 'PhoneStep');
const Diary = page(() => import('@/features/diary/Diary'), 'Diary');
const OpenBook = page(() => import('@/features/diary/book/OpenBook'), 'OpenBook');
const NewEntry = page(() => import('@/features/diary/NewEntry'), 'NewEntry');
const Editor = page(() => import('@/features/diary/Editor'), 'Editor');
const Calendar = page(() => import('@/features/calendar/Calendar'), 'Calendar');
const EventPage = page(() => import('@/features/calendar/EventPage'), 'EventPage');
const Plan = page(() => import('@/features/plan/Plan'), 'Plan');
const Create = page(() => import('@/features/create/Create'), 'Create');
const Notebook = page(() => import('@/features/create/Notebook'), 'Notebook');
const BoardPage = page(() => import('@/features/create/BoardPage'), 'BoardPage');
const MyStickers = page(() => import('@/features/stickers/MyStickers'), 'MyStickers');
const StickerMaker = page(() => import('@/features/stickers/StickerMaker'), 'StickerMaker');
const Shop = page(() => import('@/features/stickers/Shop'), 'Shop');
const Memories = page(() => import('@/features/memories/Memories'), 'Memories');
const CollectionPage = page(() => import('@/features/memories/CollectionPage'), 'CollectionPage');
const Space = page(() => import('@/features/space/Space'), 'Space');

export function App() {
  return (
    <Oops>
      <BrowserRouter basename={import.meta.env.BASE_URL}><Gate /></BrowserRouter>
      <ConfirmHost />
      <Toasts />
      <UpdatePrompt />
    </Oops>
  );
}

function Gate() {
  const { status, account } = useSession();
  if (status === 'loading') return <div className="desk" aria-busy="true" />;
  if (status === 'signed-out' || !account) return <Cover><Welcome /></Cover>;
  // The key gives each account a completely fresh screen.
  return <Inside key={account.id} verified={!!account.phoneVerifiedAt} />;
}

function Cover({ children }: { children: ReactNode }) {
  const paletteId = useCoverPalette((s) => s.id);
  useApplyTheme({ ...defaultSettings(''), paletteId });
  return children;
}

function Inside({ verified }: { verified: boolean }) {
  const row = useSettingsReady();
  if (row === undefined) return <div className="desk" aria-busy="true" />;
  if (!verified) return <Cover><Suspense fallback={<div className="desk" aria-busy="true" />}><PhoneStep /></Suspense></Cover>;
  if (!row?.onboardedAt) return <Onboarding />;
  return <Workspace />;
}

function Workspace() {
  useApplyTheme(useSettings());
  useAutoLock();
  const locked = useLocked();
  // The whole workspace leaves the page while locked, so nothing behind the lock can be read or typed into.
  if (locked) return <LockScreen />;
  return (
    <Shell>
      <Suspense fallback={<Wait />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/diary" element={<Diary />} />
          <Route path="/diary/new" element={<NewEntry />} />
          <Route path="/diary/book/:bookId" element={<OpenBook />} />
          <Route path="/diary/:id" element={<OpenBook />} />
          <Route path="/diary/:id/edit" element={<Editor />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/event/:id" element={<EventPage />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/create" element={<Create />} />
          <Route path="/create/notebook" element={<Notebook />} />
          <Route path="/create/board/:id" element={<BoardPage />} />
          <Route path="/create/stickers" element={<MyStickers />} />
          <Route path="/create/stickers/new" element={<StickerMaker />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/memories" element={<Memories />} />
          <Route path="/memories/:id" element={<CollectionPage />} />
          <Route path="/space/:section?" element={<Space />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <ReminderHost />
    </Shell>
  );
}

/** An open diary is drawn in one piece, so nothing is shown in its place first. */
const Wait = () => (useLocation().pathname.startsWith('/diary') ? null : <Skeletons n={4} />);

class Oops extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error(error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center bg-page">
        <Empty title="This page could not open" action={<Button onClick={() => location.assign(import.meta.env.BASE_URL)}>Go to Home</Button>}>
          Your writing is saved on this device. Reloading usually fixes this. ({this.state.error.message})
        </Empty>
      </div>
    );
  }
}
