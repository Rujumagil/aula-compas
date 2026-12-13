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

-- Isolated candidate gate: actual public table names and policy shapes inspected
-- 2026-12-13 in read-only schema metadata. Never run this fixture on production.
begin;
create function pg_temp.check_eq(label text,actual text,expected text) returns void language plpgsql as $$
begin
 if actual is distinct from expected then raise exception '%: expected %, received %',label,expected,actual; end if;
 raise notice 'PASS %',label;
end
$$;
create table public.academy_modules(id uuid primary key,course_id uuid not null references public.academy_courses(id));
create table public.academy_lessons(id uuid primary key,module_id uuid not null references public.academy_modules(id));
create table public.academy_lesson_blocks(id uuid primary key,lesson_id uuid not null references public.academy_lessons(id),content text);
create table public.academy_lesson_progress(id uuid primary key,user_id uuid not null,lesson_id uuid not null references public.academy_lessons(id),completed boolean not null);
create table public.academy_assessments(id uuid primary key,course_id uuid not null references public.academy_courses(id));
create table public.academy_assessment_attempts(id uuid primary key,user_id uuid not null,assessment_id uuid not null references public.academy_assessments(id),status text not null);
-- The existing owner policies allow account-owned progress/attempts. Reproduce
-- their permissive grants; scope the candidate restriction only to Evo courses.
grant select on public.academy_courses,public.academy_modules,public.academy_lessons,public.academy_lesson_blocks,public.academy_assessments to authenticated;
grant select,insert,update,delete on public.academy_lesson_progress,public.academy_assessment_attempts to authenticated;
alter table public.academy_courses enable row level security;
alter table public.academy_modules enable row level security;
alter table public.academy_lessons enable row level security;
alter table public.academy_lesson_blocks enable row level security;
alter table public.academy_lesson_progress enable row level security;
alter table public.academy_assessments enable row level security;
alter table public.academy_assessment_attempts enable row level security;
create function public.fixture_legacy_course(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.academy_enrollments e where e.course_id=target and e.user_id=auth.uid()
 and e.status in ('active','completed') and (e.expires_at is null or e.expires_at>now()))
$$;
create function public.fixture_staff_course(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.academy_courses c join public.workspace_members w on w.workspace_id=c.workspace_id
 where c.id=target and w.user_id=auth.uid() and w.status='active' and w.role in ('owner','admin','manager','instructor'))
$$;
-- Current shared read gate also admits a published course via an active
-- package and its mapping based on expiry. Reproduce that path as observed
-- (including an erroneous cross-workspace mapping in the fixture).
create function public.fixture_existing_course_read(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.academy_courses c where c.id=target and (
   public.fixture_legacy_course(c.id) or public.fixture_staff_course(c.id)
   or (c.status='published' and exists(
     select 1 from public.academy_student_access a join public.academy_products p on p.id=a.product_id and p.status='active'
     join public.academy_product_contents pc on pc.product_id=p.id and pc.content_type='course' and pc.course_id=c.id
     where a.product_id in ('ec360000-a710-4e60-8600-0e0c00000001'::uuid,'ec360000-a710-4e60-8600-0e0c00000002'::uuid,'ec360000-a710-4e60-8600-0e0c00000003'::uuid)
       and a.user_id=auth.uid() and a.status='active' and a.expires_at>now()
   ))
 ));
$$;
create policy fixture_course_read on public.academy_courses for select to authenticated
 using(public.fixture_existing_course_read(id));
create policy fixture_module_read on public.academy_modules for select to authenticated using(public.fixture_existing_course_read(course_id));
create policy fixture_lesson_read on public.academy_lessons for select to authenticated using(exists(select 1 from public.academy_modules m where m.id=module_id and public.fixture_existing_course_read(m.course_id)));
create policy fixture_block_read on public.academy_lesson_blocks for select to authenticated using(exists(select 1 from public.academy_lessons l join public.academy_modules m on m.id=l.module_id where l.id=lesson_id and public.fixture_existing_course_read(m.course_id)));
create policy fixture_assessment_read on public.academy_assessments for select to authenticated using(public.fixture_existing_course_read(course_id));
create policy fixture_progress_own on public.academy_lesson_progress for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy fixture_attempt_own on public.academy_assessment_attempts for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

-- Candidate content-only additions. Do not broaden can_read_course(), which is
-- used by assessment and other participation surfaces. No storage policy is
-- changed here: verify media object-to-course authorization independently.
create policy evo360_fixture_content_course on public.academy_courses for select to authenticated
 using(public.academy_evo360_my_course_access(id) in ('training','review'));
create policy evo360_fixture_content_module on public.academy_modules for select to authenticated
 using(public.academy_evo360_my_course_access(course_id) in ('training','review'));
create policy evo360_fixture_content_lesson on public.academy_lessons for select to authenticated
 using(exists(select 1 from public.academy_modules m where m.id=module_id and public.academy_evo360_my_course_access(m.course_id) in ('training','review')));
create policy evo360_fixture_content_block on public.academy_lesson_blocks for select to authenticated
 using(exists(select 1 from public.academy_lessons l join public.academy_modules m on m.id=l.module_id where l.id=lesson_id and public.academy_evo360_my_course_access(m.course_id) in ('training','review')));

-- Candidate restrictive participation policy. Target IDs resolve through the
-- relational tables under a private definer; the requester is always auth.uid().
-- Preserve unrelated courses and independently active legacy direct enrollment.
-- Even an erroneous cross-workspace product mapping is treated as scoped, never
-- as an unprotected legacy case. Production staff checks must use verified
-- academy_can_manage_course/is_platform_super_admin instead of fixture helper.
create function academy_private.evo360_fixture_course_gate(course uuid,allow_review boolean) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); scoped boolean; entitlement text;
begin
  if actor is null or course is null then return false; end if;
  select exists(select 1 from public.academy_product_contents pc where pc.course_id=course and pc.content_type='course'
     and pc.product_id in ('ec360000-a710-4e60-8600-0e0c00000001'::uuid,'ec360000-a710-4e60-8600-0e0c00000002'::uuid,'ec360000-a710-4e60-8600-0e0c00000003'::uuid))
    or exists(select 1 from academy_private.evo360_paid_course_entitlements g where g.course_id=course) into scoped;
  if not scoped then return true; end if;
  if public.fixture_staff_course(course) then return true; end if;
  if not exists(select 1 from public.academy_profiles p where p.id=actor and p.account_status='active') then return false; end if;
  if public.fixture_legacy_course(course) then return true; end if;
  entitlement:=academy_private.evo360_access_level(actor,course,transaction_timestamp());
  return entitlement='training' or (allow_review and entitlement='review');
end;
$$;
revoke all on function academy_private.evo360_fixture_course_gate(uuid,boolean) from public,anon,authenticated;
grant execute on function academy_private.evo360_fixture_course_gate(uuid,boolean) to authenticated;
create function academy_private.evo360_fixture_activity_write(target uuid,kind text) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare course uuid;
begin
  if auth.uid() is null then return false; end if;
  if kind='lesson' then
    select m.course_id into course from public.academy_lessons l join public.academy_modules m on m.id=l.module_id where l.id=target;
  elsif kind='assessment' then
    select a.course_id into course from public.academy_assessments a where a.id=target;
  else return false; end if;
  return coalesce(academy_private.evo360_fixture_course_gate(course,false),false);
end;
$$;
revoke all on function academy_private.evo360_fixture_activity_write(uuid,text) from public,anon,authenticated;
grant execute on function academy_private.evo360_fixture_activity_write(uuid,text) to authenticated;

-- Restrict the existing package read path, even if its permissive policy still
-- accepts an extended expiry or a corrupted mapping. Course metadata stays
-- governed by catalog policy; paid lesson content and tests have distinct gates.
create policy evo360_fixture_module_guard on public.academy_modules as restrictive for select to authenticated
 using(academy_private.evo360_fixture_course_gate(course_id,true));
create policy evo360_fixture_lesson_guard on public.academy_lessons as restrictive for select to authenticated
 using(exists(select 1 from public.academy_modules m where m.id=module_id and academy_private.evo360_fixture_course_gate(m.course_id,true)));
create policy evo360_fixture_block_guard on public.academy_lesson_blocks as restrictive for select to authenticated
 using(exists(select 1 from public.academy_lessons l join public.academy_modules m on m.id=l.module_id where l.id=lesson_id and academy_private.evo360_fixture_course_gate(m.course_id,true)));
create policy evo360_fixture_assessment_guard on public.academy_assessments as restrictive for select to authenticated
 using(academy_private.evo360_fixture_course_gate(course_id,false));
create policy evo360_fixture_progress_insert on public.academy_lesson_progress as restrictive for insert to authenticated with check(academy_private.evo360_fixture_activity_write(lesson_id,'lesson'));
create policy evo360_fixture_progress_update on public.academy_lesson_progress as restrictive for update to authenticated using(academy_private.evo360_fixture_activity_write(lesson_id,'lesson')) with check(academy_private.evo360_fixture_activity_write(lesson_id,'lesson'));
create policy evo360_fixture_progress_delete on public.academy_lesson_progress as restrictive for delete to authenticated using(academy_private.evo360_fixture_activity_write(lesson_id,'lesson'));
create policy evo360_fixture_attempt_insert on public.academy_assessment_attempts as restrictive for insert to authenticated with check(academy_private.evo360_fixture_activity_write(assessment_id,'assessment'));
create policy evo360_fixture_attempt_update on public.academy_assessment_attempts as restrictive for update to authenticated using(academy_private.evo360_fixture_activity_write(assessment_id,'assessment')) with check(academy_private.evo360_fixture_activity_write(assessment_id,'assessment'));
create policy evo360_fixture_attempt_delete on public.academy_assessment_attempts as restrictive for delete to authenticated using(academy_private.evo360_fixture_activity_write(assessment_id,'assessment'));

insert into public.academy_courses(id,workspace_id,status,slug) values
 ('20000000-0000-4000-8000-000000000003','91000000-0000-4000-8000-000000000001','published','legacy-qa');
insert into public.academy_enrollments values
 ('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','active',null);
insert into public.academy_modules values
 ('21000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000003'),
 ('21000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
 ('21000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
insert into public.academy_lessons values
 ('22000000-0000-4000-8000-000000000003','21000000-0000-4000-8000-000000000003'),
 ('22000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000001'),
 ('22000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000002');
insert into public.academy_lesson_blocks values
 ('23000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000001','QA local'),
 ('23000000-0000-4000-8000-000000000002','22000000-0000-4000-8000-000000000002','QA another workspace');
insert into public.academy_assessments values
 ('24000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
 ('24000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.check_eq('old package function would read cross-workspace mapping',public.fixture_existing_course_read('20000000-0000-4000-8000-000000000002')::text,'true');
select pg_temp.check_eq('active buyer reads only its course modules', (select count(*)::text from public.academy_modules),'1');
insert into public.academy_lesson_progress values ('25000000-0000-4000-8000-000000000001',auth.uid(),'22000000-0000-4000-8000-000000000001',false);
insert into public.academy_assessment_attempts values ('26000000-0000-4000-8000-000000000001',auth.uid(),'24000000-0000-4000-8000-000000000001','draft');
select pg_temp.check_eq('active training can submit both owned activity rows',(select count(*)::text from public.academy_lesson_progress),'1');
do $$begin
 begin insert into public.academy_lesson_progress values ('25000000-0000-4000-8000-000000000002',auth.uid(),'22000000-0000-4000-8000-000000000002',true); raise exception 'cross workspace write allowed';
 exception when insufficient_privilege then raise notice 'PASS cross-workspace progress denied'; end;
 begin insert into public.academy_assessment_attempts values ('26000000-0000-4000-8000-000000000002',auth.uid(),'24000000-0000-4000-8000-000000000002','submitted'); raise exception 'cross workspace attempt allowed';
 exception when insufficient_privilege then raise notice 'PASS cross-workspace attempt denied'; end;
 begin update public.academy_lesson_progress set lesson_id='22000000-0000-4000-8000-000000000002' where id='25000000-0000-4000-8000-000000000001'; raise exception 'cross workspace progress move allowed';
 exception when insufficient_privilege then raise notice 'PASS cross-workspace progress move denied'; end;
 begin update public.academy_assessment_attempts set assessment_id='24000000-0000-4000-8000-000000000002' where id='26000000-0000-4000-8000-000000000001'; raise exception 'cross workspace attempt move allowed';
 exception when insufficient_privilege then raise notice 'PASS cross-workspace attempt move denied'; end;
end$$;
reset role;
update public.academy_student_access set granted_at=now()-interval '90 days',expires_at=now();
set local role authenticated;
select pg_temp.check_eq('day 91 reads purchased course modules',(select count(*)::text from public.academy_modules),'1');
select pg_temp.check_eq('day 91 reads purchased lessons',(select count(*)::text from public.academy_lessons),'1');
select pg_temp.check_eq('day 91 reads bought lesson blocks only',(select count(*)::text from public.academy_lesson_blocks),'1');
select pg_temp.check_eq('review does not expose assessments',(select count(*)::text from public.academy_assessments),'0');
select pg_temp.check_eq('student can still read old own progress',(select count(*)::text from public.academy_lesson_progress),'1');
select pg_temp.check_eq('student can still read old own attempt',(select count(*)::text from public.academy_assessment_attempts),'1');
do $$declare n integer; begin
 begin insert into public.academy_lesson_progress values ('25000000-0000-4000-8000-000000000003',auth.uid(),'22000000-0000-4000-8000-000000000001',true); raise exception 'review progress insert allowed';
 exception when insufficient_privilege then raise notice 'PASS review cannot insert progress'; end;
 begin insert into public.academy_assessment_attempts values ('26000000-0000-4000-8000-000000000003',auth.uid(),'24000000-0000-4000-8000-000000000001','submitted'); raise exception 'review attempt insert allowed';
 exception when insufficient_privilege then raise notice 'PASS review cannot insert attempt'; end;
 update public.academy_lesson_progress set completed=true; get diagnostics n=row_count; if n<>0 then raise exception 'review updated progress'; end if; raise notice 'PASS review cannot modify progress';
 update public.academy_assessment_attempts set status='submitted'; get diagnostics n=row_count; if n<>0 then raise exception 'review updated attempt'; end if; raise notice 'PASS review cannot modify attempt';
 delete from public.academy_lesson_progress; get diagnostics n=row_count; if n<>0 then raise exception 'review deleted progress'; end if; raise notice 'PASS review cannot delete progress';
 delete from public.academy_assessment_attempts; get diagnostics n=row_count; if n<>0 then raise exception 'review deleted attempt'; end if; raise notice 'PASS review cannot delete attempt';
end$$;
reset role;
update public.academy_student_access set expires_at=now()+interval '7 days';
set local role authenticated;
select pg_temp.check_eq('extended package expiry cannot reopen assessment after day 90',(select count(*)::text from public.academy_assessments),'0');
select pg_temp.check_eq('extended package expiry does not reopen participation',academy_private.evo360_fixture_activity_write('22000000-0000-4000-8000-000000000001','lesson')::text,'false');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
insert into public.academy_lesson_progress values ('25000000-0000-4000-8000-000000000004',auth.uid(),'22000000-0000-4000-8000-000000000001',false);
select pg_temp.check_eq('independent valid legacy enrollment permits participation',(select count(*)::text from public.academy_lesson_progress),'1');
insert into public.academy_lesson_progress values ('25000000-0000-4000-8000-000000000005',auth.uid(),'22000000-0000-4000-8000-000000000003',false);
select pg_temp.check_eq('unrelated legacy course participation preserved',(select count(*)::text from public.academy_lesson_progress),'2');
reset role;
update academy_private.evo360_paid_course_entitlements set revoked_at=now();
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.check_eq('revoked review cannot read bought content',(select count(*)::text from public.academy_lesson_blocks),'0');
reset role;
rollback;
