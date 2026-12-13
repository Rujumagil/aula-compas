-- Execute after all purchase/refund cases and new checkout binding candidate.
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
create function pg_temp.ck(label text,v boolean) returns void language plpgsql as $$
begin if v is distinct from true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end $$;
select pg_temp.ck('checkout begin only authenticated',has_function_privilege('authenticated','public.academy_evo360_start_test_checkout(uuid,text,text,boolean)','EXECUTE') and not has_function_privilege('anon','public.academy_evo360_start_test_checkout(uuid,text,text,boolean)','EXECUTE'));
select pg_temp.ck('browser cannot bind or reconcile',not has_function_privilege('authenticated','public.academy_evo360_bind_test_checkout(uuid,text)','EXECUTE') and not has_function_privilege('authenticated','public.academy_evo360_reconcile_test_checkout(text,text,bigint,text,boolean,timestamptz)','EXECUTE'));
select pg_temp.ck('old proof entrypoints barred to external service',not has_function_privilege('service_role','public.academy_evo360_apply_test_purchase(uuid,uuid,uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)','EXECUTE'));
select pg_temp.ck('only authenticated can read own status',has_function_privilege('authenticated','public.academy_evo360_my_test_checkout_status(uuid)','EXECUTE') and not has_function_privilege('anon','public.academy_evo360_my_test_checkout_status(uuid)','EXECUTE') and not has_function_privilege('service_role','public.academy_evo360_my_test_checkout_status(uuid)','EXECUTE'));
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.ck('no purchase initially',public.academy_evo360_my_test_checkout_status('ec360000-a710-4e60-8600-0e0c00000001')='{"payment":"not_started","access":"none"}'::jsonb);
select pg_temp.ck('unknown product closed',public.academy_evo360_my_test_checkout_status('44444444-4444-4444-4444-444444444444')='{"payment":"unavailable","access":"none"}'::jsonb);
do $$begin
 begin perform public.academy_evo360_start_test_checkout('ec360000-a710-4e60-8600-0e0c00000001','one_time','evo360-sandbox-2026-12-13',false);raise exception 'unchecked consent accepted';exception when sqlstate '22023' then raise notice 'PASS: unchecked consent blocked';end;
 begin perform public.academy_evo360_start_test_checkout('ec360000-a710-4e60-8600-0e0c00000001','cash','evo360-sandbox-2026-12-13',true);raise exception 'incorrect offer accepted';exception when sqlstate '22023' then raise notice 'PASS: wrong offer blocked';end;
end$$;
select set_config('qa.order',public.academy_evo360_start_test_checkout('ec360000-a710-4e60-8600-0e0c00000001','one_time','evo360-sandbox-2026-12-13',true)->>'orderId',true);
select pg_temp.ck('authenticated intent replay shares exact order and server price', (public.academy_evo360_start_test_checkout('ec360000-a710-4e60-8600-0e0c00000001','one_time','evo360-sandbox-2026-12-13',true)->>'orderId')=current_setting('qa.order') and (public.academy_evo360_start_test_checkout('ec360000-a710-4e60-8600-0e0c00000001','one_time','evo360-sandbox-2026-12-13',true)->>'amountMinor')::bigint=299000);
select pg_temp.ck('intent never reports confirmed',public.academy_evo360_my_test_checkout_status('ec360000-a710-4e60-8600-0e0c00000001')='{"payment":"pending","access":"none"}'::jsonb);
reset role;
-- These deterministic cases share one rollback transaction. Simulate the earlier authenticated consent time before the settlement transaction timestamp. The real HTTP test uses separate transactions and does not alter consent.
update academy_private.evo360_test_checkout_bindings set consent_at=transaction_timestamp()-interval '1 second' where order_id=current_setting('qa.order')::uuid;
set local role service_role;
select pg_temp.ck('bound test checkout saved',public.academy_evo360_bind_test_checkout(current_setting('qa.order')::uuid,'cs_test_CIAuthBinding123')->>'checkoutId'='cs_test_CIAuthBinding123');
do $$begin
 begin perform public.academy_evo360_bind_test_checkout(current_setting('qa.order')::uuid,'cs_test_CIDifferent123');raise exception 'rebind accepted';exception when sqlstate '22023' then raise notice 'PASS: conflicting rebind rejected';end;
 begin perform public.academy_evo360_reconcile_test_checkout('cs_test_CIAuthBinding123','pi_CIAuthBinding123',1,'MXN',false,now());raise exception 'wrong amount accepted';exception when sqlstate '22023' then raise notice 'PASS: wrong amount rejected';end;
 begin perform public.academy_evo360_reconcile_test_checkout('cs_test_CIAuthBinding123','pi_CIAuthBinding123',299000,'MXN',true,now());raise exception 'LIVE accepted';exception when sqlstate '22023' then raise notice 'PASS: live reconciliation rejected';end;
end$$;
select pg_temp.ck('unpaid lacks course access',academy_private.evo360_access_level('10000000-0000-4000-8000-000000000001','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now())='none');
select pg_temp.ck('confirmed checkout grants one course',public.academy_evo360_reconcile_test_checkout('cs_test_CIAuthBinding123','pi_CIAuthBinding123',299000,'MXN',false,now())=1);
select pg_temp.ck('confirmed purchaser training',academy_private.evo360_access_level('10000000-0000-4000-8000-000000000001','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now())='training');
select pg_temp.ck('other learner not entitled',academy_private.evo360_access_level('10000000-0000-4000-8000-000000000002','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now())='none');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.ck('confirmed status derives from purchase proof and actual access',public.academy_evo360_my_test_checkout_status('ec360000-a710-4e60-8600-0e0c00000001')='{"payment":"confirmed","access":"training"}'::jsonb);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select pg_temp.ck('second actor cannot see purchaser status',public.academy_evo360_my_test_checkout_status('ec360000-a710-4e60-8600-0e0c00000001')='{"payment":"not_started","access":"none"}'::jsonb);
reset role;
update public.academy_student_access set granted_at=now()-interval '91 days',expires_at=now()-interval '1 day',status='expired'
where user_id='10000000-0000-4000-8000-000000000001' and product_id='ec360000-a710-4e60-8600-0e0c00000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.ck('confirmed after formation reports review',public.academy_evo360_my_test_checkout_status('ec360000-a710-4e60-8600-0e0c00000001')='{"payment":"confirmed","access":"review"}'::jsonb);
reset role;
set local role service_role;

select pg_temp.ck('reconcile retry returns previous proof',public.academy_evo360_reconcile_test_checkout('cs_test_CIAuthBinding123','pi_CIAuthBinding123',299000,'MXN',false,now())=1);
select pg_temp.ck('refund lookup same checkout',public.academy_evo360_get_test_checkout_by_payment_intent('pi_CIAuthBinding123')->>'checkoutId'='cs_test_CIAuthBinding123');
select pg_temp.ck('refund recorded once',public.academy_evo360_revoke_test_full_refund(current_setting('qa.order')::uuid,'cs_test_CIAuthBinding123','pi_CIAuthBinding123','ch_CIAuthBinding123','evt_CIAuthBinding123',299000,'MXN',false,now())=1);
select pg_temp.ck('refund revokes paid access',academy_private.evo360_access_level('10000000-0000-4000-8000-000000000001','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now())='none');
select pg_temp.ck('later paid replay does not regrant',public.academy_evo360_reconcile_test_checkout('cs_test_CIAuthBinding123','pi_CIAuthBinding123',299000,'MXN',false,now())=1);
select pg_temp.ck('refunded remains none',academy_private.evo360_access_level('10000000-0000-4000-8000-000000000001','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now())='none');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.ck('full refund status cannot claim training or review',public.academy_evo360_my_test_checkout_status('ec360000-a710-4e60-8600-0e0c00000001')='{"payment":"revoked","access":"none"}'::jsonb);
reset role;
select pg_temp.ck('one purchase one reversal for exact order',(select count(*) from academy_private.evo360_test_purchase_proofs)=1 and (select count(*) from academy_private.evo360_test_full_refund_proofs)=1);
rollback;
