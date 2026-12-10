-- Biblioteca d'imatges entregades i icona de projecte només amb imatge.
--
-- 1. Les icones de projecte ja no poden ser un emoji o lletres: només imatge (icon_path) i color.
-- 2. Les imatges d'un encàrrec entregat es veuen 30 dies des de l'entrega (orders.delivered_at).
--    Passat aquest temps desapareixen de la Biblioteca i de la pàgina d'encàrrecs, però NO s'esborren:
--    els fitxers i les files d'order_files es queden al servidor (en Pau les pot tornar a enviar).
-- Es pot tornar a executar sense problemes.

-- 1. Icona només amb imatge: es treuen els emojis/lletres que ja hi havia.
update public.projects set icon = null where icon is not null;

-- 2. Caducitat de les imatges entregades
create or replace function public.order_files_expired(o uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders
    where id = o and status = 'delivered' and delivered_at is not null
      and delivered_at < now() - interval '30 days'
  );
$$;
revoke execute on function public.order_files_expired(uuid) from public, anon;
grant execute on function public.order_files_expired(uuid) to authenticated;

-- Les imatges caducades ja no es veuen a la web (ni a la Biblioteca ni al tauler d'encàrrecs).
drop policy if exists "order_files: ver" on public.order_files;
create policy "order_files: ver" on public.order_files
  for select to authenticated
  using (public.can_access_project(public.order_project(order_id)) and not public.order_files_expired(order_id));

-- Si ja s'havia executat la primera versió d'aquest fitxer (amb esborrat cada nit), es desfà.
do $$
begin
  if to_regclass('cron.job') is not null and exists (select 1 from cron.job where jobname = 'biblioteca-30-dies') then
    perform cron.unschedule('biblioteca-30-dies');
  end if;
end $$;
drop function if exists public.purge_delivered_files();
drop table if exists public.storage_trash;
