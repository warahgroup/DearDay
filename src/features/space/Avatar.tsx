import { useBlobUrl, useProfile } from '@/db/hooks';

export function Avatar({ size = 48 }: { size?: number }) {
  const { profile, name, account } = useProfile();
  const own = useBlobUrl(profile?.avatarBlob);
  const src = own ?? account?.avatarUrl;
  const box = { width: size, height: size };
  if (src) return <img src={src} alt="" referrerPolicy="no-referrer" className="shrink-0 rounded-full object-cover" style={box} />;
  return <span aria-hidden className="grid shrink-0 place-items-center rounded-full bg-button font-heading text-on-button" style={{ ...box, fontSize: size * 0.45 }}>{name[0]?.toUpperCase()}</span>;
}
