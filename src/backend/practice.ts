import { OfflineError, RequestError, SignedOutError, type Account, type Backend, type PullPage, type PushResult } from './types';

const TOKEN = 'dearday.practice-token';

/** Talks to the local practice server in /server/practiceBackend.ts. */
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!navigator.onLine) throw new OfflineError();
  const token = localStorage.getItem(TOKEN);
  let res: Response;
  try {
    res = await fetch('/api' + path, {
      method,
      headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new OfflineError('DearDay cannot reach its backend right now.');
  }
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!data) throw new OfflineError('DearDay cannot reach its backend right now.');
  if (res.status === 401) throw new SignedOutError(data.error);
  if (!res.ok) throw new RequestError(data.error ?? 'Something went wrong.', data.retryIn);
  return data as T;
}

async function blob(method: 'GET' | 'PUT', id: string, body?: Blob): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`/api/blob/${encodeURIComponent(id)}`, {
      method, body,
      headers: { Authorization: `Bearer ${localStorage.getItem(TOKEN) ?? ''}`, ...(body && { 'Content-Type': body.type || 'application/octet-stream' }) },
    });
  } catch {
    throw new OfflineError();
  }
  if (res.status === 401) throw new SignedOutError();
  if (!res.ok) throw new RequestError('That file could not be transferred.');
  return res;
}

export const practiceBackend: Backend = {
  mode: 'practice',

  async signInWithGoogle(who) {
    if (!who) throw new RequestError('Choose a practice account.');
    const r = await call<{ token: string; account: Account }>('POST', '/auth/practice-google', who);
    localStorage.setItem(TOKEN, r.token);
    return r.account;
  },
  async currentAccount() {
    if (!localStorage.getItem(TOKEN)) return null;
    try {
      return (await call<{ account: Account }>('GET', '/auth/session')).account;
    } catch (e) {
      if (e instanceof SignedOutError) {
        localStorage.removeItem(TOKEN);
        return null;
      }
      throw e;
    }
  },
  async signOut() {
    try {
      await call('POST', '/auth/signout', {});
    } catch {
      /* The local session still ends when the server cannot be told. */
    }
    localStorage.removeItem(TOKEN);
  },
  async deleteAccount() {
    await call('DELETE', '/account');
    localStorage.removeItem(TOKEN);
  },

  sendPhoneCode: (phone) => call('POST', '/phone/send', { phone }),
  verifyPhoneCode: async (_phone, code) => (await call<{ account: Account }>('POST', '/phone/verify', { code })).account,

  push: async (changes) => (await call<{ results: PushResult[] }>('POST', '/sync/push', { changes })).results,
  pull: async (cursor) => {
    const page = await call<PullPage>('GET', `/sync/pull?since=${cursor ?? 0}`);
    return { ...page, cursor: String(page.cursor) };
  },
  uploadBlob: async (id, b) => void (await blob('PUT', id, b)),
  downloadBlob: async (id) => (await blob('GET', id)).blob(),

  entitlements: async () => (await call<{ purchases: never[] }>('GET', '/shop/entitlements')).purchases,
  createOrder: (packId) => call('POST', '/shop/order', { packId }),
  verifyPayment: (proof) => call('POST', '/shop/verify', proof),
  practicePay: (orderId, outcome) => call('POST', '/gateway/practice-pay', { orderId, outcome }),

  ownerPacks: async () => (await call<{ packs: never[] }>('GET', '/packs')).packs,
  saveOwnerPack: async (pack) => (await call<{ pack: never }>('POST', '/admin/packs', { pack })).pack,
  deleteOwnerPack: async (id) => void (await call('DELETE', `/admin/packs/${encodeURIComponent(id)}`)),
};
