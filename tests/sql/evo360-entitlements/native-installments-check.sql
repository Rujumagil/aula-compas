-- Run after the native installment candidate, using only isolated fixture data.
begin;
alter table public.academy_orders add column provider text default 'manual';
alter table public.academy_orders add column provider_order_id text;
delete from public.academy_product_contents;
insert into public.academy_products values
 ('ec360000-a710-4e60-8600-0e0c00000001','91000000-0000-4000-8000-000000000001','evo360-organiza','active'),
 ('ec360000-a710-4e60-8600-0e0c00000003','91000000-0000-4000-8000-000000000001','evo360-dirige','active');
insert into public.academy_courses(id,workspace_id,status) values
 ('f6ea2179-09e6-4736-b6a1-0e90a5191cc4','91000000-0000-4000-8000-000000000001','published');
insert into public.academy_courses(id,workspace_id,status)
select ('2c360000-a710-4e60-8600-0e0c0a0000'||lpad(i::text,2,'0'))::uuid,
  '91000000-0000-4000-8000-000000000001','published' from generate_series(1,10) i;

insert into public.academy_product_contents
select p.id,c.id,'course' from public.academy_products p join public.academy_courses c on c.id='f6ea2179-09e6-4736-b6a1-0e90a5191cc4';
insert into public.academy_product_contents
select p.id, ('2c360000-a710-4e60-8600-0e0c0a0000'||lpad(i::text,2,'0'))::uuid,'course'
from public.academy_products p, lateral generate_series(1, case p.slug when 'evo360-dirige' then 10 when 'evo360-implementa' then 4 else 0 end) i;


alter table public.academy_student_access add column source text default 'manual';
alter table public.academy_student_access add column reference text;
alter table public.academy_student_access add column updated_at timestamptz default now();
alter table public.academy_student_access add unique(user_id,product_id);
create function pg_temp.msi(label text,v boolean) returns void language plpgsql as $$
begin if v is distinct from true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end $$;
select pg_temp.msi('old service reconcile bypass revoked',not has_function_privilege('service_role','public.academy_evo360_reconcile_test_checkout(text,text,bigint,text,boolean,timestamptz)','EXECUTE'));
select pg_temp.msi('browser cannot create financing terms or write settlement',not has_function_privilege('authenticated','public.academy_evo360_ensure_test_checkout_terms(uuid,integer)','EXECUTE') and not has_function_privilege('authenticated','public.academy_evo360_reconcile_test_checkout_terms(text,text,bigint,text,boolean,timestamptz,integer)','EXECUTE'));
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select set_config('qa.msi_order',public.academy_evo360_start_test_checkout('ec360000-a710-4e60-8600-0e0c00000002','cash','evo360-sandbox-2026-12-13',true)->>'orderId',true);
select set_config('qa.cash_order',public.academy_evo360_start_test_checkout('ec360000-a710-4e60-8600-0e0c00000001','one_time','evo360-sandbox-2026-12-13',true)->>'orderId',true);
reset role;
update academy_private.evo360_test_checkout_bindings set consent_at=transaction_timestamp()-interval '1 second' where order_id in(current_setting('qa.msi_order')::uuid,current_setting('qa.cash_order')::uuid);
set local role service_role;
do $$begin
 begin perform public.academy_evo360_ensure_test_checkout_terms(current_setting('qa.cash_order')::uuid,3);raise exception 'Financing wrong plan';exception when sqlstate '22023' then raise notice 'PASS: financing refused for Organiza'; end;
 begin perform public.academy_evo360_ensure_test_checkout_terms(current_setting('qa.msi_order')::uuid,6);raise exception 'Financing six months';exception when sqlstate '22023' then raise notice 'PASS: six-month policy rejected';end;
end $$;
select pg_temp.msi('three-month policy persisted before checkout',public.academy_evo360_ensure_test_checkout_terms(current_setting('qa.msi_order')::uuid,3)='{"allowedMonths":3,"paidMonths":null}'::jsonb);
select pg_temp.msi('retry cannot replace approved financing policy',public.academy_evo360_ensure_test_checkout_terms(current_setting('qa.msi_order')::uuid,0)='{"allowedMonths":3,"paidMonths":null}'::jsonb);
select public.academy_evo360_bind_test_checkout(current_setting('qa.msi_order')::uuid,'cs_test_NativeMSIQA123');
select public.academy_evo360_bind_test_checkout(current_setting('qa.cash_order')::uuid,'cs_test_NativeCashQA123');
select pg_temp.msi('older bound checkout never gains financing policy',public.academy_evo360_ensure_test_checkout_terms(current_setting('qa.cash_order')::uuid,0)='{"allowedMonths":0,"paidMonths":null}'::jsonb);
do $$begin
 begin perform public.academy_evo360_reconcile_test_checkout_terms('cs_test_NativeMSIQA123','pi_NativeMSIQA123',199667,'MXN',false,now(),3);raise exception 'Partial payment accepted';exception when sqlstate '22023' then raise notice 'PASS: partial settlement cannot grant access';end;
 begin perform public.academy_evo360_reconcile_test_checkout_terms('cs_test_NativeCashQA123','pi_NativeCashQA123',299000,'MXN',false,now(),3);raise exception 'Unapproved financing accepted';exception when sqlstate '22023' then raise notice 'PASS: financing refused on ordinary session';end;
 begin perform public.academy_evo360_reconcile_test_checkout_terms('cs_test_NativeMSIQA123','pi_NativeMSIQA123',599000,'MXN',true,now(),3);raise exception 'LIVE accepted';exception when sqlstate '22023' then raise notice 'PASS: live settlement rejected';end;
end $$;
select pg_temp.msi('before settled payment student cannot access',academy_private.evo360_access_level('10000000-0000-4000-8000-000000000002','2c360000-a710-4e60-8600-0e0c0a000004',now())='none');
select pg_temp.msi('full one-time merchant settlement grants five courses',public.academy_evo360_reconcile_test_checkout_terms('cs_test_NativeMSIQA123','pi_NativeMSIQA123',599000,'MXN',false,now(),3)=5);
select pg_temp.msi('paid native installment terms durable',public.academy_evo360_get_test_checkout_terms('cs_test_NativeMSIQA123')='{"allowedMonths":3,"paidMonths":3}'::jsonb);
select pg_temp.msi('paid event replay idempotent',public.academy_evo360_reconcile_test_checkout_terms('cs_test_NativeMSIQA123','pi_NativeMSIQA123',599000,'MXN',false,now(),3)=5);
do $$begin
 begin perform public.academy_evo360_reconcile_test_checkout_terms('cs_test_NativeMSIQA123','pi_NativeMSIQA123',599000,'MXN',false,now(),0);raise exception 'Financing terms changed on replay';exception when sqlstate '22023' then raise notice 'PASS: conflicting replay rejected';end;
end $$;
select pg_temp.msi('ordinary one-time checkout preserved',public.academy_evo360_reconcile_test_checkout_terms('cs_test_NativeCashQA123','pi_NativeCashQA123',299000,'MXN',false,now(),0)=1);
select pg_temp.msi('full MSI refund revokes exact purchase',public.academy_evo360_revoke_test_full_refund(current_setting('qa.msi_order')::uuid,'cs_test_NativeMSIQA123','pi_NativeMSIQA123','ch_NativeMSIQA123','evt_NativeMSIRefund123',599000,'MXN',false,now())=5);
select pg_temp.msi('other purchase remains independent',academy_private.evo360_access_level('10000000-0000-4000-8000-000000000002','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now())='training');
select pg_temp.msi('refunded specialty remains blocked',academy_private.evo360_access_level('10000000-0000-4000-8000-000000000002','2c360000-a710-4e60-8600-0e0c0a000004',now())='none');
select pg_temp.msi('later replay does not regrant',public.academy_evo360_reconcile_test_checkout_terms('cs_test_NativeMSIQA123','pi_NativeMSIQA123',599000,'MXN',false,now(),3)=5 and academy_private.evo360_access_level('10000000-0000-4000-8000-000000000002','2c360000-a710-4e60-8600-0e0c0a000004',now())='none');
reset role;
select pg_temp.msi('two proof rows, one refund, no synthetic recurring payments',(select count(*) from academy_private.evo360_test_purchase_proofs)=2 and (select count(*) from academy_private.evo360_test_full_refund_proofs)=1 and (select count(*) from academy_private.evo360_test_checkout_terms)=2);
rollback;
