import { useEffect, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import type { Settings } from '@/db/types';
import { artUrl, art } from '@/lib/artwork';
import { bindingVars, fontVars, luminance, paletteVars, resolveBinding, resolvePalette, type Binding } from '@/lib/theme';

const query = window.matchMedia('(prefers-color-scheme: dark)');
const subscribe = (f: () => void) => {
  query.addEventListener('change', f);
  return () => query.removeEventListener('change', f);
};
export const useSystemDark = () => useSyncExternalStore(subscribe, () => query.matches);

/** The look chosen on the cover, before there is an account to save it to. */
export const useCoverPalette = create<{ id: string }>(() => ({ id: localStorage.getItem('dearday.cover') ?? 'botanical' }));
export const setCoverPalette = (id: string) => {
  localStorage.setItem('dearday.cover', id);
  useCoverPalette.setState({ id });
};

type Look = Pick<Settings, 'paletteId' | 'customPalette' | 'appearance' | 'fonts' | 'motif'>;

/** The painted set in use, so any screen can hang the right flowers. */
const useMotifStore = create<{ id: string }>(() => ({ id: 'botanical' }));
export function useMotif() {
  const id = useMotifStore((s) => s.id);
  return { id, corner: art(`corners/${id}`)!, garland: art(`garlands/${id}`)!, wreath: art(`wreaths/${id}`)! };
}

/** Writes the chosen colours and fonts onto the page. Every component reads them from there. */
export function useApplyTheme(look: Look) {
  const dark = useSystemDark();
  const palette = resolvePalette(look, dark);
  const binding = resolveBinding(look, dark);
  const key = JSON.stringify([palette, look.fonts, binding]);
  useEffect(() => {
    const root = document.documentElement;
    const [p, fonts, b] = JSON.parse(key) as [typeof palette, Settings['fonts'], Binding];
    for (const [k, v] of Object.entries({ ...paletteVars(p), ...fontVars(fonts), ...bindingVars(b), '--endpaper': artUrl(`endpapers/${b.motif}`) })) root.style.setProperty(k, v);
    useMotifStore.setState({ id: b.motif });
    const night = luminance(p.page) < 0.2;
    root.style.colorScheme = night ? 'dark' : 'light';
    root.toggleAttribute('data-dark', night);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', window.innerWidth < 1024 ? p.page : p.background);
  }, [key]);
}
