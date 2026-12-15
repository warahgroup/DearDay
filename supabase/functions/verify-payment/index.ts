import { admin, caller, markPaid, razorpay, Refused, serve, validSignature } from '../_shared/mod.ts';

/** Unlocks a pack only after the signature and the payment itself both check out. */
serve(async (req) => {
  const user = await caller(req);
  const { orderId, paymentId, signature } = await req.json();
  const { data: order } = await admin().from('sticker_purchases').select('user_id').eq('order_reference', String(orderId)).maybeSingle();
  if (!order || order.user_id !== user.id) throw new Refused('Order not found.', 404);
  const pay = razorpay();
  if (!(await validSignature(`${orderId}|${paymentId}`, String(signature), pay.secret))) throw new Refused('This payment could not be verified.');
  const payment = await pay.call(`/payments/${encodeURIComponent(String(paymentId))}`);
  if (payment.order_id !== orderId || payment.status !== 'captured') throw new Refused('The payment has not finished yet. If money was taken, your pack will appear shortly.', 409);
  const p = await markPaid(orderId, paymentId, payment.amount);
  return { packId: p.sticker_pack_id, orderId: p.order_reference, paymentId: p.payment_reference, amount: p.amount, currency: p.currency, purchasedAt: p.purchased_at };
});
