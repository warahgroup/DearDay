/**
 * A PIN that hides the diary from someone who picks up this device. It is kept only on this device,
 * as a salted PBKDF2 hash. It does not encrypt pages.
 */
export interface LockRecord { salt: string; hash: string; after: number }

const key = (accountId: string) => `dearday.lock.${accountId}`;
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

export const validPin = (pin: string) => /^\d{4,8}$/.test(pin);

async function derive(pin: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 150_000 }, base, 256));
}

export function readLock(accountId: string): LockRecord | null {
  try {
    const r = JSON.parse(localStorage.getItem(key(accountId)) ?? 'null');
    return r && typeof r.salt === 'string' && typeof r.hash === 'string' ? { after: 0, ...r } : null;
  } catch {
    return null;
  }
}

export async function setPin(accountId: string, pin: string, after: number) {
  if (!validPin(pin)) throw new Error('Use 4 to 8 numbers.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const rec: LockRecord = { salt: hex(salt), hash: await derive(pin, salt), after };
  localStorage.setItem(key(accountId), JSON.stringify(rec));
  return rec;
}

export async function checkPin(rec: LockRecord, pin: string) {
  const got = await derive(pin, unhex(rec.salt));
  // Same length always; compare every character so timing says nothing.
  let diff = got.length ^ rec.hash.length;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ rec.hash.charCodeAt(i);
  return diff === 0;
}

export const setLockAfter = (accountId: string, after: number) => {
  const rec = readLock(accountId);
  if (rec) localStorage.setItem(key(accountId), JSON.stringify({ ...rec, after }));
};
export const clearLock = (accountId: string) => localStorage.removeItem(key(accountId));

/** Seconds to wait after this many wrong tries in a row: none for the first four. */
export const waitAfter = (wrong: number) => (wrong < 5 ? 0 : Math.min(300, 30 * 2 ** Math.floor((wrong - 5) / 3)));
