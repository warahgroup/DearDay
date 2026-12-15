import { admin, caller, razorpay, Refused, serve } from '../_shared/mod.ts';

/** The browser says which pack. The price comes from the database. */
serve(async (req) => {
  const user = await caller(req);
  const { packId } = await req.json();
  const db = admin();
  const { data: pack } = await db.from('sticker_packs').select('id, price, published').eq('id', String(packId)).maybeSingle();
  if (!pack?.published) throw new Refused('That pack is not for sale.', 404);
  const { data: owned } = await db.from('sticker_purchases').select('id').eq('user_id', user.id).eq('sticker_pack_id', pack.id).eq('payment_status', 'paid').maybeSingle();
  if (owned) throw new Refused('You already own this pack.', 409);
  const pay = razorpay();
  const order = await pay.call('/orders', { method: 'POST', body: JSON.stringify({ amount: pack.price, currency: 'INR', receipt: crypto.randomUUID().slice(0, 36) }) });
  const { error } = await db.from('sticker_purchases').insert({ user_id: user.id, sticker_pack_id: pack.id, order_reference: order.id, amount: pack.price, currency: 'INR' });
  if (error) throw error;
  return { orderId: order.id, amount: pack.price, currency: 'INR', keyId: pay.id };
});
