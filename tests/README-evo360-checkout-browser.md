# Prueba integral de inscripción de EVO 360

No se activa en producción. La pantalla exige simultáneamente las banderas del checkout y del repaso de staging, origen loopback y API Supabase del mismo origen. La portada y el catálogo actuales se conservan sin ambas banderas. El route adapter se conecta únicamente a un runtime Sandbox explícito; no se publicó endpoint ni se instaló SQL en una base remota.

## Evidencias locales (13 diciembre 2026)

Chromium ejecutó la portada y aplicación reales de la rama con GoTrue, PostgREST y PostgreSQL efímeros (datos sintéticos). La primera persona se registró desde la página; otras dos usaron cuentas ficticias. La prueba reemplaza exclusivamente el proveedor de pagos con objetos sintéticos y firma HMAC en memoria; no llama a Stripe ni altera el Sandbox auténtico del ensayo anterior. El receptor y reglas de conciliación son los mismos candidatos de la rama.

- EVO Organiza: $2,990 MXN; 320 px; registro, consentimiento, checkout, retorno pendiente, reintento idempotente, pago verificado y un curso. Reembolso, navegación inmediata a Mis cursos y recarga: sin acceso.
- EVO Implementa: $5,990 MXN de contado; 390 px; ingreso, consentimiento, checkout, retorno pendiente, reintento, pago verificado y cinco cursos.
- EVO Dirige: $12,490 MXN; 1440 px; ingreso y mismo flujo con once cursos.
- Una cuarta cuenta no pudo consultar compras ni ver cursos ajenos.
- Base de datos: exactamente tres órdenes vinculadas con los tres importes aprobados, tres pruebas de compra y una revocación; ningún duplicado.
- Error real encontrado durante el ensayo: el aviso de push y el menú móvil tapaban el botón de actualización en pantalla de 320 px. Se corrigió con detalle de compra compacto, ocultación del aviso solamente en el flujo y espacio para la barra inferior. El recorrido completo volvió a pasar.
- La pantalla nunca toma el retorno de Stripe como pago; consulta una proyección autenticada del servidor. El service worker no intercepta las rutas privadas API/Auth/Storage ni solicitudes con autorización.

## Reproducir

En una copia aislada del repositorio, instalar las dependencias de QA `embedded-postgres@17.12.0-beta.19`, `@supabase/supabase-js@2.112.2` y Playwright con Chromium. Proporcionar binarios locales de GoTrue y PostgREST (16.7 en esta prueba), variables `QA_GOTRUE_BIN`, `QA_POSTGREST_BIN`, `QA_CHROMIUM_BIN`. Ejecutar desde raíz `node tests/evo360-checkout-browser-local.mjs`. Utiliza puertos loopback 55641/58841–58843, claves aleatorias y una base temporal que elimina al finalizar. El control de eventos solo existe en el harness local, protegido por secreto de prueba aleatorio. No configurar credenciales reales.

## Bloqueos antes de lanzamiento

Separar infraestructura staging real y conectar SDK Stripe únicamente a la cuenta Sandbox y su webhook. Completar expiración/reinicio seguro (no se crea otra orden si la sesión expiró), devoluciones parciales/disputas, IVA doméstico, migración y rollback. La modalidad de tres pagos de Implementa no está habilitada: los términos de Stripe México, sección 15.3, requieren igual total entre pago único y cuotas; se necesita confirmar una estructura comercial admitida y la política de acceso antes de programarla. Ver https://stripe.com/mx/legal/ssa-service-terms (México, 15.3). No presupone una autorización para modificar precios.
