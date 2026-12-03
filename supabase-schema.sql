-- ============================================================================
-- ParkNear PostgreSQL Schema for Supabase (Free Tier Compatible)
-- Run this entire script once in your Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Registered Users Table
create table if not exists public.app_users (
  id text primary key,
  name text not null,
  email text not null unique,
  phone text not null unique,
  password_hash text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

create index if not exists idx_app_users_email on public.app_users (lower(email));
create index if not exists idx_app_users_created_at on public.app_users (created_at desc);

-- 2. Parking Spots Table
create table if not exists public.parking_spots (
  id text primary key,
  owner_id text not null,
  owner_name text not null,
  contact_phone text not null,
  title text not null,
  area text not null,
  city text default '',
  address text not null,
  lat double precision not null,
  lng double precision not null,
  price numeric not null,
  currency text default '₹',
  pricing_unit text default 'hour',
  vehicle_types jsonb default '["car"]'::jsonb,
  total_slots integer default 1,
  available_slots integer default 1,
  is_available boolean default true,
  open_hours text default '24/7 Access',
  amenities jsonb default '[]'::jsonb,
  notes text,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_parking_spots_area on public.parking_spots (area);
create index if not exists idx_parking_spots_owner on public.parking_spots (owner_id);

-- 3. Direct Portal Call Logs Table
create table if not exists public.call_logs (
  id text primary key,
  user_id text not null,
  caller_name text not null,
  caller_phone text default '',
  spot_id text not null,
  spot_title text not null,
  spot_area text default '',
  owner_name text not null,
  contact_phone text not null,
  price_label text default '',
  called_at timestamptz not null default now()
);

create index if not exists idx_call_logs_user on public.call_logs (user_id);
create index if not exists idx_call_logs_called_at on public.call_logs (called_at desc);

-- ============================================================================
-- Row Level Security Policies (Open for static GitHub Pages client REST calls)
-- Note: For production hardening, migrate to Supabase Auth + strict RLS rules.
-- ============================================================================

alter table public.app_users enable row level security;
alter table public.parking_spots enable row level security;
alter table public.call_logs enable row level security;

drop policy if exists "parknear_users_all" on public.app_users;
create policy "parknear_users_all"
  on public.app_users
  for all
  using (true)
  with check (true);

drop policy if exists "parknear_spots_all" on public.parking_spots;
create policy "parknear_spots_all"
  on public.parking_spots
  for all
  using (true)
  with check (true);

drop policy if exists "parknear_calls_all" on public.call_logs;
create policy "parknear_calls_all"
  on public.call_logs
  for all
  using (true)
  with check (true);
