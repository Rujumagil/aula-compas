-- Execute only after fixture and all entitlement runtime checks (which roll back).
begin;
create function pg_temp.check_payment(label text, actual boolean) returns void language plpgsql as $$
begin
  if actual is distinct from true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end;
$$;
create function pg_temp.pay(
  num integer default 11, access_num integer default 11, intent_seq integer default 11,
  minor bigint default 599000, currency text default 'MXN', live_mode boolean default false,
  consent text default 'consent_test_0011', settled_at timestamptz default now()-interval '2 days',
  consent_at timestamptz default now()-interval '3 days'
) returns integer language sql as $$
  select public.academy_evo360_record_test_purchase(
    ('50000000-0000-4000-8000-'||lpad(num::text,12,'0'))::uuid,
    ('40000000-0000-4000-8000-'||lpad(access_num::text,12,'0'))::uuid,
    'cs_test_Correlated'||intent_seq,'pi_Correlated'||intent_seq,minor,currency,live_mode,settled_at,consent,consent_at
  );
$$;
create function pg_temp.expect_payment_rejected(label text, cmd text, expected text default '22023')
returns void language plpgsql as $$
begin
  begin
    execute cmd;
    raise exception 'Accepted invalid %', label;
  exception when others then
    if sqlstate <> expected then raise; end if;
  end;
  raise notice 'PASS: %',label;
end;
$$;

-- Build on the original isolated schema; replace only synthetic malformed
-- mappings with exact product memberships, then check rejection when altered.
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

insert into public.academy_student_access(id,user_id,product_id,status,granted_at,expires_at)
select ('40000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
  case when i=14 then '10000000-0000-4000-8000-000000000001' else '10000000-0000-4000-8000-000000000002' end::uuid,
  ('ec360000-a710-4e60-8600-0e0c0000000'||case i when 12 then '1' when 13 then '3' else '2' end)::uuid,
  case when i in (11,12,13) then 'expired' else 'active' end,
  case when i in (11,12,13) then now()-interval '91 days' else now()-interval '1 day' end,
  case when i in (11,12,13) then now()-interval '1 day' else now()+interval '89 days' end
from generate_series(11,14) i;
insert into public.academy_orders(id,user_id,product_id,workspace_id,currency,amount,status,approved_at,provider,provider_order_id)
select ('50000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
  case when i=14 then '10000000-0000-4000-8000-000000000001' else '10000000-0000-4000-8000-000000000002' end::uuid,
  ('ec360000-a710-4e60-8600-0e0c0000000'||case i when 12 then '1' when 13 then '3' else '2' end)::uuid,
  '91000000-0000-4000-8000-000000000001','MXN',
  case i when 12 then 2990 when 13 then 12490 else 5990 end,
  case i when 15 then 'approved' when 16 then 'pending' else 'paid' end, now()-interval '1 day','stripe','cs_test_Correlated'||case when i=14 then 11 else i end
from generate_series(11,16) i;

select pg_temp.check_payment('anonymous cannot submit attestation',
 not has_function_privilege('anon','public.academy_evo360_record_test_purchase(uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)','EXECUTE'));
select pg_temp.check_payment('authenticated cannot submit attestation',
 not has_function_privilege('authenticated','public.academy_evo360_record_test_purchase(uuid,uuid,text,text,bigint,text,boolean,timestamptz,text,timestamptz)','EXECUTE'));
select pg_temp.check_payment('API client cannot edit purchase evidence directly',
 not has_table_privilege('authenticated','academy_private.evo360_test_purchase_proofs','INSERT'));
select pg_temp.check_payment('service writes proof only through guarded RPC',
 not has_table_privilege('service_role','academy_private.evo360_test_purchase_proofs','UPDATE'));

set local role service_role;
select pg_temp.check_payment('paid flag alone does not create review rights',
 academy_private.evo360_access_level('10000000-0000-4000-8000-000000000002','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now())='none'
 and academy_private.evo360_access_level('10000000-0000-4000-8000-000000000002','f6ea2179-09e6-4736-b6a1-0e90a5191cc4',now()+interval '91 days')='none');
select pg_temp.expect_payment_rejected('live inputs not accepted', 'select pg_temp.pay(live_mode=>true)');
select pg_temp.expect_payment_rejected('unknown live/test mode not accepted', 'select pg_temp.pay(live_mode=>null)');
select pg_temp.expect_payment_rejected('USD not accepted', $$select pg_temp.pay(currency=>'USD')$$);
select pg_temp.expect_payment_rejected('partial settlement not accepted', 'select pg_temp.pay(minor=>200000)');
select pg_temp.expect_payment_rejected('another student access not accepted', 'select pg_temp.pay(access_num=>14)');
select pg_temp.expect_payment_rejected('another package access not accepted', 'select pg_temp.pay(access_num=>12)');
select pg_temp.expect_payment_rejected('unbound checkout ID not accepted', 'select pg_temp.pay(intent_seq=>88)');
select pg_temp.expect_payment_rejected('missing consent not accepted', 'select pg_temp.pay(consent=>null)');
select pg_temp.expect_payment_rejected('consent after settlement not accepted', $$select pg_temp.pay(consent_at=>now()-interval '1 day')$$);
select pg_temp.expect_payment_rejected('pending order not accepted', 'select pg_temp.pay(num=>16,intent_seq=>16)');
select pg_temp.expect_payment_rejected('generic approved order not accepted', 'select pg_temp.pay(num=>15,intent_seq=>15)');
reset role;

update public.academy_orders set workspace_id='91000000-0000-4000-8000-000000000002' where id='50000000-0000-4000-8000-000000000011';
set local role service_role;
select pg_temp.expect_payment_rejected('order from another workspace not accepted', 'select pg_temp.pay()');
reset role;
update public.academy_orders set workspace_id='91000000-0000-4000-8000-000000000001' where id='50000000-0000-4000-8000-000000000011';
insert into public.academy_product_contents values ('ec360000-a710-4e60-8600-0e0c00000002','20000000-0000-4000-8000-000000000002','course');
set local role service_role;
select pg_temp.expect_payment_rejected('extra unapproved mapped course denies entire purchase', 'select pg_temp.pay()');
reset role;
delete from public.academy_product_contents where course_id='20000000-0000-4000-8000-000000000002';

set local role service_role;
select pg_temp.check_payment('test paid Implementa snapshots exactly five courses', pg_temp.pay()=5);
select pg_temp.check_payment('paid review reachable through existing entitlement evaluator',
 academy_private.evo360_access_level('10000000-0000-4000-8000-000000000002','2c360000-a710-4e60-8600-0e0c0a000004',now())='review');
select pg_temp.check_payment('purchase does not extend formation',
 academy_private.evo360_access_level('10000000-0000-4000-8000-000000000002','2c360000-a710-4e60-8600-0e0c0a000004',now())<>'training');
select pg_temp.check_payment('unbought specialization is not exposed',
 academy_private.evo360_access_level('10000000-0000-4000-8000-000000000002','2c360000-a710-4e60-8600-0e0c0a000005',now())='none');
select pg_temp.check_payment('identical retry is idempotent', pg_temp.pay()=5);
select pg_temp.expect_payment_rejected('different proof for same order rejected', 'select pg_temp.pay(intent_seq=>99)');
select pg_temp.expect_payment_rejected('same payment and checkout cannot bind two orders', $$select pg_temp.pay(num=>14,access_num=>14,consent=>'consent_test_0014')$$, '23505');
select pg_temp.check_payment('test paid Organiza snapshots one course', pg_temp.pay(12,12,12,299000,'MXN',false,'consent_test_0012')=1);
select pg_temp.check_payment('test paid Dirige snapshots eleven courses', pg_temp.pay(13,13,13,1249000,'MXN',false,'consent_test_0013')=11);
reset role;
select pg_temp.check_payment('only one proof per purchased order and no partial writes',
 (select count(*) from academy_private.evo360_test_purchase_proofs)=3
 and (select count(*) from academy_private.evo360_paid_course_entitlements where access_id in
  ('40000000-0000-4000-8000-000000000011','40000000-0000-4000-8000-000000000012','40000000-0000-4000-8000-000000000013'))=17);
update academy_private.evo360_paid_course_entitlements set revoked_at=now()
where access_id='40000000-0000-4000-8000-000000000011';
update public.academy_student_access set status='revoked' where id='40000000-0000-4000-8000-000000000013';
set local role service_role;
select pg_temp.check_payment('retry cannot restore revoked snapshot', pg_temp.pay()=5
 and academy_private.evo360_access_level('10000000-0000-4000-8000-000000000002','2c360000-a710-4e60-8600-0e0c0a000004',now()+interval '91 days')='none');
reset role;
rollback;
