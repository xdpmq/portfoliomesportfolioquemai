-- Tablero de encargos: tipos (etiquetas), imágenes por encargo, solicitudes de los clientes
-- y edición del título y el briefing (orders.description) después de crear el encargo.

-- 1. Tipos de encargo. Cualquiera con acceso puede crear uno nuevo desde la ventana del encargo.
create table public.order_types (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 40),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index order_types_name_key on public.order_types (lower(trim(name)));
insert into public.order_types (name, created_by) values
  ('Miniatura', null), ('Cartel', null), ('Logo', null), ('Header', null);
alter table public.order_types enable row level security;
create policy "order_types: leer con sesión" on public.order_types
  for select to authenticated using (true);
create policy "order_types: crear con acceso" on public.order_types
  for insert to authenticated
  with check (created_by = (select auth.uid())
    and ((select public.is_admin()) or exists (select 1 from public.clients where user_id = (select auth.uid()))));
create policy "order_types: admin borra" on public.order_types
  for delete to authenticated using ((select public.is_admin()));
revoke all on public.order_types from anon;
revoke insert, update on public.order_types from authenticated;
grant insert (name) on public.order_types to authenticated;

alter table public.orders add column type_id uuid references public.order_types (id) on delete set null;
create index orders_type_id_idx on public.orders (type_id);

-- 2. Solicitudes: lo que pide un cliente entra como 'requested' hasta que Pau lo acepta.
drop policy "orders: el cliente pide encargos nuevos" on public.orders;
create policy "orders: el cliente pide encargos nuevos" on public.orders
  for insert to authenticated
  with check (public.can_access_project(project_id) and status = 'requested' and created_by = (select auth.uid()));
alter table public.orders alter column status set default 'requested';
grant insert (type_id) on public.orders to authenticated;

-- 3. El cliente puede editar el título, el briefing y el tipo de sus encargos (no el estado ni la fecha).
create policy "orders: el cliente edita los suyos" on public.orders
  for update to authenticated
  using (public.can_access_project(project_id) and status not in ('delivered', 'rejected'))
  with check (public.can_access_project(project_id));

create or replace function public.orders_client_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Solo vigila las peticiones directas de la web (rol authenticated) de quien no es admin.
  -- Las funciones security definer (approve_delivery, triggers del chat) corren como su dueño.
  if current_user = 'authenticated' and not public.is_admin() then
    if new.project_id is distinct from old.project_id or new.status is distinct from old.status
       or new.due_date is distinct from old.due_date or new.created_by is distinct from old.created_by then
      raise exception 'solo puedes cambiar el título, el briefing y el tipo' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger orders_client_guard before update on public.orders
  for each row execute function public.orders_client_guard();
revoke execute on function public.orders_client_guard() from public, anon, authenticated;

-- 4. Imágenes de cada encargo. El archivo va al bucket project-files (del chat), en
--    <project_id>/orders/<order_id>/..., así que las políticas de Storage por proyecto ya lo cubren.
--    kind: 'reference' (referencias, las puede subir el cliente) o 'work' (bocetos y entregas de Pau).
create table public.order_files (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  path text not null unique,
  name text not null default '',
  kind text not null default 'reference' check (kind in ('reference', 'work')),
  uploaded_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index order_files_order_id_idx on public.order_files (order_id);
alter table public.order_files enable row level security;

create or replace function public.order_project(o uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select project_id from public.orders where id = o;
$$;
revoke execute on function public.order_project(uuid) from public, anon;
grant execute on function public.order_project(uuid) to authenticated;

create policy "order_files: ver" on public.order_files
  for select to authenticated using (public.can_access_project(public.order_project(order_id)));
create policy "order_files: subir" on public.order_files
  for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and public.can_access_project(public.order_project(order_id))
    and path like public.order_project(order_id)::text || '/orders/' || order_id::text || '/%'
    and (kind = 'reference' or (select public.is_admin()))
  );
create policy "order_files: borrar" on public.order_files
  for delete to authenticated
  using ((select public.is_admin()) or (uploaded_by = (select auth.uid()) and kind = 'reference'));
revoke all on public.order_files from anon;
revoke update on public.order_files from authenticated;

-- Quien subió un archivo puede borrarlo de Storage (el admin ya podía borrar cualquiera).
create policy "borrar mis fitxers del projecte" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-files' and owner_id = (select auth.uid())::text);

-- 5. Cambios en directo en el tablero (Realtime respeta la RLS).
alter publication supabase_realtime add table public.orders, public.order_files;

-- 6. El cliente revisa un encargo en "En revisión": lo aprueba (pasa a entregado) o pide cambios (vuelve a en curso).
create or replace function public.review_order(order_id uuid, approve boolean)
returns public.orders language plpgsql security definer set search_path = '' as $$
declare r public.orders;
begin
  select * into r from public.orders o where o.id = review_order.order_id for update;
  if r.id is null or not public.can_access_project(r.project_id) then
    raise exception 'encargo no encontrado' using errcode = '42501';
  end if;
  if r.status <> 'review' then
    raise exception 'el encargo no está en revisión' using errcode = '22023';
  end if;
  update public.orders o set status = case when approve then 'delivered' else 'in_progress' end::public.order_status
    where o.id = r.id returning * into r;
  return r;
end $$;
revoke execute on function public.review_order(uuid, boolean) from public, anon;
grant execute on function public.review_order(uuid, boolean) to authenticated;
