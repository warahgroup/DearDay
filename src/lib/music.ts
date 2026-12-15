import { newId } from '@/db/repo';
import type { MusicLink } from '@/db/types';

/** Accepts only https links. Returns null for anything that is not a link. */
export function parseMusicLink(raw: string): MusicLink | null {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) return null;
  url.protocol = 'https:';
  const h = url.hostname.replace(/^www\./, '');
  const service = h === 'open.spotify.com' || h === 'spotify.link' ? 'spotify'
    : h === 'music.youtube.com' ? 'youtube-music'
    : h === 'youtube.com' || h === 'youtu.be' || h === 'm.youtube.com' ? 'youtube' : 'other';
  return { id: newId(), url: url.href, title: '', service };
}
export const serviceName = { spotify: 'Spotify', 'youtube-music': 'YouTube Music', youtube: 'YouTube', other: 'Link' } as const;

/** Asks the music service for the title. Any failure just means the person types it. */
export async function fetchMusicTitle(link: MusicLink): Promise<string | null> {
  if (!navigator.onLine || link.service === 'other') return null;
  const target = link.service === 'youtube-music' ? link.url.replace('music.youtube.com', 'www.youtube.com') : link.url;
  const api = link.service === 'spotify' ? 'https://open.spotify.com/oembed' : 'https://www.youtube.com/oembed';
  try {
    const res = await fetch(`${api}?format=json&url=${encodeURIComponent(target)}`, { signal: AbortSignal.timeout(5000), referrerPolicy: 'no-referrer', credentials: 'omit' });
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string; author_name?: string };
    return data.title ? [data.title, data.author_name].filter(Boolean).join(' · ') : null;
  } catch {
    return null;
  }
}
