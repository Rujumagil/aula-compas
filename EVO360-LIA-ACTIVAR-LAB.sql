-- Ejecutar al publicar el frontend. Se crea un bloque propio para no pisar
-- las respuestas de la actividad de texto existente. No cambia RLS ni accesos.
insert into public.academy_lesson_blocks (lesson_id, block_type, position, content)
select l.id, 'activity',
       coalesce((select max(old.position) from public.academy_lesson_blocks old where old.lesson_id=l.id),0)+1,
       jsonb_build_object('lab_template','evo360-lia-v1','title','Laboratorio de LIA','prompt','Abre el laboratorio para trabajar en tu campaña.')
from public.academy_lessons l
join public.academy_modules m on m.id=l.module_id
join public.academy_courses c on c.id=m.course_id
where c.slug='evo360-lia-posiciona-tu-marca' and (l.lesson_code='evo-lia-07' or (l.lesson_code is null and l.position=3 and m.position=1))
  and not exists(select 1 from public.academy_lesson_blocks b where b.lesson_id=l.id and b.content->>'lab_template'='evo360-lia-v1');
