-- Solo lectura de bloques para la especialidad piloto.
-- Respeta las reglas de acceso al curso existentes (matrícula vigente o gestión autorizada).
-- No modifica la privacidad del bucket, el catálogo ni el acceso a otros cursos.
create policy evo360_lia_enrolled_read_blocks
on public.academy_lesson_blocks
for select
to authenticated
using (
  exists (
    select 1
    from public.academy_lessons l
    join public.academy_modules m on m.id = l.module_id
    join public.academy_courses c on c.id = m.course_id
    where l.id = academy_lesson_blocks.lesson_id
      and c.slug = 'evo360-lia-posiciona-tu-marca'
      and public.academy_can_read_course(c.id)
  )
);
