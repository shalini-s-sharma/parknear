-- Optional Supabase table for multi-device shared parking listings.
-- Run this in your Supabase SQL Editor if you want live cloud sync across users.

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
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.parking_spots enable row level security;

create policy "Anyone can read parking spots"
  on public.parking_spots
  for select
  using (true);

create policy "Anyone can insert parking spots"
  on public.parking_spots
  for insert
  with check (true);

create policy "Anyone can update parking spots"
  on public.parking_spots
  for update
  using (true);

create policy "Anyone can delete parking spots"
  on public.parking_spots
  for delete
  using (true);
