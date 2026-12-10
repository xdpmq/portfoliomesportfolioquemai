-- Xat de "Notificacions" i gestió de clients. Es pot tornar a executar sense problemes.
-- 1. public.notifications: la safata d'entrada de cada usuari (només lectura al xat).
--    - Canvis d'estat d'un encàrrec i encàrrecs nous: a Pau (admin) i als clients del projecte, menys a qui ha fet el canvi.
--    - Sol·licituds de client noves (formulari de Contacte): a Pau, que les pot acceptar des del mateix xat.
-- 2. Esborrar un client ja no esborra els projectes on era el client principal (abans hi havia "on delete cascade").
-- 3. public.delete_client(): Pau esborra un client i el seu compte deixa de tenir accés a l'àrea.

-- 1. Notificacions
create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('order_status', 'order_new', 'request')),
  project_id  uuid references public.projects (id) on delete cascade,
  order_id    uuid references public.orders (id) on delete set null,
  request_id  uuid references public.contact_requests (id) on delete set null,
  data        jsonb not null default '{}'::jsonb,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
drop policy if exists "notifications: cadascú les seves" on public.notifications;
create policy "notifications: cadascú les seves" on public.notifications
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
-- Ningú no en crea des de la web: les creen els triggers. Només es poden llegir, marcar com a llegides i esborrar.
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Encàrrecs: nous i canvis d'estat.
create or replace function public.notify_order()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  ptitle text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return null;
  end if;
  select title into ptitle from public.projects where id = new.project_id;
  insert into public.notifications (user_id, kind, project_id, order_id, data)
  select r.u,
         case when tg_op = 'INSERT' then 'order_new' else 'order_status' end,
         new.project_id, new.id,
         jsonb_build_object(
           'title', new.title, 'project', ptitle,
           'from', case when tg_op = 'UPDATE' then old.status::text end, 'to', new.status::text,
           'due_date', new.due_date, 'due_time', new.due_time)
  from (
    select a.user_id as u from public.admins a
    union
    select c.user_id from public.project_clients pc join public.clients c on c.id = pc.client_id
    where pc.project_id = new.project_id and c.user_id is not null
  ) r
  where r.u is distinct from actor;
  return null;
end $$;
drop trigger if exists orders_notify on public.orders;
create trigger orders_notify after insert or update of status on public.orders
  for each row execute function public.notify_order();

-- Sol·licituds de client noves (formulari de Contacte).
create or replace function public.notify_contact_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, kind, request_id, data)
  select a.user_id, 'request', new.id, jsonb_build_object('name', new.name, 'services', to_jsonb(new.services))
  from public.admins a;
  return null;
end $$;
drop trigger if exists contact_requests_notify on public.contact_requests;
create trigger contact_requests_notify after insert on public.contact_requests
  for each row execute function public.notify_contact_request();

revoke execute on function public.notify_order(), public.notify_contact_request() from public, anon, authenticated;

-- Les sol·licituds que ja hi havia i encara no s'han fet també surten a les notificacions.
insert into public.notifications (user_id, kind, request_id, data, created_at)
select a.user_id, 'request', r.id, jsonb_build_object('name', r.name, 'services', to_jsonb(r.services)), r.created_at
from public.contact_requests r cross join public.admins a
where r.status = 'new'
  and not exists (select 1 from public.notifications n where n.request_id = r.id and n.user_id = a.user_id);

-- Avisos en directe (Realtime respecta l'RLS: cadascú només rep les seves).
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;

-- 2. Esborrar un client no esborra els seus projectes: queden sense client principal.
alter table public.projects drop constraint if exists projects_client_id_fkey;
alter table public.projects add constraint projects_client_id_fkey
  foreign key (client_id) references public.clients (id) on delete set null;

-- 3. Esborrar un client (només admin). Es treu de tots els projectes i el seu compte, si en té,
--    ja no pot entrar a l'àrea de clients (la seva sol·licitud queda com a rebutjada).
create or replace function public.delete_client(client uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if not public.is_admin() then
    raise exception 'només l''admin pot esborrar clients' using errcode = '42501';
  end if;
  update public.projects set client_id = null where client_id = client;
  delete from public.clients where id = client returning user_id into u;
  if u is not null then
    update public.signup_requests set status = 'rejected', decided_at = now(), client_id = null where user_id = u;
  end if;
end $$;
revoke execute on function public.delete_client(uuid) from public, anon;
grant execute on function public.delete_client(uuid) to authenticated;

-- Realtime per a la llista de clients del perfil.
do $$ begin
  alter publication supabase_realtime add table public.clients;
exception when duplicate_object then null; end $$;
