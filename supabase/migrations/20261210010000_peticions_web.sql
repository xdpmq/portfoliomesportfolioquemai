-- Peticions de clients nous des del formulari de Contacte de la portada.
-- Qualsevol visitant (sense sessió) pot enviar-ne; només Pau (admin) les pot llegir, arxivar i esborrar.
create table if not exists public.contact_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  services text[] not null default '{}'
    check (services <@ array['thumbnails', 'posters', 'branding', 'other']::text[] and cardinality(services) between 1 and 4),
  services_other text check (services_other is null or length(services_other) <= 500),
  channel_name text check (channel_name is null or length(channel_name) <= 120),
  channel_desc text check (channel_desc is null or length(channel_desc) <= 1000),
  frequency text[] not null default '{}'
    check (frequency <@ array['daily', 'weekly', 'monthly', 'once', 'other']::text[]),
  frequency_other text check (frequency_other is null or length(frequency_other) <= 200),
  email text check (email is null or (length(email) <= 200 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$')),
  twitter text check (twitter is null or length(twitter) <= 100),
  discord text check (discord is null or length(discord) <= 100),
  lang text check (lang is null or lang in ('ca', 'es', 'en')),
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now(),
  check (coalesce(email, twitter, discord) is not null)
);
create index if not exists contact_requests_created_idx on public.contact_requests (created_at desc);

alter table public.contact_requests enable row level security;
drop policy if exists "contact_requests: tothom envia" on public.contact_requests;
drop policy if exists "contact_requests: admin todo" on public.contact_requests;
-- En enviar, l'estat sempre és 'new' i la data, la d'ara.
create policy "contact_requests: tothom envia" on public.contact_requests
  for insert to anon, authenticated
  with check (status = 'new' and created_at > now() - interval '1 minute');
create policy "contact_requests: admin todo" on public.contact_requests
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.contact_requests from anon, authenticated;
grant insert (name, services, services_other, channel_name, channel_desc, frequency, frequency_other, email, twitter, discord, lang)
  on public.contact_requests to anon, authenticated;
grant select, update (status), delete on public.contact_requests to authenticated;

-- Avís en directe a Pau quan n'arriba una de nova.
do $$ begin
  alter publication supabase_realtime add table public.contact_requests;
exception when duplicate_object then null; end $$;
