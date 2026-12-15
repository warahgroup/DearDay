/** Every painting in src/assets/art, by path without the ending. They are made by the scripts in /art. */
const files = import.meta.glob<string>('../assets/art/**/*.webp', { eager: true, query: '?url', import: 'default' });
export const art = (path: string): string | undefined => files[`../assets/art/${path}.webp`];
export const artUrl = (path: string) => `url("${art(path) ?? ''}")`;
/** The flower of each month, January first. */
export const MONTH_FLOWERS = [
  ['snowdrop', 'Snowdrop'], ['violet', 'Violet'], ['daffodil', 'Daffodil'], ['daisy', 'Daisy'], ['lily', 'Lily of the valley'], ['rose', 'Rose'],
  ['delphinium', 'Larkspur'], ['poppy', 'Poppy'], ['aster', 'Aster'], ['marigold', 'Marigold'], ['mum', 'Chrysanthemum'], ['holly', 'Holly'],
] as const;
export const monthFlower = (iso: string) => MONTH_FLOWERS[Number(iso.slice(5, 7)) - 1] ?? MONTH_FLOWERS[0];
