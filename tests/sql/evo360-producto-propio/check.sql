set role authenticated;
do $test$
begin
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
  if (select array_agg(id order by id) from public.academy_products)
      is distinct from array['ec360000-a710-4e60-8600-0e0c00000001'::uuid]
    then raise exception 'Se expuso un paquete vencido, inactivo o ajeno'; end if;
  if (select count(p.id) from public.academy_student_access a left join public.academy_products p on p.id=a.product_id)<>1
    then raise exception 'La relación que usa el aula no devuelve exactamente su paquete vigente'; end if;
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
  if exists(select 1 from public.academy_products) then raise exception 'Acceso revocado pero visible'; end if;
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
  if exists(select 1 from public.academy_products) then raise exception 'Alumno suspendido pudo leer'; end if;
end
$test$;
reset role;
do $test$
begin
  if has_function_privilege('anon','academy_private.has_own_evo360_product_grant(uuid)','execute')
    then raise exception 'Función accesible a anónimo'; end if;
end
$test$;
select 'PASS: producto propio visible; vencido, revocado, suspendido, inactivo y fuera de alcance bloqueados' as resultado;
