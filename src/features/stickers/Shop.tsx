import { ArrowLeft, Check, RotateCcw, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { backend, isPractice } from '@/backend';
import { refreshShop, useSession } from '@/app/session';
import { toast } from '@/app/ui';
import { Button, Empty, Sheet, Skeletons } from '@/components/ui';
import { useOnline } from '@/db/hooks';
import { rupees, Sticker, usePacks, type ShopPack } from './library';
import { art } from '@/lib/artwork';
import { Packet } from './Packet';
import { razorpayCheckout } from './pay';

export function Shop() {
  const packs = usePacks();
  const online = useOnline();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void refreshShop(); }, []);
  const restore = async () => {
    setBusy(true);
    const ok = await refreshShop();
    setBusy(false);
    toast(ok ? 'Your purchases are up to date on this device.' : 'Could not check your purchases. Try again when you are online.', ok ? {} : { tone: 'error' });
  };
  const shown = (packs ?? []).filter((p) => p.published || p.owned);
  const owned = shown.filter((p) => p.owned);
  const rest = shown.filter((p) => !p.owned);
  const pack = shown.find((p) => p.id === open);
  return (
    <>
      <header className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><Link to="/create/stickers" className="icon-btn -ml-2" aria-label="Back to my stickers"><ArrowLeft size={20} /></Link><div><h1 className="text-[2.35rem] text-primary-ink md:text-[3.1rem]">Sticker shop</h1><p className="aside text-lg">Painted for DearDay. Paid once, kept for good.</p></div></div>
        <Button variant="ghost" busy={busy} disabled={!online} onClick={() => void restore()}><RotateCcw size={17} />{busy ? 'Checking…' : 'Restore purchases'}</Button>
      </header>
      {isPractice() && <p className="mb-8 border-y border-border py-3"><strong>Practice mode.</strong> No real payment can happen here. Buying a pack opens a stand-in payment window.</p>}
      {!online && <p className="mb-8 flex items-center gap-2 border-y border-border py-3"><WifiOff size={17} />Packs you own work offline. Buying needs the internet.</p>}
      {!packs ? <Skeletons /> : (
        <>
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 md:gap-x-10">{rest.map((p) => <PackCard key={p.id} pack={p} onOpen={() => setOpen(p.id)} />)}</div>
          {!rest.length && <Empty picture={art('stems/cosmos')} title="You own every packet here">New ones will hang here when they are ready.</Empty>}
          {owned.length > 0 && <section className="mt-14"><h2 className="rubric mb-6">Yours already</h2><div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4 md:gap-x-8">{owned.map((p) => <PackCard key={p.id} pack={p} onOpen={() => setOpen(p.id)} />)}</div></section>}
        </>
      )}
      {pack && <PackSheet pack={pack} online={online} onClose={() => setOpen(null)} />}
    </>
  );
}

function PackCard({ pack: p, onOpen }: { pack: ShopPack; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="packet-stand">
      <Packet pack={p} />
      <span className="mt-4 block leading-snug">{p.description}</span>
      <span className="aside mt-1 block">{p.stickers.length} {p.stickers.length === 1 ? 'sticker' : 'stickers'}{p.owned && ', owned'}</span>
    </button>
  );
}

function PackSheet({ pack, online, onClose }: { pack: ShopPack; online: boolean; onClose: () => void }) {
  const email = useSession((s) => s.account?.email ?? '');
  const [order, setOrder] = useState<{ orderId: string; amount: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const finish = async (proof: Parameters<ReturnType<typeof backend>['verifyPayment']>[0]) => {
    await backend().verifyPayment(proof);
    await refreshShop();
    setOrder(null);
    toast(`${pack.title} is yours. Find it wherever you pick stickers.`);
  };
  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await job(); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); } finally { setBusy(false); }
  };
  const buy = () => run(async () => {
    const o = await backend().createOrder(pack.id);
    if (backend().practicePay) return setOrder(o);
    const proof = await razorpayCheckout(o, pack.title, email);
    if (proof) await finish(proof);
  });
  const answer = (outcome: 'success' | 'failure') => run(async () => {
    const id = order!.orderId;
    if (outcome === 'failure') setOrder(null);
    await finish(await backend().practicePay!(id, outcome));
  });
  return (
    <Sheet title={pack.title} onClose={onClose} width={760} footer={pack.owned ? <span className="flex items-center gap-2 py-2 font-semibold text-primary-ink"><Check size={19} />In your collection</span> : <Button busy={busy} disabled={!online} onClick={() => void buy()}>{!online ? 'Connect to buy' : busy ? 'One moment…' : `Buy for ${rupees(pack.price)}`}</Button>}>
      <div className="grid grid-cols-1 items-start gap-x-8 gap-y-6 sm:grid-cols-[220px_minmax(0,1fr)]">
      <div className="max-sm:hidden"><Packet pack={pack} /></div>
      <div>
      <p className="mb-4">{pack.description} {pack.stickers.length} {pack.stickers.length === 1 ? 'sticker' : 'stickers'}, paid once and kept for good.</p>
      {error && <p role="alert" className="mb-4 rounded-control bg-wash-accent px-4 py-3 font-medium">{error}</p>}
      <ul className="backing grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4">{pack.stickers.map((s) => <li key={s.id} className="text-center text-sm leading-tight"><Sticker id={s.id} size="100%" alt="" className="aspect-square" /><span className="mt-1 block">{s.name}</span></li>)}</ul>
      </div>
      </div>
      {order && (
        <Sheet title="Practice payment" onClose={() => { setOrder(null); toast('Payment cancelled. Nothing was bought.'); }} width={400}>
          <p className="mb-1 text-3xl font-semibold tabular-nums">{rupees(order.amount)}</p>
          <p className="mb-5 text-muted">This window stands in for Razorpay. Choose what the bank should say.</p>
          <div className="grid gap-2">
            <Button busy={busy} onClick={() => void answer('success')}>Approve payment</Button>
            <Button variant="line" busy={busy} onClick={() => void answer('failure')}>Decline payment</Button>
          </div>
        </Sheet>
      )}
    </Sheet>
  );
}
