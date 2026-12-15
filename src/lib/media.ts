import { db } from '@/db/db';
import { create, newId, remove } from '@/db/repo';
import type { Media, OwnerType } from '@/db/types';
import { today } from './dates';

const MB = 1024 * 1024;
export const LIMITS = { image: 25 * MB, video: 100 * MB, audio: 60 * MB };
/** SVG is left out on purpose: it can carry scripts. */
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg'];
export const ACCEPT = [...IMAGE_TYPES, ...VIDEO_TYPES].join(',');
export const ACCEPT_IMAGES = IMAGE_TYPES.join(',');

export function kindOf(file: Blob): 'image' | 'video' | 'audio' | null {
  if (IMAGE_TYPES.includes(file.type)) return 'image';
  if (VIDEO_TYPES.includes(file.type)) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  return null;
}

export function checkFile(file: File, allow: ('image' | 'video' | 'audio')[]): string | null {
  const kind = kindOf(file);
  if (!kind || !allow.includes(kind)) return `${file.name} is not a file DearDay can open.`;
  if (file.size > LIMITS[kind]) return `${file.name} is over the ${LIMITS[kind] / MB} MB limit.`;
  if (file.size === 0) return `${file.name} is empty.`;
  return null;
}

const toBlob = (c: HTMLCanvasElement, type = 'image/webp', q = 0.82) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));

async function imageInfo(file: Blob) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 720 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * scale));
  c.height = Math.max(1, Math.round(bmp.height * scale));
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const info = { width: bmp.width, height: bmp.height, duration: null as number | null, thumb: await toBlob(c) };
  bmp.close();
  return info;
}

function videoInfo(file: Blob) {
  return new Promise<{ width: number | null; height: number | null; duration: number | null; thumb: Blob | null }>((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    const done = (thumb: Blob | null) => {
      clearTimeout(guard);
      URL.revokeObjectURL(url);
      resolve({ width: v.videoWidth || null, height: v.videoHeight || null, duration: Number.isFinite(v.duration) ? v.duration : null, thumb });
    };
    const guard = setTimeout(() => done(null), 6000);
    v.muted = true;
    v.preload = 'auto';
    v.onerror = () => done(null);
    v.onloadeddata = () => { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); };
    v.onseeked = () => {
      const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
      const c = document.createElement('canvas');
      c.width = v.videoWidth * scale;
      c.height = v.videoHeight * scale;
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
      void toBlob(c).then(done);
    };
    v.src = url;
  });
}

interface Owner { type: OwnerType; id: string; date?: string }

export async function addMedia(file: Blob, owner: Owner, opts: { name?: string; duration?: number } = {}): Promise<Media> {
  const kind = kindOf(file);
  if (!kind) throw new Error('DearDay cannot open that kind of file.');
  const id = newId();
  let info = { width: null as number | null, height: null as number | null, duration: opts.duration ?? null, thumb: null as Blob | null };
  if (kind === 'image') {
    try {
      info = { ...info, ...(await imageInfo(file)) };
    } catch {
      throw new Error(`${opts.name ?? 'That picture'} could not be opened. It may be damaged.`);
    }
  }
  if (kind === 'video') info = await videoInfo(file);
  const order = (await db().media.where('ownerId').equals(owner.id).toArray()).reduce((m, x) => Math.max(m, x.order + 1), 0);
  await db().blobs.bulkPut([{ id, blob: file }, ...(info.thumb ? [{ id: `${id}:t`, blob: info.thumb }] : [])]);
  return create('media', {
    id, ownerType: owner.type, ownerId: owner.id, kind, name: opts.name ?? 'Untitled', caption: '', mime: file.type, size: file.size, order,
    duration: info.duration, width: info.width, height: info.height, date: owner.date ?? today(), uploaded: false,
  });
}

/** Adds what it can and reports the rest, so one bad file never loses the others. */
export async function addFiles(files: Iterable<File>, owner: Owner, allow: ('image' | 'video' | 'audio')[] = ['image', 'video']) {
  const added: Media[] = [];
  const problems: string[] = [];
  for (const f of files) {
    const bad = checkFile(f, allow);
    if (bad) { problems.push(bad); continue; }
    try {
      added.push(await addMedia(f, owner, { name: f.name }));
    } catch (e) {
      problems.push(isFull(e) ? 'This device is out of storage space, so that file was not saved.' : e instanceof Error ? e.message : `${f.name} could not be added.`);
    }
  }
  return { added, problems };
}
export const isFull = (e: unknown) => e instanceof Error && (e.name === 'QuotaExceededError' || /quota/i.test(e.message));

export async function removeMedia(m: Media) {
  await remove('media', m.id);
}

/** Frees files whose record was deleted and already backed up. */
export async function sweepBlobs() {
  const gone = await db().media.filter((m) => !!m.deletedAt).toArray();
  const pending = new Set((await db().outbox.toArray()).map((o) => o.recordId));
  const ids = gone.filter((m) => !pending.has(m.id) && Date.parse(m.deletedAt!) < Date.now() - 86_400_000).flatMap((m) => [m.id, `${m.id}:t`]);
  if (ids.length) await db().blobs.bulkDelete(ids);
}
