-- Permisos de la API para el rol authenticated.
-- Este proyecto de Supabase no da permisos por defecto a las tablas nuevas de public
-- (solo REFERENCES, TRIGGER y TRUNCATE), así que la web no podía leer nada: "permission denied".
-- Lo que cada usuario ve o cambia lo sigue decidiendo la RLS (activada en todas estas tablas).
grant select, insert, update, delete on public.clients to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select on public.orders to authenticated;
grant select, insert on public.project_messages to authenticated;
grant select on public.signup_requests to authenticated;
grant select, delete on public.order_types to authenticated;
grant select, insert, delete on public.order_files to authenticated;
