import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import { useEffect, useMemo, useState } from 'react';
import { backend, isPractice, RequestError, type Account } from '@/backend';
import { Button, Field, Input, Select } from '@/components/ui';
import { useOnline } from '@/db/hooks';

const guessCountry = (): CountryCode => {
  const region = new Intl.Locale(navigator.language).region;
  return getCountries().includes(region as CountryCode) ? (region as CountryCode) : 'IN';
};

/** Collects a number, sends a code and checks it. The server decides whether it is verified. */
export function PhoneForm({ onDone }: { onDone: (a: Account) => void }) {
  const [country, setCountry] = useState<CountryCode>(guessCountry);
  const [number, setNumber] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [practiceCode, setPracticeCode] = useState<string>();
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const online = useOnline();

  const countries = useMemo(() => {
    const names = new Intl.DisplayNames(undefined, { type: 'region' });
    return getCountries().map((c) => ({ c, name: names.of(c) ?? c, dial: getCountryCallingCode(c) })).sort((a, b) => a.name.localeCompare(b.name));
  }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await job();
    } catch (e) {
      if (e instanceof RequestError && e.retryIn) setWait(e.retryIn);
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const send = () => run(async () => {
    const parsed = parsePhoneNumberFromString(number, country);
    if (!parsed?.isValid()) throw new Error('That number does not look right. Check the country and the digits.');
    const r = await backend().sendPhoneCode(parsed.number);
    setSentTo(parsed.number);
    setPracticeCode(r.practiceCode);
    setWait(r.retryIn);
    setCode('');
  });
  const verify = () => run(async () => onDone(await backend().verifyPhoneCode(sentTo!, code)));

  if (!sentTo)
    return (
      <form className="grid gap-4" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <Field label="Country">
          {(id) => (
            <Select id={id} value={country} onChange={(e) => setCountry(e.target.value as CountryCode)} autoComplete="tel-country-code">
              {countries.map(({ c, name, dial }) => <option key={c} value={c}>{name} (+{dial})</option>)}
            </Select>
          )}
        </Field>
        <Field label="Phone number" error={error}>
          {(id) => (
            <div className="flex items-center gap-2">
              <span className="tnum rounded-control bg-wash px-3 py-2.5 font-semibold">+{getCountryCallingCode(country)}</span>
              <Input id={id} type="tel" inputMode="tel" autoComplete="tel-national" value={number} onChange={(e) => setNumber(e.target.value)} aria-invalid={!!error} className="tnum" />
            </div>
          )}
        </Field>
        {isPractice() && <p className="quote-note">Practice mode: no SMS is sent. The code appears on the next screen.</p>}
        <Button type="submit" busy={busy} disabled={!online || !number.trim()}>{busy ? 'Sending…' : 'Send code'}</Button>
        {!online && <p className="text-sm text-muted">Checking a number needs the internet.</p>}
      </form>
    );

  return (
    <form className="grid gap-4" noValidate onSubmit={(e) => { e.preventDefault(); void verify(); }}>
      {practiceCode && <p className="quote-note">Practice mode: no SMS was sent. Your code is <strong data-testid="practice-code" className="tnum text-xl">{practiceCode}</strong></p>}
      <Field label={`Code for ${sentTo}`} error={error}>
        {(id) => <Input autoFocus id={id} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-invalid={!!error} className="tnum text-center text-2xl tracking-[0.35em]" />}
      </Field>
      <Button type="submit" busy={busy} disabled={code.length < 6 || !online}>{busy ? 'Checking…' : 'Verify number'}</Button>
      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="ghost" small disabled={wait > 0 || busy} onClick={() => void send()}>{wait > 0 ? `Send again in ${wait}s` : 'Send again'}</Button>
        <Button variant="ghost" small onClick={() => { setSentTo(null); setError(''); }}>Change number</Button>
      </div>
    </form>
  );
}
