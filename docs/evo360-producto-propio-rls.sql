-- Deja que un alumno confirme el estado de su paquete vigente sin exponer el catálogo privado.
-- La consulta del grant se ejecuta como owner para evitar recursión entre los dos RLS.
begin;

create function academy_private.has_own_evo360_product_grant(target_product uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $function$
  select target_product in (
    'ec360000-a710-4e60-8600-0e0c00000001'::uuid,
    'ec360000-a710-4e60-8600-0e0c00000002'::uuid,
    'ec360000-a710-4e60-8600-0e0c00000003'::uuid
  )
  and exists (
    select 1
    from public.academy_student_access a
    join public.academy_profiles p
      on p.id=a.user_id and p.account_status='active'
    where a.product_id=target_product and a.user_id=(select auth.uid())
      and a.status='active' and a.expires_at>now()
  )
$function$;

revoke all on function academy_private.has_own_evo360_product_grant(uuid) from public, anon;
grant execute on function academy_private.has_own_evo360_product_grant(uuid) to authenticated;

create policy evo360_own_active_product_read on public.academy_products
  for select to authenticated
  using (status='active' and academy_private.has_own_evo360_product_grant(id));

commit;

-- Reversión: DROP POLICY evo360_own_active_product_read ON public.academy_products;
-- después DROP FUNCTION academy_private.has_own_evo360_product_grant(uuid).
