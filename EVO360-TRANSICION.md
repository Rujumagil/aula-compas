# Transición de Aula Compás a Compás EVO 360

## Primer cambio en el aula real
El mismo sitio y el mismo acceso muestran el nombre Compás EVO 360. El inicio del alumno
usa las inscripciones y el avance existentes y enlaza al curso y a la siguiente lección
nativa. Los accesos ya otorgados sin inscripción visible no se quitan. La administración
conserva su tablero. Los complementos se muestran como sección sin ofertas activas.

No cambia el dominio, la sesión, el proyecto Supabase, el adaptador de datos, las políticas,
el formato de cursos, certificados históricos o pagos. No se crea una segunda academia.
La vista previa de Evolution sigue siendo referencia de los flujos de práctica y ANDY,
no otro portal para los alumnos.

## Validar antes de publicar
1. Probar en un entorno de prueba con un alumno sin cursos y otro con inscripción y avance.
   Los cursos del otro alumno no deben aparecer. Confirmar también un acceso previo, no ligado a una
   fila de inscripción visible, y un usuario administrador.
2. Entrar con la cuenta existente y abrir la siguiente lección. Completar una lección de
   prueba, recargar e iniciar desde otro navegador con la misma cuenta. Confirmar que el
   cambio se muestra. Revisar recuperación de contraseña y en móvil.
3. Cargar la primera especialidad de LIA con slug reservado `evo360-lia-posiciona-tu-marca` en borrador desde el administrador, con video,
   transcripción, plantilla y práctica. Publicar e inscribir solo al primer grupo autorizado.
   Preparar por separado el laboratorio, evidencia y permisos de agentes; sin activar cobros.
4. Revisar marca en catálogo, correo y PWA, enlaces antiguos y ruta del posible dominio nuevo
   antes de cualquier redirección. No cambiar enlaces ni credenciales para el primer corte.

## Prueba local del acceso
Sobre la aplicación candidata, con Auth, PostgREST y PostgreSQL locales, una cuenta de prueba
confirmada sin envío de correo entró como alumna, abrió la primera de dos lecciones, la completó y
volvió a entrar en otra sesión limpia con vista móvil. El avance se recuperó en 50% y el tablero
abrió la segunda lección. No se mostró la matrícula separada de otra cuenta. El ensayo usó un
catálogo sintético, no datos de producción; no incluyó recuperación de contraseña, notificaciones,
foro, video definitivo ni despliegue.


## Publicación del 8 de diciembre de 2026

El aula se sirve desde `main` en GitHub Pages. El dominio configurado para la academia es `https://aula.proyectocompas.app/`; la portada del método se conserva por separado. No se cambia el proyecto de autenticación ni se abren inscripciones o pagos. Los materiales de LIA permanecen en almacenamiento privado y su permiso de lectura está documentado en `EVO360-LIA-LECTURA-BLOQUES.sql`.
