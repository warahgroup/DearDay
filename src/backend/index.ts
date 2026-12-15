import { practiceBackend } from './practice';
import type { Backend } from './types';

const url = import.meta.env?.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined;

let active: Backend = practiceBackend;

/** Supabase is only downloaded when it has been set up. */
export async function loadBackend() {
  if (url && key) active = (await import('./supabase')).createSupabaseBackend(url, key);
  return active;
}
export const backend = () => active;
export const setBackend = (b: Backend) => { active = b; };
export const isPractice = () => active.mode === 'practice';
export * from './types';
