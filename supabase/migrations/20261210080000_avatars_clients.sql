-- Avatars dels clients a la llista de clients del perfil de l'admin. L'avatar és a les metadades del compte
-- (auth.users.raw_user_meta_data ->> 'avatar_path', al bucket públic 'avatars'), que la web no pot llegir
-- d'altres usuaris: aquesta funció només el torna a l'admin. Es pot tornar a executar sense problemes.
create or replace function public.client_avatars()
returns table (client_id uuid, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select c.id, u.raw_user_meta_data ->> 'avatar_path'
  from public.clients c join auth.users u on u.id = c.user_id
  where public.is_admin() and coalesce(u.raw_user_meta_data ->> 'avatar_path', '') <> '';
$$;
revoke execute on function public.client_avatars() from public, anon;
grant execute on function public.client_avatars() to authenticated;
