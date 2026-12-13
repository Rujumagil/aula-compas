create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
grant usage on schema auth to authenticated;
alter table public.academy_profiles add column role text not null default 'student';
alter table public.academy_courses add column slug text;
update public.academy_courses set slug='evo360-lia-posiciona-tu-marca'
where id='20000000-0000-4000-8000-000000000001';
create table public.academy_enrollments(course_id uuid,user_id uuid,status text,expires_at timestamptz);
create table public.workspace_members(workspace_id uuid,user_id uuid,status text,role text);
create table academy_private.lia_pilot_members(user_id uuid primary key,expires_at timestamptz);
create table academy_private.lia_pilot_usage(day date,user_id uuid,action text,units integer default 1,
  primary key (day,user_id,action));
grant select on public.academy_enrollments, public.workspace_members, academy_private.lia_pilot_members to service_role;
grant select,insert,update on academy_private.lia_pilot_usage to service_role;
-- Minimal previous function casing: existing endpoint, owner/ACL and direct enrollment behavior.
create function public.academy_reserve_lia_pilot(p_user uuid,p_action text)
returns text language sql security invoker set search_path='' as $$
select case when p_action='status' and exists (
  select 1 from academy_private.lia_pilot_members m
  join public.academy_enrollments e using(user_id)
  join public.academy_courses c on c.id=e.course_id
  where m.user_id=p_user and m.expires_at>now() and e.status='active'
  and c.slug='evo360-lia-posiciona-tu-marca'
) then 'ok' else 'denied' end;
$$;
revoke all on function public.academy_reserve_lia_pilot(uuid,text) from public;
grant execute on function public.academy_reserve_lia_pilot(uuid,text) to service_role;
insert into academy_private.lia_pilot_members values
('10000000-0000-4000-8000-000000000001',now()+interval '1 day'),
('10000000-0000-4000-8000-000000000002',now()+interval '1 day');
insert into public.academy_enrollments values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','active',null);
update public.academy_student_access set granted_at=now()-interval '1 day',expires_at=now()+interval '89 days';
update public.academy_orders set approved_at=now()-interval '1 day';
insert into academy_private.evo360_paid_course_entitlements(access_id,course_id,verified_order_id)
values('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001');
