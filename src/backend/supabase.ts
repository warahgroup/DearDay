import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { OwnerPack, PackSticker, Purchase, SyncTable } from '@/db/types';
import { SYNC_TABLES } from '@/db/types';
import { OfflineError, RequestError, SignedOutError, type Account, type Backend, type PushChange, type PushResult } from './types';

/** Local table names on the left, Postgres tables on the right. See supabase/migrations. */
export const SQL_TABLE: Record<SyncTable, string> = {
  profiles: 'profiles', settings: 'user_settings', books: 'diary_books', entries: 'diary_entries', media: 'diary_media',
  events: 'calendar_events', links: 'diary_event_links', tasks: 'tasks', reminders: 'reminders', moods: 'moods',
  folders: 'brainstorm_folders', notes: 'brainstorm_items', boards: 'brainstorm_boards', customStickers: 'user_custom_stickers',
  collections: 'collections', memories: 'memories',
};

const snake = (k: string) => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
const camel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
/** Columns the server owns. They are never sent back to it. */
const SERVER_ONLY = new Set(['user_id', 'server_updated_at', 'phone_number', 'phone_verified_at', 'email']);

export function toRow(record: Record<string, unknown>, userId: string) {
  const row: Record<string, unknown> = { user_id: userId };
  for (const [k, v] of Object.entries(record)) if (!SERVER_ONLY.has(snake(k))) row[snake(k)] = v;
  return row;
}
export function fromRow(row: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (SERVER_ONLY.has(k)) continue;
    // Postgres prints timestamps its own way; keep one format everywhere on the device.
    out[camel(k)] = typeof v === 'string' && (k.endsWith('_at') || k === 'at') ? new Date(v).toISOString() : v;
  }
  return out;
}

const PAGE = 300;

async function shrink(data: string) {
  const img = new Image();
  img.src = data;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const k = 96 / Math.max(img.width, img.height);
  c.getContext('2d')!.drawImage(img, (96 - img.width * k) / 2, (96 - img.height * k) / 2, img.width * k, img.height * k);
  return c.toDataURL('image/webp', 0.8);
}

export function createSupabaseBackend(url: string, anonKey: string): Backend {
  const sb: SupabaseClient = createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
  });

  const fail = (error: { message: string; status?: number } | null): never => {
    const message = error?.message ?? 'Something went wrong.';
    if (!navigator.onLine || /failed to fetch|network/i.test(message)) throw new OfflineError();
    if (error?.status === 401 || /jwt/i.test(message)) throw new SignedOutError();
    throw new RequestError(message);
  };
  const uid = async () => {
    const { data } = await sb.auth.getSession();
    if (!data.session) throw new SignedOutError();
    return data.session.user.id;
  };
  const toAccount = async (u: User): Promise<Account> => {
    const { data } = await sb.rpc('is_owner');
    return {
      id: u.id, email: u.email ?? '', name: (u.user_metadata.full_name as string) ?? u.email?.split('@')[0] ?? 'You',
      avatarUrl: (u.user_metadata.avatar_url as string) ?? null, createdAt: u.created_at,
      // Supabase only sets phone_confirmed_at after the SMS code has been checked.
      phone: u.phone_confirmed_at && u.phone ? '+' + u.phone.replace(/^\+/, '') : null,
      phoneVerifiedAt: u.phone_confirmed_at ?? null, isOwner: data === true,
    };
  };
  const invoke = async <T>(name: string, body: unknown): Promise<T> => {
    const { data, error } = await sb.functions.invoke(name, { body: body as Record<string, unknown> });
    if (error) {
      const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
      fail({ message: detail?.error ?? error.message });
    }
    return data as T;
  };

  async function pushOne(c: PushChange, userId: string): Promise<PushResult> {
    const table = SQL_TABLE[c.table];
    const row = toRow(c.record, userId);
    delete row.version;
    if (c.baseVersion > 0 || c.force) {
      // The version filter is what stops one device silently overwriting another.
      let q = sb.from(table).update(row).eq('user_id', userId).eq('id', c.id);
      if (!c.force) q = q.eq('version', c.baseVersion);
      const { data, error } = await q.select('version');
      if (error) return { table: c.table, id: c.id, status: 'rejected', reason: error.message };
      if (data.length) return { table: c.table, id: c.id, status: 'ok', version: data[0].version };
    } else {
      const { data, error } = await sb.from(table).insert(row).select('version');
      if (!error) return { table: c.table, id: c.id, status: 'ok', version: data[0].version };
      if (error.code !== '23505') return { table: c.table, id: c.id, status: 'rejected', reason: error.message };
    }
    const { data: remote, error } = await sb.from(table).select('*').eq('user_id', userId).eq('id', c.id).maybeSingle();
    if (error) return fail(error);
    if (!remote) return { table: c.table, id: c.id, status: 'rejected', reason: 'The record is missing in the cloud.' };
    return { table: c.table, id: c.id, status: 'conflict', remote: fromRow(remote), version: remote.version };
  }

  return {
    mode: 'supabase',

    async signInWithGoogle() {
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + import.meta.env.BASE_URL } });
      if (error) fail(error);
      return null; // The browser is on its way to Google.
    },
    async currentAccount() {
      const { data } = await sb.auth.getSession();
      if (!data.session) return null;
      const { data: fresh, error } = await sb.auth.getUser();
      if (error) {
        if (error.status === 401 || error.status === 403) return null;
        return fail(error);
      }
      return toAccount(fresh.user);
    },
    async signOut() { await sb.auth.signOut({ scope: 'local' }); },
    async deleteAccount() {
      await invoke('delete-account', {});
      await sb.auth.signOut({ scope: 'local' });
    },

    async sendPhoneCode(phone) {
      const { error } = await sb.auth.updateUser({ phone });
      if (error) fail(error);
      return { retryIn: 60 };
    },
    async verifyPhoneCode(phone, code) {
      const { data, error } = await sb.auth.verifyOtp({ phone, token: code, type: 'phone_change' });
      if (error || !data.user) return fail(error);
      return toAccount(data.user);
    },

    async push(changes) {
      const userId = await uid();
      const out: PushResult[] = [];
      for (const c of changes) out.push(await pushOne(c, userId));
      return out;
    },
    async pull(cursor) {
      // One cursor per table, because each table is read separately.
      const userId = await uid();
      const marks: Record<string, string> = cursor ? JSON.parse(cursor) : {};
      let more = false;
      const rows = (await Promise.all(SYNC_TABLES.map(async (t) => {
        const { data, error } = await sb.from(SQL_TABLE[t]).select('*').eq('user_id', userId)
          .gt('server_updated_at', marks[t] ?? '1970-01-01').order('server_updated_at').limit(PAGE);
        if (error) return fail(error);
        if (data.length) marks[t] = data[data.length - 1].server_updated_at;
        if (data.length === PAGE) more = true;
        return data.map((r) => ({ table: t, record: fromRow(r) }));
      }))).flat();
      return { rows, cursor: JSON.stringify(marks), more };
    },
    async uploadBlob(id, blob) {
      const { error } = await sb.storage.from('diary-media').upload(`${await uid()}/${id.replace(/:/g, '_')}`, blob, { upsert: true, contentType: blob.type });
      if (error) fail(error);
    },
    async downloadBlob(id) {
      const { data, error } = await sb.storage.from('diary-media').download(`${await uid()}/${id.replace(/:/g, '_')}`);
      if (error || !data) return fail(error);
      return data;
    },

    async entitlements() {
      const { data, error } = await sb.from('sticker_purchases').select('*').eq('payment_status', 'paid');
      if (error) return fail(error);
      return data.map((r): Purchase => ({ packId: r.sticker_pack_id, orderId: r.order_reference, paymentId: r.payment_reference, amount: r.amount, currency: r.currency, purchasedAt: r.purchased_at }));
    },
    createOrder: (packId) => invoke('create-order', { packId }),
    verifyPayment: (proof) => invoke('verify-payment', proof),

    async ownerPacks() {
      const { data, error } = await sb.from('sticker_packs').select('*, stickers(*)').eq('built_in', false);
      if (error) return fail(error);
      return data.map((p): OwnerPack => ({
        id: p.id, title: p.title, description: p.description, category: p.category, price: p.price, published: p.published, cover: p.cover, updatedAt: p.updated_at,
        // The full pictures only arrive for buyers. Everyone else gets the small previews.
        stickers: p.stickers.length
          ? (p.stickers as Record<string, string | number>[]).sort((a, b) => Number(a.position) - Number(b.position))
            .map((s) => ({ id: String(s.id), name: String(s.name), category: String(s.category), data: String(s.image_data) }))
          : (p.previews as PackSticker[]),
      }));
    },
    async saveOwnerPack(pack) {
      const id = pack.id || crypto.randomUUID();
      const { stickers, ...rest } = pack;
      // Row Level Security rejects all three writes for anyone who is not the owner.
      const saved = await sb.from('sticker_packs').upsert({ ...rest, id, sticker_count: stickers.length, previews: await Promise.all(stickers.map(async (s) => ({ ...s, data: await shrink(s.data) }))) }).select().single();
      if (saved.error) return fail(saved.error);
      if (stickers.length) {
        const up = await sb.from('stickers').upsert(stickers.map((s, position) => ({ id: s.id, pack_id: id, name: s.name, category: s.category, image_data: s.data, position })));
        if (up.error) return fail(up.error);
      }
      let gone = sb.from('stickers').delete().eq('pack_id', id);
      if (stickers.length) gone = gone.not('id', 'in', `(${stickers.map((s) => `"${s.id}"`).join(',')})`);
      const del = await gone;
      if (del.error) return fail(del.error);
      return { ...pack, id, updatedAt: saved.data.updated_at };
    },
    async deleteOwnerPack(id) {
      const { error } = await sb.from('sticker_packs').delete().eq('id', id);
      if (error) fail(error.code === '23503' ? { message: 'People own this pack. Take it off sale instead, so they keep it.' } : error);
    },
  };
}
