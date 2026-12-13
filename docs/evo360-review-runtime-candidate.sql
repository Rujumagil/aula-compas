-- Candidate: isolated staging only. Apply after both Evo360 entitlement candidates
-- in an explicit transaction. No billing, real access grants, or production activation.
-- Reproduces deployed contracts inspected 2026-12-13; preserve existing owner/ACL
-- snapshots during staging and verify actual API/Auth/Storage before release.
-- Gates still open: real isolated GoTrue/PostgREST session and storage signatures,
-- private schema exposure/owners/ACL, current type/constraint and trigger inventory,
-- validity of any historical manually granted extensions and grades, settled payment
-- attestation, frontend read-only mode with server RPC, backup/rollback.
-- Rollback: disable new UI mode; restore saved definitions and grants of shared
-- can_read_course, grading/certificate RPCs and private completion helper; drop
-- only these added policies/functions in dependency order after validating access.
-- Do not delete certificates, grades, paid snapshots or historical enrollments.
-- In the lab the entire candidate and its fixture are rolled back by runtime-check.


-- Scope is determined by the eleven approved IDs, known product mapping or paid snapshot,
-- not a browser flag. Corrupt cross-workspace relationships remain in scope and
-- fail the actual entitlement gate rather than escaping as legacy.
create function academy_private.evo360_is_scoped_course(p_course uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select p_course in (
  'f6ea2179-09e6-4736-b6a1-0e90a5191cc4'::uuid,
  '2c360000-a710-4e60-8600-0e0c0a000001'::uuid,'2c360000-a710-4e60-8600-0e0c0a000002'::uuid,
  '2c360000-a710-4e60-8600-0e0c0a000003'::uuid,'2c360000-a710-4e60-8600-0e0c0a000004'::uuid,
  '2c360000-a710-4e60-8600-0e0c0a000005'::uuid,'2c360000-a710-4e60-8600-0e0c0a000006'::uuid,
  '2c360000-a710-4e60-8600-0e0c0a000007'::uuid,'2c360000-a710-4e60-8600-0e0c0a000008'::uuid,
  '2c360000-a710-4e60-8600-0e0c0a000009'::uuid,'2c360000-a710-4e60-8600-0e0c0a000010'::uuid
 ) or exists(select 1 from public.academy_product_contents pc where pc.course_id=p_course and pc.content_type='course'
  and pc.product_id in ('ec360000-a710-4e60-8600-0e0c00000001'::uuid,'ec360000-a710-4e60-8600-0e0c00000002'::uuid,'ec360000-a710-4e60-8600-0e0c00000003'::uuid))
  or exists(select 1 from academy_private.evo360_paid_course_entitlements g where g.course_id=p_course)
$$;
revoke all on function academy_private.evo360_is_scoped_course(uuid) from public,anon,authenticated;


-- Narrow the package branch of the existing shared gate. It remains participation
-- only; review entitlements must never enter this helper. Preserve direct enrollment
-- and staff access exactly as in the previously deployed gate.
create or replace function academy_private.can_read_course(target_course_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
   select 1 from public.academy_courses c where c.id=target_course_id and (
     public.is_platform_super_admin()
     or exists(select 1 from public.workspace_members wm where wm.workspace_id=c.workspace_id
       and wm.user_id=auth.uid() and wm.status='active' and wm.role in ('owner','admin','manager','instructor'))
     or (exists(select 1 from public.academy_enrollments e where e.course_id=c.id
       and e.user_id=auth.uid() and e.status in ('active','completed')
       and (e.expires_at is null or e.expires_at>now()))
       and (not academy_private.evo360_is_scoped_course(c.id)
         or exists(select 1 from public.academy_profiles p where p.id=auth.uid() and p.account_status='active')))
     or academy_private.evo360_access_level(auth.uid(),c.id,transaction_timestamp())='training'
   )
 )
$$;

-- A separate own-account content access RPC, including legacy enrollment; no
-- caller-supplied actor, date or workspace. Review cannot grant participation.
create function public.academy_evo360_my_course_mode(p_course uuid)
returns text language sql stable security invoker set search_path='' as $$
 select case when auth.uid() is null then 'none'
   when academy_private.can_read_course(p_course) then 'training'
   when academy_private.evo360_my_course_access(p_course)='review' then 'review'
   else 'none' end
$$;
revoke all on function public.academy_evo360_my_course_mode(uuid) from public,anon,authenticated;
grant execute on function public.academy_evo360_my_course_mode(uuid) to authenticated;

create policy evo360_paid_review_course on public.academy_courses for select to authenticated
 using(public.academy_evo360_my_course_access(id)='review');
create policy evo360_paid_review_module on public.academy_modules for select to authenticated
 using(public.academy_evo360_my_course_access(course_id)='review');
create policy evo360_paid_review_lesson on public.academy_lessons for select to authenticated
 using(exists(select 1 from public.academy_modules m where m.id=module_id and public.academy_evo360_my_course_access(m.course_id)='review'));
create policy evo360_paid_review_block on public.academy_lesson_blocks for select to authenticated
 using(exists(select 1 from public.academy_lessons l join public.academy_modules m on m.id=l.module_id where l.id=lesson_id and public.academy_evo360_my_course_access(m.course_id)='review'));
create policy evo360_paid_review_resource on public.academy_resources for select to authenticated
 using(exists(select 1 from public.academy_courses c where c.id=course_id and c.workspace_id=academy_resources.workspace_id
   and public.academy_evo360_my_course_access(c.id)='review'));

-- Match the existing course-scoped lesson-media convention and exact resource
-- attachment mapping. No other bucket or storage mutation is touched. Invalid,
-- ambiguous/unscoped path does not gain review authorization.
create policy evo360_paid_review_lesson_media on storage.objects for select to authenticated
 using(bucket_id='lesson-media' and case
   when split_part(name,'/',1)='courses'
    and split_part(name,'/',2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and split_part(name,'/',3)<>''
   then public.academy_evo360_my_course_access(split_part(name,'/',2)::uuid)='review'
   else false end);
create policy evo360_paid_review_digital_product on storage.objects for select to authenticated
 using(bucket_id='digital-products' and exists(
   select 1 from public.academy_resources r join public.academy_courses c on c.id=r.course_id and c.workspace_id=r.workspace_id
   where r.file_path=objects.name and public.academy_evo360_my_course_access(c.id)='review'
 ));

-- A scoped course resource with an inconsistent workspace is not student
-- content. Existing managers of the course or resource workspace retain access
-- for reconciliation; public/legacy unrelated resources keep current policies.
create function academy_private.evo360_resource_read_gate(p_resource uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare r public.academy_resources%rowtype; c_workspace uuid;
begin
 if auth.uid() is null then return false; end if;
 select * into r from public.academy_resources where id=p_resource;
 if not found then return false; end if;
 if r.course_id is null or not academy_private.evo360_is_scoped_course(r.course_id) then return true; end if;
 if public.academy_can_manage_course(r.course_id)
    or (r.workspace_id is not null and public.academy_can_manage_workspace(r.workspace_id)) then return true; end if;
 select c.workspace_id into c_workspace from public.academy_courses c where c.id=r.course_id;
 if c_workspace is null or r.workspace_id is distinct from c_workspace then return false; end if;
 return academy_private.can_read_course(r.course_id)
    or academy_private.evo360_access_level(auth.uid(),r.course_id,transaction_timestamp())='review';
end
$$;
revoke all on function academy_private.evo360_resource_read_gate(uuid) from public,anon,authenticated;
grant execute on function academy_private.evo360_resource_read_gate(uuid) to authenticated;
create policy evo360_resource_scope_guard on public.academy_resources as restrictive for select to authenticated
 using(academy_private.evo360_resource_read_gate(id));


-- Existing permissive policies still govern owner/manager rights. These
-- restrictive policies add only a veto for the scoped product courses.
-- Student direct grading/certificate writes are never allowed, even in training;
-- approved grade mutations happen through the server RPCs below.
create function academy_private.evo360_activity_write(p_target uuid,p_kind text,p_grading boolean)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare course uuid; actor uuid:=auth.uid();
begin
 if actor is null then return false; end if;
 case p_kind
  when 'lesson' then select m.course_id into course from public.academy_lessons l join public.academy_modules m on m.id=l.module_id where l.id=p_target;
  when 'block' then select m.course_id into course from public.academy_lesson_blocks b join public.academy_lessons l on l.id=b.lesson_id join public.academy_modules m on m.id=l.module_id where b.id=p_target;
  when 'assessment' then select a.course_id into course from public.academy_assessments a where a.id=p_target;
  when 'attempt' then select a.course_id into course from public.academy_assessment_attempts aa join public.academy_assessments a on a.id=aa.assessment_id where aa.id=p_target;
  when 'course' then select c.id into course from public.academy_courses c where c.id=p_target;
  else return false;
 end case;
 if course is null then return false; end if;
 if not academy_private.evo360_is_scoped_course(course) then return true; end if;
 if public.academy_can_manage_course(course) then return true; end if;
 if p_grading then return false; end if;
 return exists(select 1 from public.academy_profiles p where p.id=actor and p.account_status='active')
    and academy_private.can_read_course(course);
end
$$;
revoke all on function academy_private.evo360_activity_write(uuid,text,boolean) from public,anon,authenticated;
grant execute on function academy_private.evo360_activity_write(uuid,text,boolean) to authenticated;

-- Scope direct activity in each verified table; separate SELECT remains intact.
do $policies$
declare cfg record; tbl text; col text; kind text; grading text; pred text;
begin
 for cfg in select * from (values
   ('academy_lesson_progress','lesson_id','lesson','false'),
   ('academy_lesson_notes','lesson_id','lesson','false'),
   ('academy_lesson_slide_progress','lesson_id','lesson','false'),
   ('academy_block_responses','block_id','block','false'),
   ('academy_assessment_attempts','assessment_id','assessment','true'),
   ('academy_assessment_answers','attempt_id','attempt','true'),
   ('academy_certificates','course_id','course','true')
 ) v(t,c,k,g) loop
   tbl:=cfg.t; col:=cfg.c; kind:=cfg.k; grading:=cfg.g;
   pred:=format('academy_private.evo360_activity_write(%I,%L,%s)',col,kind,grading);
   execute format('create policy %I on public.%I as restrictive for insert to authenticated with check (%s)','evo360_'||tbl||'_insert_guard',tbl,pred);
   execute format('create policy %I on public.%I as restrictive for update to authenticated using (%s) with check (%s)','evo360_'||tbl||'_update_guard',tbl,pred,pred);
   execute format('create policy %I on public.%I as restrictive for delete to authenticated using (%s)','evo360_'||tbl||'_delete_guard',tbl,pred);
 end loop;
end
$policies$;

-- Student-only grading preflight. Staff management remains on its existing
-- path. Use dataset time, current account, active direct enrollment or scoped
-- package training; review or expired grants never start/save/submit an attempt.
create function academy_private.evo360_may_take_assessment(p_course uuid,p_start boolean)
returns boolean language sql stable security invoker set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.academy_profiles p where p.id=auth.uid() and p.account_status='active')
 and (
  exists(select 1 from public.academy_enrollments e where e.course_id=p_course and e.user_id=auth.uid()
    and (e.status='active' or (not p_start and e.status='completed')) and (e.expires_at is null or e.expires_at>now()))
  or academy_private.evo360_access_level(auth.uid(),p_course,transaction_timestamp())='training'
 )
$$;
revoke all on function academy_private.evo360_may_take_assessment(uuid,boolean) from public,anon,authenticated;

-- Existing server grading algorithm, explicit authentication and bounded eligibility.
CREATE FUNCTION academy_private.evo360_start_assessment_attempt(target_assessment uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=(select auth.uid()); a public.academy_assessments%rowtype; existing public.academy_assessment_attempts%rowtype; next_attempt integer;
begin
 if uid is null then raise exception 'Autenticación requerida'; end if;
 select * into a from public.academy_assessments where id=target_assessment and status='published'; if not found then raise exception 'Evaluación no disponible'; end if;
 if not academy_private.evo360_may_take_assessment(a.course_id,true) then raise exception 'No tienes acceso a este curso'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text||':'||a.id::text,0));
 if not academy_private.evo360_may_take_assessment(a.course_id,true) then raise exception 'No tienes acceso a este curso'; end if;
 select * into existing from public.academy_assessment_attempts where assessment_id=a.id and user_id=uid and status='in_progress' order by started_at desc limit 1 for update;
 if found then
   if a.time_limit_minutes is null or existing.started_at+make_interval(mins=>a.time_limit_minutes)>now() then return existing.id; end if;
   update public.academy_assessment_attempts set status='abandoned',submitted_at=now() where id=existing.id;
 end if;
 select coalesce(max(attempt_number),0)+1 into next_attempt from public.academy_assessment_attempts where assessment_id=a.id and user_id=uid;
 if a.max_attempts is not null and next_attempt>a.max_attempts then raise exception 'Ya utilizaste el número máximo de intentos'; end if;
 insert into public.academy_assessment_attempts(assessment_id,user_id,attempt_number,status) values(a.id,uid,next_attempt,'in_progress') returning id into existing.id;
 return existing.id;
end $function$;

-- Existing server grading algorithm, explicit authentication and bounded eligibility.
CREATE FUNCTION academy_private.evo360_save_assessment_answer(target_attempt uuid, target_question uuid, selected_options uuid[] DEFAULT '{}'::uuid[], answer_text text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=(select auth.uid()); at public.academy_assessment_attempts%rowtype; a public.academy_assessments%rowtype; q public.academy_assessment_questions%rowtype; invalid_count integer;
begin
 if uid is null then raise exception 'Autenticación requerida'; end if;
 select * into at from public.academy_assessment_attempts where id=target_attempt and user_id=uid and status='in_progress' for update; if not found then raise exception 'Intento no disponible'; end if;
 select * into a from public.academy_assessments where id=at.assessment_id and status='published'; if not found or not academy_private.evo360_may_take_assessment(a.course_id,false) then raise exception 'No tienes acceso vigente a esta evaluación'; end if;
 if a.time_limit_minutes is not null and at.started_at+make_interval(mins=>a.time_limit_minutes)<=now() then update public.academy_assessment_attempts set status='abandoned',submitted_at=now() where id=at.id; raise exception 'El tiempo de la evaluación terminó'; end if;
 select * into q from public.academy_assessment_questions where id=target_question and assessment_id=at.assessment_id; if not found then raise exception 'Pregunta inválida para este intento'; end if;
 select count(*) into invalid_count from unnest(coalesce(selected_options,'{}'::uuid[])) s(id) where not exists(select 1 from public.academy_assessment_options o where o.id=s.id and o.question_id=q.id);
 if invalid_count>0 then raise exception 'Una opción seleccionada no pertenece a esta pregunta'; end if;
 insert into public.academy_assessment_answers(attempt_id,question_id,selected_option_ids,text_answer,is_correct,points_awarded,answered_at)
 values(at.id,q.id,coalesce(selected_options,'{}'::uuid[]),nullif(trim(answer_text),''),null,null,now())
 on conflict(attempt_id,question_id) do update set selected_option_ids=excluded.selected_option_ids,text_answer=excluded.text_answer,is_correct=null,points_awarded=null,answered_at=now();
end $function$;

-- Existing server grading algorithm, explicit authentication and bounded eligibility.
CREATE FUNCTION academy_private.evo360_submit_assessment_attempt(target_attempt uuid)
 RETURNS TABLE(score numeric, passed boolean, result_status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=(select auth.uid()); at public.academy_assessment_attempts%rowtype; a public.academy_assessments%rowtype; q record; answer_row public.academy_assessment_answers%rowtype; correct_ids uuid[]; selected_ids uuid[]; exact_match boolean; has_answer boolean; total_points numeric:=0; earned_points numeric:=0; has_manual boolean:=false; final_score numeric; final_passed boolean;
begin
 if uid is null then raise exception 'Autenticación requerida'; end if;
 select * into at from public.academy_assessment_attempts where id=target_attempt and user_id=uid and status='in_progress' for update; if not found then raise exception 'Intento no disponible para entregar'; end if;
 select * into a from public.academy_assessments where id=at.assessment_id and status='published'; if not found or not academy_private.evo360_may_take_assessment(a.course_id,false) then raise exception 'No tienes acceso vigente a esta evaluación'; end if;
 if a.time_limit_minutes is not null and at.started_at+make_interval(mins=>a.time_limit_minutes)<now() then update public.academy_assessment_attempts set status='abandoned',submitted_at=now() where id=at.id; raise exception 'El tiempo de la evaluación terminó'; end if;
 for q in select * from public.academy_assessment_questions where assessment_id=a.id order by position,id loop
   total_points:=total_points+q.points;
   select * into answer_row from public.academy_assessment_answers where attempt_id=at.id and question_id=q.id; has_answer:=found;
   if q.question_type='short_text' then has_manual:=true; if has_answer then update public.academy_assessment_answers set is_correct=null,points_awarded=null where id=answer_row.id; end if; continue; end if;
   select coalesce(array_agg(id order by id),'{}'::uuid[]) into correct_ids from public.academy_assessment_options where question_id=q.id and is_correct=true;
   selected_ids:=case when has_answer then coalesce(answer_row.selected_option_ids,'{}'::uuid[]) else '{}'::uuid[] end;
   exact_match:=has_answer and cardinality(correct_ids)>0 and coalesce((select array_agg(x order by x) from unnest(selected_ids) x),'{}'::uuid[])=coalesce((select array_agg(x order by x) from unnest(correct_ids) x),'{}'::uuid[]);
   if has_answer then update public.academy_assessment_answers set is_correct=exact_match,points_awarded=case when exact_match then q.points else 0 end where id=answer_row.id; end if;
   if exact_match then earned_points:=earned_points+q.points; end if;
 end loop;
 if has_manual then update public.academy_assessment_attempts set status='submitted',score=null,passed=null,submitted_at=now() where id=at.id; return query select null::numeric,null::boolean,'submitted'::text; return; end if;
 final_score:=case when total_points>0 then round((earned_points/total_points)*100,2) else 0 end; final_passed:=final_score>=a.passing_score;
 update public.academy_assessment_attempts set status='graded',score=final_score,passed=final_passed,submitted_at=now(),graded_at=now() where id=at.id;
 return query select final_score,final_passed,'graded'::text;
end $function$;

revoke all on function academy_private.evo360_start_assessment_attempt(uuid) from public,anon,authenticated;
revoke all on function academy_private.evo360_save_assessment_answer(uuid,uuid,uuid[],text) from public,anon,authenticated;
revoke all on function academy_private.evo360_submit_assessment_attempt(uuid) from public,anon,authenticated;
grant execute on function academy_private.evo360_start_assessment_attempt(uuid) to authenticated;
grant execute on function academy_private.evo360_save_assessment_answer(uuid,uuid,uuid[],text) to authenticated;
grant execute on function academy_private.evo360_submit_assessment_attempt(uuid) to authenticated;

create or replace function public.start_assessment_attempt(target_assessment uuid)
returns uuid language sql security invoker set search_path='' as $$
 select academy_private.evo360_start_assessment_attempt(target_assessment)
$$;
create or replace function public.save_assessment_answer(target_attempt uuid,target_question uuid,selected_options uuid[] default '{}'::uuid[],answer_text text default null::text)
returns void language sql security invoker set search_path='' as $$
 select academy_private.evo360_save_assessment_answer(target_attempt,target_question,selected_options,answer_text)
$$;
create or replace function public.submit_assessment_attempt(target_attempt uuid)
returns table(score numeric,passed boolean,result_status text) language sql security invoker set search_path='' as $$
 select * from academy_private.evo360_submit_assessment_attempt(target_attempt)
$$;
revoke all on function public.start_assessment_attempt(uuid) from public,anon,authenticated;
revoke all on function public.save_assessment_answer(uuid,uuid,uuid[],text) from public,anon,authenticated;
revoke all on function public.submit_assessment_attempt(uuid) from public,anon,authenticated;
grant execute on function public.start_assessment_attempt(uuid) to authenticated;
grant execute on function public.save_assessment_answer(uuid,uuid,uuid[],text) to authenticated;
grant execute on function public.submit_assessment_attempt(uuid) to authenticated;

-- Existing private certificate completion routine: preserve every established
-- lesson/assessment requirement, notification dedupe, and existing certification.
-- An active package can qualify without inventing a direct enrollment.
CREATE OR REPLACE FUNCTION private.refresh_academy_course_completion(target_user uuid, target_course uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c public.academy_courses%rowtype;
  e public.academy_enrollments%rowtype;
  cert public.academy_certificates%rowtype;
  total_lessons integer:=0;
  completed_lessons integer:=0;
  required_assessments integer:=0;
  passed_assessments integer:=0;
  is_eligible boolean:=false;
  display_name text;
  code text;
  code_prefix text;
  cert_created boolean:=false;
begin
  select *
  into c
  from public.academy_courses
  where id=target_course
    and status<>'archived';

  if c.id is null then
    return jsonb_build_object('eligible',false,'reason','course_unavailable');
  end if;

  if academy_private.evo360_is_scoped_course(target_course)
    and not exists(select 1 from public.academy_profiles p where p.id=target_user and p.account_status='active') then
    return jsonb_build_object('eligible',false,'reason','account_inactive');
  end if;

  select *
  into e
  from public.academy_enrollments
  where user_id=target_user
    and course_id=target_course
    and status in ('active','completed')
    and (expires_at is null or expires_at>now())
  limit 1;

  if e.id is null and academy_private.evo360_access_level(target_user,target_course,transaction_timestamp()) <> 'training' then
    return jsonb_build_object('eligible',false,'reason','no_active_enrollment_or_package_training');
  end if;

  select count(*)::integer
  into total_lessons
  from public.academy_lessons l
  join public.academy_modules m on m.id=l.module_id
  where m.course_id=target_course
    and coalesce(l.lesson_kind,'lesson')<>'promo';

  select count(distinct lp.lesson_id)::integer
  into completed_lessons
  from public.academy_lesson_progress lp
  join public.academy_lessons l on l.id=lp.lesson_id
  join public.academy_modules m on m.id=l.module_id
  where m.course_id=target_course
    and coalesce(l.lesson_kind,'lesson')<>'promo'
    and lp.user_id=target_user
    and lp.completed=true;

  select count(*)::integer
  into required_assessments
  from public.academy_assessments a
  where a.course_id=target_course
    and a.status='published';

  select count(*)::integer
  into passed_assessments
  from public.academy_assessments a
  where a.course_id=target_course
    and a.status='published'
    and exists(
      select 1
      from public.academy_assessment_attempts aa
      where aa.assessment_id=a.id
        and aa.user_id=target_user
        and aa.status='graded'
        and aa.passed=true
    );

  is_eligible :=
    total_lessons>0
    and completed_lessons>=total_lessons
    and passed_assessments>=required_assessments;

  if not is_eligible then
    return jsonb_build_object(
      'eligible',false,
      'certificate_created',false,
      'total_lessons',total_lessons,
      'completed_lessons',completed_lessons,
      'required_assessments',required_assessments,
      'passed_assessments',passed_assessments
    );
  end if;

  perform pg_advisory_xact_lock(hashtext(target_user::text||':'||target_course::text));

  update public.academy_enrollments
  set
    status='completed',
    completed_at=coalesce(completed_at,now())
  where id=e.id;

  select *
  into cert
  from public.academy_certificates
  where user_id=target_user
    and course_id=target_course
  limit 1;

  if cert.id is null then
    select coalesce(
      nullif(trim(p.full_name),''),
      nullif(trim(p.email),''),
      'Alumno Academia AG'
    )
    into display_name
    from public.academy_profiles p
    where p.id=target_user;

    display_name:=coalesce(display_name,'Alumno Academia AG');

    code_prefix:=case
      when c.workspace_id='fa4411f8-65c6-4762-8302-50789998e5b7'::uuid
        then 'AG-'||to_char(now(),'YYYY')||'-'
      else 'CA-'||to_char(now(),'YYYY')||'-'
    end;

    loop
      code:=code_prefix||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
      exit when not exists(
        select 1
        from public.academy_certificates x
        where coalesce(x.credential_code,x.verification_code)=code
      );
    end loop;

    insert into public.academy_certificates(
      user_id,
      course_id,
      issued_at,
      verification_code,
      credential_code,
      recipient_name,
      requirements_snapshot,
      status,
      metadata,
      revoked_at,
      updated_at
    )
    values(
      target_user,
      target_course,
      now(),
      code,
      code,
      display_name,
      jsonb_build_object(
        'required_lessons',total_lessons,
        'completed_lessons',completed_lessons,
        'required_assessments',required_assessments,
        'passed_assessments',passed_assessments,
        'optional_module_exams_required',false,
        'issued_under','academy-auto-completion-v1'
      ),
      'valid',
      jsonb_build_object(
        'auto_issued',true,
        'workspace_id',c.workspace_id,
        'completion_source','lesson_and_assessment_requirements'
      ),
      null,
      now()
    )
    returning * into cert;

    cert_created:=true;
  end if;

  if cert.revoked_at is null then
    insert into public.academy_certificate_public_registry(
      certificate_id,
      verification_code,
      recipient_name,
      course_title,
      issued_at,
      status,
      updated_at
    )
    values(
      cert.id,
      coalesce(cert.credential_code,cert.verification_code),
      coalesce(cert.recipient_name,'Alumno Academia AG'),
      c.title,
      cert.issued_at,
      'valid',
      now()
    )
    on conflict(certificate_id) do update
    set
      verification_code=excluded.verification_code,
      recipient_name=excluded.recipient_name,
      course_title=excluded.course_title,
      issued_at=excluded.issued_at,
      status='valid',
      updated_at=now();

    insert into public.academy_notifications(
      user_id,
      notification_type,
      title,
      body,
      target_path,
      entity_type,
      entity_id,
      dedupe_key,
      target_user,
      message,
      href,
      created_at
    )
    values(
      target_user,
      'certificate',
      '¡Curso completado!',
      'Completaste '||c.title||'. Tu certificado ya está disponible.',
      'certificate/'||target_course::text,
      'certificate',
      cert.id,
      'certificate-issued:'||target_course::text,
      target_user,
      'Completaste '||c.title||'. Tu certificado ya está disponible.',
      '#certificate/'||target_course::text,
      now()
    )
    on conflict(user_id,dedupe_key) do nothing;
  end if;

  return jsonb_build_object(
    'eligible',true,
    'certificate_created',cert_created,
    'certificate_id',cert.id,
    'credential_code',coalesce(cert.credential_code,cert.verification_code),
    'enrollment_status',case when e.id is not null then 'completed' else null end,
    'completion_source',case when e.id is not null then 'direct_enrollment' else 'package_training' end,
    'total_lessons',total_lessons,
    'completed_lessons',completed_lessons,
    'required_assessments',required_assessments,
    'passed_assessments',passed_assessments
  );
end;
$function$;
revoke all on function private.refresh_academy_course_completion(uuid,uuid) from public,anon,authenticated;

CREATE FUNCTION academy_private.evo360_get_certificate_eligibility(target_course uuid)
 RETURNS TABLE(total_lessons integer, completed_lessons integer, required_assessments integer, passed_assessments integer, eligible boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid:=auth.uid();
begin
  if uid is null then
    raise exception 'Autenticación requerida';
  end if;

  if academy_private.evo360_is_scoped_course(target_course)
    and not public.academy_can_manage_course(target_course)
    and not exists(select 1 from public.academy_profiles p where p.id=uid and p.account_status='active') then
    raise exception 'Cuenta académica inactiva';
  end if;

  if not exists(
    select 1
    from public.academy_enrollments e
    where e.course_id=target_course
      and e.user_id=uid
      and e.status in ('active','completed')
      and (e.expires_at is null or e.expires_at>now())
  )
  and academy_private.evo360_access_level(uid,target_course,transaction_timestamp()) <> 'training'
  and not public.academy_can_manage_course(target_course)
  then
    raise exception 'No tienes acceso a este curso';
  end if;

  select count(*)::integer
  into total_lessons
  from public.academy_lessons l
  join public.academy_modules m on m.id=l.module_id
  where m.course_id=target_course
    and coalesce(l.lesson_kind,'lesson')<>'promo';

  select count(distinct lp.lesson_id)::integer
  into completed_lessons
  from public.academy_lesson_progress lp
  join public.academy_lessons l on l.id=lp.lesson_id
  join public.academy_modules m on m.id=l.module_id
  where m.course_id=target_course
    and coalesce(l.lesson_kind,'lesson')<>'promo'
    and lp.user_id=uid
    and lp.completed=true;

  select count(*)::integer
  into required_assessments
  from public.academy_assessments a
  where a.course_id=target_course
    and a.status='published';

  select count(*)::integer
  into passed_assessments
  from public.academy_assessments a
  where a.course_id=target_course
    and a.status='published'
    and exists(
      select 1
      from public.academy_assessment_attempts aa
      where aa.assessment_id=a.id
        and aa.user_id=uid
        and aa.status='graded'
        and aa.passed=true
    );

  eligible :=
    total_lessons>0
    and completed_lessons>=total_lessons
    and passed_assessments>=required_assessments;

  return next;
end;
$function$;

CREATE FUNCTION academy_private.evo360_issue_academy_certificate(target_course uuid)
 RETURNS TABLE(certificate_id uuid, verification_code text, recipient_name text, course_title text, issued_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid:=auth.uid();
  c public.academy_courses%rowtype;
  cert public.academy_certificates%rowtype;
  result jsonb;
begin
  if uid is null then
    raise exception 'Autenticación requerida';
  end if;

  select * into c
  from public.academy_courses
  where id=target_course
    and status<>'archived';

  if c.id is null then
    raise exception 'Curso no disponible';
  end if;

  -- Keep an already earned, non-revoked certificate readable during paid
  -- review, but never invoke completion/issuance or notifications in that mode.
  if academy_private.evo360_is_scoped_course(target_course)
    and not academy_private.evo360_may_take_assessment(target_course,false) then
    if academy_private.evo360_access_level(uid,target_course,transaction_timestamp()) <> 'review' then
      raise exception 'No tienes acceso vigente a este curso';
    end if;
    select * into cert from public.academy_certificates where user_id=uid and course_id=target_course and revoked_at is null limit 1;
    if cert.id is null then raise exception 'El repaso no permite emitir un certificado nuevo'; end if;
    return query select cert.id,coalesce(cert.credential_code,cert.verification_code),cert.recipient_name,c.title,cert.issued_at;
    return;
  end if;

  result:=private.refresh_academy_course_completion(uid,target_course);

  if coalesce((result->>'eligible')::boolean,false)=false then
    raise exception 'Aún no cumples los requisitos del certificado';
  end if;

  select *
  into cert
  from public.academy_certificates
  where user_id=uid
    and course_id=target_course
    and revoked_at is null
  limit 1;

  if cert.id is null then
    raise exception 'No fue posible emitir el certificado';
  end if;

  return query
  select
    cert.id,
    coalesce(cert.credential_code,cert.verification_code),
    cert.recipient_name,
    c.title,
    cert.issued_at;
end;
$function$;

revoke all on function academy_private.evo360_get_certificate_eligibility(uuid) from public,anon,authenticated;
revoke all on function academy_private.evo360_issue_academy_certificate(uuid) from public,anon,authenticated;
grant execute on function academy_private.evo360_get_certificate_eligibility(uuid) to authenticated;
grant execute on function academy_private.evo360_issue_academy_certificate(uuid) to authenticated;
create or replace function public.get_certificate_eligibility(target_course uuid)
returns table(total_lessons integer,completed_lessons integer,required_assessments integer,passed_assessments integer,eligible boolean)
language sql security invoker set search_path='' as $$
 select * from academy_private.evo360_get_certificate_eligibility(target_course)
$$;
create or replace function public.issue_academy_certificate(target_course uuid)
returns table(certificate_id uuid,verification_code text,recipient_name text,course_title text,issued_at timestamptz)
language sql security invoker set search_path='' as $$
 select * from academy_private.evo360_issue_academy_certificate(target_course)
$$;
revoke all on function public.get_certificate_eligibility(uuid) from public,anon,authenticated;
revoke all on function public.issue_academy_certificate(uuid) from public,anon,authenticated;
grant execute on function public.get_certificate_eligibility(uuid) to authenticated;
grant execute on function public.issue_academy_certificate(uuid) to authenticated;
