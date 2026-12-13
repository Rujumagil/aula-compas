-- January 2027 candidate. Isolated migration: does not modify existing entitlements, policies or billing.
begin;

create table academy_private.evo360_paid_course_entitlements (
  access_id uuid not null references public.academy_student_access(id),
  course_id uuid not null references public.academy_courses(id),
  verified_order_id uuid not null references public.academy_orders(id),
  verified_at timestamptz not null default statement_timestamp(),
  revoked_at timestamptz,
  primary key (access_id, course_id),
  check (revoked_at is null or revoked_at >= verified_at)
);
alter table academy_private.evo360_paid_course_entitlements enable row level security;
revoke all on academy_private.evo360_paid_course_entitlements from public, anon, authenticated;
grant select, insert, update on academy_private.evo360_paid_course_entitlements to service_role;

-- This evaluator is deliberately private. p_at is injectable for deterministic CI only;
-- a server integration must supply database time, never a client-provided clock.
create function academy_private.evo360_access_level(p_user uuid, p_course uuid, p_at timestamptz)
returns text language sql stable security invoker set search_path = '' as $$
  with eligible as (
    select a.id, a.status, a.granted_at, a.expires_at, p.status as product_status,
           (exists (
             select 1 from academy_private.evo360_paid_course_entitlements g
             join public.academy_orders o on o.id = g.verified_order_id
             where g.access_id = a.id and g.course_id = c.id
               and g.verified_at <= p_at and g.revoked_at is null
               and o.user_id = a.user_id and o.product_id = a.product_id
               and o.workspace_id = p.workspace_id and o.currency = 'MXN'
               and o.status in ('approved', 'paid') and o.approved_at <= p_at
               and case p.slug
                 when 'evo360-organiza' then o.amount = 2990
                 when 'evo360-implementa' then o.amount in (5990,6490)
                 when 'evo360-dirige' then o.amount = 12490
                 else false end
           )) as verified_purchase,
           (exists (
             select 1 from public.academy_product_contents pc
             where pc.product_id = p.id and pc.course_id = c.id and pc.content_type = 'course'
           )) as included
    from public.academy_courses c
    join public.academy_products p on p.workspace_id = c.workspace_id
    join public.academy_student_access a on a.product_id = p.id and a.user_id = p_user
    join public.academy_profiles u on u.id = a.user_id and u.account_status = 'active'
    where c.id = p_course and c.status = 'published'
      and (p.id,p.slug) in (
        ('ec360000-a710-4e60-8600-0e0c00000001'::uuid,'evo360-organiza'),
        ('ec360000-a710-4e60-8600-0e0c00000002'::uuid,'evo360-implementa'),
        ('ec360000-a710-4e60-8600-0e0c00000003'::uuid,'evo360-dirige')
      )
      and a.status in ('active', 'expired') and a.granted_at <= p_at
  )
  select case
    when exists(select 1 from eligible where
        status = 'active' and product_status = 'active' and included and
        expires_at > p_at and granted_at + interval '2160 hours' > p_at) then 'training'
    when exists(select 1 from eligible where verified_purchase and
        (expires_at <= p_at or granted_at + interval '2160 hours' <= p_at)) then 'review'
    else 'none' end;
$$;
revoke all on function academy_private.evo360_access_level(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function academy_private.evo360_access_level(uuid, uuid, timestamptz) to service_role;

commit;
