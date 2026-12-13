-- Staging candidate only. Apply after evo360-entitlements-candidate.sql.
-- Do not widen academy_private.can_read_course: that gate is shared by participation paths.
begin;

create function academy_private.evo360_my_course_access(p_course uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then 'none'
    else academy_private.evo360_access_level(auth.uid(), p_course, transaction_timestamp())
  end;
$$;
revoke all on function academy_private.evo360_my_course_access(uuid) from public, anon, authenticated;
grant execute on function academy_private.evo360_my_course_access(uuid) to authenticated;

create function public.academy_evo360_my_course_access(p_course uuid)
returns text language sql stable security invoker set search_path = '' as $$
  select academy_private.evo360_my_course_access(p_course);
$$;
revoke all on function public.academy_evo360_my_course_access(uuid) from public, anon, authenticated;
grant execute on function public.academy_evo360_my_course_access(uuid) to authenticated;

-- Matches the deployed pilot contract except for adding the bounded training path.
-- Preserve separate historical enrollment/admin paths, membership and unchanged quotas.
create or replace function public.academy_reserve_lia_pilot(p_user uuid,p_action text)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'America/Mexico_City')::date;
  total integer;
  personal integer;
begin
  if p_action is null or p_action not in ('status','andy','lia') then return 'denied'; end if;
  if not exists (
    select 1 from academy_private.lia_pilot_members pm
    where pm.user_id=p_user and pm.expires_at>now()
  ) or not exists (
    select 1 from public.academy_courses c
    join public.academy_profiles p on p.id=p_user and p.account_status='active'
    where c.slug='evo360-lia-posiciona-tu-marca' and c.status='published'
      and (
        exists (
          select 1 from public.academy_enrollments e where e.course_id=c.id and e.user_id=p_user
            and e.status in ('active','completed') and (e.expires_at is null or e.expires_at>now())
        )
        or (p.role='admin' and exists (
          select 1 from public.workspace_members w where w.workspace_id=c.workspace_id
            and w.user_id=p_user and w.status='active' and w.role in ('owner','admin','manager')
        ))
        or academy_private.evo360_access_level(p_user,c.id,transaction_timestamp())='training'
      )
  ) then return 'denied'; end if;
  if p_action='status' then return 'ok'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('compas-evo360-lia-pilot-quota-v1',0));
  select coalesce(sum(units),0), coalesce(sum(units) filter(where user_id=p_user),0)
    into total, personal from academy_private.lia_pilot_usage where day=today;
  if total>=20 or personal>=3 then return 'quota'; end if;
  insert into academy_private.lia_pilot_usage(day,user_id,action) values(today,p_user,p_action)
  on conflict(day,user_id,action) do update set units=academy_private.lia_pilot_usage.units+1;
  return 'ok';
end;
$$;
revoke all on function public.academy_reserve_lia_pilot(uuid,text) from public, anon, authenticated;
grant execute on function public.academy_reserve_lia_pilot(uuid,text) to service_role;
commit;
