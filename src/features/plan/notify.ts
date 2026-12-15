export const canNotify = () => 'Notification' in window;
export const permission = (): NotificationPermission | 'unsupported' => (canNotify() ? Notification.permission : 'unsupported');

/** Only called after the person turns reminders on, never on its own. */
export async function askPermission(): Promise<boolean> {
  if (!canNotify()) return false;
  if (Notification.permission !== 'default') return Notification.permission === 'granted';
  return (await Notification.requestPermission()) === 'granted';
}

export async function showNotification(title: string, body: string, url: string, tag: string) {
  if (permission() !== 'granted') return;
  const options = { body, tag, icon: `${import.meta.env.BASE_URL}icon-192.png`, data: { url } };
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (reg?.active) return void reg.showNotification(title, options);
  try {
    const n = new Notification(title, options);
    n.onclick = () => { window.focus(); n.close(); };
  } catch {
    /* Some phones only allow notifications from the installed app. The in-app card still shows. */
  }
}
