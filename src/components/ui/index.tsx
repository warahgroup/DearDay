import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { dismissToast, useUI } from '@/app/ui';
import { SWATCHES } from '@/db/defaults';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'solid' | 'soft' | 'line' | 'ghost' | 'danger'; small?: boolean; busy?: boolean };
export function Button({ variant = 'solid', small, busy, className, children, disabled, type = 'button', ...rest }: BtnProps) {
  return (
    <button type={type} className={cx('btn', `btn-${variant}`, small && 'btn-sm', className)} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {children}
    </button>
  );
}

export function IconButton({ label, small, className, children, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; small?: boolean }) {
  return (
    <button type={type} aria-label={label} title={label} className={cx('icon-btn', small && 'sm', className)} {...rest}>
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={cx('grid gap-1.5', className)}>
      <label htmlFor={id} className="font-medium">{label}</label>
      {children(id)}
      {error ? <p role="alert" className="text-sm font-medium text-danger">{error}</p> : hint ? <p className="text-sm text-muted">{hint}</p> : null}
    </div>
  );
}
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input className={cx('input', className)} {...p} />;
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea className={cx('input', className)} {...p} />;
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select className={cx('input', className)} {...p} />;

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className="switch disabled:opacity-50" onClick={() => onChange(!checked)} />;
}
export function SwitchRow({ title, hint, ...p }: { title: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      <Switch label={title} {...p} />
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { id: T; label: string }[]; label: string; className?: string }) {
  return (
    <div role="tablist" aria-label={label} className={cx('segmented', className)}>
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={o.id === value} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

/** A native dialog, so focus stays inside it and Escape closes it. */
export function Sheet({ title, onClose, children, footer, width = 520, bare }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number; bare?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const close = () => {
    if (closing) return;
    setClosing(true);
    setTimeout(onClose, 140);
  };
  const down = useRef(false);
  return (
    <dialog
      ref={ref} className={cx('sheet', closing && 'closing')} aria-labelledby={titleId} style={{ '--sheet-w': `${width}px` } as React.CSSProperties}
      onCancel={(e) => { e.preventDefault(); if (e.target === e.currentTarget) close(); }}
      onPointerDown={(e) => { down.current = e.target === ref.current; }}
      onClick={(e) => { if (e.target === ref.current && down.current) close(); }}
    >
      <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
        <h2 id={titleId} className="rubric min-w-0 flex-1 !text-[1.75rem]">{title}</h2>
        <IconButton label="Close" onClick={close}><X size={20} /></IconButton>
      </header>
      <div className={cx('min-h-0 flex-1 overflow-y-auto overscroll-contain', !bare && 'px-5 pb-5')}>{children}</div>
      {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</footer>}
    </dialog>
  );
}

export function ConfirmHost() {
  const q = useUI((s) => s.confirm);
  if (!q) return null;
  const answer = (a: string | null) => { useUI.setState({ confirm: null }); q.resolve(a); };
  return (
    <Sheet
      key={q.title} title={q.title} width={440} onClose={() => answer(null)}
      footer={!q.choices && (
        <>
          <Button variant="ghost" onClick={() => answer(null)}>Cancel</Button>
          <Button variant={q.danger ? 'danger' : 'solid'} onClick={() => answer('yes')}>{q.confirm}</Button>
        </>
      )}
    >
      {q.body && <p className="text-muted">{q.body}</p>}
      {q.choices && (
        <div className="mt-4 grid gap-2">
          {q.choices.map((c) => (
            <button key={c.id} type="button" className="card px-4 py-3 text-left hover:border-primary" onClick={() => answer(c.id)}>
              <span className="block font-semibold">{c.label}</span>
              {c.hint && <span className="block text-sm text-muted">{c.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const ref = useRef<HTMLDivElement>(null);
  // A popover sits above open dialogs, so messages are never hidden behind a sheet.
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);
  return (
    <div ref={ref} popover="manual" role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-auto bottom-[calc(var(--nav-h)+16px)] m-0 w-full max-w-none border-0 bg-transparent px-4">
      <div className="flex flex-col items-center gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="toast" role={t.tone === 'error' ? 'alert' : undefined}>
            <span>{t.text}</span>
            {t.action && <button type="button" className="shrink-0 font-bold underline underline-offset-3" onClick={() => { t.action!.run(); dismissToast(t.id); }}>{t.action.label}</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Menu({ trigger, children, align = 'right', up }: { trigger: (p: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': 'menu' }) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; up?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = [...(ref.current?.querySelectorAll<HTMLElement>('.menu-item') ?? [])];
        const i = items.indexOf(document.activeElement as HTMLElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {trigger({ onClick: () => setOpen(!open), 'aria-expanded': open, 'aria-haspopup': 'menu' })}
      {open && <div role="menu" className={cx('menu', up ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]', align === 'right' ? 'right-0' : 'left-0')} style={{ '--origin': `${up ? 'bottom' : 'top'} ${align}` } as React.CSSProperties}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
export function MenuItem({ icon, children, onClick, danger }: { icon?: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean }) {
  return <button type="button" role="menuitem" className={cx('menu-item', danger && 'text-danger')} onClick={onClick}>{icon}{children}</button>;
}

/** A small printer's flourish. */
export const Ornament = ({ width = 120, className }: { width?: number; className?: string }) => (
  <svg aria-hidden viewBox="0 0 120 14" width={width} className={cx('ornament', className)} fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round">
    <path d="M2 7H34C42 7 44 2 49 2C53 2 54 7 50 8C47 8.600 46 5.500 48.500 5M118 7H86C78 7 76 12 71 12C67 12 66 7 70 6C73 5.400 74 8.500 71.500 9" />
    <path d="M60 2L64 7L60 12L56 7Z" fill="currentColor" stroke="none" />
    <circle cx="20" cy="7" r="1.200" fill="currentColor" stroke="none" /><circle cx="100" cy="7" r="1.200" fill="currentColor" stroke="none" />
  </svg>
);

export function Empty({ art, picture, title, children, action }: { art?: ReactNode; picture?: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-2.5 px-4 py-10 text-center">
      {picture ? <img src={picture} alt="" className="mb-1 h-44 w-auto object-contain" /> : art}
      <h2 className="text-2xl text-primary-ink">{title}</h2>
      {children && <p className="text-muted">{children}</p>}
      {action && <div className="mt-3 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export const Skeletons = ({ n = 3, h = 84 }: { n?: number; h?: number }) => (
  <div className="grid gap-3" aria-label="Loading" role="status">{Array.from({ length: n }, (_, i) => <div key={i} className="skeleton" style={{ height: h }} />)}</div>
);

export function ColorPicker({ value, onChange, label = 'Colour', allowNone }: { value: string | null; onChange: (c: string | null) => void; label?: string; allowNone?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      {allowNone && <button type="button" className="chip" aria-pressed={value === null} onClick={() => onChange(null)}>Automatic</button>}
      {SWATCHES.map((s) => (
        <button key={s} type="button" aria-label={`Colour ${s}`} aria-pressed={value === s} onClick={() => onChange(s)} className="size-8 rounded-full transition-transform active:scale-95" style={{ background: s, boxShadow: value === s ? `0 0 0 2.5px var(--page), 0 0 0 5px ${s}` : undefined }} />
      ))}
      <label className="relative size-8 overflow-hidden rounded-full border-2 border-dashed border-border" title="Any colour">
        <span className="sr-only">Pick any colour</span>
        <input type="color" value={value ?? '#4c5fa8'} onChange={(e) => onChange(e.target.value)} className="absolute -inset-2 size-14 cursor-pointer opacity-0" />
        <span aria-hidden className="grid size-full place-items-center text-sm font-bold">+</span>
      </label>
    </div>
  );
}

export function TagInput({ tags, onChange, suggestions = [] }: { tags: string[]; onChange: (t: string[]) => void; suggestions?: string[] }) {
  const [draft, setDraft] = useState('');
  const listId = useId();
  const add = (raw: string) => {
    const t = raw.trim().replace(/^#/, '').toLowerCase();
    if (t && !tags.includes(t)) onChange([...tags, t]);
    setDraft('');
  };
  return (
    <div className="input flex flex-wrap items-center gap-1.5">
      {tags.map((t) => (
        <span key={t} className="tag gap-1">#{t}<button type="button" aria-label={`Remove tag ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}><X size={13} /></button></span>
      ))}
      <input
        aria-label="Add a tag" list={listId} value={draft} placeholder={tags.length ? '' : 'Add a tag and press Enter'} className="min-w-28 flex-1 bg-transparent outline-none"
        onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value.slice(0, -1)) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); add(draft); }
          if (e.key === 'Backspace' && !draft) onChange(tags.slice(0, -1));
        }}
        onBlur={() => draft && add(draft)}
      />
      <datalist id={listId}>{suggestions.filter((s) => !tags.includes(s)).map((s) => <option key={s} value={s} />)}</datalist>
    </div>
  );
}

export function PageHead({ title, children, sub, picture }: { title: ReactNode; sub?: ReactNode; picture?: string; children?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 items-center gap-4 md:gap-5">
        {picture && <img src={picture} alt="" className="-my-3 h-24 w-12 shrink-0 object-contain md:h-28 md:w-16" style={{ rotate: '-4deg' }} />}
        <div className="min-w-0">
          <h1 className="text-[2.35rem] text-primary-ink md:text-[3.1rem]">{title}</h1>
          {sub && <p className="aside mt-1 text-lg">{sub}</p>}
        </div>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 max-sm:grow">{children}</div>}
    </header>
  );
}
