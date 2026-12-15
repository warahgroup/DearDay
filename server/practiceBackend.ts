/**
 * PRACTICE BACKEND (development only)
 *
 * A small local server that runs inside `npm run dev` and `npm run preview`.
 * It plays the part of Supabase + an SMS provider + Razorpay so the whole app
 * can run on one computer with no accounts or keys.
 *
 * It is NOT real Google sign-in, it does NOT send SMS and it does NOT take money.
 * It does keep the real shape of each flow: codes are made and checked here,
 * payments are signed and verified here, and entitlements are stored here, so
 * the browser is never trusted to say "I am verified" or "I paid".
 *
 * Data is written to ./.dearday-dev (git-ignored).
 */
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { BUILT_IN_PREMIUM_PACKS, PACK_PRICE_PAISE } from './catalog';

const CODE_TTL = 5 * 60_000;
const RESEND_AFTER = 30_000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_HOUR = 8;
const MAX_BLOB = 120 * 1024 * 1024;
const MAX_JSON = 30 * 1024 * 1024;
const SYNC_TABLES = new Set([
  'profiles', 'settings', 'books', 'entries', 'media', 'events', 'links', 'tasks', 'reminders',
  'moods', 'folders', 'notes', 'boards', 'customStickers', 'collections', 'memories',
]);

interface User { id: string; email: string; name: string; createdAt: string; phone: string | null; phoneVerifiedAt: string | null }
interface Otp { phone: string; hash: string; expires: number; attempts: number; sentAt: number; sends: number[] }
interface Row { table: string; id: string; version: number; seq: number; record: Record<string, unknown> }
interface Order { id: string; userId: string; packId: string; amount: number; currency: 'INR'; status: 'created' | 'paid' | 'failed'; paymentId?: string; createdAt: string; paidAt?: string }
interface OwnerPack { id: string; title: string; description: string; category: string; price: number; published: boolean; cover: string | null; stickers: { id: string; name: string; category: string; data: string }[]; updatedAt: string }
interface Store {
  secret: string; seq: number;
  users: User[]; sessions: Record<string, string>; otps: Record<string, Otp>;
  rows: Record<string, Record<string, Row>>; orders: Order[]; packs: OwnerPack[];
}
interface Change { table: string; id: string; baseVersion: number; record: Record<string, unknown>; force?: boolean }
interface Ctx { method: string; path: string; query: URLSearchParams; token?: string; body: any }

class HttpError extends Error {
  status: number;
  extra: Record<string, unknown>;
  constructor(status: number, message: string, extra: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function createPracticeBackend(dir: string, ownerEmails: string[], log: (m: string) => void = () => {}) {
  const file = join(dir, 'data.json');
  const blobDir = join(dir, 'blobs');
  mkdirSync(blobDir, { recursive: true });
  const store: Store = existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8'))
    : { secret: randomBytes(32).toString('hex'), seq: 0, users: [], sessions: {}, otps: {}, rows: {}, orders: [], packs: [] };

  const save = () => {
    writeFileSync(file + '.tmp', JSON.stringify(store));
    renameSync(file + '.tmp', file);
  };
  const hash = (s: string) => createHash('sha256').update(store.secret + s).digest('hex');
  const safeEqual = (a: string, b: string) => {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
  };
  const sign = (orderId: string, paymentId: string) =>
    createHmac('sha256', store.secret).update(`${orderId}|${paymentId}`).digest('hex');
  const isOwner = (u: User) => ownerEmails.includes(u.email.toLowerCase());
  const publicUser = (u: User) => ({
    id: u.id, email: u.email, name: u.name, avatarUrl: null, createdAt: u.createdAt,
    phone: u.phone, phoneVerifiedAt: u.phoneVerifiedAt, isOwner: isOwner(u),
  });
  const receipt = (o: Order) => ({ packId: o.packId, orderId: o.id, paymentId: o.paymentId, amount: o.amount, currency: o.currency, purchasedAt: o.paidAt });
  const blobPath = (userId: string, id: string) => {
    if (!/^[\w:-]{1,120}$/.test(id)) throw new HttpError(400, 'That file id is not valid.');
    return join(blobDir, userId, id.replace(/:/g, '_'));
  };
  const userFor = (token: string | undefined) => {
    const id = token && store.sessions[hash(token)];
    const user = id ? store.users.find((u) => u.id === id) : undefined;
    if (!user) throw new HttpError(401, 'Your session has ended. Please sign in again.');
    return user;
  };
  const paidFor = (userId: string, packId: string) =>
    store.orders.some((o) => o.userId === userId && o.packId === packId && o.status === 'paid');

  async function route({ method, path, query, token, body }: Ctx): Promise<unknown> {
    const at = `${method} ${path}`;

    if (at === 'POST /auth/practice-google') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const name = String(body.name ?? '').trim().slice(0, 80);
      if (!/^\S+@\S+\.\S+$/.test(email) || !name) throw new HttpError(400, 'Enter a name and an email address.');
      let user = store.users.find((u) => u.email === email);
      const isNew = !user;
      if (!user) {
        user = { id: randomUUID(), email, name, createdAt: new Date().toISOString(), phone: null, phoneVerifiedAt: null };
        store.users.push(user);
      }
      const fresh = randomBytes(32).toString('base64url');
      store.sessions[hash(fresh)] = user.id;
      save();
      return { token: fresh, account: publicUser(user), isNew };
    }

    const user = userFor(token);

    switch (at) {
      case 'GET /auth/session':
        return { account: publicUser(user) };
      case 'POST /auth/signout':
        delete store.sessions[hash(token!)];
        save();
        return { ok: true };
      case 'DELETE /account': {
        store.users = store.users.filter((u) => u.id !== user.id);
        for (const [k, v] of Object.entries(store.sessions)) if (v === user.id) delete store.sessions[k];
        delete store.rows[user.id];
        delete store.otps[user.id];
        // Payment records are kept without the person attached, as a shop needs for its books.
        store.orders.forEach((o) => { if (o.userId === user.id) o.userId = 'deleted'; });
        rmSync(join(blobDir, user.id), { recursive: true, force: true });
        save();
        return { ok: true };
      }

      case 'POST /phone/send': {
        const phone = String(body.phone ?? '');
        if (!/^\+[1-9]\d{6,14}$/.test(phone)) throw new HttpError(400, 'That phone number does not look right.');
        const prev = store.otps[user.id];
        const now = Date.now();
        if (prev && now - prev.sentAt < RESEND_AFTER)
          throw new HttpError(429, 'Please wait before asking for another code.', { retryIn: Math.ceil((RESEND_AFTER - (now - prev.sentAt)) / 1000) });
        const sends = (prev?.sends ?? []).filter((t) => now - t < 3_600_000);
        if (sends.length >= MAX_SENDS_PER_HOUR) throw new HttpError(429, 'Too many codes in the last hour. Try again later.');
        const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
        store.otps[user.id] = { phone, hash: hash(`${phone}:${code}`), expires: now + CODE_TTL, attempts: 0, sentAt: now, sends: [...sends, now] };
        save();
        log(`practice SMS code for a number ending ${phone.slice(-2)}: ${code}`);
        return { retryIn: RESEND_AFTER / 1000, practiceCode: code };
      }
      case 'POST /phone/verify': {
        const otp = store.otps[user.id];
        if (!otp) throw new HttpError(400, 'Ask for a code first.');
        if (Date.now() > otp.expires) throw new HttpError(400, 'That code has expired. Ask for a new one.');
        if (otp.attempts >= MAX_ATTEMPTS) throw new HttpError(429, 'Too many tries. Ask for a new code.');
        otp.attempts++;
        if (!safeEqual(otp.hash, hash(`${otp.phone}:${String(body.code ?? '')}`))) {
          save();
          throw new HttpError(400, 'That code does not match. Check it and try again.');
        }
        user.phone = otp.phone;
        user.phoneVerifiedAt = new Date().toISOString();
        delete store.otps[user.id];
        save();
        return { account: publicUser(user) };
      }

      case 'POST /sync/push': {
        const mine = (store.rows[user.id] ??= {});
        const results = ((body.changes ?? []) as Change[]).map((c) => {
          if (!SYNC_TABLES.has(c.table) || typeof c.id !== 'string') return { table: c.table, id: c.id, status: 'rejected' };
          const key = `${c.table}/${c.id}`;
          const current = mine[key];
          if (current && current.version !== c.baseVersion && !c.force)
            return { table: c.table, id: c.id, status: 'conflict', remote: current.record, version: current.version };
          const version = (current?.version ?? 0) + 1;
          mine[key] = { table: c.table, id: c.id, version, seq: ++store.seq, record: { ...c.record, version } };
          return { table: c.table, id: c.id, status: 'ok', version };
        });
        save();
        return { results };
      }
      case 'GET /sync/pull': {
        const since = Number(query.get('since') ?? 0);
        const rows = Object.values(store.rows[user.id] ?? {}).filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq).slice(0, 500);
        return { rows: rows.map((r) => ({ table: r.table, record: r.record })), cursor: rows.at(-1)?.seq ?? since, more: rows.length === 500 };
      }

      case 'GET /shop/entitlements':
        return { purchases: store.orders.filter((o) => o.userId === user.id && o.status === 'paid').map(receipt) };
      case 'POST /shop/order': {
        const packId = String(body.packId ?? '');
        const owned = store.packs.find((p) => p.id === packId && p.published);
        if (!BUILT_IN_PREMIUM_PACKS.includes(packId) && !owned) throw new HttpError(404, 'That pack is not for sale.');
        if (paidFor(user.id, packId)) throw new HttpError(409, 'You already own this pack.');
        const order: Order = { id: `order_${randomBytes(9).toString('hex')}`, userId: user.id, packId, amount: owned?.price ?? PACK_PRICE_PAISE, currency: 'INR', status: 'created', createdAt: new Date().toISOString() };
        store.orders.push(order);
        save();
        return { orderId: order.id, amount: order.amount, currency: order.currency };
      }
      // Stands in for the payment company. Only this route can produce a valid signature.
      case 'POST /gateway/practice-pay': {
        const order = store.orders.find((o) => o.id === body.orderId && o.userId === user.id);
        if (!order) throw new HttpError(404, 'Order not found.');
        if (body.outcome !== 'success') {
          if (order.status === 'created') order.status = 'failed';
          save();
          throw new HttpError(402, 'The practice payment was declined. Nothing was unlocked.');
        }
        const paymentId = `pay_${randomBytes(9).toString('hex')}`;
        return { orderId: order.id, paymentId, signature: sign(order.id, paymentId) };
      }
      case 'POST /shop/verify': {
        const order = store.orders.find((o) => o.id === body.orderId && o.userId === user.id);
        if (!order) throw new HttpError(404, 'Order not found.');
        if (!safeEqual(String(body.signature ?? ''), sign(order.id, String(body.paymentId ?? ''))))
          throw new HttpError(400, 'This payment could not be verified.');
        if (order.status !== 'paid') {
          if (paidFor(user.id, order.packId)) throw new HttpError(409, 'You already own this pack.');
          order.status = 'paid';
          order.paymentId = String(body.paymentId);
          order.paidAt = new Date().toISOString();
          save();
        }
        return receipt(order);
      }

      case 'GET /packs':
        // Buyers keep a pack even if the owner later takes it off sale.
        return { packs: store.packs.filter((p) => p.published || isOwner(user) || paidFor(user.id, p.id)) };
      case 'POST /admin/packs': {
        if (!isOwner(user)) throw new HttpError(403, 'Only the shop owner can do that.');
        const p = body.pack as OwnerPack;
        if (!p?.title?.trim() || !Array.isArray(p.stickers)) throw new HttpError(400, 'A pack needs a title and its stickers.');
        if (!Number.isInteger(p.price) || p.price < 100) throw new HttpError(400, 'Set a price of at least ₹1.');
        if (p.published && p.stickers.length === 0) throw new HttpError(400, 'Add at least one sticker before publishing.');
        if (p.stickers.some((s) => !/^data:image\/(png|webp|jpeg);base64,/.test(s.data) || s.data.length > 1_500_000))
          throw new HttpError(400, 'Stickers must be PNG, WebP or JPEG images under 1 MB.');
        const clean: OwnerPack = {
          id: p.id || `owner-${randomUUID()}`, title: p.title.trim().slice(0, 60), description: String(p.description ?? '').slice(0, 300),
          category: String(p.category ?? 'Decorative').slice(0, 40), price: p.price, published: !!p.published, cover: p.cover ?? null,
          stickers: p.stickers.map(({ id, name, category, data }) => ({ id, name, category, data })), updatedAt: new Date().toISOString(),
        };
        store.packs = [...store.packs.filter((x) => x.id !== clean.id), clean];
        save();
        return { pack: clean };
      }
    }
    if (method === 'DELETE' && path.startsWith('/admin/packs/')) {
      if (!isOwner(user)) throw new HttpError(403, 'Only the shop owner can do that.');
      const id = decodeURIComponent(path.slice('/admin/packs/'.length));
      if (store.orders.some((o) => o.packId === id && o.status === 'paid'))
        throw new HttpError(409, 'People own this pack. Take it off sale instead, so they keep it.');
      store.packs = store.packs.filter((p) => p.id !== id);
      save();
      return { ok: true };
    }
    throw new HttpError(404, 'Not found.');
  }

  const json = (res: ServerResponse, status: number, data: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(data));
  };

  async function handleBlob(req: IncomingMessage, res: ServerResponse, id: string, token?: string) {
    const user = userFor(token);
    const path = blobPath(user.id, id);
    if (req.method === 'PUT') {
      mkdirSync(join(blobDir, user.id), { recursive: true });
      let size = 0;
      const limit = new Transform({
        transform(chunk, _enc, cb) {
          size += chunk.length;
          if (size > MAX_BLOB) cb(new HttpError(413, 'That file is too large.'));
          else cb(null, chunk);
        },
      });
      // Written under a temporary name first, so an interrupted upload never looks finished.
      const tmp = `${path}.${randomBytes(4).toString('hex')}.part`;
      try {
        await pipeline(req, limit, createWriteStream(tmp));
      } catch (e) {
        rmSync(tmp, { force: true });
        throw e;
      }
      renameSync(tmp, path);
      writeFileSync(path + '.type', String(req.headers['content-type'] ?? 'application/octet-stream').slice(0, 100));
      return json(res, 200, { ok: true });
    }
    if (req.method === 'GET') {
      if (!existsSync(path)) throw new HttpError(404, 'File not found.');
      res.setHeader('Content-Type', existsSync(path + '.type') ? readFileSync(path + '.type', 'utf8') : 'application/octet-stream');
      res.setHeader('Content-Length', statSync(path).size);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', 'attachment');
      res.setHeader('Cache-Control', 'no-store');
      createReadStream(path).pipe(res);
      return;
    }
    throw new HttpError(405, 'Not allowed.');
  }

  const readJson = async (req: IncomingMessage) => {
    if (req.method === 'GET' || req.method === 'DELETE') return {};
    if (!String(req.headers['content-type']).startsWith('application/json')) throw new HttpError(415, 'Expected JSON.');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > MAX_JSON) throw new HttpError(413, 'That is too much data at once.');
      chunks.push(c);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      throw new HttpError(400, 'Could not read that request.');
    }
  };

  async function handle(req: IncomingMessage, res: ServerResponse) {
    try {
      // This server has no real login, so it only ever answers this computer.
      const host = (req.headers.host ?? '').replace(/:\d+$/, '');
      if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) throw new HttpError(403, 'The practice backend only answers on this computer (localhost).');
      const origin = req.headers.origin;
      if (origin && (origin === 'null' || new URL(origin).host !== req.headers.host)) throw new HttpError(403, 'Blocked request from another site.');
      const url = new URL(req.url ?? '/', 'http://localhost');
      const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
      if (url.pathname === '/health') return json(res, 200, { ok: true, practice: true });
      if (url.pathname.startsWith('/blob/')) return await handleBlob(req, res, decodeURIComponent(url.pathname.slice(6)), token);
      const body = await readJson(req);
      json(res, 200, await route({ method: req.method ?? 'GET', path: url.pathname, query: url.searchParams, token, body }));
    } catch (e) {
      if (res.headersSent) return void res.destroy();
      if (e instanceof HttpError) json(res, e.status, { error: e.message, ...e.extra });
      else {
        log(String(e));
        json(res, 500, { error: 'The practice backend hit a problem.' });
      }
    }
  }
  return { handle, route };
}

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

export function practiceBackend() {
  const mount = (server: { middlewares: { use: (path: string, fn: Handler) => unknown } }) => {
    const owners = (process.env.DEARDAY_OWNER_EMAILS ?? 'owner@dearday.test').split(',').map((s) => s.trim().toLowerCase());
    const backend = createPracticeBackend(resolve(process.env.DEARDAY_DEV_DIR ?? '.dearday-dev'), owners, (m) =>
      console.log(`\x1b[36m[DearDay practice backend]\x1b[0m ${m}`),
    );
    server.middlewares.use('/api', (req, res) => void backend.handle(req, res));
  };
  return { name: 'dearday-practice-backend', configureServer: mount, configurePreviewServer: mount };
}
