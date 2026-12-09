-- Compás EVO 360: paquetes acumulativos sin otorgar accesos ni activar agentes.
-- La inscripción directa y cada paquete se evalúan por separado; suspender uno no toca el otro.
begin;

do $catalog$
declare
  target_workspace uuid;
begin
  select w.id into strict target_workspace from public.workspaces w
    join public.academy_courses c on c.workspace_id=w.id
    where w.slug='proyecto-compas' and w.status='active' and c.slug='evo360-lia-posiciona-tu-marca';
  if exists(select 1 from public.academy_products p where p.id in ('ec360000-a710-4e60-8600-0e0c00000001'::uuid, 'ec360000-a710-4e60-8600-0e0c00000002'::uuid, 'ec360000-a710-4e60-8600-0e0c00000003'::uuid) or p.slug in ('evo360-organiza','evo360-implementa','evo360-dirige')) then
    raise exception 'Ya existen productos EVO 360; revisar antes de sobrescribir';
  end if;
  if (select count(*) from public.academy_courses where status='published' and id in ('f6ea2179-09e6-4736-b6a1-0e90a5191cc4','2c360000-a710-4e60-8600-0e0c0a000001','2c360000-a710-4e60-8600-0e0c0a000002','2c360000-a710-4e60-8600-0e0c0a000003','2c360000-a710-4e60-8600-0e0c0a000004','2c360000-a710-4e60-8600-0e0c0a000005','2c360000-a710-4e60-8600-0e0c0a000006','2c360000-a710-4e60-8600-0e0c0a000008','2c360000-a710-4e60-8600-0e0c0a000009','2c360000-a710-4e60-8600-0e0c0a000010','2c360000-a710-4e60-8600-0e0c0a000007')) <> 11 then
    raise exception 'No se encontraron las once especialidades publicadas';
  end if;
  insert into public.academy_products(id,workspace_id,name,slug,product_type,description,price,currency,status,payment_url)
    values ('ec360000-a710-4e60-8600-0e0c00000001',target_workspace,'EVO Organiza','evo360-organiza','bundle','Ordena tu oferta y prepara una acción para tu página.',2990,'MXN','active',null),
    ('ec360000-a710-4e60-8600-0e0c00000002',target_workspace,'EVO Implementa','evo360-implementa','bundle','Conecta la captación, la calificación, el seguimiento y el cierre.',6490,'MXN','active',null),
    ('ec360000-a710-4e60-8600-0e0c00000003',target_workspace,'EVO Dirige','evo360-dirige','bundle','Coordina el negocio y revisa resultados con evidencia.',12490,'MXN','active',null);
  insert into public.academy_product_contents(product_id,content_type,course_id)
    values ('ec360000-a710-4e60-8600-0e0c00000001','course','f6ea2179-09e6-4736-b6a1-0e90a5191cc4'),
    ('ec360000-a710-4e60-8600-0e0c00000002','course','f6ea2179-09e6-4736-b6a1-0e90a5191cc4'),
    ('ec360000-a710-4e60-8600-0e0c00000002','course','2c360000-a710-4e60-8600-0e0c0a000001'),
    ('ec360000-a710-4e60-8600-0e0c00000002','course','2c360000-a710-4e60-8600-0e0c0a000002'),
    ('ec360000-a710-4e60-8600-0e0c00000002','course','2c360000-a710-4e60-8600-0e0c0a000003'),
    ('ec360000-a710-4e60-8600-0e0c00000002','course','2c360000-a710-4e60-8600-0e0c0a000004'),
    ('ec360000-a710-4e60-8600-0e0c00000003','course','f6ea2179-09e6-4736-b6a1-0e90a5191cc4'),
    ('ec360000-a710-4e60-8600-0e0c00000003','course','2c360000-a710-4e60-8600-0e0c0a000001'),
    ('ec360000-a710-4e60-8600-0e0c00000003','course','2c360000-a710-4e60-8600-0e0c0a000002'),
    ('ec360000-a710-4e60-8600-0e0c00000003','course','2c360000-a710-4e60-8600-0e0c0a000003'),
    ('ec360000-a710-4e60-8600-0e0c00000003','course','2c360000-a710-4e60-8600-0e0c0a000004'),
    ('ec360000-a710-4e60-8600-0e0c00000003','course','2c360000-a710-4e60-8600-0e0c0a000005'),
    ('ec360000-a710-4e60-8600-0e0c00000003','course','2c360000-a710-4e60-8600-0e0c0a000006'),
    ('ec360000-a710-4e60-8600-0e0c00000003','course','2c360000-a710-4e60-8600-0e0c0a000008'),
    ('ec360000-a710-4e60-8600-0e0c00000003','course','2c360000-a710-4e60-8600-0e0c0a000009'),
    ('ec360000-a710-4e60-8600-0e0c00000003','course','2c360000-a710-4e60-8600-0e0c0a000010'),
    ('ec360000-a710-4e60-8600-0e0c00000003','course','2c360000-a710-4e60-8600-0e0c0a000007');
end
$catalog$;

CREATE OR REPLACE FUNCTION academy_private.can_read_course(target_course_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select auth.uid() is not null and exists(
    select 1
    from public.academy_courses c
    where c.id=target_course_id
      and (
        public.is_platform_super_admin()
        or exists(
          select 1
          from public.workspace_members wm
          where wm.workspace_id=c.workspace_id
            and wm.user_id=auth.uid()
            and wm.status='active'
            and wm.role in ('owner','admin','manager','instructor')
        )
        or exists(
          select 1
          from public.academy_enrollments e
          where e.course_id=c.id
            and e.user_id=auth.uid()
            and e.status in ('active','completed')
            and (e.expires_at is null or e.expires_at>now())
        )
        or (c.status = 'published' and exists (
          select 1 from public.academy_student_access a
          join public.academy_products p on p.id=a.product_id and p.status='active'
          join public.academy_product_contents pc on pc.product_id=a.product_id and pc.content_type='course' and pc.course_id=c.id
          where a.product_id in ('ec360000-a710-4e60-8600-0e0c00000001'::uuid, 'ec360000-a710-4e60-8600-0e0c00000002'::uuid, 'ec360000-a710-4e60-8600-0e0c00000003'::uuid) and a.user_id=auth.uid() and a.status='active'
            and a.expires_at>now()
        ))
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.admin_grant_product_access(target_user uuid, target_product uuid, access_source text DEFAULT 'manual'::text, access_reference text DEFAULT NULL::text, access_expires_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  aid uuid;
  r record;
  v_workspace uuid;
  is_evo_package boolean := target_product in ('ec360000-a710-4e60-8600-0e0c00000001'::uuid, 'ec360000-a710-4e60-8600-0e0c00000002'::uuid, 'ec360000-a710-4e60-8600-0e0c00000003'::uuid);
begin
  if auth.uid() is null then
    raise exception 'Autenticación requerida';
  end if;

  select p.workspace_id into v_workspace
  from public.academy_products p
  where p.id=target_product;

  if v_workspace is null then
    raise exception 'Producto no encontrado';
  end if;

  if not public.academy_can_manage_workspace(v_workspace) then
    raise exception 'No tienes permisos para administrar este producto';
  end if;

  if not exists(select 1 from public.academy_profiles ap where ap.id=target_user) then
    raise exception 'Perfil académico no encontrado';
  end if;

  if is_evo_package then
    if not exists (select 1 from public.academy_products where id=target_product and status='active') then
      raise exception 'Paquete EVO 360 inactivo';
    end if;
    access_expires_at:=coalesce(access_expires_at,now()+interval '90 days');
    if access_expires_at<=now() then
      raise exception 'La vigencia del paquete debe terminar en el futuro';
    end if;
  end if;

  insert into public.academy_profile_workspaces(user_id,workspace_id,relationship,status)
  values(target_user,v_workspace,'student','active')
  on conflict(user_id,workspace_id) do update
  set status='active',updated_at=now();

  insert into public.academy_student_access(
    user_id,product_id,status,source,reference,granted_by,granted_at,expires_at,updated_at
  )
  values(
    target_user,target_product,'active',coalesce(access_source,'manual'),
    access_reference,auth.uid(),now(),access_expires_at,now()
  )
  on conflict(user_id,product_id) do update
  set status='active',
      source=excluded.source,
      reference=excluded.reference,
      granted_by=auth.uid(),
      granted_at=now(),
      expires_at=excluded.expires_at,
      updated_at=now()
  returning id into aid;

  for r in
    select *
    from public.academy_product_contents
    where product_id=target_product
  loop
    if r.content_type='course' and not is_evo_package then
      insert into public.academy_enrollments(user_id,course_id,status,enrolled_at,expires_at)
      values(target_user,r.course_id,'active',now(),access_expires_at)
      on conflict(user_id,course_id) do update
      set status='active',
          enrolled_at=now(),
          expires_at=excluded.expires_at;
    elsif r.content_type='resource' then
      insert into public.academy_resource_access(
        user_id,resource_id,product_id,status,granted_at,expires_at
      )
      values(
        target_user,r.resource_id,target_product,'active',now(),access_expires_at
      )
      on conflict(user_id,resource_id,product_id) do update
      set status='active',
          granted_at=now(),
          expires_at=excluded.expires_at;
    end if;
  end loop;

  insert into public.academy_access_history(
    access_id,user_id,product_id,action,new_status,reference,performed_by
  )
  values(
    aid,target_user,target_product,'granted','active',access_reference,auth.uid()
  );

  return aid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_change_student_access_status(target_access uuid, new_status text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  a public.academy_student_access%rowtype;
  r record;
  old_status text;
  v_workspace uuid;
begin
  if auth.uid() is null then
    raise exception 'Autenticación requerida';
  end if;

  if new_status not in ('active','suspended','revoked','expired') then
    raise exception 'Estado inválido';
  end if;

  select sa.*
  into a
  from public.academy_student_access sa
  where sa.id=target_access;

  if a.id is null then
    raise exception 'Acceso no encontrado';
  end if;

  select p.workspace_id into v_workspace
  from public.academy_products p
  where p.id=a.product_id;

  if v_workspace is null then
    raise exception 'Producto no encontrado';
  end if;

  if not public.academy_can_manage_workspace(v_workspace) then
    raise exception 'No tienes permisos para administrar este acceso';
  end if;

  old_status:=a.status;

  update public.academy_student_access
  set status=new_status,updated_at=now()
  where id=target_access;

  for r in
    select *
    from public.academy_product_contents
    where product_id=a.product_id
  loop
    if r.content_type='course' and a.product_id not in ('ec360000-a710-4e60-8600-0e0c00000001'::uuid, 'ec360000-a710-4e60-8600-0e0c00000002'::uuid, 'ec360000-a710-4e60-8600-0e0c00000003'::uuid) then
      update public.academy_enrollments
      set status=case when new_status='active' then 'active' else 'cancelled' end
      where user_id=a.user_id
        and course_id=r.course_id;
    elsif r.content_type='resource' then
      update public.academy_resource_access
      set status=new_status
      where user_id=a.user_id
        and resource_id=r.resource_id
        and product_id=a.product_id;
    end if;
  end loop;

  insert into public.academy_access_history(
    access_id,user_id,product_id,action,previous_status,new_status,performed_by
  )
  values(
    a.id,a.user_id,a.product_id,new_status,old_status,new_status,auth.uid()
  );
end;
$function$;

commit;
