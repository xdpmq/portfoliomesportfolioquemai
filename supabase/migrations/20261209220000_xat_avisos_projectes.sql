-- Xat flotant, avisos, projectes compartits i editables.
-- 1. Els encàrrecs dels clients ja acceptats entren directament a Pendent (només s'aproven els registres nous).
-- 2. Un projecte pot tenir diversos clients (public.project_clients).
-- 3. Els projectes tenen icona i color.
-- 4. Fins on ha llegit cada usuari cada xat (per als no llegits de la bombolla).

-- 1. Encàrrecs sense aprovació
drop policy if exists "orders: el cliente pide encargos nuevos" on public.orders;
create policy "orders: el cliente pide encargos nuevos" on public.orders
  for insert to authenticated
  with check (public.can_access_project(project_id) and status = 'pending' and created_by = (select auth.uid()));
alter table public.orders alter column status set default 'pending';
update public.orders set status = 'pending' where status = 'requested';

-- 2. Projectes amb diversos clients
create table public.project_clients (
  project_id uuid not null references public.projects (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, client_id)
);
create index project_clients_client_idx on public.project_clients (client_id);
insert into public.project_clients (project_id, client_id)
  select id, client_id from public.projects where client_id is not null
  on conflict do nothing;
alter table public.project_clients enable row level security;
create policy "project_clients: admin todo" on public.project_clients
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "project_clients: el cliente ve los suyos" on public.project_clients
  for select to authenticated
  using (exists (select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())));
revoke all on public.project_clients from anon;
grant select, insert, delete on public.project_clients to authenticated;

-- projects.client_id queda com a client principal (opcional). Si s'omple, també queda enllaçat.
alter table public.projects alter column client_id drop not null;
create or replace function public.projects_link_client()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.client_id is not null then
    insert into public.project_clients (project_id, client_id) values (new.id, new.client_id) on conflict do nothing;
  end if;
  return new;
end $$;
create trigger projects_link_client after insert or update of client_id on public.projects
  for each row execute function public.projects_link_client();
revoke execute on function public.projects_link_client() from public, anon, authenticated;

-- L'accés a un projecte (tauler, xat, fitxers) ara mira tots els seus clients.
create or replace function public.can_access_project(p uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1 from public.project_clients pc join public.clients c on c.id = pc.client_id
    where pc.project_id = p and c.user_id = (select auth.uid())
  );
$$;

-- 3. Icona (emoji o 1-2 lletres) i color de cada projecte
alter table public.projects
  add column icon text check (icon is null or char_length(icon) between 1 and 8),
  add column color text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$');

-- 4. Lectures del xat
create table public.chat_reads (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, project_id)
);
alter table public.chat_reads enable row level security;
create policy "chat_reads: cadascú les seves" on public.chat_reads
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.can_access_project(project_id));
revoke all on public.chat_reads from anon;
grant select, insert, update on public.chat_reads to authenticated;

-- Qui és qui en un xat: Pau (admin) i els clients del projecte. Només per a qui hi té accés.
create or replace function public.project_people(p uuid)
returns table (user_id uuid, name text, is_admin boolean)
language sql stable security definer set search_path = ''
as $$
  select a.user_id, 'Pau'::text, true from public.admins a where public.can_access_project(p)
  union
  select c.user_id, c.name, false from public.project_clients pc join public.clients c on c.id = pc.client_id
  where pc.project_id = p and c.user_id is not null and public.can_access_project(p);
$$;
revoke execute on function public.project_people(uuid) from public, anon;
grant execute on function public.project_people(uuid) to authenticated;

-- 5. Canvis en directe de projectes i dels seus clients
alter publication supabase_realtime add table public.projects, public.project_clients;
