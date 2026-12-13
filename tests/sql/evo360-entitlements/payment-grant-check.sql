-- Extends the original isolated fixture with production access-row columns.
begin;
alter table public.academy_orders add column provider text default 'manual';
alter table public.academy_orders add column provider_order_id text;
alter table public.academy_student_access add column source text default 'manual';
alter table public.academy_student_access add column reference text;
alter table public.academy_student_access add column updated_at timestamptz default now();
alter table public.academy_student_access add unique(user_id,product_id);

insert into public.academy_products values
 ('ec360000-a710-4e60-8600-0e0c00000001','91000000-0000-4000-8000-000000000001','evo360-organiza','active');
insert into public.academy_courses(id,workspace_id,status) values
 ('f6ea2179-09e6-4736-b6a1-0e90a5191cc4','91000000-0000-4000-8000-000000000001','published');
insert into public.academy_product_contents values
 ('ec360000-a710-4e60-8600-0e0c00000001','f6ea2179-09e6-4736-b6a1-0e90a5191cc4','course');
insert into public.academy_orders(id,user_id,product_id,workspace_id,currency,amount,status,approved_at,provider,provider_order_id)
select ('50000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
  ('10000000-0000-4000-8000-00000000000'||(i-20)::text)::uuid,'ec360000-a710-4e60-8600-0e0c00000001',
  '91000000-0000-4000-8000-000000000001','MXN',2990,'paid',now()-interval '1 day',
  'stripe','cs_test_Correlated'||i
from generate_series(21,22) i;

create function pg_temp.check_grant(label text, actual boolean) returns void language plpgsql as $$
begin
  if actual is distinct from true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end;
$$;
create function pg_temp.apply(num int default 21, minor bigint default 299000, bound_user int default 1)
returns integer language sql as $$
 select public.academy_evo360_apply_test_purchase(
  ('50000000-0000-4000-8000-'||lpad(num::text,12,'0'))::uuid,
  ('10000000-0000-4000-8000-00000000000'||bound_user::text)::uuid,
  'ec360000-a710-4e60-8600-0e0c00000001','91000000-0000-4000-8000-000000000001',
  'cs_test_Correlated'||num,'pi_Correlated'||num,minor,'MXN',false,
  now()-interval '2 days','consent_test_00'||num,now()-interval '3 days'
 );
$$;

select pg_temp.check_grant('student cannot invoke grant',
  not has_function_privilege('authenticated','public.academy_evo360_apply_test_purchase(uuid,uuid,uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)','EXECUTE'));
set local role service_role;
do $$begin
  begin perform pg_temp.apply(bound_user=>2); raise exception 'mismatched checkout user accepted';
  exception when sqlstate '22023' then raise notice 'PASS: mismatched trusted checkout binding rejected'; end;
  begin perform pg_temp.apply(minor=>123); raise exception 'invalid payment created grant';
  exception when sqlstate '22023' then raise notice 'PASS: incorrect payment rejected by grant wrapper'; end;
end$$;
reset role;
select pg_temp.check_grant('failed payment rolls back access and proof',
 (select count(*) from public.academy_student_access where product_id='ec360000-a710-4e60-8600-0e0c00000001')=0
 and (select count(*) from academy_private.evo360_test_purchase_proofs)=0);

set local role service_role;
select pg_temp.check_grant('confirmed purchase creates grant and one snapshot',pg_temp.apply()=1);
select pg_temp.check_grant('new owner has training',academy_private.evo360_access_level(
 '10000000-0000-4000-8000-000000000001','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now())='training');
select pg_temp.check_grant('new owner has review at 90 days exactly',academy_private.evo360_access_level(
 '10000000-0000-4000-8000-000000000001','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now()+interval '2160 hours')='review');
select pg_temp.check_grant('same settlement may be retried without writes',pg_temp.apply()=1);
reset role;
select pg_temp.check_grant('exactly one 90-day Stripe grant is tied to the purchase',
 (select count(*) from public.academy_student_access where product_id='ec360000-a710-4e60-8600-0e0c00000001'
   and expires_at=granted_at+interval '2160 hours' and status='active' and source='stripe' and reference='cs_test_Correlated21')=1
 and (select count(*) from academy_private.evo360_test_purchase_proofs)=1);

insert into public.academy_student_access(id,user_id,product_id,status,granted_at,expires_at,source,reference)
 values('40000000-0000-4000-8000-000000000022','10000000-0000-4000-8000-000000000002',
 'ec360000-a710-4e60-8600-0e0c00000001','expired',now()-interval '95 days',now()-interval '5 days','manual','historic');
set local role service_role;
select pg_temp.check_grant('verified purchase may snapshot existing expired access',pg_temp.apply(num=>22,bound_user=>2)=1);
select pg_temp.check_grant('existing expired owner may review but not train',academy_private.evo360_access_level(
 '10000000-0000-4000-8000-000000000002','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now())='review');
reset role;
select pg_temp.check_grant('existing grant duration and historical source unchanged',exists(
 select 1 from public.academy_student_access where id='40000000-0000-4000-8000-000000000022'
 and status='expired' and source='manual' and reference='historic' and expires_at=now()-interval '5 days'));

-- Full refund only; proof from trusted sandbox reconciler, not a status flag.
create function pg_temp.refund(num int default 21,minor bigint default 299000,live boolean default false,pi text default 'pi_Correlated21')
returns integer language sql as $$
 select public.academy_evo360_revoke_test_full_refund(
 ('50000000-0000-4000-8000-'||lpad(num::text,12,'0'))::uuid,
 'cs_test_Correlated'||num,pi,'ch_FullRefund'||num,'evt_FullRefund'||num,minor,'MXN',live,now()-interval '1 hour');
$$;
select pg_temp.check_grant('student cannot attest refund',not has_function_privilege('authenticated','public.academy_evo360_revoke_test_full_refund(uuid,text,text,text,text,bigint,text,boolean,timestamptz)','EXECUTE'));
set local role service_role;
do $$begin
 begin perform pg_temp.refund(minor=>1);raise exception 'partial refund accepted';
 exception when sqlstate '22023' then raise notice 'PASS: partial refund does not revoke'; end;
 begin perform pg_temp.refund(live=>true);raise exception 'live refund accepted';
 exception when sqlstate '22023' then raise notice 'PASS: live refund rejected'; end;
 begin perform pg_temp.refund(pi=>'pi_Unrelated1234');raise exception 'unrelated intent accepted';
 exception when sqlstate '22023' then raise notice 'PASS: unrelated refund rejected'; end;
end$$;
select pg_temp.check_grant('failed refund preserves training',academy_private.evo360_access_level('10000000-0000-4000-8000-000000000001','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now())='training');
select pg_temp.check_grant('full refund accepted',pg_temp.refund()=1);
select pg_temp.check_grant('full refund cancels paid grant and review',academy_private.evo360_access_level('10000000-0000-4000-8000-000000000001','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now())='none');
select pg_temp.check_grant('refund webhook retry idempotent',pg_temp.refund()=1);
select pg_temp.check_grant('post-refund purchase replay returns previous count',pg_temp.apply()=1);
select pg_temp.check_grant('purchase replay cannot reactivate refund',academy_private.evo360_access_level('10000000-0000-4000-8000-000000000001','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now()+interval '2160 hours')='none');
select pg_temp.check_grant('verified legacy purchase refund accepted',pg_temp.refund(num=>22,pi=>'pi_Correlated22')=1);
select pg_temp.check_grant('full refund removes paid lifetime review from expired legacy grant',academy_private.evo360_access_level('10000000-0000-4000-8000-000000000002','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now())='none');
reset role;
select pg_temp.check_grant('refund records one evidence per purchase', (select count(*) from academy_private.evo360_test_full_refund_proofs)=2);
select pg_temp.check_grant('legacy grant status duration and source preserved after refund',exists(select 1 from public.academy_student_access where id='40000000-0000-4000-8000-000000000022' and status='expired' and source='manual' and expires_at=now()-interval '5 days'));
rollback;

