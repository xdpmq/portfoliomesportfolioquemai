-- Avís quan t'afegeixen a un projecte, i nom de qui escriu a les push del xat. Es pot tornar a executar sense problemes.
-- 1. Cada cop que algú entra a un projecte (public.project_clients), li arriba un avís al xat de Notificacions
--    (i, per tant, també com a push: notifications_push). No el rep qui l'ha afegit, si és ell mateix.
-- 2. public.push_claim(): el nom de qui envia un missatge és el mateix que es veu al xat
--    (el de la fitxa de client; a Pau, "Pau" si no té nom al perfil).

-- 1. Avís de projecte nou
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('order_status', 'order_new', 'request', 'review_new', 'review_edit', 'project_added'));

create or replace function public.notify_project_client()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, kind, project_id, data)
  select c.user_id, 'project_added', new.project_id, jsonb_build_object('project', p.title)
  from public.clients c
  join public.projects p on p.id = new.project_id
  where c.id = new.client_id
    and c.user_id is not null
    and c.user_id is distinct from (select auth.uid());
  return null;
end $$;
revoke execute on function public.notify_project_client() from public, anon, authenticated;
drop trigger if exists project_clients_notify on public.project_clients;
create trigger project_clients_notify after insert on public.project_clients
  for each row execute function public.notify_project_client();

-- 2. Nom de qui envia (push dels xats de projecte)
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
               (select nullif(trim(c.name), '') from public.clients c where c.user_id = m.author_id limit 1),
               nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
               (select 'Pau'::text from public.admins a where a.user_id = m.author_id),
               nullif(split_part(u.email, '@', 1), ''),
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
