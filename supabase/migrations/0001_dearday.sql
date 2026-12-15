-- DearDay: tables, Row Level Security, versions for sync, the sticker shop and private storage.
-- Every private table is keyed by (user_id, id), so one person's ids can never touch another's rows.

create extension if not exists pgcrypto;

-- ---------- shared helpers ----------

-- Gives each saved row a version and a server time. Devices use them to pull changes and to notice conflicts.
create or replace function public.stamp_row() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  else
    if new.user_id is distinct from old.user_id then raise exception 'A row cannot change owner.'; end if;
    new.version := old.version + 1;
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end $$;

-- ---------- private diary tables ----------

create table public.profiles (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, display_name text not null default '' check (char_length(display_name) <= 80),
  avatar_blob text, avatar_uploaded boolean not null default false,
  email text, phone_number text, phone_verified_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.user_settings (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, palette_id text not null, custom_palette jsonb, appearance text not null check (appearance in ('light','dark','auto')),
  fonts jsonb not null, paper text not null, border text not null, calendar_style text not null, texture boolean not null default true,
  week_start smallint not null default 1 check (week_start in (0,1)), welcome_message text not null default '', home_sections jsonb not null default '[]',
  home_sticker text not null default '', show_home_sticker boolean not null default true, show_calendar_stickers boolean not null default true,
  mood_stickers jsonb not null default '{}', favorite_stickers jsonb not null default '[]', notifications jsonb not null default '{}', onboarded_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.diary_books (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, name text not null, color text not null, sticker_id text, "order" double precision not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.diary_entries (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, book_id text, title text not null default '', html text not null default '', text text not null default '', date date not null,
  mood text, tags jsonb not null default '[]', is_favorite boolean not null default false, is_draft boolean not null default false,
  font text, paper text, border text, stickers jsonb not null default '[]', music jsonb not null default '[]',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.diary_media (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, owner_type text not null check (owner_type in ('entry','memory','note','event','board')), owner_id text not null,
  kind text not null check (kind in ('image','video','audio')), name text not null default '', caption text not null default '', mime text not null,
  size bigint not null check (size >= 0 and size <= 104857600), "order" double precision not null default 0, duration double precision, width integer, height integer,
  date date not null, uploaded boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.calendar_events (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, title text not null, description text not null default '', notes text not null default '', location text not null default '',
  category text not null, color text, all_day boolean not null, start_date date not null, end_date date not null check (end_date >= start_date),
  start_at timestamptz, end_at timestamptz, repeat jsonb, exdates jsonb not null default '[]', series_id text, reminders jsonb not null default '[]', sticker_id text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
-- No foreign keys here on purpose: a device may send a link before the page it points to. The app skips links whose ends are missing.
create table public.diary_event_links (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, entry_id text not null, event_id text not null, occurrence_date date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.tasks (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, title text not null, notes text not null default '', due_date date, due_time text, priority text not null check (priority in ('low','normal','high')),
  category text not null default '', repeat jsonb, remind boolean not null default false, done_at timestamptz, done_dates jsonb not null default '[]',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.reminders (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, title text not null, notes text not null default '', at timestamptz not null, category text not null default '', repeat jsonb, done_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.moods (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, mood text, stickers jsonb not null default '[]',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.brainstorm_folders (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, name text not null, color text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.brainstorm_items (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, folder_id text, title text not null default '', body text not null default '', tags jsonb not null default '[]',
  checklist jsonb not null default '[]', is_favorite boolean not null default false, color text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.brainstorm_boards (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, kind text not null check (kind in ('canvas','moodboard','mindmap')), title text not null, background text not null, doc jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.user_custom_stickers (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, name text not null, category text not null, uploaded boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.collections (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, name text not null, color text not null, sticker_id text, items jsonb not null default '[]',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);
create table public.memories (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, title text not null, note text not null default '', date date not null, kind text not null check (kind in ('moment','milestone','life-event')),
  sticker_id text, is_favorite boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  version integer not null default 1, server_updated_at timestamptz not null default now(), primary key (user_id, id)
);

-- Same rules for every private table: you can only see and write your own rows. Rows are soft-deleted, so there is no delete policy.
do $$
declare t text;
begin
  foreach t in array array['profiles','user_settings','diary_books','diary_entries','diary_media','calendar_events','diary_event_links','tasks','reminders',
    'moods','brainstorm_folders','brainstorm_items','brainstorm_boards','user_custom_stickers','collections','memories'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy "read own" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "add own" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "change own" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create trigger stamp before insert or update on public.%I for each row execute function public.stamp_row()', t);
    execute format('create index on public.%I (user_id, server_updated_at)', t);
  end loop;
end $$;

-- ---------- phone and email come from Supabase Auth, never from the browser ----------

create or replace function public.copy_auth_details() returns trigger language plpgsql security definer set search_path = '' as $$
declare u record;
begin
  select email, phone, phone_confirmed_at into u from auth.users where id = new.user_id;
  new.email := u.email;
  new.phone_number := case when u.phone_confirmed_at is null then null else u.phone end;
  new.phone_verified_at := u.phone_confirmed_at;
  return new;
end $$;
create trigger auth_details before insert or update on public.profiles for each row execute function public.copy_auth_details();

create or replace function public.auth_user_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set updated_at = updated_at where user_id = new.id;
  return new;
end $$;
create trigger dearday_auth_user_changed after update of email, phone, phone_confirmed_at on auth.users for each row execute function public.auth_user_changed();

-- ---------- sticker shop ----------

-- Add the owner once, in the SQL editor: insert into public.shop_owners values ('<your user id>');
create table public.shop_owners (user_id uuid primary key references auth.users on delete cascade);
alter table public.shop_owners enable row level security;
revoke all on public.shop_owners from anon, authenticated;

create or replace function public.is_owner() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shop_owners where user_id = auth.uid());
$$;

create table public.sticker_packs (
  id text primary key, title text not null check (char_length(title) between 1 and 60), description text not null default '', category text not null default 'Decorative',
  price integer not null check (price >= 100), published boolean not null default false, cover text, sticker_count integer not null default 0,
  -- Small pictures for the shop window. The full ones stay in "stickers", which only buyers can read.
  previews jsonb not null default '[]', built_in boolean not null default false, updated_at timestamptz not null default now()
);
create table public.stickers (
  id text primary key, pack_id text not null references public.sticker_packs on delete cascade, name text not null, category text not null default 'Decorative',
  image_data text not null check (image_data ~ '^data:image/(png|webp|jpeg);base64,' and char_length(image_data) < 1500000), position integer not null default 0
);
create index on public.stickers (pack_id);
create table public.sticker_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete set null, -- receipts outlive a deleted account
  sticker_pack_id text not null references public.sticker_packs on delete restrict,
  order_reference text not null unique, payment_reference text unique, amount integer not null, currency text not null default 'INR',
  payment_status text not null default 'created' check (payment_status in ('created','paid','refunded')),
  created_at timestamptz not null default now(), purchased_at timestamptz
);
create unique index one_paid_pack_each on public.sticker_purchases (user_id, sticker_pack_id) where payment_status = 'paid';

create or replace function public.owns_pack(pack text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sticker_purchases where user_id = auth.uid() and sticker_pack_id = pack and payment_status = 'paid');
$$;

alter table public.sticker_packs enable row level security;
alter table public.stickers enable row level security;
alter table public.sticker_purchases enable row level security;
revoke all on public.sticker_packs, public.stickers, public.sticker_purchases from anon, authenticated;
grant select, insert, update, delete on public.sticker_packs, public.stickers to authenticated;
grant select on public.sticker_purchases to authenticated;

create policy "see packs" on public.sticker_packs for select to authenticated using (published or public.is_owner() or public.owns_pack(id));
create policy "owner adds packs" on public.sticker_packs for insert to authenticated with check (public.is_owner() and not built_in);
create policy "owner edits packs" on public.sticker_packs for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner deletes packs" on public.sticker_packs for delete to authenticated using (public.is_owner() and not built_in);
create policy "buyers see stickers" on public.stickers for select to authenticated using (public.is_owner() or public.owns_pack(pack_id));
create policy "owner adds stickers" on public.stickers for insert to authenticated with check (public.is_owner());
create policy "owner edits stickers" on public.stickers for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner deletes stickers" on public.stickers for delete to authenticated using (public.is_owner());
-- No insert or update policy for purchases: only the payment functions, which use the service role, can write them.
create policy "read own purchases" on public.sticker_purchases for select to authenticated using (user_id = (select auth.uid()));

revoke execute on function public.is_owner(), public.owns_pack(text) from public, anon;
grant execute on function public.is_owner(), public.owns_pack(text) to authenticated;
grant all on all tables in schema public to service_role;

insert into public.sticker_packs (id, title, description, category, price, published, sticker_count, built_in) values
  ('monsoon', 'Monsoon Days', 'Puddles, paper boats and something hot to eat while it pours.', 'Nature', 8900, true, 12, true),
  ('night-sky', 'Night Sky', 'Telescopes, tents and late conversations under the stars.', 'Travel', 8900, true, 12, true),
  ('slow-sunday', 'Slow Sunday', 'A cat asleep, a record playing and nowhere to be.', 'Everyday objects', 8900, true, 12, true);

-- ---------- private files ----------

insert into storage.buckets (id, name, public, file_size_limit) values ('diary-media', 'diary-media', false, 104857600) on conflict (id) do nothing;
-- Files live at <user id>/<file id>, and the first folder must be your own.
create policy "read own files" on storage.objects for select to authenticated using (bucket_id = 'diary-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "add own files" on storage.objects for insert to authenticated with check (bucket_id = 'diary-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "replace own files" on storage.objects for update to authenticated using (bucket_id = 'diary-media' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'diary-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "delete own files" on storage.objects for delete to authenticated using (bucket_id = 'diary-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
