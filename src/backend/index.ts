import { practiceBackend } from './practice';
import type { Backend } from './types';

const url = import.meta.env?.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined;

/** The website version, where everything stays in the visitor's browser. Made with `npm run build:pages`. */
export const isDemo = import.meta.env?.VITE_DEMO === '1';

let active: Backend = practiceBackend;

/** Supabase is only downloaded when it has been set up. */
export async function loadBackend() {
  if (isDemo) active = (await import('./device')).deviceBackend;
  else if (url && key) active = (await import('./supabase')).createSupabaseBackend(url, key);
  return active;
}
export const backend = () => active;
export const setBackend = (b: Backend) => { active = b; };
export const isPractice = () => active.mode === 'practice';
export * from './types';
