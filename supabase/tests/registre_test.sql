\set ON_ERROR_STOP 1
-- Prova del registre: després de l'stub (amb email, email_confirmed_at i raw_user_meta_data a auth.users)
-- i de les migracions 20261209160000, 20261209170000 i 20261209180000.
insert into public.admin_emails values ('admin@x.test');
insert into auth.users(id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000a1', 'admin@x.test', now());
select count(*) as "admin creat (1)" from public.admins;
select count(*) as "admin sense sol·licitud (0)" from public.signup_requests;

-- Client nou, encara sense confirmar el correu
insert into auth.users(id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000b1', 'Nou@X.test', '{"name":"Nou Client","company":"Canal Nou","message":"Hola!"}');
select email, name, company, status from public.signup_requests;

-- Algú es registra amb el correu d'un client que Pau ja havia donat d'alta, sense confirmar: no s'enllaça
insert into public.clients(name, email) values ('Vell', 'vell@x.test');
insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000000c1', 'vell@x.test');
select user_id is null as "no enllaçat sense confirmar (t)" from public.clients where email = 'vell@x.test';
select count(*) as "sense sol·licitud per a client existent (1 total)" from public.signup_requests;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000c1';
select user_id is not null as "enllaçat en confirmar (t)" from public.clients where email = 'vell@x.test';

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select public.my_status() as "nou: pending";
select count(*) as "nou no veu clients (0)" from public.clients;
do $$ begin perform public.decide_signup((select id from public.signup_requests limit 1), true); raise exception 'FAIL'; exception when insufficient_privilege then raise notice 'ok: un client no pot aprovar'; end $$;
do $$ begin update public.signup_requests set status = 'approved'; raise exception 'FAIL'; exception when insufficient_privilege then raise notice 'ok: no pot editar la sol·licitud'; end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select public.my_status() as "admin";
select status, client_id is not null as te_client from public.decide_signup((select id from public.signup_requests where email = 'nou@x.test'), true);
select name, company, user_id is null as "no enllaçat fins confirmar (t)" from public.clients where email = 'nou@x.test';
reset role;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select public.my_status() as "nou: client";

-- Rebutjat
reset role;
insert into auth.users(id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000d1', 'no@x.test', now());
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select status from public.decide_signup((select id from public.signup_requests where email = 'no@x.test'), false);
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
select public.my_status() as "rebutjat";
select count(*) as "rebutjat no veu clients (0)" from public.clients;
