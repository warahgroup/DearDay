import { Check } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useSystemDark } from '@/app/ThemeRoot';
import { Button, cx, Segmented } from '@/components/ui';
import type { BorderId, Palette, PaperId, Settings } from '@/db/types';
import { CoverFace } from '@/features/diary/book/covers';
import { art, artUrl } from '@/lib/artwork';
import { basePalette, bindingVars, contrast, DIARY_FONTS, fontCss, HEADING_FONTS, PALETTE_FIELDS, PALETTES, paletteVars, readable, resolveBinding, resolvePalette, type FontDef } from '@/lib/theme';

type Change = (c: Partial<Settings>) => void;

export function PaletteGrid({ value, onChange }: { value: Settings; onChange: Change }) {
  return (
    <div role="radiogroup" aria-label="Colour palette" className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
      {PALETTES.map((p) => {
        const on = value.paletteId === p.id, c = p.colors;
        return (
          <button key={p.id} type="button" role="radio" aria-checked={on} aria-label={p.name} onClick={() => onChange({ paletteId: p.id, motif: null })} className="collection">
            <span className="collection-set" style={{ '--desk': c.background, '--ink': c.primary, '--sheet': c.page, '--rule': c.border, '--tape': c.accent, '--print': artUrl(`endpapers/${p.id}`) } as CSSProperties}>
              <span className="collection-book"><CoverFace book={{ name: ' ', color: p.cloth, foil: p.foil, cover: 'plain', stickerId: null, ribbon: null }} /></span>
              <span className="collection-paper"><b /><i /><i /><i /><i /><img src={art(`corners/${p.id}`)} alt="" /></span>
              <span className="collection-tape" />
              {on && <span className="chosen"><Check size={16} strokeWidth={2.6} /></span>}
            </span>
            <span className="mt-3 block font-heading text-[1.22rem] leading-tight text-primary-ink">{p.name}</span>
            <span className="aside block">{p.mood}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CustomPalette({ value, onChange }: { value: Settings; onChange: Change }) {
  const c = basePalette(value);
  const set = (k: keyof Palette, v: string) => onChange({ paletteId: 'custom', customPalette: { ...c, [k]: v } });
  const ratio = contrast(c.text, c.page);
  return (
    <div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {PALETTE_FIELDS.map((f) => (
          <label key={f.key} className="flex items-center gap-3 border-b border-line py-2.5">
            <span className="relative size-12 shrink-0 overflow-hidden rounded-full border border-border shadow-(--sh-1)" style={{ background: c[f.key] }}>
              <input type="color" aria-label={`${f.label} colour`} value={c[f.key]} onChange={(e) => set(f.key, e.target.value)} className="absolute -inset-3 size-20 cursor-pointer opacity-0" />
            </span>
            <span><span className="block font-heading text-[1.14rem] leading-tight">{f.label}</span><span className="block text-muted">{f.hint}</span></span>
          </label>
        ))}
      </div>
      {ratio < 4.5 && (
        <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-control bg-wash-accent px-3 py-2.5 text-sm">
          <span>This text colour is hard to read on this page colour.</span>
          <Button small variant="line" onClick={() => set('text', readable(c.text, c.page, 7))}>Make it readable</Button>
        </div>
      )}
      <h3 className="mt-7 text-[1.3rem] text-primary-ink">Flowers</h3>
      <p className="aside mb-3">Painted in the corners, garlands and endpapers.</p>
      <div role="group" aria-label="Flowers" className="grid grid-cols-4 gap-3 sm:grid-cols-6">
        {PALETTES.map((p) => <button key={p.id} type="button" aria-label={p.flower} title={p.flower} aria-pressed={resolveBinding(value, false).motif === p.id} onClick={() => onChange({ paletteId: 'custom', customPalette: c, motif: p.id })} className="flower-pick"><img src={art(`wreaths/${p.id}`)} alt="" loading="lazy" /></button>)}
      </div>
    </div>
  );
}

export function FontChoice({ label, fonts, value, onChange, sample }: { label: string; fonts: FontDef[]; value: string; onChange: (id: string) => void; sample: string }) {
  return (
    <div role="group" aria-label={label}>
      <h3 className="mb-2 text-[1.3rem] text-primary-ink">{label}</h3>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 xl:grid-cols-3">
        {fonts.map((f) => (
          <button key={f.id} type="button" aria-pressed={value === f.id} onClick={() => onChange(f.id)} className="specimen">
            <span className="block truncate text-[1.7rem] leading-snug" style={{ fontFamily: f.css }}>{sample}</span>
            <span className="block truncate text-sm text-muted">{f.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export const PAPERS: { id: PaperId; name: string }[] = [
  { id: 'plain', name: 'Plain' }, { id: 'ruled', name: 'Ruled' }, { id: 'margin', name: 'Margin' }, { id: 'grid', name: 'Grid' },
  { id: 'dots', name: 'Dots' }, { id: 'kraft', name: 'Kraft' }, { id: 'night', name: 'Night sky' },
];
export const BORDERS: { id: BorderId; name: string }[] = [
  { id: 'none', name: 'None' }, { id: 'line', name: 'Line' }, { id: 'double', name: 'Double' },
  { id: 'stitch', name: 'Stitched' }, { id: 'scallop', name: 'Scalloped' }, { id: 'tape', name: 'Taped' },
];

function Tiles<T extends string>({ label, items, value, onChange, render }: { label: string; items: { id: T; name: string }[]; value: T; onChange: (id: T) => void; render: (id: T) => ReactNode }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
      {items.map((i) => (
        <button key={i.id} type="button" role="radio" aria-checked={value === i.id} onClick={() => onChange(i.id)} className="text-center transition-transform active:scale-[0.98]">
          <span className="mb-1 block rounded-[3px] p-1" style={{ outline: value === i.id ? '2.5px solid var(--primary-ink)' : 'none' }}>{render(i.id)}</span>
          {i.name}
        </button>
      ))}
    </div>
  );
}
export const PaperChoice = ({ value, onChange }: { value: PaperId; onChange: (p: PaperId) => void }) => (
  <Tiles label="Paper" items={PAPERS} value={value} onChange={onChange} render={(id) => <span className="block overflow-hidden rounded-[3px] border border-border"><span className="paper block h-16" data-paper={id} /></span>} />
);
export const BorderChoice = ({ value, onChange }: { value: BorderId; onChange: (b: BorderId) => void }) => (
  <Tiles
    label="Page border" items={BORDERS} value={value} onChange={onChange}
    render={(id) => (
      <span className="block overflow-hidden rounded-[3px] bg-wash p-2.5">
        <span className="edge relative block h-14 overflow-hidden bg-page" data-border={id} style={{ '--tape-w': '34px', ...(id === 'scallop' && { '--s': '5px', padding: 0 }) } as CSSProperties} />
      </span>
    )}
  />
);

export const AppearanceMode = ({ value, onChange }: { value: Settings['appearance']; onChange: (v: Settings['appearance']) => void }) => (
  <Segmented label="Light or dark" value={value} onChange={onChange} options={[{ id: 'light', label: 'As designed' }, { id: 'dark', label: 'Dark' }, { id: 'auto', label: 'Match device' }]} />
);

/** A small open diary drawn with whatever look is being considered. */
export function LookPreview({ value, className }: { value: Settings; className?: string }) {
  const dark = useSystemDark();
  const binding = resolveBinding(value, dark);
  const vars = { ...paletteVars(resolvePalette(value, dark)), ...bindingVars(binding) };
  return (
    <div aria-hidden className={cx('trial', className)} style={{ ...vars, '--endpaper': artUrl(`endpapers/${binding.motif}`), background: 'var(--bg)', color: 'var(--text)' } as CSSProperties}>
      <div className="flex drop-shadow-[0_8px_10px_rgb(30_20_10/0.3)]">
        <span className="trial-spine" />
        <div className="paper edge relative min-w-0 flex-1 overflow-hidden px-6 pt-5 pb-28" data-paper={value.paper} data-border={value.border} style={{ '--rule': '1.9rem' } as CSSProperties}>
          <p className="truncate text-[1.75rem] leading-tight" style={{ color: 'var(--primary-ink)', fontFamily: fontCss(HEADING_FONTS, value.fonts.heading) }}>A good Tuesday</p>
          <p className="mt-1 leading-[1.9rem]" style={{ fontFamily: fontCss(DIARY_FONTS, value.fonts.diary), fontSize: '1.3rem' }}>Walked home the long way and found the little tea stall open.</p>
          <div className="mt-3 flex items-center gap-2"><span className="btn btn-sm btn-solid">Keep</span><span className="tag">#walks</span></div>
          <img src={art(`corners/${binding.motif}`)} alt="" className="absolute right-0 bottom-0 w-36 -scale-x-100" />
        </div>
      </div>
    </div>
  );
}
