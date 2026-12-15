import list from './art.json';

export interface ArtSticker { id: string; name: string; category: string }
export interface ArtPack { id: string; title: string; description: string; category: string; stickers: ArtSticker[] }
/** The 30 stickers every diary starts with. */
export const FREE_ART: ArtSticker[] = list.free;
/** Tape, bows, labels and seals. Also free. */
export const TRIM_ART: ArtSticker[] = list.trim;
export const PREMIUM_PACKS: ArtPack[] = list.packs;
