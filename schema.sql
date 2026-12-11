-- Noor Abyan database setup.
-- Run once in Supabase: SQL Editor > New query > paste everything > Run.
-- Safe to run again: it replaces its own rules and keeps your data.

create table if not exists products (
  id bigint generated always as identity primary key,
  name text not null,
  brand text,
  concentration text,            -- e.g. Eau de Parfum, Attar
  size_ml integer,
  price integer not null check (price >= 0),   -- whole Kenya shillings
  description text,
  notes_top text,
  notes_heart text,
  notes_base text,
  image_url text,
  in_stock boolean not null default true,
  created_at timestamptz not null default now()
);

-- Store details the owner edits in the Owner panel (story, tagline, contacts)
create table if not exists settings (
  key text primary key,
  value text
);

alter table products enable row level security;
alter table settings enable row level security;

-- Visitors can read. Only the logged-in owner can change anything.
drop policy if exists "public read products" on products;
create policy "public read products" on products for select using (true);

drop policy if exists "owner write products" on products;
create policy "owner write products" on products
  for all to authenticated using (true) with check (true);

drop policy if exists "public read settings" on settings;
create policy "public read settings" on settings for select using (true);

drop policy if exists "owner write settings" on settings;
create policy "owner write settings" on settings
  for all to authenticated using (true) with check (true);

-- Photo storage for product pictures
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "public read product images" on storage.objects;
create policy "public read product images" on storage.objects
  for select using (bucket_id = 'product-images');

drop policy if exists "owner add product images" on storage.objects;
create policy "owner add product images" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-images');

drop policy if exists "owner change product images" on storage.objects;
create policy "owner change product images" on storage.objects
  for update to authenticated using (bucket_id = 'product-images');

drop policy if exists "owner delete product images" on storage.objects;
create policy "owner delete product images" on storage.objects
  for delete to authenticated using (bucket_id = 'product-images');
