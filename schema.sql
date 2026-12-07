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

-- 2. Certificates table
create table if not exists public.certificates (
  id bigint generated always as identity primary key,
  title text not null,
  issuer text not null,
  issue_date date,
  credential_url text,
  image_url text,
  created_at timestamptz default now() not null
);

-- 3. Enable Row Level Security (RLS)
alter table public.projects enable row level security;
alter table public.certificates enable row level security;

-- 4. Allow public read-only access (visitors can view projects & certificates)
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
