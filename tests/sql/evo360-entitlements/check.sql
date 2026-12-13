begin;
-- Fictional student. Fixed dates exercise the exact cut-off; no live credentials.
create function pg_temp.expect_level(actual text, expected text, scenario text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then raise exception '%: expected %, actual %', scenario, expected, actual; end if;
  raise notice 'PASS %', scenario;
end $$;

do $$
declare
  student constant uuid := '10000000-0000-4000-8000-000000000001';
  other constant uuid := '10000000-0000-4000-8000-000000000002';
  course constant uuid := '20000000-0000-4000-8000-000000000001';
  other_course constant uuid := '20000000-0000-4000-8000-000000000002';
  access constant uuid := '40000000-0000-4000-8000-000000000001';
  receipt constant uuid := '50000000-0000-4000-8000-000000000001';
  cutoff constant timestamptz := '2027-04-01T00:00Z';
begin
  if has_function_privilege('authenticated','academy_private.evo360_access_level(uuid,uuid,timestamptz)','execute')
    or has_function_privilege('anon','academy_private.evo360_access_level(uuid,uuid,timestamptz)','execute')
    or has_table_privilege('authenticated','academy_private.evo360_paid_course_entitlements','insert') then
    raise exception 'client must not evaluate other users or attest payments';
  end if;
  raise notice 'PASS server-only authorization and grant';
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff-interval '1 second'),'training','last second of training');
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff),'none','unverified grant not permanent');
  insert into academy_private.evo360_paid_course_entitlements(access_id,course_id,verified_order_id,verified_at)
    values(access,course,receipt,'2027-01-01T01:00Z');
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff),'review','day 90 transitions to review');
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff+interval '3 years'),'review','review survives three years');
  perform pg_temp.expect_level(academy_private.evo360_access_level(other,course,cutoff),'none','other student isolated');
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,other_course,cutoff-interval '1 day'),'none','other workspace denied');
  update public.academy_student_access set expires_at=cutoff+interval '5 months' where id=access;
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff),'review','no extension beyond 90 days');
  update public.academy_orders set status='refunded' where id=receipt;
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff),'none','refund removes review');
  update public.academy_orders set status='paid',amount=2163.33 where id=receipt;
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff),'none','single installment not paid course');
  update public.academy_orders set amount=6000 where id=receipt;
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff),'none','unapproved settlement amount denied');
  update public.academy_orders set amount=6490 where id=receipt;
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff),'review','completed three-payment settlement recognized');
  update public.academy_orders set amount=5990 where id=receipt;
  update public.academy_products set status='inactive';
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff-interval '1 day'),'none','inactive product is not an early review shortcut');
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff),'review','purchased review survives product delisting');
  update public.academy_products set status='active';
  update public.academy_student_access set status='suspended' where id=access;
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff),'none','suspension removes review');
  update public.academy_student_access set status='revoked' where id=access;
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff),'none','revocation removes review');
  update public.academy_student_access set status='active' where id=access;
  update public.academy_profiles set account_status='suspended' where id=student;
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff),'none','profile suspension denies');
  update public.academy_profiles set account_status='active' where id=student;
  delete from public.academy_product_contents where course_id=course;
  perform pg_temp.expect_level(academy_private.evo360_access_level(student,course,cutoff),'review','historic paid snapshot survives catalog change');
end $$;

set role service_role;
do $$
begin
  if academy_private.evo360_access_level('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','2027-04-01T00:00Z') is distinct from 'review' then
    raise exception 'Service role must be able to evaluate verified review';
  end if;
  raise notice 'PASS actual service role reviews';
end $$;
reset role;

rollback;
