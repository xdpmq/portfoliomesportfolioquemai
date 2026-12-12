-- Opinions de clients del slide de la portada (opinions.js).
-- Només qui té sessió (clients de l'àrea) pot deixar-ne una amb la targeta buida del slide; no surt a la web
-- fins que Pau (admin) l'aprova des del seu perfil (clients/opinions-admin.js). Tothom veu les aprovades.
create table if not exists public.testimonials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  role text check (role is null or length(role) <= 80),
  rating smallint not null check (rating between 1 and 5),
  body text not null check (length(trim(body)) between 1 and 600),
  lang text check (lang is null or lang in ('ca', 'es', 'en')),
  approved boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists testimonials_created_idx on public.testimonials (created_at desc);

alter table public.testimonials enable row level security;
drop policy if exists "testimonials: amb sessió envia" on public.testimonials;
drop policy if exists "testimonials: tothom veu les aprovades" on public.testimonials;
drop policy if exists "testimonials: admin todo" on public.testimonials;
-- En enviar, sempre queda a nom de qui l'envia, pendent d'aprovar i amb la data d'ara.
create policy "testimonials: amb sessió envia" on public.testimonials
  for insert to authenticated
  with check (user_id = (select auth.uid()) and approved = false and created_at > now() - interval '1 minute');
create policy "testimonials: tothom veu les aprovades" on public.testimonials
  for select to anon, authenticated using (approved);
create policy "testimonials: admin todo" on public.testimonials
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.testimonials from anon, authenticated;
grant insert (name, role, rating, body, lang) on public.testimonials to authenticated;
grant select (id, name, role, rating, body, created_at) on public.testimonials to anon;
grant select, update (approved), delete on public.testimonials to authenticated;

-- Avís en directe al perfil de Pau quan n'arriba una de nova.
do $$ begin
  alter publication supabase_realtime add table public.testimonials;
exception when duplicate_object then null; end $$;
