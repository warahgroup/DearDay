-- The bookshelf: each diary can have its own binding, and the look of the app gained a few choices.
alter table public.diary_books
  add column cover text, add column foil text, add column ribbon text;
alter table public.user_settings
  add column motif text, add column page_sound boolean not null default false,
  add column recent_stickers jsonb not null default '[]', add column look smallint not null default 0;

insert into public.sticker_packs (id, title, description, category, price, published, sticker_count, built_in) values
  ('pressed-garden', 'Pressed Garden', 'Twelve stems from a summer border, painted the way a botanist would keep them.', 'Flowers', 8900, true, 12, true),
  ('par-avion', 'Par Avion', 'Stamps, steamers and letters carried home by swallows.', 'Travel', 8900, true, 12, true);
