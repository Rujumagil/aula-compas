# Evo 360: revisión de contenido adquirida, QA aislada

Candidato no activado. La UI requiere `window.__COMPAS_EVO360_REVIEW_RUNTIME__ = 'staging'` y API/Auth del mismo origen de loopback; nunca se activa en el dominio en producción. El RPC de servidor es la autoridad de acceso. La ruta de repaso separada no ejecuta los controles de formación. Los certificados preexistentes se consultan sin solicitar emisión.

## Reproducción local

Usar un checkout de este PR. Instalar en el entorno local de pruebas Node 24, embedded-postgres, @supabase/supabase-js, Python Playwright y Chromium; proporcionar binarios locales GoTrue y PostgREST (versiones usadas: PostgREST 16.7 y PostgreSQL 17.12; GoTrue local del entorno QA). No se necesita servicio cloud, claves reales ni correo real. Ejecutar desde el checkout:

```sh
QA_GOTRUE_BIN=/ruta/gotrue QA_POSTGREST_BIN=/ruta/postgrest QA_CHROMIUM_BIN=/ruta/chromium node tests/evo360-review-local.mjs
```

Los servicios se levantan solo en 127.0.0.1 (puertos 55641, 58841-58843) con contraseñas y JWT aleatorios, se destruyen al terminar. La API usa los SQL candidatos y las fixtures existentes con identificadores sintéticos de sesión reales de Auth. El certificado es una fixture ya emitida, no se crea con dinero ni mediante la UI. La prueba no ejecuta el servidor de Storage: verifica visibilidad del recurso, pero **no** la descarga firmada. El evaluador SQL existente cubre el acceso de filas de Storage.

## Evidencia local 13 dic 2026

- Repaso desde Mis cursos, módulo, lección, URL anterior directa y recarga.
- Vistas sin desbordamiento de 320, 390, 1440 px.
- No se montan controles de completar, actividad, notas, Lía o evaluación.
- Curso de otro workspace rechazado; alumno externo sin acceso.
- Certificado sintético previamente emitido visible; ninguna nueva emisión.
- API real con JWT: rechazo de inserción de progreso y nuevo intento de evaluación en repaso; conteo de progreso sin cambios.
- Alumno en formación conserva controles de completar y práctica.
- Regresión local de la copia anterior: 47/47 pruebas existentes; ejecutar CI sobre el SHA exacto (la rama contiene más casos).

Pendiente: Storage auténtico con objetos ficticios, staging Supabase con migraciones/ACL reales y pruebas del productor de evidencia de pago, revisión de casos históricos, recuperación y despliegue autorizado. No fusionar/activar todavía.
