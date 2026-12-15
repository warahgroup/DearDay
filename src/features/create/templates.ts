import { newId } from '@/db/repo';
import type { CanvasItem } from '@/db/types';

export const BOARD = { w: 1400, h: 980 };
const text = (t: string, x: number, y: number, w: number, size: number, font = 'fell'): CanvasItem => ({ id: newId(), type: 'text', text: t, x, y, w, h: size * 1.5, r: 0, size, font, color: '#2b2a33' });
const note = (t: string, x: number, y: number, color: string, r = 0): CanvasItem => ({ id: newId(), type: 'note', text: t, x, y, w: 230, h: 190, r, color });
const sticker = (id: string, x: number, y: number, size: number, r = 0): CanvasItem => ({ id: newId(), type: 'sticker', stickerId: id, x, y, w: size, h: size, r });

export const MOODBOARD_TEMPLATES: { id: string; name: string; items: (title: string) => CanvasItem[] }[] = [
  { id: 'blank', name: 'Blank', items: () => [] },
  { id: 'travel', name: 'Travel', items: (t) => [text(t, 80, 60, 800, 64), note('Places to see', 90, 220, '#a8cdd8', -2), note('Things to eat', 350, 235, '#f2d782', 1.5), note('What to pack', 90, 450, '#b7cb92', 1), sticker('free:suitcase', 1130, 690, 190, 6), sticker('free:paper-plane', 1080, 70, 170, -4)] },
  { id: 'goals', name: 'Goals', items: (t) => [text(t, 80, 60, 900, 64), note('This month', 90, 220, '#f2d782', -1.5), note('This year', 350, 225, '#b7cb92', 1), note('Someday', 610, 218, '#cdb9dc', -1), text('Why it matters', 90, 480, 500, 38, 'aurore'), sticker('free:star', 1130, 70, 170, 8)] },
  { id: 'home', name: 'Home', items: (t) => [text(t, 80, 60, 900, 64), note('Colours', 90, 220, '#ebb3b5', -1), note('Textures', 350, 225, '#dba873', 1.5), note('To measure', 610, 218, '#d5dbe0', -1), sticker('free:potted-plant', 1120, 680, 210), sticker('free:candle', 980, 760, 130, -4)] },
  { id: 'celebration', name: 'Celebration', items: (t) => [text(t, 80, 60, 900, 64), note('Guests', 90, 220, '#f2d782', -1.5), note('Food', 350, 225, '#f08a6b', 1), note('Music', 610, 218, '#a8cdd8', -1), sticker('free:balloon', 1120, 60, 210, 4), sticker('free:cake', 1090, 700, 200, -3)] },
];

export const BOARD_BACKGROUNDS: { id: string; name: string; css: React.CSSProperties }[] = [
  { id: 'dots', name: 'Dots', css: { backgroundColor: 'var(--page)', backgroundImage: 'radial-gradient(color-mix(in srgb, var(--secondary) 70%, transparent) 1.3px, transparent 1.6px)', backgroundSize: '26px 26px' } },
  { id: 'grid', name: 'Grid', css: { backgroundColor: 'var(--page)', backgroundImage: 'linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px)', backgroundSize: '32px 32px' } },
  { id: 'plain', name: 'Plain', css: { backgroundColor: 'var(--page)' } },
  { id: 'linen', name: 'Linen', css: { backgroundColor: '#f1eadd', backgroundImage: 'linear-gradient(#d9ccb455 1px, transparent 1px), linear-gradient(90deg, #d9ccb455 1px, transparent 1px)', backgroundSize: '4px 4px' } },
  { id: 'cork', name: 'Cork', css: { backgroundColor: '#c9965f', backgroundImage: 'radial-gradient(#7d512a66 0.9px, transparent 1.5px), radial-gradient(#a8733f88 1.2px, transparent 1.7px), radial-gradient(#e4bd8b88 1.4px, transparent 1.9px)', backgroundSize: '31px 29px, 15px 17px, 23px 19px' } },
  { id: 'kraft', name: 'Kraft', css: { backgroundColor: '#d9b98e', backgroundImage: 'radial-gradient(#b8935f66 0.9px, transparent 1.3px)', backgroundSize: '12px 14px' } },
  { id: 'chalk', name: 'Chalkboard', css: { backgroundColor: '#2c3a35', backgroundImage: 'radial-gradient(#ffffff14 1px, transparent 1.6px)', backgroundSize: '19px 23px' } },
  { id: 'tint', name: 'My colour', css: { backgroundColor: 'var(--wash)' } },
];
