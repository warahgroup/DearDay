import { useState } from 'react';
import { Button, Field, Input, Segmented, Select, SwitchRow } from '@/components/ui';
import { MOODS } from '@/db/defaults';
import { setSettings, useSettings } from '@/db/hooks';
import type { CalendarStyle, Settings } from '@/db/types';
import { Sticker } from '@/features/stickers/library';
import { StickerPicker } from '@/features/stickers/StickerPicker';
import { DECOR_FONTS, DIARY_FONTS, HEADING_FONTS, UI_FONTS } from '@/lib/theme';
import { AppearanceMode, BorderChoice, CustomPalette, FontChoice, PaletteGrid, PaperChoice } from './LookControls';
import { Block } from './parts';

export function Appearance() {
  const s = useSettings();
  const [custom, setCustom] = useState(s.paletteId === 'custom');
  const [picking, setPicking] = useState<string | null>(null);
  const [welcome, setWelcome] = useState<string | null>(null);
  const change = (c: Partial<Settings>) => void setSettings(c);
  const font = (k: keyof Settings['fonts'], id: string) => change({ fonts: { ...s.fonts, [k]: id } });
  return (
    <>
      <Block title="Stationery" hint="Colours, cloth and flowers change straight away, all over your diary.">
        <div className="mb-6 flex flex-wrap justify-between gap-x-8 gap-y-2">
          <Segmented label="Palette type" value={custom ? 'custom' : 'ready'} onChange={(v) => setCustom(v === 'custom')} options={[{ id: 'ready', label: 'Collections' }, { id: 'custom', label: 'Mix my own' }]} />
          <AppearanceMode value={s.appearance} onChange={(appearance) => change({ appearance })} />
        </div>
        {custom ? <CustomPalette value={s} onChange={change} /> : <PaletteGrid value={s} onChange={change} />}
      </Block>
      <Block title="Handwriting and lettering">
        <div className="grid gap-7">
          <FontChoice label="Diary writing" fonts={DIARY_FONTS} value={s.fonts.diary} sample="Dear day," onChange={(id) => font('diary', id)} />
          <FontChoice label="Headings" fonts={HEADING_FONTS} value={s.fonts.heading} sample="Good Tuesday" onChange={(id) => font('heading', id)} />
          <FontChoice label="Buttons and menus" fonts={UI_FONTS} value={s.fonts.ui} sample="Calendar" onChange={(id) => font('ui', id)} />
          <FontChoice label="Decorative words" fonts={DECOR_FONTS} value={s.fonts.decor} sample="Hooray" onChange={(id) => font('decor', id)} />
        </div>
      </Block>
      <Block title="Pages" hint="What each new page starts with. You can change a single page while writing it.">
        <div className="grid gap-6">
          <PaperChoice value={s.paper} onChange={(paper) => change({ paper })} />
          <BorderChoice value={s.border} onChange={(border) => change({ border })} />
          <SwitchRow title="Paper grain on the desk" hint="A soft texture behind your diary." checked={s.texture} onChange={(texture) => change({ texture })} />
          <SwitchRow title="Sound of a page turning" hint="A soft rustle when you open a diary or turn a page." checked={s.pageSound} onChange={(pageSound) => change({ pageSound })} />
        </div>
      </Block>
      <Block title="Home">
        <div className="grid gap-4">
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); change({ welcomeMessage: (welcome ?? s.welcomeMessage).trim() }); setWelcome(null); }}>
            <Field label="Welcome line" className="flex-1">{(id) => <Input id={id} maxLength={120} placeholder="A new page, all yours." value={welcome ?? s.welcomeMessage} onChange={(e) => setWelcome(e.target.value)} />}</Field>
            <Button type="submit" variant="line" disabled={welcome === null}>Save</Button>
          </form>
          <SwitchRow title="Sticker on Home" checked={s.showHomeSticker} onChange={(showHomeSticker) => change({ showHomeSticker })} />
          {s.showHomeSticker && <button type="button" className="flex items-center gap-3 justify-self-start border border-border rounded-[3px] p-3 pr-5 font-medium active:scale-[0.98]" onClick={() => setPicking('home')}><Sticker id={s.homeSticker} size={56} alt="" />Choose another</button>}
        </div>
      </Block>
      <Block title="Calendar">
        <div className="grid gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Style">{(id) => <Select id={id} value={s.calendarStyle} onChange={(e) => change({ calendarStyle: e.target.value as CalendarStyle })}><option value="planner">Planner</option><option value="minimal">Minimal</option><option value="blocks">Colour blocks</option></Select>}</Field>
            <Field label="Week starts on">{(id) => <Select id={id} value={s.weekStart} onChange={(e) => change({ weekStart: Number(e.target.value) as 0 | 1 })}><option value={1}>Monday</option><option value={0}>Sunday</option></Select>}</Field>
          </div>
          <SwitchRow title="Show stickers on the calendar" checked={s.showCalendarStickers} onChange={(showCalendarStickers) => change({ showCalendarStickers })} />
        </div>
      </Block>
      <Block title="Mood stickers" hint="Pick any sticker for each mood.">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {MOODS.map((m) => <button key={m.id} type="button" className="grid justify-items-center gap-1.5 rounded-[3px] border border-border p-3 transition-transform active:scale-95" onClick={() => setPicking(m.id)}><Sticker id={s.moodStickers[m.id] ?? m.sticker} size={52} alt="" />{m.name}</button>)}
        </div>
        {Object.keys(s.moodStickers).length > 0 && <Button small variant="ghost" className="mt-2" onClick={() => change({ moodStickers: {} })}>Use the original faces</Button>}
      </Block>
      {picking && <StickerPicker onClose={() => setPicking(null)} onPick={(id) => change(picking === 'home' ? { homeSticker: id } : { moodStickers: { ...s.moodStickers, [picking]: id } })} />}
    </>
  );
}
