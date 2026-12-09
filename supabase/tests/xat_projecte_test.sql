\set ON_ERROR_STOP 1
-- Funciona amb l'stub (xat_projecte_stub.sql) o amb la migració real de clients i projectes.
insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000000a','a@x.test'),('00000000-0000-0000-0000-00000000000b','b@x.test'),('00000000-0000-0000-0000-00000000000c','c@x.test');
insert into public.admins values ('00000000-0000-0000-0000-00000000000a');
insert into public.clients(id,name,email,user_id) values ('10000000-0000-0000-0000-000000000001','B','b@x.test','00000000-0000-0000-0000-00000000000b'),('10000000-0000-0000-0000-000000000002','C','c@x.test','00000000-0000-0000-0000-00000000000c');
insert into public.projects(id,client_id,title) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','PB'),('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','PC');
insert into public.orders(id,project_id,title,status) values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','mini','in_progress');

set role authenticated;
-- admin
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.project_messages(project_id, body) values ('20000000-0000-0000-0000-000000000001','Hola!');
insert into public.project_messages(id, project_id, order_id, kind, body, files) values ('40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','delivery','Entrega v1','[{"path":"20000000-0000-0000-0000-000000000001/x.png","name":"x.png"}]');
select status as "order → review" from public.orders;
-- client B
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
insert into public.project_messages(project_id, kind, body, files) values ('20000000-0000-0000-0000-000000000001','reference','ref','[{"path":"a"}]');
select count(*) as "B veu (3)" from public.project_messages;
do $$ begin insert into public.project_messages(project_id, kind, files) values ('20000000-0000-0000-0000-000000000001','delivery','[{"path":"a"}]'); raise exception 'FAIL client delivery'; exception when insufficient_privilege then raise notice 'ok: client no pot publicar entregues'; end $$;
do $$ begin insert into public.project_messages(project_id, body) values ('20000000-0000-0000-0000-000000000002','x'); raise exception 'FAIL other project'; exception when insufficient_privilege then raise notice 'ok: B no escriu a projecte de C'; end $$;
do $$ begin insert into public.project_messages(project_id, body, approved_at) values ('20000000-0000-0000-0000-000000000001','x', now()); raise exception 'FAIL'; exception when insufficient_privilege then raise notice 'ok: no pot inserir aprovat'; end $$;
update public.project_messages set approved_at = now();
select count(*) as "aprovats via update (0)" from public.project_messages where approved_at is not null;
insert into storage.objects(bucket_id,name) values ('project-files','20000000-0000-0000-0000-000000000001/ref.png');
do $$ begin insert into storage.objects(bucket_id,name) values ('project-files','20000000-0000-0000-0000-000000000002/ref.png'); raise exception 'FAIL storage'; exception when insufficient_privilege then raise notice 'ok: storage per projecte'; end $$;
-- client C: no veu res de B, ni pot aprovar
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select count(*) as "C veu (0)" from public.project_messages;
select count(*) as "C fitxers (0)" from storage.objects;
do $$ begin perform public.approve_delivery('40000000-0000-0000-0000-000000000001'); raise exception 'FAIL C approve'; exception when no_data_found then raise notice 'ok: C no pot aprovar'; end $$;
-- B aprova
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select kind, approved_at is not null as aprovat from public.approve_delivery('40000000-0000-0000-0000-000000000001');
select status as "order → delivered" from public.orders;
reset role;
select count(*) as "taula a la publicació (1)" from pg_publication_tables where pubname='supabase_realtime';
insert into storage.objects(bucket_id,name) values ('altre','no-uuid/x.png');
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select count(*) as "B fitxers (1, sense error)" from storage.objects;
