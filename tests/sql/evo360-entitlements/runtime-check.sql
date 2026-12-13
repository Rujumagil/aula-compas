create function pg_temp.check_runtime(label text,actual text,expected text) returns void language plpgsql as $$
begin
 if actual is distinct from expected then raise exception '%: expected %, received %',label,expected,actual; end if;
 raise notice 'PASS %',label;
end$$;
select pg_temp.check_runtime('anonymous own-mode RPC denied',has_function_privilege('anon','public.academy_evo360_my_course_mode(uuid)','execute')::text,'false');
select pg_temp.check_runtime('anonymous grading entry denied',has_function_privilege('anon','public.start_assessment_attempt(uuid)','execute')::text,'false');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.check_runtime('active package can train',public.academy_evo360_my_course_mode('20000000-0000-4000-8000-000000000001'),'training');
select pg_temp.check_runtime('corrupt mapping cannot open foreign workspace',public.academy_can_read_course('20000000-0000-4000-8000-000000000002')::text,'false');
select pg_temp.check_runtime('training reads only authorized lessons',(select count(*)::text from public.academy_lessons),'1');
select pg_temp.check_runtime('active training rejects mismatched resource workspace',(select count(*)::text from public.academy_resources),'1');
select pg_temp.check_runtime('training only approved course storage paths',(select count(*)::text from storage.objects),'2');
insert into public.academy_lesson_progress values ('25000000-0000-4000-8000-000000000001',auth.uid(),'22000000-0000-4000-8000-000000000001',true);
insert into public.academy_lesson_notes values ('25000000-0000-4000-8000-000000000002',auth.uid(),'22000000-0000-4000-8000-000000000001','practice');
insert into public.academy_lesson_slide_progress values(auth.uid(),'22000000-0000-4000-8000-000000000001',1);
insert into public.academy_block_responses values ('25000000-0000-4000-8000-000000000003',auth.uid(),'23000000-0000-4000-8000-000000000001','{}');
select pg_temp.check_runtime('students see public question options',(select count(*)::text from public.academy_assessment_options_public),'2');
select pg_temp.check_runtime('student cannot read trusted answer key',has_column_privilege('authenticated','public.academy_assessment_options','is_correct','select')::text,'false');
select pg_temp.check_runtime('active practice still works',(select count(*)::text from public.academy_lesson_progress),'1');

do $$
declare first_attempt uuid; again uuid; result record; n int;
begin
 -- Old invoker relied on direct enrollment. The approved paid package now starts
 -- through the private server routine without creating a synthetic enrollment.
 first_attempt:=public.start_assessment_attempt('24000000-0000-4000-8000-000000000001');
 again:=public.start_assessment_attempt('24000000-0000-4000-8000-000000000001');
 if first_attempt is null or again<>first_attempt then raise exception 'attempt was duplicated or unavailable'; end if;
 raise notice 'PASS active purchased package starts one idempotent attempt';
 begin
  insert into public.academy_assessment_attempts(user_id,assessment_id,attempt_number,status,score,passed)
   values(auth.uid(),'24000000-0000-4000-8000-000000000001',2,'graded',100,true);
  raise exception 'direct forged attempt allowed';
 exception when insufficient_privilege then raise notice 'PASS direct forged grade insertion blocked'; end;
 update public.academy_assessment_attempts set score=100,passed=true,status='graded' where id=first_attempt;
 get diagnostics n=row_count; if n<>0 then raise exception 'direct grade edit allowed'; end if;
 raise notice 'PASS direct grade edit blocked';
 begin
  insert into public.academy_assessment_answers(attempt_id,question_id,is_correct,points_awarded)
   values(first_attempt,'29000000-0000-4000-8000-000000000001',true,10);
  raise exception 'direct forged answer allowed';
 exception when insufficient_privilege then raise notice 'PASS direct forged answer insertion blocked'; end;
 begin
  perform public.save_assessment_answer(first_attempt,'29000000-0000-4000-8000-000000000002',array['29100000-0000-4000-8000-000000000003']::uuid[],null);
  raise exception 'foreign question accepted';
 exception when raise_exception then
  if sqlerrm='foreign question accepted' then raise; end if;
  raise notice 'PASS foreign question refused by server';
 end;
 perform public.save_assessment_answer(first_attempt,'29000000-0000-4000-8000-000000000001',array['29100000-0000-4000-8000-000000000002']::uuid[],null);
 select * into result from public.submit_assessment_attempt(first_attempt);
 if result.score<>0 or result.passed is distinct from false or result.result_status<>'graded' then raise exception 'incorrect answer awarded points'; end if;
 raise notice 'PASS incorrect answer graded zero by server';
 again:=public.start_assessment_attempt('24000000-0000-4000-8000-000000000001');
 perform public.save_assessment_answer(again,'29000000-0000-4000-8000-000000000001',array['29100000-0000-4000-8000-000000000001']::uuid[],null);
 select * into result from public.submit_assessment_attempt(again);
 if result.score<>100 or result.passed is distinct from true then raise exception 'correct answer misgraded'; end if;
 raise notice 'PASS correct answer graded from trusted key';
 update public.academy_assessment_answers set points_awarded=999 where attempt_id=again;
 get diagnostics n=row_count; if n<>0 then raise exception 'direct answer score edit allowed'; end if;
 raise notice 'PASS direct correction manipulation blocked';
 begin insert into public.academy_certificates(id,user_id,course_id,status) values(gen_random_uuid(),auth.uid(),'20000000-0000-4000-8000-000000000001','issued'); raise exception 'direct certificate allowed';
 exception when insufficient_privilege then raise notice 'PASS direct certificate insertion blocked'; end;
 perform public.start_assessment_attempt('24000000-0000-4000-8000-000000000001');
end$$;
select pg_temp.check_runtime('package buyer passes server certificate eligibility',
 (select eligible::text from public.get_certificate_eligibility('20000000-0000-4000-8000-000000000001')),'true');
select pg_temp.check_runtime('active package earns certificate after actual requirements',
 (select (certificate_id is not null)::text from public.issue_academy_certificate('20000000-0000-4000-8000-000000000001')),'true');
select pg_temp.check_runtime('one certificate exists',(select count(*)::text from public.academy_certificates),'1');
reset role;
select pg_temp.check_runtime('certificate did not invent direct enrollment',(select count(*)::text from public.academy_enrollments where user_id='10000000-0000-4000-8000-000000000001'),'0');
select pg_temp.check_runtime('one synthetic certificate notice recorded',(select count(*)::text from public.academy_notifications),'1');
-- An extended expires_at after the 90-day cap is not a training override.
update public.academy_student_access set granted_at=now()-interval '90 days',expires_at=now()+interval '7 days';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.check_runtime('day 91 mode is review, not training',public.academy_evo360_my_course_mode('20000000-0000-4000-8000-000000000001'),'review');
select pg_temp.check_runtime('shared participation gate stays false',public.academy_can_read_course('20000000-0000-4000-8000-000000000001')::text,'false');
select pg_temp.check_runtime('review text and blocks visible only for owned course',(select count(*)::text from public.academy_lesson_blocks),'1');
select pg_temp.check_runtime('review reads only workspace-matched resource',(select count(*)::text from public.academy_resources),'1');
select pg_temp.check_runtime('review reads authorized lesson media and exact resource only',(select count(*)::text from storage.objects),'2');
select pg_temp.check_runtime('review cannot read assessment content',(select count(*)::text from public.academy_assessments),'0');
select pg_temp.check_runtime('review can retrieve existing earned certificate, not issue another',
 (select (certificate_id is not null)::text from public.issue_academy_certificate('20000000-0000-4000-8000-000000000001')),'true');
select pg_temp.check_runtime('review preserves existing grade history',(select count(*)::text from public.academy_assessment_attempts),'3');
do $$
declare attempt uuid; n int;
begin
 select id into attempt from public.academy_assessment_attempts where status='in_progress' limit 1;
 if attempt is null then raise exception 'open attempt missing'; end if;
 begin perform public.start_assessment_attempt('24000000-0000-4000-8000-000000000001'); raise exception 'review started evaluation';
 exception when raise_exception then if sqlerrm='review started evaluation' then raise; end if; raise notice 'PASS review cannot start assessment'; end;
 begin perform public.save_assessment_answer(attempt,'29000000-0000-4000-8000-000000000001',array['29100000-0000-4000-8000-000000000001']::uuid[],null); raise exception 'review saved assessment';
 exception when raise_exception then if sqlerrm='review saved assessment' then raise; end if; raise notice 'PASS review cannot save assessment'; end;
 begin perform public.submit_assessment_attempt(attempt); raise exception 'review submitted assessment';
 exception when raise_exception then if sqlerrm='review submitted assessment' then raise; end if; raise notice 'PASS review cannot submit assessment'; end;
 update public.academy_lesson_progress set completed=false; get diagnostics n=row_count; if n<>0 then raise exception 'review changed progress'; end if; raise notice 'PASS review progress cannot change';
 begin insert into public.academy_lesson_notes values(gen_random_uuid(),auth.uid(),'22000000-0000-4000-8000-000000000001','late'); raise exception 'review note insertion allowed';
 exception when insufficient_privilege then raise notice 'PASS review cannot save practice notes'; end;
 begin insert into public.academy_lesson_slide_progress values(auth.uid(),'22000000-0000-4000-8000-000000000001',2); raise exception 'review slide insertion allowed';
 exception when insufficient_privilege then raise notice 'PASS review cannot write slide progress'; end;
 begin insert into public.academy_block_responses values(gen_random_uuid(),auth.uid(),'23000000-0000-4000-8000-000000000001','{}'); raise exception 'review block insertion allowed';
 exception when insufficient_privilege then raise notice 'PASS review cannot write activity response'; end;
end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
select pg_temp.check_runtime('authorized manager retains assessment review access',(select count(*)::text from public.academy_assessment_attempts),'3');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select pg_temp.check_runtime('independent valid direct enrollment still trains',public.academy_evo360_my_course_mode('20000000-0000-4000-8000-000000000001'),'training');
select pg_temp.check_runtime('direct legacy student cannot read buyer attempts',(select count(*)::text from public.academy_assessment_attempts),'0');
select pg_temp.check_runtime('direct legacy student starts assessment',(public.start_assessment_attempt('24000000-0000-4000-8000-000000000001') is not null)::text,'true');
reset role;
update public.academy_profiles set account_status='suspended' where id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select pg_temp.check_runtime('suspended scoped direct enrollment cannot reopen lessons',(select count(*)::text from public.academy_lessons),'0');
reset role;
select pg_temp.check_runtime('repaso generated no duplicate certificate or notice',(select count(*)::text from public.academy_notifications),'1');
-- Remove certificate only in this disposable QA transaction to prove that
-- review access cannot manufacture a missing certificate.
delete from public.academy_certificates where user_id='10000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$begin
 begin perform public.issue_academy_certificate('20000000-0000-4000-8000-000000000001'); raise exception 'review created certificate';
 exception when raise_exception then if sqlerrm='review created certificate' then raise; end if; raise notice 'PASS review cannot issue new certificate'; end;
end$$;
reset role;
update academy_private.evo360_paid_course_entitlements set revoked_at=now();
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.check_runtime('revoked review denies purchased lesson',(select count(*)::text from public.academy_lessons),'0');
select pg_temp.check_runtime('revoked review denies all course media',(select count(*)::text from storage.objects),'0');
reset role;
rollback;
