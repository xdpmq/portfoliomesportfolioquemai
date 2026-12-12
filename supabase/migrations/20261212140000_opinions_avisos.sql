-- Opinions: una per usuari, editable des del perfil, i avisos a Pau. Es pot tornar a executar sense problemes.
-- 1. Cada usuari només pot enviar una opinió (les que ja hi havia es queden). La pot veure i editar des del perfil;
--    cada edició d'un client la torna a deixar pendent fins que Pau la publiqui de nou.
-- 2. Cada opinió nova o editada arriba a Pau al xat de Notificacions (i, per tant, com a push: notifications_push).

-- 1. Una per usuari, i edicions
alter table public.testimonials add column if not exists updated_at timestamptz;

create or replace function public.testimonials_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if exists (select 1 from public.testimonials t where t.user_id = new.user_id) then
      raise exception 'ja has enviat una opinió' using errcode = '23505';
    end if;
    return new;
  end if;
  -- Edició del text (o del nom, la funció o la valoració)
  if (new.name, new.role, new.rating, new.body) is distinct from (old.name, old.role, old.rating, old.body) then
    new.updated_at := now();
    if not public.is_admin() then new.approved := false; end if;
  end if;
  -- Només Pau pot publicar o amagar.
  if new.approved is distinct from old.approved and not public.is_admin() then
    new.approved := old.approved;
  end if;
  return new;
end $$;
revoke execute on function public.testimonials_guard() from public, anon, authenticated;
drop trigger if exists testimonials_guard on public.testimonials;
create trigger testimonials_guard before insert or update on public.testimonials
  for each row execute function public.testimonials_guard();

drop policy if exists "testimonials: cadascú veu la seva" on public.testimonials;
drop policy if exists "testimonials: cadascú edita la seva" on public.testimonials;
create policy "testimonials: cadascú veu la seva" on public.testimonials
  for select to authenticated using (user_id = (select auth.uid()));
create policy "testimonials: cadascú edita la seva" on public.testimonials
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant update (name, role, rating, body, lang) on public.testimonials to authenticated;

-- 2. Avisos a Pau
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('order_status', 'order_new', 'request', 'review_new', 'review_edit'));
alter table public.notifications add column if not exists testimonial_id uuid references public.testimonials (id) on delete set null;

create or replace function public.notify_testimonial()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.name, new.role, new.rating, new.body) is not distinct from (old.name, old.role, old.rating, old.body) then
    return null;
  end if;
  insert into public.notifications (user_id, kind, testimonial_id, data)
  select a.user_id, case when tg_op = 'INSERT' then 'review_new' else 'review_edit' end, new.id,
         jsonb_build_object('name', new.name, 'role', new.role, 'rating', new.rating, 'body', left(new.body, 300))
  from public.admins a
  where a.user_id is distinct from (select auth.uid());
  return null;
end $$;
revoke execute on function public.notify_testimonial() from public, anon, authenticated;
drop trigger if exists testimonials_notify on public.testimonials;
create trigger testimonials_notify after insert or update of name, role, rating, body on public.testimonials
  for each row execute function public.notify_testimonial();
