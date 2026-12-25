import type { HomeSection, Settings } from './types';

export const HOME_SECTIONS: { id: string; name: string; side: 'left' | 'right' }[] = [
  { id: 'mood', name: 'Mood', side: 'left' },
  { id: 'quick', name: 'Quick actions', side: 'left' },
  { id: 'notes', name: 'Margin notes', side: 'left' },
  { id: 'recent', name: 'Recent pages', side: 'left' },
  { id: 'today', name: "Today's plan", side: 'right' },
  { id: 'checklist', name: 'Daily checklist', side: 'right' },
  { id: 'upcoming', name: 'Coming up', side: 'right' },
  { id: 'photos', name: 'Recent photos', side: 'right' },
  { id: 'ideas', name: 'Recent ideas', side: 'right' },
];

export const defaultHome = (): HomeSection[] => HOME_SECTIONS.map(({ id, side }) => ({ id, side, hidden: false }));

/** Keeps a saved layout working when a later version adds or removes a section. */
export function normaliseHome(saved: HomeSection[]): HomeSection[] {
  const known = saved.filter((s) => HOME_SECTIONS.some((h) => h.id === s.id));
  return [...known, ...defaultHome().filter((h) => !known.some((s) => s.id === h.id))];
}

export const MOODS = [
  { id: 'great', name: 'Great', sticker: 'free:mood-great' },
  { id: 'good', name: 'Good', sticker: 'free:mood-good' },
  { id: 'calm', name: 'Calm', sticker: 'free:mood-calm' },
  { id: 'tired', name: 'Tired', sticker: 'free:mood-tired' },
  { id: 'low', name: 'Low', sticker: 'free:mood-low' },
  { id: 'angry', name: 'Upset', sticker: 'free:mood-upset' },
];
export const moodName = (id: string | null) => MOODS.find((m) => m.id === id)?.name ?? '';

export const defaultSettings = (userId: string): Settings => ({
  id: userId, createdAt: new Date().toISOString(), updatedAt: new Date(0).toISOString(), deletedAt: null, version: 0,
  paletteId: 'botanical', customPalette: null, appearance: 'light',
  fonts: { heading: 'fell', diary: 'aurore', ui: 'alegreya', decor: 'pacifico' },
  paper: 'ruled', border: 'none', calendarStyle: 'planner', texture: true, weekStart: 1,
  welcomeMessage: '', homeSections: defaultHome(), homeSticker: 'free:potted-plant', showHomeSticker: true, showCalendarStickers: true,
  moodStickers: {}, favoriteStickers: [],
  notifications: { enabled: false, events: true, tasks: true, reminders: true, birthdays: true, routines: false, routineTime: '20:00', writing: false, writingTime: '21:00' },
  onboardedAt: null, motif: null, pageSound: false, recentStickers: [], look: 1,
});

const OLD_FONTS = { heading: 'young', diary: 'kalam', ui: 'figtree' } as const;
/** Accounts from before the bookshelf design get its typefaces, unless they had picked their own. */
export function freshLook(row: Settings): Settings {
  if (row.look) return row;
  const fresh = defaultSettings(row.id), fonts = { ...fresh.fonts, ...row.fonts };
  for (const k of ['heading', 'diary', 'ui'] as const) if (fonts[k] === OLD_FONTS[k]) fonts[k] = fresh.fonts[k];
  return { ...fresh, ...row, motif: row.motif ?? null, pageSound: row.pageSound ?? false, recentStickers: row.recentStickers ?? [], fonts, look: 1 };
}

export const EVENT_CATEGORIES = [
  { id: 'personal', name: 'Personal', color: '#3d7ea6' },
  { id: 'birthday', name: 'Birthday', color: '#c2553f' },
  { id: 'anniversary', name: 'Anniversary', color: '#a8466b' },
  { id: 'meeting', name: 'Meeting', color: '#4c5fa8' },
  { id: 'appointment', name: 'Appointment', color: '#2c7f74' },
  { id: 'holiday', name: 'Holiday', color: '#b5791b' },
  { id: 'travel', name: 'Travel', color: '#5d7a34' },
];
export const eventColor = (e: { category: string; color: string | null }) =>
  e.color ?? EVENT_CATEGORIES.find((c) => c.id === e.category)?.color ?? '#6b6b78';
export const categoryName = (id: string) => EVENT_CATEGORIES.find((c) => c.id === id)?.name ?? id;

export const SWATCHES = ['#c2553f', '#d98a2b', '#c9a227', '#5d7a34', '#2c7f74', '#3d7ea6', '#4c5fa8', '#7a569c', '#a8466b', '#7d5a44', '#5c6470', '#24272d'];
export const TASK_CATEGORIES = ['Personal', 'Home', 'Work', 'Study', 'Health', 'Errands'];
export const STICKER_CATEGORIES = ['Decorative', 'Nature', 'Flowers', 'Food', 'Celebrations', 'Emotions', 'Everyday objects', 'Study and work', 'Travel', 'Memories', 'Trimmings'];
