import { createClient } from 'npm:@supabase/supabase-js@2';

export const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('SITE_URL') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
export const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export class Refused extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

/** Full access. Stays inside these functions and never reaches the browser. */
export const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

/** Who is calling, according to Supabase rather than the request body. */
export async function caller(req: Request) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
  const { data, error } = await admin().auth.getUser(token);
  if (error || !data.user) throw new Refused('Please sign in again.', 401);
  return data.user;
}

export const serve = (run: (req: Request) => Promise<unknown>) =>
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
      return json(await run(req));
    } catch (e) {
      if (e instanceof Refused) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  });

export function razorpay() {
  const id = Deno.env.get('RAZORPAY_KEY_ID');
  const secret = Deno.env.get('RAZORPAY_KEY_SECRET');
  if (!id || !secret) throw new Refused('Payments are not set up yet.', 503);
  const call = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`https://api.razorpay.com/v1${path}`, { ...init, headers: { Authorization: `Basic ${btoa(`${id}:${secret}`)}`, 'Content-Type': 'application/json' } });
    if (!res.ok) { console.error('Razorpay', res.status, await res.text()); throw new Refused('The payment service did not respond as expected. Please try again.', 502); }
    return res.json();
  };
  return { id, secret, call };
}

export async function validSignature(message: string, signature: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const bytes = Uint8Array.from(signature.match(/^[0-9a-f]{64}$/i) ? signature.match(/../g)! : [], (h) => parseInt(h as string, 16));
  return bytes.length === 32 && crypto.subtle.verify('HMAC', key, bytes, new TextEncoder().encode(message));
}

/** Marks an order as paid once. Calling it twice for the same payment changes nothing. */
export async function markPaid(orderId: string, paymentId: string, amount: number) {
  const db = admin();
  const { data: order } = await db.from('sticker_purchases').select('*').eq('order_reference', orderId).maybeSingle();
  if (!order) throw new Refused('Order not found.', 404);
  if (order.payment_status === 'paid') return order;
  if (order.amount !== amount) throw new Refused('The amount paid does not match the order.');
  const { data, error } = await db.from('sticker_purchases').update({ payment_status: 'paid', payment_reference: paymentId, purchased_at: new Date().toISOString() }).eq('id', order.id).select().single();
  if (error) throw error;
  return data;
}
