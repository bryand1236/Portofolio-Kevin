-- Portfolio Database Schema for Supabase (PostgreSQL)

-- 1. Projects table (matches WORKS_DATA in script.js)
create table if not exists public.projects (
  id bigint generated always as identity primary key,
  cat text not null default 'feed',
  cat_label text not null default 'Poster',
  title text not null,
  subtitle text,
  "desc" text not null,
  img text,
  created_at timestamptz default now() not null
);

-- 2. Certificates table (matches cert-card in index.html)
create table if not exists public.certificates (
  id bigint generated always as identity primary key,
  title text not null,
  issuer text not null default 'Penghargaan',
  ref text,
  date text,
  img text,
  created_at timestamptz default now() not null
);

-- 3. Public storage bucket for uploaded project & certificate images
insert into storage.buckets (id, name, public)
values ('portfolio-images', 'portfolio-images', true)
on conflict (id) do nothing;

-- 4. Profile settings table (singleton id = 1 for Profile Archive)
create table if not exists public.profile_settings (
  id bigint primary key default 1,
  profile_img text,
  languages jsonb,
  tools jsonb,
  updated_at timestamptz default now() not null
);

-- 5. Enable Row Level Security (RLS)
alter table public.projects enable row level security;
alter table public.certificates enable row level security;
alter table public.profile_settings enable row level security;

-- 6. Allow public read-only access (visitors can view projects, certificates, & profile)
create policy "Public read access for projects"
  on public.projects
  for select
  to anon, authenticated
  using (true);

create policy "Public read access for certificates"
  on public.certificates
  for select
  to anon, authenticated
  using (true);

create policy "Public read access for profile_settings"
  on public.profile_settings
  for select
  to anon, authenticated
  using (true);
