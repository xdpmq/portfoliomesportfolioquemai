-- Prova local de la migració del xat (Postgres 16+): stub de Supabase i del contracte de projectes,
-- després supabase/migrations/20261209170000_xat_projecte.sql, després xat_projecte_test.sql.

create extension if not exists pgcrypto;

create schema auth; create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
create schema storage;
create table storage.buckets(id text primary key, name text, public bool, file_size_limit bigint);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
grant usage on schema storage to authenticated; grant select, insert, delete on storage.objects to authenticated;
create publication supabase_realtime;
grant usage on schema public to authenticated, anon;
alter default privileges in schema public grant all on tables to authenticated, anon;
-- Contracte del fil de projectes
create table public.admins(user_id uuid primary key);
create table public.clients(id uuid primary key default gen_random_uuid(), name text, email text, user_id uuid references auth.users);
create type public.order_status as enum ('pending','in_progress','review','delivered');
create table public.projects(id uuid primary key default gen_random_uuid(), client_id uuid references public.clients, title text);
create table public.orders(id uuid primary key default gen_random_uuid(), project_id uuid references public.projects, title text, status public.order_status not null default 'pending', delivered_at timestamptz);
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.admins where user_id = auth.uid()) $$;
create function public.can_access_project(p uuid) returns boolean language sql stable security definer set search_path='' as $$
  select public.is_admin() or exists(select 1 from public.projects pr join public.clients c on c.id = pr.client_id where pr.id = p and c.user_id = auth.uid()) $$;
alter table public.orders enable row level security;
create policy r on public.orders for select to authenticated using (public.can_access_project(project_id));
