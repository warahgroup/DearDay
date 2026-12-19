import { Lock } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/app/session';
import { toast } from '@/app/ui';
import { Button, Field, Input, Select, Sheet } from '@/components/ui';
import { checkPin, clearLock, readLock, setLockAfter, setPin, validPin } from '@/lib/lock';
import { lockNow } from './useLock';

export const AFTER = [{ v: 0, label: 'As soon as I leave DearDay' }, { v: 1, label: 'After 1 minute away' }, { v: 5, label: 'After 5 minutes away' }, { v: 15, label: 'After 15 minutes away' }, { v: 60, label: 'After 1 hour away' }];

const PinInput = ({ id, value, onChange, autoFocus }: { id: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) => (
  <Input id={id} type="password" inputMode="numeric" autoComplete="off" maxLength={8} autoFocus={autoFocus} className="tracking-[0.3em]" value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} />
);

/** The "Lock with a PIN" block in Privacy and security. */
export function LockSettings() {
  const id = useSession((s) => s.account?.id) ?? '';
  const [rec, setRec] = useState(() => readLock(id));
  const [sheet, setSheet] = useState<'set' | 'change' | 'remove' | null>(null);
  return (
    <>
      {rec ? (
        <div className="grid gap-4">
          <p className="flex items-center gap-2 font-semibold"><Lock size={18} className="text-primary-ink" />Your diary asks for a PIN on this device.</p>
          <Field label="Lock again" className="max-w-xs">
            {(fid) => (
              <Select id={fid} value={rec.after} onChange={(e) => { setLockAfter(id, +e.target.value); setRec(readLock(id)); toast('Saved.'); }}>
                {AFTER.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}
              </Select>
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button onClick={lockNow}><Lock size={17} />Lock now</Button>
            <Button variant="line" onClick={() => setSheet('change')}>Change PIN</Button>
            <Button variant="ghost" onClick={() => setSheet('remove')}>Turn off</Button>
          </div>
        </div>
      ) : <Button variant="line" onClick={() => setSheet('set')}><Lock size={17} />Set a PIN</Button>}
      {sheet && <PinSheet mode={sheet} accountId={id} onClose={() => setSheet(null)} onDone={() => { setRec(readLock(id)); setSheet(null); }} />}
    </>
  );
}

function PinSheet({ mode, accountId, onClose, onDone }: { mode: 'set' | 'change' | 'remove'; accountId: string; onClose: () => void; onDone: () => void }) {
  const current = readLock(accountId);
  const [old, setOld] = useState('');
  const [pin, setPinValue] = useState('');
  const [again, setAgain] = useState('');
  const [after, setAfter] = useState(current?.after ?? 5);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setError('');
    if (current && !(await checkPin(current, old))) return setError('Your current PIN is not right.');
    if (mode === 'remove') {
      clearLock(accountId);
      toast('The lock is off.');
      return onDone();
    }
    if (!validPin(pin)) return setError('Use 4 to 8 numbers.');
    if (pin !== again) return setError('The two PINs are different. Type them again.');
    setBusy(true);
    await setPin(accountId, pin, after);
    setBusy(false);
    toast(mode === 'set' ? 'Your diary is locked with a PIN on this device.' : 'PIN changed.');
    onDone();
  };
  return (
    <Sheet title={mode === 'set' ? 'Set a PIN' : mode === 'change' ? 'Change PIN' : 'Turn off the lock'} onClose={onClose} width={420}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {current && <Field label="Current PIN">{(id) => <PinInput id={id} autoFocus value={old} onChange={setOld} />}</Field>}
        {mode !== 'remove' && (
          <>
            <Field label="New PIN" hint="4 to 8 numbers.">{(id) => <PinInput id={id} autoFocus={!current} value={pin} onChange={setPinValue} />}</Field>
            <Field label="New PIN again">{(id) => <PinInput id={id} value={again} onChange={setAgain} />}</Field>
            <Field label="Lock again">{(id) => <Select id={id} value={after} onChange={(e) => setAfter(+e.target.value)}>{AFTER.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}</Select>}</Field>
          </>
        )}
        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
        <Button type="submit" busy={busy} variant={mode === 'remove' ? 'danger' : 'solid'}>{mode === 'remove' ? 'Turn off the lock' : 'Save PIN'}</Button>
      </form>
    </Sheet>
  );
}
