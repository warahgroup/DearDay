/** Every synced record carries these. `version` is the last cloud version this device has seen. */
export interface Base {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  version: number;
}

export interface Palette {
  primary: string;
  secondary: string;
  background: string;
  page: string;
  accent: string;
  text: string;
  border: string;
  button: string;
}

export type PaperId = 'plain' | 'ruled' | 'grid' | 'dots' | 'margin' | 'kraft' | 'night';
export type BorderId = 'none' | 'line' | 'double' | 'stitch' | 'scallop' | 'tape';
export type CalendarStyle = 'planner' | 'minimal' | 'blocks';

/** x and size are fractions of the page width; y is in pixels so pages can grow. */
export interface PlacedSticker { key: string; stickerId: string; x: number; y: number; size: number; rotation: number }

export interface HomeSection { id: string; side: 'left' | 'right'; hidden: boolean }

export interface NotificationPrefs {
  enabled: boolean;
  events: boolean;
  tasks: boolean;
  reminders: boolean;
  birthdays: boolean;
  routines: boolean;
  routineTime: string;
  /** A nudge to write when today's page is still empty. Optional so older saved settings still load. */
  writing?: boolean;
  writingTime?: string;
}

export interface Settings extends Base {
  paletteId: string;
  customPalette: Palette | null;
  appearance: 'light' | 'dark' | 'auto';
  fonts: { heading: string; diary: string; ui: string; decor: string };
  paper: PaperId;
  border: BorderId;
  calendarStyle: CalendarStyle;
  texture: boolean;
  weekStart: 0 | 1;
  welcomeMessage: string;
  homeSections: HomeSection[];
  homeSticker: string;
  showHomeSticker: boolean;
  showCalendarStickers: boolean;
  moodStickers: Record<string, string>;
  favoriteStickers: string[];
  notifications: NotificationPrefs;
  onboardedAt: string | null;
  /** Which painted set goes with the colours. Null follows the collection. */
  motif: string | null;
  pageSound: boolean;
  recentStickers: string[];
  /** 1 once the person has seen the bookshelf design, so old default fonts are only swapped once. */
  look: number;
}

export interface Profile extends Base { displayName: string; avatarBlob: string | null; avatarUploaded: boolean }

export interface Book extends Base { name: string; color: string; stickerId: string | null; order: number; cover?: string | null; foil?: string | null; ribbon?: string | null }

export interface MusicLink { id: string; url: string; title: string; service: 'spotify' | 'youtube-music' | 'youtube' | 'other' }

export interface Entry extends Base {
  bookId: string | null;
  title: string;
  html: string;
  text: string;
  date: string;
  mood: string | null;
  tags: string[];
  isFavorite: boolean;
  isDraft: boolean;
  font: string | null;
  paper: PaperId | null;
  border: BorderId | null;
  stickers: PlacedSticker[];
  music: MusicLink[];
}

export type OwnerType = 'entry' | 'memory' | 'note' | 'event' | 'board';
export interface Media extends Base {
  ownerType: OwnerType;
  ownerId: string;
  kind: 'image' | 'video' | 'audio';
  name: string;
  caption: string;
  mime: string;
  size: number;
  order: number;
  duration: number | null;
  width: number | null;
  height: number | null;
  date: string;
  uploaded: boolean;
}

export interface RepeatRule { freq: 'daily' | 'weekly' | 'monthly' | 'yearly'; interval: number; until: string | null; weekdays?: number[] }

export interface CalEvent extends Base {
  title: string;
  description: string;
  notes: string;
  location: string;
  category: string;
  color: string | null;
  allDay: boolean;
  /** Local calendar dates, used for all-day events and day lookups. */
  startDate: string;
  endDate: string;
  /** UTC instants, null for all-day events. */
  startAt: string | null;
  endAt: string | null;
  repeat: RepeatRule | null;
  exdates: string[];
  seriesId: string | null;
  reminders: number[];
  stickerId: string | null;
}

export interface EntryEventLink extends Base { entryId: string; eventId: string; occurrenceDate: string | null }

export interface Task extends Base {
  title: string;
  notes: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: 'low' | 'normal' | 'high';
  category: string;
  repeat: RepeatRule | null;
  remind: boolean;
  doneAt: string | null;
  doneDates: string[];
}

export interface Reminder extends Base {
  title: string;
  notes: string;
  at: string;
  category: string;
  repeat: RepeatRule | null;
  doneAt: string | null;
}

/** id is the date, so there is one per day. */
export interface Mood extends Base { mood: string | null; stickers: string[] }

export interface Folder extends Base { name: string; color: string }
export interface Note extends Base {
  folderId: string | null;
  title: string;
  body: string;
  tags: string[];
  checklist: { id: string; text: string; done: boolean }[];
  isFavorite: boolean;
  color: string | null;
}

export type BoardKind = 'canvas' | 'moodboard' | 'mindmap';
export interface Board extends Base { kind: BoardKind; title: string; background: string; doc: CanvasDoc | MindDoc }

export type ShapeId = 'rect' | 'circle' | 'triangle' | 'heart' | 'star' | 'arrow';
export interface CanvasItem {
  id: string;
  type: 'note' | 'text' | 'image' | 'sticker' | 'shape' | 'path' | 'link';
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  text?: string;
  color?: string;
  size?: number;
  font?: string;
  mediaId?: string;
  stickerId?: string;
  shape?: ShapeId;
  frame?: 'none' | 'polaroid' | 'tape';
  points?: [number, number][];
  stroke?: number;
  from?: string;
  to?: string;
}
export interface CanvasDoc { items: CanvasItem[] }
export interface MindNode { id: string; parentId: string | null; text: string; x: number; y: number; color: string }
export interface MindDoc { nodes: MindNode[]; links: { id: string; from: string; to: string }[] }

export interface CustomSticker extends Base { name: string; category: string; uploaded: boolean }
export type CollectionItem = { type: 'entry' | 'memory' | 'event'; id: string };
export interface Collection extends Base { name: string; color: string; stickerId: string | null; items: CollectionItem[] }
export interface Memory extends Base { title: string; note: string; date: string; kind: 'moment' | 'milestone' | 'life-event'; stickerId: string | null; isFavorite: boolean }

/* ---------- device-only ---------- */
export interface OutboxItem { key: string; table: SyncTable; recordId: string; stamp: string; queuedAt: string; attempts: number; error: string | null; blocked: boolean }
export interface Conflict { key: string; table: SyncTable; recordId: string; remote: Record<string, unknown>; remoteVersion: number; detectedAt: string }
export interface Fired { key: string; firedAt: string; state: 'shown' | 'dismissed' | 'snoozed'; until: string | null; title: string; body: string; url: string }
export interface StoredBlob { id: string; blob: Blob }
export interface Purchase { packId: string; orderId: string; paymentId: string; amount: number; currency: string; purchasedAt: string }
export interface PackSticker { id: string; name: string; category: string; data: string }
export interface OwnerPack { id: string; title: string; description: string; category: string; price: number; published: boolean; cover: string | null; stickers: PackSticker[]; updatedAt: string }

export interface SyncedTables {
  profiles: Profile;
  settings: Settings;
  books: Book;
  entries: Entry;
  media: Media;
  events: CalEvent;
  links: EntryEventLink;
  tasks: Task;
  reminders: Reminder;
  moods: Mood;
  folders: Folder;
  notes: Note;
  boards: Board;
  customStickers: CustomSticker;
  collections: Collection;
  memories: Memory;
}
export type SyncTable = keyof SyncedTables;
export const SYNC_TABLES: SyncTable[] = [
  'profiles', 'settings', 'books', 'entries', 'media', 'events', 'links', 'tasks', 'reminders',
  'moods', 'folders', 'notes', 'boards', 'customStickers', 'collections', 'memories',
];
