-- Notificacions push (l'app instal·lada al mòbil o a l'ordinador). Es pot tornar a executar sense problemes.
-- 1. public.push_subscriptions: els dispositius de cada usuari que han activat les notificacions (perfil).
-- 2. public.push_claim(): la funció "push" (supabase/functions/push) hi demana a qui ha d'enviar cada avís i amb quin text.
--    Cada avís només s'envia un cop (public.push_sent) i només si és recent, encara que algú cridi la funció a mà.
-- 3. Triggers: cada notificació nova (xat de Notificacions) i cada missatge nou d'un xat de projecte
--    criden la funció "push" amb pg_net. Si falla, el missatge o la notificació es desen igualment.

create extension if not exists pg_net;

-- 1. Subscripcions
create table if not exists public.push_subscriptions (
  endpoint    text primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  p256dh      text not null,
  auth        text not null,
  lang        text not null default 'ca' check (lang in ('ca', 'es', 'en')),
  user_agent  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
drop policy if exists "push_subscriptions: cadascú les seves" on public.push_subscriptions;
create policy "push_subscriptions: cadascú les seves" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
-- Des de la web només es llegeixen; es desen i s'esborren amb les funcions d'aquí sota.
revoke all on public.push_subscriptions from anon, authenticated;
grant select on public.push_subscriptions to authenticated;

-- Desa (o passa a l'usuari actual) la subscripció d'aquest dispositiu. Un mateix mòbil pot canviar de compte.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_lang text default 'ca', p_user_agent text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'cal iniciar sessió' using errcode = '42501';
  end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then
    raise exception 'subscripció no vàlida' using errcode = '22023';
  end if;
  insert into public.push_subscriptions as s (endpoint, user_id, p256dh, auth, lang, user_agent)
  values (p_endpoint, (select auth.uid()), p_p256dh, p_auth,
          case when p_lang in ('ca', 'es', 'en') then p_lang else 'ca' end, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        lang = excluded.lang, user_agent = excluded.user_agent, updated_at = now();
end $$;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions s where s.endpoint = p_endpoint and s.user_id = (select auth.uid());
$$;

revoke execute on function public.save_push_subscription(text, text, text, text, text), public.delete_push_subscription(text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text, text), public.delete_push_subscription(text) to authenticated;

-- 2. A qui s'envia cada avís
create table if not exists public.push_sent (
  source  text not null,
  id      uuid not null,
  sent_at timestamptz not null default now(),
  primary key (source, id)
);
alter table public.push_sent enable row level security;
revoke all on public.push_sent from anon, authenticated;

-- Torna una fila per dispositiu que ha de rebre l'avís, amb les dades per escriure'n el text.
-- Només la primera crida per a cada avís torna files; si l'avís té més de 10 minuts, cap.
create or replace function public.push_claim(src text, rid uuid)
returns table (endpoint text, p256dh text, auth text, lang text, kind text,
               project_id uuid, project text, order_id uuid, data jsonb, author text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if src not in ('notifications', 'project_messages') then return; end if;
  insert into public.push_sent (source, id) values (src, rid) on conflict do nothing;
  if not found then return; end if;
  delete from public.push_sent where sent_at < now() - interval '2 days';

  if src = 'notifications' then
    return query
      select s.endpoint, s.p256dh, s.auth, s.lang, n.kind, n.project_id, p.title, n.order_id, n.data, null::text
      from public.notifications n
      join public.push_subscriptions s on s.user_id = n.user_id
      left join public.projects p on p.id = n.project_id
      where n.id = rid and n.created_at > now() - interval '10 minutes';
  else
    return query
      with m as (
        select * from public.project_messages where id = rid and created_at > now() - interval '10 minutes'
      ), r as (
        select a.user_id as u from public.admins a
        union
        select c.user_id from m join public.project_clients pc on pc.project_id = m.project_id
          join public.clients c on c.id = pc.client_id where c.user_id is not null
      )
      select s.endpoint, s.p256dh, s.auth, s.lang, 'message'::text, m.project_id, p.title, m.order_id,
             jsonb_build_object('body', m.body, 'kind', m.kind, 'file', m.files -> 0 ->> 'name'),
             coalesce(
               nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
               (select c.name from public.clients c where c.user_id = m.author_id limit 1),
               'pmq')
      from m
      join r on r.u is distinct from m.author_id
      join public.push_subscriptions s on s.user_id = r.u
      left join public.projects p on p.id = m.project_id
      left join auth.users u on u.id = m.author_id;
  end if;
end $$;
revoke execute on function public.push_claim(text, uuid) from public, anon, authenticated;
grant execute on function public.push_claim(text, uuid) to service_role;
grant select, delete on public.push_subscriptions to service_role;

-- 3. Triggers que avisen la funció "push"
create or replace function public.push_dispatch()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform net.http_post(
      url := 'https://mybpxhhpuptovfudjdky.supabase.co/functions/v1/push',
      body := jsonb_build_object('table', tg_table_name, 'id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 10000);
  exception when others then
    raise warning 'push: %', sqlerrm;
  end;
  return null;
end $$;
revoke execute on function public.push_dispatch() from public, anon, authenticated;

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row execute function public.push_dispatch();

drop trigger if exists project_messages_push on public.project_messages;
create trigger project_messages_push after insert on public.project_messages
  for each row execute function public.push_dispatch();
