import Dexie from 'dexie';
import type { OwnerPack, Purchase } from '@/db/types';
import { BUILT_IN_PREMIUM_PACKS, PACK_PRICE_PAISE } from '../../server/catalog';
import { RequestError, SignedOutError, type Account, type Backend } from './types';

/**
 * THE WEBSITE DEMO
 *
 * A static host such as GitHub Pages has no server, so here everything stays in
 * the visitor's own browser. Nobody else can reach it, and there is no backup.
 * Sign-in, phone codes and payments are stand-ins, and the interface says so.
 */
interface Order { id: string; userId: string; packId: string; amount: number; paymentId?: string; approved?: boolean; paidAt?: string }
interface Otp { phone: string; code: string; expires: number; sentAt: number; attempts: number }
interface Store { accounts: Account[]; signedIn: string | null; orders: Order[]; packs: OwnerPack[]; otps: Record<string, Otp> }

const OWNER = 'owner@dearday.test';
const RESEND_AFTER = 30_000;

const box = new Dexie('dearday-demo');
box.version(1).stores({ kv: 'key' });
const kv = () => box.table<{ key: string; value: Store }, string>('kv');

const read = async (): Promise<Store> => (await kv().get('store'))?.value ?? { accounts: [], signedIn: null, orders: [], packs: [], otps: {} };
/** Reads, changes and writes in one transaction, so two open tabs cannot undo each other. */
const change = <T>(fn: (s: Store) => T): Promise<T> =>
  box.transaction('rw', kv(), async () => {
    const s = await read();
    const result = fn(s);
    await kv().put({ key: 'store', value: s });
    return result;
  });
const me = (s: Store): Account => {
  const a = s.accounts.find((x) => x.id === s.signedIn);
  if (!a) throw new SignedOutError();
  return a;
};
const paid = (s: Store, userId: string, packId: string) => s.orders.some((o) => o.userId === userId && o.packId === packId && o.paidAt);
const receipt = (o: Order) => ({ packId: o.packId, orderId: o.id, paymentId: o.paymentId, amount: o.amount, currency: 'INR', purchasedAt: o.paidAt }) as Purchase;
const mustOwnShop = (s: Store) => { if (!me(s).isOwner) throw new RequestError('Only the shop owner can do that.'); };

export const deviceBackend: Backend = {
  mode: 'practice',

  signInWithGoogle: (who) => change((s) => {
    const email = who?.email.trim().toLowerCase() ?? '';
    const name = who?.name.trim().slice(0, 80) ?? '';
    if (!/^\S+@\S+\.\S+$/.test(email) || !name) throw new RequestError('Enter a name and an email address.');
    let a = s.accounts.find((x) => x.email === email);
    if (!a) {
      a = { id: crypto.randomUUID(), email, name, avatarUrl: null, phone: null, phoneVerifiedAt: null, isOwner: email === OWNER, createdAt: new Date().toISOString() };
      s.accounts.push(a);
    }
    s.signedIn = a.id;
    return a;
  }),
  currentAccount: async () => { const s = await read(); return s.accounts.find((a) => a.id === s.signedIn) ?? null; },
  signOut: () => change((s) => { s.signedIn = null; }),
  deleteAccount: () => change((s) => {
    const { id } = me(s);
    s.accounts = s.accounts.filter((a) => a.id !== id);
    s.orders = s.orders.filter((o) => o.userId !== id);
    delete s.otps[id];
    s.signedIn = null;
  }),

  sendPhoneCode: (phone) => change((s) => {
    const { id } = me(s);
    if (!/^\+[1-9]\d{6,14}$/.test(phone)) throw new RequestError('That phone number does not look right.');
    const wait = RESEND_AFTER - (Date.now() - (s.otps[id]?.sentAt ?? 0));
    if (wait > 0) throw new RequestError('Please wait before asking for another code.', Math.ceil(wait / 1000));
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
    s.otps[id] = { phone, code, expires: Date.now() + 5 * 60_000, sentAt: Date.now(), attempts: 0 };
    return { retryIn: RESEND_AFTER / 1000, practiceCode: code };
  }),
  async verifyPhoneCode(_phone, code) {
    const r = await change((s): Account | string => {
      const a = me(s);
      const otp = s.otps[a.id];
      if (!otp) return 'Ask for a code first.';
      if (Date.now() > otp.expires) return 'That code has expired. Ask for a new one.';
      if (otp.attempts >= 5) return 'Too many tries. Ask for a new code.';
      otp.attempts++;
      if (otp.code !== code) return 'That code does not match. Check it and try again.';
      a.phone = otp.phone;
      a.phoneVerifiedAt = new Date().toISOString();
      delete s.otps[a.id];
      return a;
    });
    // Thrown out here, because an error inside would also undo the counted try.
    if (typeof r === 'string') throw new RequestError(r);
    return r;
  },

  // The diary is already in this browser, so there is nothing to copy anywhere.
  push: async (changes) => changes.map((c) => ({ table: c.table, id: c.id, status: 'ok', version: c.baseVersion + 1 })),
  pull: async (cursor) => ({ rows: [], cursor: cursor ?? '0', more: false }),
  uploadBlob: async () => {},
  downloadBlob: async () => { throw new RequestError('That file is not in this browser.'); },

  entitlements: async () => { const s = await read(); const { id } = me(s); return s.orders.filter((o) => o.userId === id && o.paidAt).map(receipt); },
  createOrder: (packId) => change((s) => {
    const { id } = me(s);
    const own = s.packs.find((p) => p.id === packId && p.published);
    if (!own && !BUILT_IN_PREMIUM_PACKS.includes(packId)) throw new RequestError('That pack is not for sale.');
    if (paid(s, id, packId)) throw new RequestError('You already own this pack.');
    const o: Order = { id: `order_${crypto.randomUUID()}`, userId: id, packId, amount: own?.price ?? PACK_PRICE_PAISE };
    s.orders.push(o);
    return { orderId: o.id, amount: o.amount, currency: 'INR' };
  }),
  practicePay: (orderId, outcome) => change((s) => {
    const { id } = me(s);
    const o = s.orders.find((x) => x.id === orderId && x.userId === id);
    if (!o) throw new RequestError('Order not found.');
    if (outcome !== 'success') throw new RequestError('The practice payment was declined. Nothing was unlocked.');
    o.approved = true;
    o.paymentId = `pay_${crypto.randomUUID()}`;
    return { orderId, paymentId: o.paymentId, signature: 'practice' };
  }),
  verifyPayment: (proof) => change((s) => {
    const { id } = me(s);
    const o = s.orders.find((x) => x.id === proof.orderId && x.userId === id);
    if (!o?.approved || o.paymentId !== proof.paymentId) throw new RequestError('This payment could not be verified.');
    o.paidAt ??= new Date().toISOString();
    return receipt(o);
  }),

  ownerPacks: async () => { const s = await read(); const a = me(s); return s.packs.filter((p) => p.published || a.isOwner || paid(s, a.id, p.id)); },
  saveOwnerPack: (pack) => change((s) => {
    mustOwnShop(s);
    if (!pack.title.trim()) throw new RequestError('A pack needs a title and its stickers.');
    if (!Number.isInteger(pack.price) || pack.price < 100) throw new RequestError('Set a price of at least ₹1.');
    if (pack.published && !pack.stickers.length) throw new RequestError('Add at least one sticker before publishing.');
    const clean: OwnerPack = { ...pack, id: pack.id || `owner-${crypto.randomUUID()}`, title: pack.title.trim().slice(0, 60), updatedAt: new Date().toISOString() };
    s.packs = [...s.packs.filter((p) => p.id !== clean.id), clean];
    return clean;
  }),
  deleteOwnerPack: (packId) => change((s) => {
    mustOwnShop(s);
    if (s.orders.some((o) => o.packId === packId && o.paidAt)) throw new RequestError('People own this pack. Take it off sale instead, so they keep it.');
    s.packs = s.packs.filter((p) => p.id !== packId);
  }),
};
