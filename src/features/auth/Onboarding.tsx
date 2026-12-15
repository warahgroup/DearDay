import { useState } from 'react';
import { useApplyTheme, useCoverPalette } from '@/app/ThemeRoot';
import { toastError } from '@/app/ui';
import { Button, cx, Field, Input, SwitchRow } from '@/components/ui';
import { setProfile, setSettings, useProfile, useSettings } from '@/db/hooks';
import { create } from '@/db/repo';
import type { Settings } from '@/db/types';
import { askPermission } from '@/features/plan/notify';
import { AppearanceMode, BorderChoice, CustomPalette, FontChoice, LookPreview, PaletteGrid, PaperChoice } from '@/features/space/LookControls';
import { CoverFace, RIBBONS, type Binding } from '@/features/diary/book/covers';
import { BookMaker } from '@/features/diary/Shelf';
import { DIARY_FONTS, HEADING_FONTS, resolveBinding } from '@/lib/theme';

/** Four short steps: the stationery, the handwriting, the first diary, and a name. */
export function Onboarding() {
  const saved = useSettings();
  const cover = useCoverPalette((s) => s.id);
  const { account } = useProfile();
  const [look, setLook] = useState<Settings>({ ...saved, paletteId: cover });
  const [step, setStep] = useState(0);
  const [name, setName] = useState(account?.name.split(' ')[0] ?? '');
  const [notify, setNotify] = useState(false);
  const [custom, setCustom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bound, setBound] = useState<Binding | null>(null);
  // Until it is changed, the first diary is bound in the cloth of the chosen stationery.
  const book: Binding = bound ?? { name: 'My diary', color: resolveBinding(look, false).cloth, cover: 'wildflowers', foil: null, ribbon: RIBBONS[0], stickerId: null };
  const change = (c: Partial<Settings>) => setLook((l) => ({ ...l, ...c }));
  useApplyTheme(look);

  const finish = async () => {
    setBusy(true);
    try {
      const granted = notify ? await askPermission() : false;
      await setProfile({ displayName: name.trim() || (account?.name ?? 'Friend') });
      await create('books', { id: 'my-diary', ...book, name: book.name.trim() || 'My diary', order: 0 });
      await setSettings({ ...look, notifications: { ...look.notifications, enabled: granted }, onboardedAt: new Date().toISOString() });
    } catch (e) {
      toastError(e);
      setBusy(false);
    }
  };

  const steps = [
    {
      title: 'Choose your stationery', sub: 'Its colours, cloth and flowers run through the whole diary. Change it whenever you like.',
      body: custom ? <CustomPalette value={look} onChange={change} /> : <PaletteGrid value={look} onChange={change} />,
      extra: <Button variant="ghost" onClick={() => setCustom(!custom)}>{custom ? 'Back to the collections' : 'Mix my own colours'}</Button>,
      skip: false,
    },
    {
      title: 'Choose your handwriting', sub: 'And the paper each new page starts on.',
      body: (
        <div className="grid gap-7">
          <FontChoice label="Diary writing" fonts={DIARY_FONTS} value={look.fonts.diary} sample="Dear day," onChange={(diary) => change({ fonts: { ...look.fonts, diary } })} />
          <FontChoice label="Headings" fonts={HEADING_FONTS} value={look.fonts.heading} sample="Good Tuesday" onChange={(heading) => change({ fonts: { ...look.fonts, heading } })} />
          <div><h3 className="mb-3 text-[1.3rem] text-primary-ink">Paper</h3><PaperChoice value={look.paper} onChange={(paper) => change({ paper })} /></div>
          <div><h3 className="mb-3 text-[1.3rem] text-primary-ink">Page border</h3><BorderChoice value={look.border} onChange={(border) => change({ border })} /></div>
          <div><h3 className="mb-3 text-[1.3rem] text-primary-ink">Light or dark</h3><AppearanceMode value={look.appearance} onChange={(appearance) => change({ appearance })} /></div>
        </div>
      ),
      skip: true,
    },
    {
      title: 'Bind your first diary', sub: 'You can keep as many as you like, and rebind them any time.',
      body: <BookMaker value={book} onChange={setBound} ideas />,
      skip: false,
    },
    {
      title: 'What should we call you?', sub: 'This is how your diary greets you.',
      body: (
        <div className="grid max-w-md gap-6">
          <Field label="Display name">{(id) => <Input id={id} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />}</Field>
          <div className="border-y border-border py-2">
            <SwitchRow title="Remind me about plans" hint="Your browser will ask for permission. Reminders show while DearDay is open, so keep your phone alarm for anything critical." checked={notify} onChange={setNotify} />
          </div>
        </div>
      ),
      skip: false,
    },
  ];
  const s = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="desk textured grid min-h-dvh place-items-center sm:p-6">
      <main className={cx('letter grid w-full max-w-[1180px] max-sm:min-h-dvh', step !== 2 && 'lg:grid-cols-[minmax(0,1fr)_400px]')}>
        <section className="flex min-w-0 flex-col p-5 sm:p-11 sm:pb-8">
          <ol className="flex gap-2" aria-label={`Step ${step + 1} of ${steps.length}`}>{steps.map((x, i) => <li key={x.title} className="h-1 w-11 rounded-full" style={{ background: i <= step ? 'var(--accent)' : 'var(--border)' }} />)}</ol>
          <div key={step} className="page-in flex-1">
            <h1 className="mt-4 text-[2.35rem] leading-tight text-primary-ink sm:text-[3.1rem]">{s.title}</h1>
            <p className="aside mt-1 mb-7 text-lg">{s.sub}</p>
            {s.body}
            {s.extra && <div className="mt-5 -ml-3">{s.extra}</div>}
          </div>
          <div className="sticky bottom-0 z-10 -mx-5 mt-7 flex items-center justify-between gap-2 border-t border-border bg-page px-5 py-3.5 sm:mx-0 sm:mb-1 sm:px-0">
            {step > 0 ? <Button variant="ghost" onClick={() => setStep(step - 1)}>Back</Button> : <span />}
            <div className="flex gap-2">
              {s.skip && <Button variant="ghost" onClick={() => setStep(step + 1)}>Skip</Button>}
              <Button busy={busy} onClick={() => (last ? void finish() : setStep(step + 1))}>{last ? 'Open my diary' : 'Continue'}</Button>
            </div>
          </div>
        </section>
        {step !== 2 && (
          <aside className="hidden p-11 pl-2 lg:block">
            <div className="sticky top-11">
              {step < 2 ? <><p className="aside mb-3 text-lg">How your pages will look</p><LookPreview value={look} /></> : (
                <div className="grid justify-items-center pt-6">
                  <div className="relative aspect-[360/520] w-64 -rotate-3 drop-shadow-[0_18px_20px_rgb(40_20_5/0.4)]"><CoverFace book={{ ...book, name: book.name || 'My diary' }} /></div>
                  <p className="mt-8 font-diary text-3xl">{name.trim() ? `For ${name.trim()}` : 'All yours'}</p>
                </div>
              )}
            </div>
          </aside>
        )}
      </main>
    </div>
  );
}
