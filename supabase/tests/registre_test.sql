\set ON_ERROR_STOP 1
-- Prova del registre sense confirmació: després de l'stub (amb email, email_confirmed_at i
-- raw_user_meta_data a auth.users) i de totes les migracions.
insert into auth.users(id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000a1', 'admin@x.test', now());
insert into public.admins values ('00000000-0000-0000-0000-0000000000a1');
delete from public.signup_requests;

-- Client nou
insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000b1', 'Nou@X.test', now(), '{"name":"Nou Client","company":"Canal Nou","message":"Hola!"}');
select email, name, company, status from public.signup_requests;

-- Algú es registra amb el correu d'un client que Pau ja havia donat d'alta: no s'enllaça sol
insert into public.clients(name, email) values ('Vell', 'vell@x.test');
insert into auth.users(id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000c1', 'vell@x.test', now());
select user_id is null as "no enllaçat sol (t)" from public.clients where email = 'vell@x.test';
select count(*) as "sol·licituds (2)" from public.signup_requests;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select public.my_status() as "vell: pending";
select count(*) as "vell no veu clients (0)" from public.clients;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
do $$ begin perform public.decide_signup((select id from public.signup_requests limit 1), true); raise exception 'FAIL'; exception when insufficient_privilege then raise notice 'ok: un client no pot aprovar'; end $$;
do $$ begin update public.signup_requests set status = 'approved'; raise exception 'FAIL'; exception when insufficient_privilege then raise notice 'ok: no pot editar la sol·licitud'; end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select public.my_status() as "admin";
select status from public.decide_signup((select id from public.signup_requests where email = 'nou@x.test'), true);
select status from public.decide_signup((select id from public.signup_requests where email = 'vell@x.test'), true);
select count(*) as "clients (2: s'aprofita el de Pau)" from public.clients;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select public.my_status() as "nou: client";
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select name as "vell veu el seu client" from public.clients;

reset role;
insert into auth.users(id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000d1', 'no@x.test', now());
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select status from public.decide_signup((select id from public.signup_requests where email = 'no@x.test'), false);
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
select public.my_status() as "rebutjat";
select count(*) as "rebutjat no veu clients (0)" from public.clients;
