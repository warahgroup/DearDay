import { markPaid, Refused, serve, validSignature } from '../_shared/mod.ts';

/** Catches payments whose browser closed before it could report back. Deploy with --no-verify-jwt. */
serve(async (req) => {
  const secret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
  if (!secret) throw new Refused('Not set up.', 503);
  const body = await req.text();
  if (!(await validSignature(body, req.headers.get('x-razorpay-signature') ?? '', secret))) throw new Refused('Bad signature.', 401);
  const event = JSON.parse(body);
  const payment = event.payload?.payment?.entity;
  if (event.event === 'payment.captured' && payment?.order_id) await markPaid(payment.order_id, payment.id, payment.amount);
  return { ok: true };
});
