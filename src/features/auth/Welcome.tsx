import { useState, type CSSProperties } from 'react';
import { signIn } from '@/app/session';
import { setCoverPalette, useCoverPalette, useMotif } from '@/app/ThemeRoot';
import { isDemo, isPractice } from '@/backend';
import { Button, cx, Field, Input, Sheet } from '@/components/ui';
import { useOnline } from '@/db/hooks';
import { CoverFace } from '@/features/diary/book/covers';
import { useReducedMotion } from 'motion/react';
import { PALETTES } from '@/lib/theme';

/** The stamped design that suits each collection. */
const COVER: Record<string, string> = { botanical: 'fern', neutral: 'laurel', cream: 'wildflowers', lavender: 'moth', rose: 'rose', sage: 'wildflowers', ocean: 'waves', pastel: 'swallows', mono: 'compass', marigold: 'sunburst', elegant: 'moon' };

/** A closed diary. Its cover is already the person's to choose. */
export function Welcome() {
  const picked = useCoverPalette((s) => s.id);
  const [sheet, setSheet] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const online = useOnline();
  const motif = useMotif();
  const still = useReducedMotion();
  const look = PALETTES.find((p) => p.id === picked) ?? PALETTES[0];

  const enter = async (who?: { name: string; email: string }) => {
    setError('');
    setSheet(false);
    setOpening(true);
    try {
      if (!still) await new Promise((r) => setTimeout(r, 620)); // Time to see the cover lift.
      await signIn(who);
    } catch (e) {
      setOpening(false);
      setError(e instanceof Error ? e.message : 'Sign-in did not work. Please try again.');
    }
  };

  return (
    <div className="desk textured grid min-h-dvh place-items-center px-5 py-9">
      <main className="door">
        <div className="door-book" aria-hidden>
          <div className="volume">
            <span className="door-ribbon" />
            <span className="door-pages" />
            <span className="door-page"><img src={motif.wreath} alt="" className="w-[84%]" /><span className="absolute font-diary text-[1.7rem]">Dear day,</span></span>
            <div className={cx('door-cover', opening && 'open')}>
              <span className="absolute inset-0"><CoverFace book={{ name: 'DearDay', color: look.cloth, foil: look.foil, cover: COVER[look.id] ?? 'fern', stickerId: null, ribbon: null }} /></span>
              <span className="lining" />
            </div>
          </div>
        </div>

        <div className="letter door-letter">
          <img src={motif.corner} alt="" />
          <h1 className="text-[2.5rem] leading-[1.04] text-primary-ink md:text-[3.7rem]">Your life, beautifully remembered.</h1>
          <p className="mt-4 max-w-[42ch] text-lg max-md:mx-auto">A private diary, calendar and memory book in one place. It keeps working when the internet does not.</p>

          <div role="group" aria-labelledby="cover-label" className="mt-6">
            <p id="cover-label" className="aside mb-3 text-lg">Pick a cover: {look.name}</p>
            <div className="flex flex-wrap gap-x-2 gap-y-3 max-[899px]:justify-center">
              {PALETTES.map((p) => <button key={p.id} type="button" aria-label={p.name} title={p.name} aria-pressed={picked === p.id} onClick={() => setCoverPalette(p.id)} className="swatch" style={{ '--c': p.cloth, '--f': p.foil } as CSSProperties} />)}
            </div>
          </div>

          <div className="relative z-1 mt-8 flex flex-col gap-3 max-[899px]:items-center min-[900px]:items-start">
            <Button className="min-h-13 px-7 text-[1.06rem]" busy={opening} disabled={!online} onClick={() => (isPractice() ? setSheet(true) : void enter())}>
              {opening ? 'Opening your diary…' : 'Sign in with Google'}
            </Button>
            {!online && <p className="font-medium">Connect to the internet to sign in for the first time.</p>}
            {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
            {isPractice() && <p className="max-w-[40ch] text-muted">{isDemo ? 'This is a demo. Your diary stays in this browser and is not backed up. The sign-in is a stand-in, not Google.' : 'Practice mode: this is a stand-in for Google sign-in. The real one turns on when Supabase is connected.'}</p>}
          </div>
        </div>
      </main>
      {sheet && <PracticeSignIn onClose={() => setSheet(false)} onPick={(who) => void enter(who)} />}
    </div>
  );
}

const READY_MADE = [
  { name: 'Demo Writer', email: 'demo@dearday.test', hint: 'An everyday account' },
  { name: 'Shop Owner', email: 'owner@dearday.test', hint: 'Can also make sticker packs for the shop' },
];

/** Deliberately looks nothing like Google's own page. */
function PracticeSignIn({ onClose, onPick }: { onClose: () => void; onPick: (who: { name: string; email: string }) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  return (
    <Sheet title="Practice sign-in" onClose={onClose} width={460}>
      <p className="text-muted">This is not Google. Choose a test account, or make one up. No password is needed.</p>
      <div className="mt-4 grid gap-2">
        {READY_MADE.map((a) => (
          <button key={a.email} type="button" className="drawer !border !border-border text-left" onClick={() => onPick(a)}>
            <span aria-hidden className="cloth grid size-10 place-items-center rounded-full font-heading text-lg">{a.name[0]}</span>
            <span><span className="name">{a.name}</span><span className="block text-muted">{a.hint}</span></span>
          </button>
        ))}
      </div>
      <form className="mt-5 grid gap-3 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); onPick({ name: name.trim(), email: email.trim() }); }}>
        <Field label="Your name">{(id) => <Input id={id} required value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />}</Field>
        <Field label="Any email, real or made up" hint="It stays in this browser.">{(id) => <Input id={id} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />}</Field>
        <Button type="submit" variant="soft">Use this account</Button>
      </form>
    </Sheet>
  );
}
