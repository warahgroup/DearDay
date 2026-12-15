import type { PaymentProof } from '@/backend';

type Checkout = new (o: Record<string, unknown>) => { open: () => void; on: (e: string, f: (r: { error: { description: string } }) => void) => void };
declare global { interface Window { Razorpay?: Checkout } }

/** Loaded only when someone starts a real purchase. */
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise<void>((done, fail) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => done();
    s.onerror = () => { s.remove(); fail(new Error('The payment window could not load. Check your connection and try again.')); };
    document.head.append(s);
  });
}

/**
 * Opens Razorpay. Resolves with the proof the server must verify, or null when the
 * person closes the window. Nothing is unlocked here.
 */
export async function razorpayCheckout(order: { orderId: string; amount: number; currency: string; keyId?: string }, pack: string, email: string): Promise<PaymentProof | null> {
  if (!order.keyId) throw new Error('Payments are not set up yet.');
  await loadCheckout();
  return new Promise((done, fail) => {
    const box = new window.Razorpay!({
      key: order.keyId, order_id: order.orderId, amount: order.amount, currency: order.currency, name: 'DearDay', description: pack, prefill: { email },
      handler: (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => done({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
      modal: { ondismiss: () => done(null) },
    });
    box.on('payment.failed', (r) => fail(new Error(r.error.description || 'The payment did not go through. You have not been charged.')));
    box.open();
  });
}
