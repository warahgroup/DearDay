import { cx } from '@/components/ui';
import { MOODS } from '@/db/defaults';
import { useSettings } from '@/db/hooks';
import { Sticker } from '@/features/stickers/library';

export function MoodIcon({ mood, size = 28, alt }: { mood: string | null; size?: number; alt?: string }) {
  const { moodStickers } = useSettings();
  const m = MOODS.find((x) => x.id === mood);
  return m ? <Sticker id={moodStickers[m.id] ?? m.sticker} size={size} alt={alt ?? m.name} /> : null;
}

export function MoodPicker({ value, onChange, size = 44 }: { value: string | null; onChange: (m: string | null) => void; size?: number }) {
  return (
    <div role="group" aria-label="Mood" className="grid grid-cols-6 gap-1">
      {MOODS.map((m) => (
        <button
          key={m.id} type="button" aria-pressed={value === m.id} onClick={() => onChange(value === m.id ? null : m.id)}
          className={cx('flex min-w-0 flex-col items-center gap-1 rounded-[4px] py-1.5 text-xs font-semibold transition-[transform,background-color] duration-150 active:scale-95 sm:text-sm', value === m.id ? 'bg-wash-accent' : value ? 'opacity-70 hover:opacity-100' : 'hover:bg-wash')}
        >
          <MoodIcon mood={m.id} size={size} alt="" />
          {m.name}
        </button>
      ))}
    </div>
  );
}
