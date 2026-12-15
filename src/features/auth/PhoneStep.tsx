import { signOut, updateAccount } from '@/app/session';
import { Button } from '@/components/ui';
import { Sticker } from '@/features/stickers/library';
import { PhoneForm } from './PhoneForm';

export function PhoneStep() {
  return (
    <div className="desk textured grid min-h-dvh place-items-center p-4">
      <main className="postcard w-full max-w-[520px]">
        <div>
          <Sticker id="pack:par-avion:stamp-swallow" alt="" size={84} className="absolute top-5 right-4 rotate-6 sm:top-7 sm:right-8" />
          <h1 className="max-w-[13ch] text-[2.3rem] leading-[1.05] text-primary-ink">Add your phone number</h1>
          <p className="mt-3 mb-6 max-w-[34ch]">A short code checks that it is yours. Only you can see your number.</p>
          <PhoneForm onDone={updateAccount} />
          <Button variant="ghost" className="mt-4 -ml-3" onClick={() => void signOut()}>Use a different account</Button>
        </div>
      </main>
    </div>
  );
}
