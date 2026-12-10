-- Franges marcades al calendari setmanal (/clients/setmana.html). Les marca en Pau (admin) arrossegant entre hores:
--   off:   vermell, no pot treballar ni contestar.
--   reply: groc, no pot treballar però sí contestar.
-- Les veuen tots els que tenen accés a l'àrea (admin i clients), però només l'admin les crea, canvia o esborra.
-- Es pot tornar a executar sense problemes.

create table if not exists public.calendar_blocks (
  id          uuid primary key default gen_random_uuid(),
  day         date not null,
  start_hour  smallint not null check (start_hour between 0 and 23),
  end_hour    smallint not null check (end_hour between 1 and 24),  -- exclusiva: 9-12 marca 9:00, 10:00 i 11:00
  kind        text not null check (kind in ('off', 'reply')),
  created_at  timestamptz not null default now(),
  check (end_hour > start_hour)
);
create index if not exists calendar_blocks_day_idx on public.calendar_blocks (day);

alter table public.calendar_blocks enable row level security;
drop policy if exists "calendar_blocks: llegir amb accés" on public.calendar_blocks;
drop policy if exists "calendar_blocks: admin todo" on public.calendar_blocks;
create policy "calendar_blocks: llegir amb accés" on public.calendar_blocks
  for select to authenticated
  using ((select public.is_admin()) or exists (select 1 from public.clients where user_id = (select auth.uid())));
create policy "calendar_blocks: admin todo" on public.calendar_blocks
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.calendar_blocks from anon, authenticated;
grant select, insert, update, delete on public.calendar_blocks to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.calendar_blocks;
exception when duplicate_object then null; end $$;
