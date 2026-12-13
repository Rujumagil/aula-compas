-- Test schema only: follows actual production table and policy shapes without records.
begin;
create schema storage;
create schema private;
alter table public.academy_courses add column title text not null default 'Synthetic course';
alter table public.academy_profiles add column full_name text default 'Fixture student';
alter table public.academy_profiles add column email text;
alter table public.academy_enrollments add column id uuid default gen_random_uuid();
alter table public.academy_enrollments add column completed_at timestamptz;
grant usage on schema storage to authenticated;
create function public.is_platform_super_admin() returns boolean language sql stable as $$select false$$;
create function public.is_super_admin() returns boolean language sql stable as $$select false$$;
create function public.academy_can_manage_workspace(target uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.workspace_members wm where wm.workspace_id=target and wm.user_id=auth.uid() and wm.status='active' and wm.role in ('owner','admin','manager','instructor'))$$;
create table public.academy_modules(id uuid primary key,course_id uuid not null references public.academy_courses(id));
create table public.academy_lessons(id uuid primary key,module_id uuid not null references public.academy_modules(id),lesson_kind text not null default 'lesson');
create table public.academy_lesson_blocks(id uuid primary key,lesson_id uuid not null references public.academy_lessons(id),content text);
create table public.academy_resources(id uuid primary key,workspace_id uuid,course_id uuid references public.academy_courses(id),file_path text,is_public boolean not null default false);
create table storage.objects(id uuid primary key,bucket_id text not null,name text not null);
create table public.academy_lesson_progress(id uuid primary key,user_id uuid not null,lesson_id uuid not null references public.academy_lessons(id),completed boolean not null);
create table public.academy_lesson_notes(id uuid primary key,user_id uuid not null,lesson_id uuid not null references public.academy_lessons(id),note text);
create table public.academy_lesson_slide_progress(user_id uuid not null,lesson_id uuid not null references public.academy_lessons(id),slide_index int not null,primary key(user_id,lesson_id,slide_index));
create table public.academy_block_responses(id uuid primary key,user_id uuid not null,block_id uuid not null references public.academy_lesson_blocks(id),response jsonb);
create table public.academy_assessments(id uuid primary key,course_id uuid not null references public.academy_courses(id),status text,max_attempts int,time_limit_minutes int,passing_score numeric);
create table public.academy_assessment_questions(id uuid primary key,assessment_id uuid not null references public.academy_assessments(id),question_type text,points numeric,position int);
create table public.academy_assessment_options(id uuid primary key,question_id uuid not null references public.academy_assessment_questions(id),is_correct boolean not null);
create table public.academy_assessment_attempts(id uuid primary key default gen_random_uuid(),user_id uuid not null,assessment_id uuid not null references public.academy_assessments(id),attempt_number int not null,status text not null,started_at timestamptz default now(),submitted_at timestamptz,graded_at timestamptz,score numeric,passed boolean,unique(assessment_id,user_id,attempt_number));
create table public.academy_assessment_answers(id uuid primary key default gen_random_uuid(),attempt_id uuid not null references public.academy_assessment_attempts(id),question_id uuid not null references public.academy_assessment_questions(id),selected_option_ids uuid[],text_answer text,is_correct boolean,points_awarded numeric,answered_at timestamptz,unique(attempt_id,question_id));
create table public.academy_certificates(id uuid primary key default gen_random_uuid(),user_id uuid not null,course_id uuid not null references public.academy_courses(id),status text not null,issued_at timestamptz,verification_code text,credential_code text,recipient_name text,requirements_snapshot jsonb,metadata jsonb,revoked_at timestamptz,updated_at timestamptz,unique(user_id,course_id));
create table public.academy_certificate_public_registry(certificate_id uuid primary key,verification_code text,recipient_name text,course_title text,issued_at timestamptz,status text,updated_at timestamptz);
create table public.academy_notifications(user_id uuid,notification_type text,title text,body text,target_path text,entity_type text,entity_id uuid,dedupe_key text,target_user uuid,message text,href text,created_at timestamptz,unique(user_id,dedupe_key));

grant select on public.academy_courses,public.academy_modules,public.academy_lessons,public.academy_lesson_blocks,public.academy_resources,public.academy_assessments,public.academy_assessment_questions,storage.objects to authenticated;
grant select(id,question_id) on public.academy_assessment_options to authenticated;
create view public.academy_assessment_options_public with (security_invoker=true) as select id,question_id from public.academy_assessment_options;
grant select on public.academy_assessment_options_public to authenticated;
grant select,insert,update,delete on public.academy_lesson_progress,public.academy_lesson_notes,public.academy_lesson_slide_progress,public.academy_block_responses,public.academy_assessment_attempts,public.academy_assessment_answers,public.academy_certificates to authenticated;
alter table public.academy_courses enable row level security;
alter table public.academy_modules enable row level security;
alter table public.academy_lessons enable row level security;
alter table public.academy_lesson_blocks enable row level security;
alter table public.academy_resources enable row level security;
alter table storage.objects enable row level security;
alter table public.academy_lesson_progress enable row level security;
alter table public.academy_lesson_notes enable row level security;
alter table public.academy_lesson_slide_progress enable row level security;
alter table public.academy_block_responses enable row level security;
alter table public.academy_assessments enable row level security;
alter table public.academy_assessment_questions enable row level security;
alter table public.academy_assessment_options enable row level security;
alter table public.academy_assessment_attempts enable row level security;
alter table public.academy_assessment_answers enable row level security;
alter table public.academy_certificates enable row level security;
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

CREATE OR REPLACE FUNCTION academy_private.can_manage_course(target_course_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (select auth.uid()) is not null and exists(
    select 1
    from public.academy_courses c
    where c.id=target_course_id
      and (
        public.is_super_admin()
        or exists(
          select 1 from public.workspace_members wm
          where wm.workspace_id=c.workspace_id
            and wm.user_id=(select auth.uid())
            and wm.status='active'
            and wm.role in ('owner','admin','manager','instructor')
        )
      )
  )
$function$;
CREATE OR REPLACE FUNCTION public.academy_can_manage_course(target_course_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select academy_private.can_manage_course(target_course_id)
$function$;
create function public.academy_can_read_course(target_course_id uuid) returns boolean language sql stable set search_path='' as $$select academy_private.can_read_course(target_course_id)$$;
CREATE OR REPLACE FUNCTION public.start_assessment_attempt(target_assessment uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare uid uuid:=(select auth.uid()); a public.academy_assessments%rowtype; existing public.academy_assessment_attempts%rowtype; next_attempt integer;
begin
 if uid is null then raise exception 'Autenticación requerida'; end if;
 select * into a from public.academy_assessments where id=target_assessment and status='published'; if not found then raise exception 'Evaluación no disponible'; end if;
 if not exists(select 1 from public.academy_enrollments e where e.course_id=a.course_id and e.user_id=uid and e.status='active') then raise exception 'No tienes acceso a este curso'; end if;
 select * into existing from public.academy_assessment_attempts where assessment_id=a.id and user_id=uid and status='in_progress' order by started_at desc limit 1;
 if found then
   if a.time_limit_minutes is null or existing.started_at+make_interval(mins=>a.time_limit_minutes)>now() then return existing.id; end if;
   update public.academy_assessment_attempts set status='abandoned',submitted_at=now() where id=existing.id;
 end if;
 select coalesce(max(attempt_number),0)+1 into next_attempt from public.academy_assessment_attempts where assessment_id=a.id and user_id=uid;
 if a.max_attempts is not null and next_attempt>a.max_attempts then raise exception 'Ya utilizaste el número máximo de intentos'; end if;
 insert into public.academy_assessment_attempts(assessment_id,user_id,attempt_number,status) values(a.id,uid,next_attempt,'in_progress') returning id into existing.id;
 return existing.id;
end $function$;
CREATE OR REPLACE FUNCTION public.save_assessment_answer(target_attempt uuid, target_question uuid, selected_options uuid[] DEFAULT '{}'::uuid[], answer_text text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare uid uuid:=(select auth.uid()); at public.academy_assessment_attempts%rowtype; a public.academy_assessments%rowtype; q public.academy_assessment_questions%rowtype; invalid_count integer;
begin
 if uid is null then raise exception 'Autenticación requerida'; end if;
 select * into at from public.academy_assessment_attempts where id=target_attempt and user_id=uid and status='in_progress'; if not found then raise exception 'Intento no disponible'; end if;
 select * into a from public.academy_assessments where id=at.assessment_id;
 if a.time_limit_minutes is not null and at.started_at+make_interval(mins=>a.time_limit_minutes)<=now() then update public.academy_assessment_attempts set status='abandoned',submitted_at=now() where id=at.id; raise exception 'El tiempo de la evaluación terminó'; end if;
 select * into q from public.academy_assessment_questions where id=target_question and assessment_id=at.assessment_id; if not found then raise exception 'Pregunta inválida para este intento'; end if;
 select count(*) into invalid_count from unnest(coalesce(selected_options,'{}'::uuid[])) s(id) where not exists(select 1 from public.academy_assessment_options o where o.id=s.id and o.question_id=q.id);
 if invalid_count>0 then raise exception 'Una opción seleccionada no pertenece a esta pregunta'; end if;
 insert into public.academy_assessment_answers(attempt_id,question_id,selected_option_ids,text_answer,is_correct,points_awarded,answered_at)
 values(at.id,q.id,coalesce(selected_options,'{}'::uuid[]),nullif(trim(answer_text),''),null,null,now())
 on conflict(attempt_id,question_id) do update set selected_option_ids=excluded.selected_option_ids,text_answer=excluded.text_answer,is_correct=null,points_awarded=null,answered_at=now();
end $function$;
CREATE OR REPLACE FUNCTION public.submit_assessment_attempt(target_attempt uuid)
 RETURNS TABLE(score numeric, passed boolean, result_status text)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare uid uuid:=(select auth.uid()); at public.academy_assessment_attempts%rowtype; a public.academy_assessments%rowtype; q record; answer_row public.academy_assessment_answers%rowtype; correct_ids uuid[]; selected_ids uuid[]; exact_match boolean; has_answer boolean; total_points numeric:=0; earned_points numeric:=0; has_manual boolean:=false; final_score numeric; final_passed boolean;
begin
 if uid is null then raise exception 'Autenticación requerida'; end if;
 select * into at from public.academy_assessment_attempts where id=target_attempt and user_id=uid and status='in_progress'; if not found then raise exception 'Intento no disponible para entregar'; end if;
 select * into a from public.academy_assessments where id=at.assessment_id and status='published'; if not found then raise exception 'Evaluación no disponible'; end if;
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
-- The deployed read gates use shared can_read_course() for participation. The
-- deployed owner activity policies permit rows owned by auth.uid; the candidate
-- must restrict those and never widen RLS in this fixture.
create policy fixture_course_read on public.academy_courses for select to authenticated using(public.academy_can_read_course(id));
create policy fixture_modules_read on public.academy_modules for select to authenticated using(public.academy_can_read_course(course_id));
create policy fixture_lessons_read on public.academy_lessons for select to authenticated using(exists(select 1 from public.academy_modules m where m.id=module_id and public.academy_can_read_course(m.course_id)));
create policy fixture_blocks_read on public.academy_lesson_blocks for select to authenticated using(exists(select 1 from public.academy_lessons l join public.academy_modules m on m.id=l.module_id where l.id=lesson_id and public.academy_can_read_course(m.course_id)));
create policy fixture_resources_read on public.academy_resources for select to authenticated using(course_id is not null and public.academy_can_read_course(course_id));
create policy fixture_media_read on storage.objects for select to authenticated using(bucket_id='lesson-media' and case when split_part(name,'/',1)='courses' and split_part(name,'/',2) ~* '^[0-9a-f-]{36}$' then public.academy_can_read_course(split_part(name,'/',2)::uuid) else false end);
create policy fixture_digital_read on storage.objects for select to authenticated using(bucket_id='digital-products' and exists(select 1 from public.academy_resources r where r.file_path=objects.name and public.academy_can_read_course(r.course_id)));
create policy fixture_assessment_read on public.academy_assessments for select to authenticated using(public.academy_can_read_course(course_id));
create policy fixture_question_read on public.academy_assessment_questions for select to authenticated using(exists(select 1 from public.academy_assessments a where a.id=assessment_id and public.academy_can_read_course(a.course_id)));
create policy fixture_option_read on public.academy_assessment_options for select to authenticated using(exists(select 1 from public.academy_assessment_questions q join public.academy_assessments a on a.id=q.assessment_id where q.id=question_id and public.academy_can_read_course(a.course_id)));
create policy fixture_progress_own on public.academy_lesson_progress for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy fixture_notes_own on public.academy_lesson_notes for all to authenticated using(user_id=auth.uid() and exists(select 1 from public.academy_lessons l join public.academy_modules m on m.id=l.module_id where l.id=lesson_id and public.academy_can_read_course(m.course_id))) with check(user_id=auth.uid() and exists(select 1 from public.academy_lessons l join public.academy_modules m on m.id=l.module_id where l.id=lesson_id and public.academy_can_read_course(m.course_id)));
create policy fixture_slide_own on public.academy_lesson_slide_progress for all to authenticated using(user_id=auth.uid() and exists(select 1 from public.academy_lessons l join public.academy_modules m on m.id=l.module_id where l.id=lesson_id and public.academy_can_read_course(m.course_id))) with check(user_id=auth.uid() and exists(select 1 from public.academy_lessons l join public.academy_modules m on m.id=l.module_id where l.id=lesson_id and public.academy_can_read_course(m.course_id)));
create policy fixture_response_own on public.academy_block_responses for all to authenticated using(user_id=auth.uid() and exists(select 1 from public.academy_lesson_blocks b join public.academy_lessons l on l.id=b.lesson_id join public.academy_modules m on m.id=l.module_id where b.id=block_id and public.academy_can_read_course(m.course_id))) with check(user_id=auth.uid() and exists(select 1 from public.academy_lesson_blocks b join public.academy_lessons l on l.id=b.lesson_id join public.academy_modules m on m.id=l.module_id where b.id=block_id and public.academy_can_read_course(m.course_id)));
create policy fixture_attempt_own on public.academy_assessment_attempts for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy fixture_attempt_manager_read on public.academy_assessment_attempts for select to authenticated using(exists(select 1 from public.academy_assessments a where a.id=assessment_id and public.academy_can_manage_course(a.course_id)));
create policy fixture_attempt_manager_update on public.academy_assessment_attempts for update to authenticated using(exists(select 1 from public.academy_assessments a where a.id=assessment_id and public.academy_can_manage_course(a.course_id))) with check(exists(select 1 from public.academy_assessments a where a.id=assessment_id and public.academy_can_manage_course(a.course_id)));
create policy fixture_answers_own on public.academy_assessment_answers for all to authenticated using(exists(select 1 from public.academy_assessment_attempts aa where aa.id=attempt_id and aa.user_id=auth.uid())) with check(exists(select 1 from public.academy_assessment_attempts aa where aa.id=attempt_id and aa.user_id=auth.uid()));
create policy fixture_cert_own on public.academy_certificates for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

insert into public.academy_modules values
 ('21000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
 ('21000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
insert into public.academy_lessons(id,module_id) values
 ('22000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000001'),
 ('22000000-0000-4000-8000-000000000002','21000000-0000-4000-8000-000000000002');
insert into public.academy_lesson_blocks values
 ('23000000-0000-4000-8000-000000000001','22000000-0000-4000-8000-000000000001','fixture only'),
 ('23000000-0000-4000-8000-000000000002','22000000-0000-4000-8000-000000000002','other fixture');
insert into public.academy_resources values
 ('27000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','course-qa/manual.pdf',false),
 ('27000000-0000-4000-8000-000000000002','91000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','other-qa/manual.pdf',false),
 ('27000000-0000-4000-8000-000000000003','91000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','mismatch-qa/private.pdf',false);
insert into storage.objects values
 ('28000000-0000-4000-8000-000000000001','lesson-media','courses/20000000-0000-4000-8000-000000000001/lecture.mp4'),
 ('28000000-0000-4000-8000-000000000002','lesson-media','courses/20000000-0000-4000-8000-000000000002/lecture.mp4'),
 ('28000000-0000-4000-8000-000000000003','lesson-media','courses/not-a-uuid/private.mp4'),
 ('28000000-0000-4000-8000-000000000004','digital-products','course-qa/manual.pdf'),
 ('28000000-0000-4000-8000-000000000005','digital-products','other-qa/manual.pdf'),
 ('28000000-0000-4000-8000-000000000006','digital-products','mismatch-qa/private.pdf'),
 ('28000000-0000-4000-8000-000000000007','digital-products','unlinked-qa/private.pdf');
insert into public.academy_assessments values
 ('24000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','published',3,60,80),
 ('24000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','published',3,60,80);
insert into public.academy_assessment_questions values
 ('29000000-0000-4000-8000-000000000001','24000000-0000-4000-8000-000000000001','single_choice',10,1),
 ('29000000-0000-4000-8000-000000000002','24000000-0000-4000-8000-000000000002','single_choice',10,1);
insert into public.academy_assessment_options values
 ('29100000-0000-4000-8000-000000000001','29000000-0000-4000-8000-000000000001',true),
 ('29100000-0000-4000-8000-000000000002','29000000-0000-4000-8000-000000000001',false),
 ('29100000-0000-4000-8000-000000000003','29000000-0000-4000-8000-000000000002',true);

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

  select *
  into e
  from public.academy_enrollments
  where user_id=target_user
    and course_id=target_course
    and status in ('active','completed')
    and (expires_at is null or expires_at>now())
  limit 1;

  if e.id is null then
    return jsonb_build_object('eligible',false,'reason','no_active_enrollment');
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
    'enrollment_status','completed',
    'total_lessons',total_lessons,
    'completed_lessons',completed_lessons,
    'required_assessments',required_assessments,
    'passed_assessments',passed_assessments
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_certificate_eligibility(target_course uuid)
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

  if not exists(
    select 1
    from public.academy_enrollments e
    where e.course_id=target_course
      and e.user_id=uid
      and e.status in ('active','completed')
      and (e.expires_at is null or e.expires_at>now())
  )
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

CREATE OR REPLACE FUNCTION public.issue_academy_certificate(target_course uuid)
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
revoke all on function private.refresh_academy_course_completion(uuid,uuid) from public,anon,authenticated;

insert into public.academy_profiles(id,account_status,role,full_name) values('10000000-0000-4000-8000-000000000003','active','admin','Fixture staff');
insert into public.workspace_members values('91000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','active','manager');
