-- Clientes, proyectos y encargos.
-- Pau (admin) lo ve y lo edita todo. Cada cliente entra con su correo y solo ve lo suyo:
-- sus proyectos y sus encargos. Un cliente también puede pedir un encargo nuevo (queda "pendiente").

-- Quién es admin. Se añade a mano desde el SQL editor de Supabase:
--   insert into public.admins (user_id) select id from auth.users where email = 'tu@correo';
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

create policy "admins: el admin se ve a sí mismo" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

-- Clientes. user_id se rellena solo cuando el cliente entra por primera vez con ese correo.
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  email text check (email is null or email = lower(trim(email))),
  company text,
  notes text,
  user_id uuid unique references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index clients_email_key on public.clients (email) where email is not null;

create type public.project_status as enum ('active', 'paused', 'done');

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  description text,
  status public.project_status not null default 'active',
  created_at timestamptz not null default now()
);
create index projects_client_id_idx on public.projects (client_id);

create type public.order_status as enum ('pending', 'in_progress', 'review', 'delivered');

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  description text,
  status public.order_status not null default 'pending',
  due_date date,
  delivered_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_project_id_idx on public.orders (project_id);
create index orders_status_due_idx on public.orders (status, due_date);

-- Fechas automáticas: updated_at siempre, delivered_at al pasar a "entregado".
create or replace function public.orders_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status = 'delivered' and (tg_op = 'INSERT' or old.status is distinct from 'delivered') then
    new.delivered_at := now();
  elsif new.status <> 'delivered' then
    new.delivered_at := null;
  end if;
  return new;
end $$;
create trigger orders_touch before insert or update on public.orders
  for each row execute function public.orders_touch();

-- ¿Puede ver este proyecto quien ha entrado? (admin, o el cliente del proyecto).
-- También la usa el chat de cada proyecto.
create or replace function public.can_access_project(p uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1 from public.projects pr join public.clients c on c.id = pr.client_id
    where pr.id = p and c.user_id = (select auth.uid())
  );
$$;

-- Permisos (RLS). Sin sesión no se ve nada.
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.orders enable row level security;

create policy "clients: admin todo" on public.clients
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "clients: el cliente se ve a sí mismo" on public.clients
  for select to authenticated using (user_id = (select auth.uid()));

create policy "projects: admin todo" on public.projects
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "projects: el cliente ve los suyos" on public.projects
  for select to authenticated using (public.can_access_project(id));

create policy "orders: admin todo" on public.orders
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "orders: el cliente ve los suyos" on public.orders
  for select to authenticated using (public.can_access_project(project_id));
create policy "orders: el cliente pide encargos nuevos" on public.orders
  for insert to authenticated
  with check (public.can_access_project(project_id) and status = 'pending' and created_by = (select auth.uid()));

-- El cliente solo puede crear encargos con título, descripción y fecha; el resto lo pone la base.
revoke insert, update, delete on public.orders from authenticated;
grant insert (project_id, title, description, due_date, status) on public.orders to authenticated;
grant update, delete on public.orders to authenticated; -- update/delete: la RLS solo deja al admin
revoke all on public.clients, public.projects, public.orders, public.admins from anon;

-- Enlazar cliente y cuenta por correo, en los dos sentidos:
-- cuando alguien se registra, y cuando Pau da de alta un cliente con un correo que ya tiene cuenta.
create or replace function public.link_client_on_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.clients set user_id = new.id
  where user_id is null and email = lower(new.email);
  return new;
end $$;
create trigger link_client_on_signup after insert on auth.users
  for each row execute function public.link_client_on_signup();

create or replace function public.link_client_on_save()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email or tg_op = 'INSERT' then
    new.user_id := (select id from auth.users where lower(email) = new.email limit 1);
  end if;
  return new;
end $$;
create trigger link_client_on_save before insert or update of email on public.clients
  for each row execute function public.link_client_on_save();

-- Las funciones internas no se llaman desde la web.
revoke execute on function public.link_client_on_signup(), public.link_client_on_save(), public.orders_touch() from public, anon, authenticated;
revoke execute on function public.is_admin(), public.can_access_project(uuid) from public, anon;
grant execute on function public.is_admin(), public.can_access_project(uuid) to authenticated;
