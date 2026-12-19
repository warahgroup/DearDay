import { LockKeyhole } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useMotif } from '@/app/ThemeRoot';
import { signOut, useSession } from '@/app/session';
import { choose } from '@/app/ui';
import { isDemo } from '@/backend';
import { Button, Field, Input } from '@/components/ui';
import { useProfile } from '@/db/hooks';
import { checkPin, clearLock, readLock, waitAfter } from '@/lib/lock';
import { unlock } from './useLock';

const triesKey = (id: string) => `dearday.lock.tries.${id}`;
const readTries = (id: string): { n: number; until: number } => {
  try { return { n: 0, until: 0, ...JSON.parse(localStorage.getItem(triesKey(id)) ?? '{}') }; } catch { return { n: 0, until: 0 }; }
};

export function LockScreen() {
  const id = useSession((s) => s.account?.id) ?? '';
  const { name } = useProfile();
  const motif = useMotif();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [tries, setTries] = useState(() => readTries(id));
  const wait = Math.max(0, Math.ceil((tries.until - now) / 1000));
  useEffect(() => {
    if (!wait) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [wait]);

  const submit = async () => {
    const rec = readLock(id);
    if (!rec) return unlock();
    if (wait || !pin) return;
    setBusy(true);
    const ok = await checkPin(rec, pin);
    setBusy(false);
    if (ok) {
      localStorage.removeItem(triesKey(id));
      return unlock();
    }
    const n = tries.n + 1;
    const next = { n, until: Date.now() + waitAfter(n) * 1000 };
    localStorage.setItem(triesKey(id), JSON.stringify(next));
    setTries(next);
    setNow(Date.now());
    setPin('');
    setError(waitAfter(n) ? 'That PIN is not right. Please wait a moment before trying again.' : 'That PIN is not right. Try again.');
  };

  const forgot = async () => {
    const a = await choose({
      title: 'Forgot your PIN?', confirm: '',
      body: isDemo ? 'Sign out of this browser. Your pages stay here. When you sign in again, the lock is removed and you can set a new PIN.' : 'Sign out of this device. Your pages stay here and in your backup. Signing in again with your account removes the lock, and you can set a new PIN.',
      choices: [{ id: 'out', label: 'Sign out and remove the lock', hint: 'You will need to sign in again.' }],
    });
    if (a !== 'out') return;
    clearLock(id);
    localStorage.removeItem(triesKey(id));
    unlock();
    await signOut();
  };

  return (
    <div className="desk textured grid min-h-dvh place-items-center p-4">
      <main className="postcard w-full max-w-[460px] text-center" aria-labelledby="lock-title">
        <div>
        <div className="relative">
          <img src={motif.wreath} alt="" className="mx-auto w-40" />
          <LockKeyhole size={34} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-primary-ink" aria-hidden />
        </div>
        <h1 id="lock-title" className="mt-3 text-[2.2rem] leading-tight text-primary-ink">Welcome back, {name}</h1>
        <p className="mt-2 mb-6 text-muted">Your diary is locked. Enter your PIN to open it.</p>
        <form className="mx-auto grid max-w-[260px] gap-3 text-left" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <Field label="PIN" error={error || undefined}>
            {(fid) => (
              <Input
                key={wait ? 'wait' : 'ready'} autoFocus id={fid} type="password" inputMode="numeric" autoComplete="off" pattern="\d*" maxLength={8} disabled={!!wait}
                className="text-center text-2xl tracking-[0.5em]" value={pin} aria-invalid={!!error || undefined}
                onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setError(''); }}
              />
            )}
          </Field>
          <Button type="submit" busy={busy} disabled={!!wait || pin.length < 4}>{wait ? `Try again in ${wait}s` : 'Unlock'}</Button>
        </form>
        <Button variant="ghost" small className="mt-5" onClick={() => void forgot()}>Forgot your PIN?</Button>
        </div>
      </main>
    </div>
  );
}
