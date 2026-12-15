import { create } from 'zustand';

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
export const useInstall = create<{ offer: InstallEvent | null; installed: boolean }>(() => ({
  offer: null,
  installed: matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true,
}));
/** The browser offers this once, often before the settings screen is open, so it is kept for later. */
export function watchInstall() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); useInstall.setState({ offer: e as InstallEvent }); });
  window.addEventListener('appinstalled', () => useInstall.setState({ offer: null, installed: true }));
}
export async function install() {
  const { offer } = useInstall.getState();
  if (!offer) return;
  await offer.prompt();
  useInstall.setState({ offer: null });
}
