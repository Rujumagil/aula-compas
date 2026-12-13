create function pg_temp.check_storage(label text,actual boolean,expected boolean)
returns void language plpgsql as $$
begin
 if actual is distinct from expected then raise exception '%: expected %, received %',label,expected,actual; end if;
 raise notice 'PASS %',label;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.check_storage('training still sees linked media', exists(select 1 from storage.objects where id='28000000-0000-4000-8000-000000000008'),true);
select pg_temp.check_storage('training still sees linked manual', exists(select 1 from storage.objects where id='28000000-0000-4000-8000-000000000004'),true);
reset role;
update public.academy_student_access set granted_at=now()-interval '91 days',expires_at=now()-interval '1 day';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.check_storage('paid review sees exact linked lesson media', exists(select 1 from storage.objects where id='28000000-0000-4000-8000-000000000008'),true);
select pg_temp.check_storage('paid review sees exact linked manual', exists(select 1 from storage.objects where id='28000000-0000-4000-8000-000000000004'),true);
select pg_temp.check_storage('paid review only sees two linked objects', (select count(*)=2 from storage.objects),true);
select pg_temp.check_storage('paid review excludes older object from the same block', exists(select 1 from storage.objects where id='28000000-0000-4000-8000-000000000009'),false);
select pg_temp.check_storage('ambiguous path shapes do not pass review policy', exists(select 1 from storage.objects where id in ('28000000-0000-4000-8000-000000000010','28000000-0000-4000-8000-000000000011','28000000-0000-4000-8000-000000000012')),false);
select pg_temp.check_storage('paid review excludes unrelated lesson media', exists(select 1 from storage.objects where id='28000000-0000-4000-8000-000000000001'),false);
select pg_temp.check_storage('paid review excludes other workspace', exists(select 1 from storage.objects where id in ('28000000-0000-4000-8000-000000000002','28000000-0000-4000-8000-000000000005','28000000-0000-4000-8000-000000000006')),false);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000099',true);
select pg_temp.check_storage('outsider cannot select any objects', (select count(*)=0 from storage.objects),true);
reset role;
-- Simulate replacing/removing a media attachment. Bytes may still exist in the private bucket.
update public.academy_lesson_blocks set content='{}' where id='23000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.check_storage('replaced or detached media no longer eligible', exists(select 1 from storage.objects where id='28000000-0000-4000-8000-000000000008'),false);
reset role;
update academy_private.evo360_paid_course_entitlements set revoked_at=now();
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select pg_temp.check_storage('revoked access no longer sees any bucket object', (select count(*)=0 from storage.objects),true);
reset role;
rollback;
