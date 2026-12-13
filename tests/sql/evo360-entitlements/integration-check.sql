begin;
create function pg_temp.check_eq(label text, actual text, expected text) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception '%: expected %, received %', label, expected, actual;
  end if;
  raise notice 'PASS %', label;
end;
$$;
select pg_temp.check_eq('anon cannot call entitlement RPC',
  has_function_privilege('anon','public.academy_evo360_my_course_access(uuid)','execute')::text,'false');
select pg_temp.check_eq('student cannot call service-only pilot',
  has_function_privilege('authenticated','public.academy_reserve_lia_pilot(uuid,text)','execute')::text,'false');
select pg_temp.check_eq('student cannot write snapshots',
  has_table_privilege('authenticated','academy_private.evo360_paid_course_entitlements','insert')::text,'false');

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.check_eq('student sees own training',
  public.academy_evo360_my_course_access('20000000-0000-4000-8000-000000000001'),'training');
select pg_temp.check_eq('buyer cannot cross workspaces',
  public.academy_evo360_my_course_access('20000000-0000-4000-8000-000000000002'),'none');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select pg_temp.check_eq('legacy direct enrollment does not fabricate a paid entitlement',
  public.academy_evo360_my_course_access('20000000-0000-4000-8000-000000000001'),'none');
select set_config('request.jwt.claim.sub','',true);
select pg_temp.check_eq('missing JWT identity fails closed',
  public.academy_evo360_my_course_access('20000000-0000-4000-8000-000000000001'),'none');

set local role service_role;
select pg_temp.check_eq('paid training honors pilot membership',
  public.academy_reserve_lia_pilot('10000000-0000-4000-8000-000000000001','status'),'ok');
select pg_temp.check_eq('legacy direct enrollment remains valid',
  public.academy_reserve_lia_pilot('10000000-0000-4000-8000-000000000002','status'),'ok');
select pg_temp.check_eq('status is free',(select count(*)::text from academy_private.lia_pilot_usage),'0');
select pg_temp.check_eq('unknown action fails closed',
  public.academy_reserve_lia_pilot('10000000-0000-4000-8000-000000000001','unknown'),'denied');
select pg_temp.check_eq('LIA consultation reserves one unit',
  public.academy_reserve_lia_pilot('10000000-0000-4000-8000-000000000001','lia'),'ok');
update academy_private.lia_pilot_usage set units=3;
select pg_temp.check_eq('personal daily cap remains three',
  public.academy_reserve_lia_pilot('10000000-0000-4000-8000-000000000001','andy'),'quota');
update academy_private.lia_pilot_usage set units=20;
select pg_temp.check_eq('global daily cap remains twenty',
  public.academy_reserve_lia_pilot('10000000-0000-4000-8000-000000000002','andy'),'quota');
reset role;
update academy_private.lia_pilot_members set expires_at=now() where user_id='10000000-0000-4000-8000-000000000001';
set local role service_role;
select pg_temp.check_eq('training without valid pilot membership cannot use AI',
  public.academy_reserve_lia_pilot('10000000-0000-4000-8000-000000000001','status'),'denied');
reset role;
update academy_private.lia_pilot_members set expires_at=now()+interval '1 day';
update public.academy_student_access set granted_at=now()-interval '90 days',expires_at=now();
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.check_eq('exact expiry begins read-only entitlement',
  public.academy_evo360_my_course_access('20000000-0000-4000-8000-000000000001'),'review');
set local role service_role;
select pg_temp.check_eq('review with valid pilot membership still cannot use AI',
  public.academy_reserve_lia_pilot('10000000-0000-4000-8000-000000000001','lia'),'denied');
select pg_temp.check_eq('review does not charge quota',(select sum(units)::text from academy_private.lia_pilot_usage),'20');
reset role;
rollback;
