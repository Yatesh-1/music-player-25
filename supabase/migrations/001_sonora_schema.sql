-- Sonora Personal Music Player — Cloud Sync Schema & Row-Level Security
-- Run in Supabase SQL Editor or via `supabase db push`

create table if not exists public.sonora_tracks (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  fingerprint text not null,
  title text not null,
  artist text not null,
  album text not null,
  album_artist text,
  genre text not null default 'Unknown Genre',
  year integer,
  duration double precision not null default 0,
  format text not null,
  mime_type text not null,
  file_name text not null,
  file_size bigint not null default 0,
  folder_path text not null default 'Imported',
  is_favourite boolean not null default false,
  rating integer not null default 0,
  play_count integer not null default 0,
  last_played_at bigint,
  added_at bigint not null,
  updated_at bigint not null,
  cloud_object_key text,
  primary key (user_id, id)
);

create index if not exists idx_sonora_tracks_user_updated
  on public.sonora_tracks (user_id, updated_at desc);

create table if not exists public.sonora_playlists (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  track_ids jsonb not null default '[]'::jsonb,
  created_at bigint not null,
  updated_at bigint not null,
  primary key (user_id, id)
);

create table if not exists public.sonora_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at bigint not null
);

-- Enable Row-Level Security (strict per-user isolation)
alter table public.sonora_tracks enable row level security;
alter table public.sonora_playlists enable row level security;
alter table public.sonora_settings enable row level security;

create policy "Users manage own tracks"
  on public.sonora_tracks
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own playlists"
  on public.sonora_playlists
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own settings"
  on public.sonora_settings
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Private storage bucket for personal audio files
insert into storage.buckets (id, name, public)
values ('sonora-audio', 'sonora-audio', false)
on conflict (id) do nothing;

create policy "Users upload own audio"
  on storage.objects
  for insert
  with check (
    bucket_id = 'sonora-audio'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users read own audio"
  on storage.objects
  for select
  using (
    bucket_id = 'sonora-audio'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users delete own audio"
  on storage.objects
  for delete
  using (
    bucket_id = 'sonora-audio'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
