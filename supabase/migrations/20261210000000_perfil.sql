-- Perfil de l'usuari (/clients/perfil.html): avatar, nom i, per als clients, nom i icona dels seus projectes.
-- La contrasenya es canvia amb Supabase Auth i no necessita res d'aquí.

-- 1. Avatars: bucket públic (la imatge es pot veure amb l'enllaç), una carpeta per usuari: <user_id>/...
--    Cadascú només pot pujar, canviar i esborrar els fitxers de la seva carpeta.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

drop policy if exists "avatars: veure el meu" on storage.objects;
drop policy if exists "avatars: pujar el meu" on storage.objects;
drop policy if exists "avatars: canviar el meu" on storage.objects;
drop policy if exists "avatars: esborrar el meu" on storage.objects;
create policy "avatars: veure el meu" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: pujar el meu" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: canviar el meu" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: esborrar el meu" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 2. Canviar el meu nom: també el de la fitxa de client (que és el que veu Pau al tauler i al xat).
create or replace function public.update_my_name(new_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if new_name is null or length(trim(new_name)) = 0 or length(trim(new_name)) > 120 then
    raise exception 'nom no vàlid' using errcode = '22023';
  end if;
  update public.clients set name = trim(new_name) where user_id = (select auth.uid());
end $$;
revoke execute on function public.update_my_name(text) from public, anon;
grant execute on function public.update_my_name(text) to authenticated;

-- 3. Un client pot canviar el nom i la icona (emoji o imatge) dels projectes on és. La resta (estat, clients,
--    color…) només ho toca Pau. set_icon_path = false deixa la imatge com estava.
create or replace function public.update_my_project(p uuid, new_title text, new_icon text, new_icon_path text, set_icon_path boolean)
returns public.projects
language plpgsql security definer set search_path = ''
as $$
declare
  r public.projects;
begin
  if not public.can_access_project(p) then
    raise exception 'sense accés a aquest projecte' using errcode = '42501';
  end if;
  if new_title is null or length(trim(new_title)) = 0 or length(trim(new_title)) > 120 then
    raise exception 'nom de projecte no vàlid' using errcode = '22023';
  end if;
  update public.projects set
    title = trim(new_title),
    icon = nullif(trim(coalesce(new_icon, '')), ''),
    icon_path = case when set_icon_path then nullif(new_icon_path, '') else icon_path end
  where id = p
  returning * into r;
  return r;
end $$;
revoke execute on function public.update_my_project(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.update_my_project(uuid, text, text, text, boolean) to authenticated;
