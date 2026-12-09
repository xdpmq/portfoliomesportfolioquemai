-- Registre de clients nous amb aprovació manual, i login amb correu i contrasenya.
--
-- 1. Un client nou omple /clients/registre.html: es crea el seu compte (correu + contrasenya)
--    i una sol·licitud 'pending' a public.signup_requests.
-- 2. Pau la veu al tauler i l'accepta (es crea la fila de public.clients enllaçada al compte)
--    o la rebutja. Fins aleshores el compte no veu res: tot l'accés passa per public.clients.
-- 3. Els correus de public.admin_emails es fan admin sols quan creen el compte.

-- Correus que són admin. S'omple a mà des de l'editor SQL:
--   insert into public.admin_emails (email) values ('el-teu@correu');
create table public.admin_emails (
  email text primary key check (email = lower(trim(email)))
);
alter table public.admin_emails enable row level security; -- sense polítiques: només el servidor

create table public.signup_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid unique references auth.users (id) on delete cascade,
  email       text not null,
  name        text not null default '',
  company     text,
  message     text,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  client_id   uuid references public.clients (id) on delete set null,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create index signup_requests_pending on public.signup_requests (created_at) where status = 'pending';
alter table public.signup_requests enable row level security;

create policy "signup_requests: admin llegeix" on public.signup_requests
  for select to authenticated using ((select public.is_admin()));
create policy "signup_requests: cadascú veu la seva" on public.signup_requests
  for select to authenticated using (user_id = (select auth.uid()));
-- Ningú no hi escriu directament: les crea el trigger i les decideix decide_signup().
revoke insert, update, delete on public.signup_requests from anon, authenticated;
revoke all on public.signup_requests, public.admin_emails from anon;

-- Seguretat: un compte només s'enllaça amb un client quan ha confirmat el correu.
-- Així ningú no pot registrar-se amb el correu d'un client que encara no ha entrat i veure'n les dades.
create or replace function public.link_client_on_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null then
    update public.clients set user_id = new.id
    where user_id is null and email = lower(new.email);
  end if;
  return new;
end $$;
drop trigger if exists link_client_on_signup on auth.users;
create trigger link_client_on_signup after insert or update of email_confirmed_at on auth.users
  for each row execute function public.link_client_on_signup();

create or replace function public.link_client_on_save()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email or tg_op = 'INSERT' then
    new.user_id := (select id from auth.users
                    where lower(email) = new.email and email_confirmed_at is not null limit 1);
  end if;
  return new;
end $$;

-- Quan es crea un compte: admin si el correu és a admin_emails; si no, i no és ja un client
-- que Pau havia donat d'alta, sol·licitud pendent amb les dades del formulari.
create or replace function public.on_new_account()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if exists (select 1 from public.admin_emails where email = lower(new.email)) then
    insert into public.admins (user_id) values (new.id) on conflict do nothing;
  elsif not exists (select 1 from public.clients where email = lower(new.email)) then
    insert into public.signup_requests (user_id, email, name, company, message)
    values (
      new.id, lower(new.email),
      left(trim(coalesce(meta ->> 'name', '')), 120),
      nullif(left(trim(coalesce(meta ->> 'company', '')), 120), ''),
      nullif(left(trim(coalesce(meta ->> 'message', '')), 2000), '')
    )
    on conflict (user_id) do nothing;
  end if;
  return new;
end $$;
create trigger on_new_account after insert on auth.users
  for each row execute function public.on_new_account();

-- Pau accepta o rebutja una sol·licitud.
create or replace function public.decide_signup(request_id uuid, accept boolean)
returns public.signup_requests
language plpgsql security definer set search_path = '' as $$
declare
  r public.signup_requests;
  c uuid;
begin
  if not public.is_admin() then
    raise exception 'només l''admin' using errcode = '42501';
  end if;
  select * into r from public.signup_requests where id = request_id for update;
  if r.id is null then
    raise exception 'sol·licitud no trobada' using errcode = 'P0002';
  end if;
  if accept then
    select id into c from public.clients where email = r.email;
    if c is null then
      insert into public.clients (name, email, company)
      values (coalesce(nullif(r.name, ''), split_part(r.email, '@', 1)), r.email, r.company)
      returning id into c;
    end if;
    -- El compte ja existeix (el va crear el registre): l'enllacem si ha confirmat el correu.
    -- Si encara no l'ha confirmat, link_client_on_signup ho farà quan el confirmi.
    update public.clients cl set user_id = u.id
      from auth.users u
     where cl.id = c and cl.user_id is null and u.id = r.user_id and u.email_confirmed_at is not null;
    update public.signup_requests set status = 'approved', client_id = c, decided_at = now()
     where id = r.id returning * into r;
  else
    update public.signup_requests set status = 'rejected', decided_at = now()
     where id = r.id returning * into r;
  end if;
  return r;
end $$;

-- Estat de qui ha entrat: 'admin', 'client', 'pending', 'rejected' o 'none'.
create or replace function public.my_status()
returns text
language sql stable security definer set search_path = '' as $$
  select case
    when public.is_admin() then 'admin'
    when exists (select 1 from public.clients where user_id = (select auth.uid())) then 'client'
    else coalesce((select status from public.signup_requests where user_id = (select auth.uid())), 'none')
  end;
$$;

revoke execute on function public.on_new_account() from public, anon, authenticated;
revoke execute on function public.decide_signup(uuid, boolean), public.my_status() from public, anon;
grant execute on function public.decide_signup(uuid, boolean), public.my_status() to authenticated;


-- Les sol·licituds noves apareixen en directe al tauler de Pau (Realtime respecta l'RLS).
alter publication supabase_realtime add table public.signup_requests;
