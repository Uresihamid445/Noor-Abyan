-- Run this once in Supabase: SQL Editor > New query > paste > Run
create table if not exists products (
  id bigint generated always as identity primary key,
  name text not null,
  brand text,
  size_ml integer,
  price integer not null,            -- in KES, whole shillings
  description text,
  image_url text,
  in_stock boolean not null default true,
  created_at timestamptz not null default now()
);

alter table products enable row level security;

-- Anyone visiting the site can read products
create policy "public read products" on products
  for select using (true);

-- Only the logged-in admin can add, edit or delete
create policy "admin write products" on products
  for all to authenticated using (true) with check (true);
