-- Isolated candidate; apply AFTER evo360-review-runtime-candidate.sql.
-- Repaso signs only lesson media still referenced by the visible media block.
-- The course path is a namespace, not authorization to all objects in it.
-- Training/legacy and manager policies, uploads and digital-products are unchanged.
alter policy evo360_paid_review_lesson_media on storage.objects
using (
  bucket_id='lesson-media'
  and case
    when split_part(name,'/',1)='courses'
      and split_part(name,'/',2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and split_part(name,'/',3)='lessons'
      and split_part(name,'/',4) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and split_part(name,'/',5)='blocks'
      and split_part(name,'/',6) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and split_part(name,'/',7) ~ '^[a-zA-Z0-9][a-zA-Z0-9._-]*$'
      and array_length(string_to_array(name,'/'),1)=7
    then public.academy_evo360_my_course_access(split_part(name,'/',2)::uuid)='review'
      and exists (
        select 1
        from public.academy_lesson_blocks b
        join public.academy_lessons l on l.id=b.lesson_id
        join public.academy_modules m on m.id=l.module_id
        where b.id=split_part(storage.objects.name,'/',6)::uuid
          and l.id=split_part(storage.objects.name,'/',4)::uuid
          and m.course_id=split_part(storage.objects.name,'/',2)::uuid
          and b.block_type in ('video','image','pdf','audio')
          and b.content->>'file_path'=storage.objects.name
      )
    else false end
);
