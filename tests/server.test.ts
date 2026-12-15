import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPracticeBackend } from '../server/practiceBackend';

const dirs: string[] = [];
let api: ReturnType<typeof createPracticeBackend>;
let dir: string;
const open = () => createPracticeBackend(dir, ['owner@dearday.test'], () => {});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (method: string, path: string, body: unknown = {}, token?: string) => { const u = new URL(path, 'http://x'); return api.route({ method, path: u.pathname, query: u.searchParams, token, body } as never) as Promise<any>; };
const signIn = async (email = 'a@dearday.test') => (await call('POST', '/auth/practice-google', { name: 'A', email })).token as string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'dearday-')); dirs.push(dir); api = open(); });
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

describe('phone codes', () => {
  it('only the right code verifies, and it works once', async () => {
    const t = await signIn();
    const { practiceCode } = await call('POST', '/phone/send', { phone: '+919876543210' }, t);
    const wrong = practiceCode === '000000' ? '000001' : '000000';
    await expect(call('POST', '/phone/verify', { code: wrong }, t)).rejects.toThrow(/does not match/);
    expect((await call('GET', '/auth/session', {}, t)).account.phoneVerifiedAt).toBeNull();
    expect((await call('POST', '/phone/verify', { code: practiceCode }, t)).account.phoneVerifiedAt).toBeTruthy();
    await expect(call('POST', '/phone/verify', { code: practiceCode }, t)).rejects.toThrow(/Ask for a code/);
  });
  it('limits guesses, resends and time', async () => {
    const t = await signIn();
    const { practiceCode } = await call('POST', '/phone/send', { phone: '+919876543210' }, t);
    await expect(call('POST', '/phone/send', { phone: '+919876543210' }, t)).rejects.toThrow(/wait/);
    for (let i = 0; i < 5; i++) await call('POST', '/phone/verify', { code: 'x' }, t).catch(() => {});
    await expect(call('POST', '/phone/verify', { code: practiceCode }, t)).rejects.toThrow(/Too many/);
    vi.useFakeTimers({ now: Date.now() + 31_000 });
    const next = await call('POST', '/phone/send', { phone: '+919876543210' }, t);
    vi.setSystemTime(Date.now() + 3_600_000);
    await expect(call('POST', '/phone/verify', { code: next.practiceCode }, t)).rejects.toThrow(/expired/);
    vi.useRealTimers();
  });
});

describe('payments', () => {
  const buy = async (t: string, packId = 'monsoon') => { const o = await call('POST', '/shop/order', { packId }, t); return { o, proof: await call('POST', '/gateway/practice-pay', { orderId: o.orderId, outcome: 'success' }, t) }; };
  it('unlocks only after a genuine signature', async () => {
    const t = await signIn();
    const { o, proof } = await buy(t);
    expect(o.amount).toBe(8900);
    await expect(call('POST', '/shop/verify', { ...proof, signature: 'f'.repeat(64) }, t)).rejects.toThrow();
    expect((await call('GET', '/shop/entitlements', {}, t)).purchases).toHaveLength(0);
    await call('POST', '/shop/verify', proof, t);
    api = open(); // Still owned after a restart.
    expect((await call('GET', '/shop/entitlements', {}, t)).purchases.map((p: { packId: string }) => p.packId)).toEqual(['monsoon']);
    await expect(call('POST', '/shop/order', { packId: 'monsoon' }, t)).rejects.toThrow(/already own/);
  });
  it('a declined payment or someone else’s order unlocks nothing', async () => {
    const a = await signIn();
    const b = await signIn('b@dearday.test');
    const o = await call('POST', '/shop/order', { packId: 'monsoon' }, a);
    await expect(call('POST', '/gateway/practice-pay', { orderId: o.orderId, outcome: 'failure' }, a)).rejects.toThrow();
    const { proof } = await buy(a);
    await expect(call('POST', '/shop/verify', proof, b)).rejects.toThrow(/not found/);
    expect((await call('GET', '/shop/entitlements', {}, b)).purchases).toHaveLength(0);
  });
  it('the price cannot be chosen by the browser, and unknown packs are refused', async () => {
    const t = await signIn();
    expect((await call('POST', '/shop/order', { packId: 'monsoon', price: 100, amount: 1 }, t)).amount).toBe(8900);
    await expect(call('POST', '/shop/order', { packId: 'nope' }, t)).rejects.toThrow();
  });
});

describe('shop studio', () => {
  const pack = { title: 'Mine', description: '', category: 'Nature', price: 4900, published: false, cover: null, stickers: [{ id: 's', name: 'S', category: 'Nature', data: 'data:image/png;base64,AAAA' }] };
  it('is for the owner only, and drafts stay hidden', async () => {
    const owner = await signIn('owner@dearday.test');
    const t = await signIn();
    await expect(call('POST', '/admin/packs', { pack }, t)).rejects.toThrow(/owner/);
    const { pack: made } = await call('POST', '/admin/packs', { pack }, owner);
    expect((await call('GET', '/packs', {}, t)).packs).toHaveLength(0);
    await expect(call('POST', '/shop/order', { packId: made.id }, t)).rejects.toThrow();
    await call('POST', '/admin/packs', { pack: { ...made, published: true } }, owner);
    expect((await call('POST', '/shop/order', { packId: made.id }, t)).amount).toBe(4900);
  });
  it('refuses anything that is not a picture', async () => { const owner = await signIn('owner@dearday.test'); await expect(call('POST', '/admin/packs', { pack: { ...pack, stickers: [{ ...pack.stickers[0], data: 'data:image/svg+xml;base64,AAAA' }] } }, owner)).rejects.toThrow(/PNG/); });
});

it('needs a valid session', async () => { await expect(call('GET', '/sync/pull')).rejects.toThrow(); await expect(call('GET', '/sync/pull', {}, 'made-up')).rejects.toThrow(); });
