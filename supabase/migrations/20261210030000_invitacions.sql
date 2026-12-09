-- Invitacions: la pàgina de crear compte (/clients/registre.html) només funciona amb un enllaç
-- que Pau genera en acceptar una petició del formulari de Contacte. Qui crea el compte amb
-- l'enllaç entra directament com a client, sense haver d'esperar cap aprovació.
-- Un compte creat sense enllaç (per exemple cridant l'API directament) continua quedant pendent.

create table if not exists public.invites (
  token       uuid primary key default gen_random_uuid(),
  request_id  uuid unique references public.contact_requests (id) on delete set null,
  name        text not null default '' check (length(name) <= 120),
  email       text check (email is null or length(email) <= 200),
  created_at  timestamptz not null default now(),
  used_at     timestamptz,
  user_id     uuid references auth.users (id) on delete set null
);
alter table public.invites enable row level security;
drop policy if exists "invites: admin todo" on public.invites;
create policy "invites: admin todo" on public.invites
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.invites from anon, authenticated;
grant select, delete on public.invites to authenticated;
grant insert (request_id, name, email) on public.invites to authenticated;

-- La pàgina de registre comprova l'enllaç: torna el nom i el correu per omplir-los, o res si no val.
create or replace function public.invite_info(invite uuid)
returns table (name text, email text)
language sql stable security definer set search_path = '' as $$
  select i.name, i.email from public.invites i where i.token = invite and i.used_at is null;
$$;
revoke execute on function public.invite_info(uuid) from public;
grant execute on function public.invite_info(uuid) to anon, authenticated;

-- Compte nou: amb una invitació vàlida (metadades 'invite'), client directament; si no, sol·licitud pendent.
create or replace function public.on_new_account()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  nm text := left(trim(coalesce(meta ->> 'name', '')), 120);
  inv public.invites;
  c uuid;
begin
  if exists (select 1 from public.admins where user_id = new.id) then
    return new;
  end if;
  if coalesce(meta ->> 'invite', '') ~ '^[0-9a-fA-F-]{36}$' then
    select * into inv from public.invites
     where token = (meta ->> 'invite')::uuid and used_at is null for update;
  end if;
  if inv.token is not null then
    select id into c from public.clients where email = lower(new.email) and user_id is null limit 1;
    if c is null then
      insert into public.clients (name, email)
      values (coalesce(nullif(nm, ''), nullif(inv.name, ''), split_part(new.email, '@', 1)), lower(new.email))
      returning id into c;
    end if;
    update public.clients set user_id = new.id where id = c;
    insert into public.signup_requests (user_id, email, name, status, client_id, decided_at)
    values (new.id, lower(new.email), nm, 'approved', c, now())
    on conflict (user_id) do nothing;
    update public.invites set used_at = now(), user_id = new.id where token = inv.token;
  else
    insert into public.signup_requests (user_id, email, name, company, message)
    values (
      new.id, lower(new.email), nm,
      nullif(left(trim(coalesce(meta ->> 'company', '')), 120), ''),
      nullif(left(trim(coalesce(meta ->> 'message', '')), 2000), '')
    )
    on conflict (user_id) do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.on_new_account() from public, anon, authenticated;
