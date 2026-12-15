import { useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { toast } from './ui';

/** Says when a new version is ready instead of reloading mid-sentence. */
export function UpdatePrompt() {
  useEffect(() => {
    const update = registerSW({
      onNeedRefresh: () => toast('A new version of DearDay is ready.', { action: { label: 'Update', run: () => void update(true) } }),
      onOfflineReady: () => toast('DearDay is saved on this device and now opens offline.'),
    });
  }, []);
  return null;
}
