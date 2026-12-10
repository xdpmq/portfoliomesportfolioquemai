-- Biblioteca d'imatges entregades i icona de projecte només amb imatge.
--
-- 1. Les icones de projecte ja no poden ser un emoji o lletres: només imatge (icon_path) i color.
-- 2. Les imatges d'un encàrrec entregat es guarden 30 dies des de l'entrega (orders.delivered_at).
--    Passat aquest temps ja no es veuen enlloc (ni a la Biblioteca ni al tauler) i cada nit
--    pg_cron n'esborra les files d'order_files.
-- Només afecta les imatges dels encàrrecs (bucket project-files, <projecte>/orders/...). Les miniatures del
-- portfolio (landing i "totes les miniatures") són a la web, no a Supabase, i no es toquen mai.
-- 3. Els fitxers de Storage no es poden esborrar des de SQL (cal l'API de Storage): els camins van a
--    public.storage_trash i el navegador d'en Pau (admin) els esborra del bucket quan obre l'àrea.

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

-- Les imatges caducades ja no es veuen, encara que la neteja de la nit no hagi passat.
drop policy if exists "order_files: ver" on public.order_files;
create policy "order_files: ver" on public.order_files
  for select to authenticated
  using (public.can_access_project(public.order_project(order_id)) and not public.order_files_expired(order_id));

-- 3. Paperera de Storage: camins pendents d'esborrar del bucket project-files.
create table if not exists public.storage_trash (
  path text primary key,
  created_at timestamptz not null default now()
);
alter table public.storage_trash enable row level security;
drop policy if exists "storage_trash: admin" on public.storage_trash;
create policy "storage_trash: admin" on public.storage_trash
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.storage_trash from anon;
grant select, delete on public.storage_trash to authenticated;

-- Esborra les imatges dels encàrrecs entregats fa més de 30 dies. Retorna quantes n'ha tret.
create or replace function public.purge_delivered_files()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  with gone as (
    delete from public.order_files f
    using public.orders o
    where o.id = f.order_id and o.status = 'delivered' and o.delivered_at is not null
      and o.delivered_at < now() - interval '30 days'
      and f.path like '%/orders/%'
    returning f.path
  )
  insert into public.storage_trash (path) select path from gone on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.purge_delivered_files() from public, anon, authenticated;

-- Cada nit a les 3:00 (UTC) amb pg_cron.
create extension if not exists pg_cron;
do $$
begin
  if exists (select 1 from cron.job where jobname = 'biblioteca-30-dies') then
    perform cron.unschedule('biblioteca-30-dies');
  end if;
  perform cron.schedule('biblioteca-30-dies', '0 3 * * *', 'select public.purge_delivered_files()');
end $$;

-- Primera neteja ara mateix (per si ja hi ha encàrrecs entregats fa més de 30 dies).
select public.purge_delivered_files();
