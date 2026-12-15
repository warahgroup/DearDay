import { create } from 'zustand';
import { newId } from '@/db/repo';

export interface Toast { id: string; text: string; action?: { label: string; run: () => void }; tone?: 'error' }
export interface ConfirmRequest {
  title: string;
  body?: string;
  confirm: string;
  danger?: boolean;
  /** Extra answers, for questions that are not yes or no. */
  choices?: { id: string; label: string; hint?: string }[];
  resolve: (answer: string | null) => void;
}

export const useUI = create<{ toasts: Toast[]; confirm: ConfirmRequest | null }>(() => ({ toasts: [], confirm: null }));

export function toast(text: string, opts: Omit<Toast, 'id' | 'text'> = {}) {
  const id = newId();
  useUI.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, ...opts }] }));
  setTimeout(() => dismissToast(id), opts.action || opts.tone ? 7000 : 3600);
}
export const dismissToast = (id: string) => useUI.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
export const toastError = (e: unknown) => toast(e instanceof Error ? e.message : 'Something went wrong.', { tone: 'error' });

/** Resolves to true when confirmed. */
export const confirm = (q: Omit<ConfirmRequest, 'resolve' | 'choices'>) =>
  new Promise<boolean>((done) => useUI.setState({ confirm: { ...q, resolve: (a) => done(a !== null) } }));

/** Resolves to the id of the chosen answer, or null when dismissed. */
export const choose = (q: Omit<ConfirmRequest, 'resolve'>) =>
  new Promise<string | null>((done) => useUI.setState({ confirm: { ...q, resolve: done } }));
