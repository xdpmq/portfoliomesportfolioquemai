-- Hora d'entrega dels encàrrecs. Quan un client demana un encàrrec, la data i l'hora d'entrega són obligatòries.
-- Després només les canvia en Pau (admin). Es pot tornar a executar sense problemes.

alter table public.orders add column if not exists due_time time;
grant insert (due_time) on public.orders to authenticated;

-- El client ha de posar data i hora en crear l'encàrrec (en Pau no: té la seva pròpia política).
drop policy if exists "orders: el cliente pide encargos nuevos" on public.orders;
create policy "orders: el cliente pide encargos nuevos" on public.orders
  for insert to authenticated
  with check (public.can_access_project(project_id) and status = 'pending' and created_by = (select auth.uid())
    and due_date is not null and due_time is not null);

-- El client continua sense poder canviar la data ni l'hora un cop creat.
create or replace function public.orders_client_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and not public.is_admin() then
    if new.project_id is distinct from old.project_id or new.status is distinct from old.status
       or new.due_date is distinct from old.due_date or new.due_time is distinct from old.due_time
       or new.created_by is distinct from old.created_by then
      raise exception 'només pots canviar el títol, el briefing i el tipus' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.orders_client_guard() from public, anon, authenticated;
