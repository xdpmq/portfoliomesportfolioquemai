-- Xat per projecte: missatges en temps real, referències (fitxers) i aprovació d'entregues.
-- Depèn de les migracions de login i projectes: public.projects, public.orders,
-- public.is_admin() i public.can_access_project(uuid).

create table public.project_messages (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  order_id     uuid references public.orders(id) on delete set null,
  author_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null default 'text' check (kind in ('text', 'reference', 'delivery')),
  body        text not null default '' check (char_length(body) <= 4000),
  -- Fitxers adjunts: [{ "path": "<project_id>/<uuid>-nom.png", "name": "nom.png", "size": 1234, "type": "image/png" }]
  files       jsonb not null default '[]'::jsonb check (jsonb_typeof(files) = 'array'),
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  -- Un missatge ha de dir alguna cosa o portar algun fitxer; una entrega sempre porta fitxers.
  check (body <> '' or jsonb_array_length(files) > 0),
  check (kind <> 'delivery' or jsonb_array_length(files) > 0)
);

create index project_messages_project_created on public.project_messages (project_id, created_at);
create index project_messages_order on public.project_messages (order_id) where order_id is not null;

alter table public.project_messages enable row level security;

create policy "llegir missatges del projecte" on public.project_messages
  for select to authenticated
  using (public.can_access_project(project_id));

-- Tothom amb accés escriu text i referències com a ell mateix; només l'admin publica entregues.
-- Ningú no pot inserir un missatge ja aprovat.
create policy "escriure missatges al projecte" on public.project_messages
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.can_access_project(project_id)
    and approved_at is null and approved_by is null
    and (kind <> 'delivery' or public.is_admin())
    and (order_id is null or exists (select 1 from public.orders t where t.id = order_id and t.project_id = project_messages.project_id))
  );

-- No hi ha polítiques d'update ni delete per a clients: l'aprovació passa per approve_delivery().
create policy "admin esborra missatges" on public.project_messages
  for delete to authenticated
  using (public.is_admin());

-- El client (o l'admin) dona l'OK a una entrega. Si està lligada a un encàrrec en revisió,
-- el passa a 'delivered' (el trigger de orders hi posa delivered_at).
create or replace function public.approve_delivery(message_id uuid)
returns public.project_messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.project_messages;
begin
  select * into m from public.project_messages where id = message_id for update;
  if m.id is null or not public.can_access_project(m.project_id) then
    raise exception 'missatge no trobat' using errcode = 'P0002';
  end if;
  if m.kind <> 'delivery' then
    raise exception 'aquest missatge no és una entrega' using errcode = '22023';
  end if;
  if m.approved_at is null then
    update public.project_messages
       set approved_at = now(), approved_by = auth.uid()
     where id = m.id
     returning * into m;
    if m.order_id is not null then
      update public.orders set status = 'delivered'
       where id = m.order_id and status = 'review';
    end if;
  end if;
  return m;
end;
$$;

revoke all on function public.approve_delivery(uuid) from public, anon;
grant execute on function public.approve_delivery(uuid) to authenticated;

-- Quan l'admin publica una entrega lligada a un encàrrec, l'encàrrec passa a 'review'.
create or replace function public.delivery_to_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.orders set status = 'review'
   where id = new.order_id and status in ('pending', 'in_progress');
  return new;
end;
$$;

revoke all on function public.delivery_to_review() from public, anon, authenticated;

create trigger project_messages_delivery_to_review
  after insert on public.project_messages
  for each row when (new.kind = 'delivery' and new.order_id is not null)
  execute function public.delivery_to_review();

-- Temps real: els canvis (nous missatges i aprovacions) arriben als navegadors subscrits.
-- Realtime aplica les mateixes polítiques RLS de lectura a cada subscriptor.
alter publication supabase_realtime add table public.project_messages;

-- Fitxers: bucket privat, una carpeta per projecte (<project_id>/...).
insert into storage.buckets (id, name, public, file_size_limit)
values ('project-files', 'project-files', false, 52428800)
on conflict (id) do nothing;

create policy "llegir fitxers del projecte" on storage.objects
  for select to authenticated
  using (
    -- CASE perquè el cast a uuid no falli amb fitxers d'altres buckets.
    case when bucket_id = 'project-files'
              and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         then public.can_access_project(((storage.foldername(name))[1])::uuid)
         else false end
  );

create policy "pujar fitxers al projecte" on storage.objects
  for insert to authenticated
  with check (
    -- CASE perquè el cast a uuid no falli amb fitxers d'altres buckets.
    case when bucket_id = 'project-files'
              and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         then public.can_access_project(((storage.foldername(name))[1])::uuid)
         else false end
  );

create policy "admin esborra fitxers" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-files' and public.is_admin());
