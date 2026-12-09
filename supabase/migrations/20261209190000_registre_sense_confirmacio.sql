-- Registre sense confirmació de correu.
-- Amb "Confirm email" desactivat a Supabase, qualsevol pot crear un compte amb un correu que no és seu.
-- Per això cap compte no s'enllaça sol amb un client ni es fa admin pel correu:
-- tots els comptes nous creen una sol·licitud i només Pau, en acceptar-la, els dona accés.

-- Fora l'enllaç automàtic compte ↔ client per correu (en registrar-se o en donar d'alta un client).
drop trigger if exists link_client_on_signup on auth.users;
drop trigger if exists link_client_on_save on public.clients;
drop function if exists public.link_client_on_signup();
drop function if exists public.link_client_on_save();

-- Fora els admins per correu: l'admin s'afegeix a mà a public.admins.
drop table if exists public.admin_emails;

-- Tot compte nou (que no sigui ja admin) crea una sol·licitud pendent.
create or replace function public.on_new_account()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if not exists (select 1 from public.admins where user_id = new.id) then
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

-- En acceptar: si Pau ja tenia aquest client donat d'alta (mateix correu i sense compte), s'hi enllaça;
-- si no, es crea. El compte queda enllaçat directament.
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
    select id into c from public.clients where email = r.email and user_id is null limit 1;
    if c is null then
      insert into public.clients (name, email, company)
      values (coalesce(nullif(r.name, ''), split_part(r.email, '@', 1)), r.email, r.company)
      returning id into c;
    end if;
    update public.clients set user_id = r.user_id where id = c;
    update public.signup_requests set status = 'approved', client_id = c, decided_at = now()
     where id = r.id returning * into r;
  else
    update public.signup_requests set status = 'rejected', decided_at = now()
     where id = r.id returning * into r;
  end if;
  return r;
end $$;
