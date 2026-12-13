# EVO Implementa: $5,990 MXN con tres meses sin intereses (candidato)

Decisión comercial confirmada el 13 de diciembre de 2026: **$5,990 MXN total** tanto en pago único como a 3 mensualidades, sin recargo al alumno. No se modifican órdenes existentes ni se activa cobro. Stripe México §15.3 exige el mismo total. El emisor de la tarjeta calcula el ajuste de centavos; la interfaz muestra aproximadamente $1,996.67 por mes, no un calendario de cargos propios.

## Contrato y guardas

- Stripe Checkout en modo `payment`, una línea de 599000 centavos MXN, sin suscripción. `payment_method_options.card.installments.enabled` es falso salvo Implementa con política explícita y reciente de Sandbox mexicano que ofrece **solo 3 meses**. La cuenta y su país se comprueban en SDK; no basta una bandera de navegador. La limitación del número de meses corresponde al Dashboard de Stripe; no se inventa un parámetro Checkout.
- El servidor registra la política de financiación en tabla privada vinculada a la orden antes del Checkout. No se cambia al reintentar; sesiones anteriores quedan con 0. Un webhook firmado verifica con datos recuperados de Stripe: sesión, intento, cargo capturado completo y plan `fixed_count`, 3, `month`, tarjeta mexicana. No se acepta el primer pago parcial ni un plan diferente. Los cargos normales siguen funcionando. El RPC conciliador registra la modalidad comprobada y concede los derechos de forma atómica, con idempotencia y sin reactivar una compra reembolsada.
- El RPC antiguo de liquidación queda revocado para service_role después de instalar el nuevo candidato. La tabla de términos no tiene acceso directo público, anónimo, autenticado ni service_role. No se modifican permisos de agentes empresariales.
- El catálogo y ADRE muestran mismo total; disponibilidad de MSI condicionada a tarjeta elegible y confirmación. La bandera de interfaz es solo loopback y no otorga acceso.

## Evidencia reproducible

- 226 afirmaciones PASS de SQL en PostgreSQL aislado (205 anteriores + 21 nuevas); entre ellas permisos, seis cuotas rechazadas, monto parcial y LIVE rechazados, cinco cursos exactos, replay, reembolso y compra independiente.
- 95 pruebas Node aprobadas (79 frontend/contratos y 16 SDK/router, 7 nuevas). SDK Stripe 23.2.0 verifica firmas de fixtures y la estructura de Checkout; no hay API remota en estas pruebas.
- Seis grupos de navegador local, Chromium + GoTrue/PostgREST/PostgreSQL reales efímeros: alta/ingreso, consentimiento, pago pendiente, reintento, conciliación y 1/5/11 especialidades. Solo Implementa tiene plan nativo simulado de 3 meses, una liquidación completa, no hay cargo recurrente. Aislamiento entre alumnos y reembolso independiente comprobados. La función de control del proveedor simulado existe solo en el harness, no es un endpoint publicado.
- Ejecución local: instalar las dependencias de QA según README anterior, ejecutar `node --test tests/evo360*.test.cjs tests/evo360-sandbox-sdk/*.test.mjs`; flujo SQL en .github/workflows/evo360-entitlements-qa.yml; browser `node tests/evo360-checkout-browser-local.mjs` con QA_GOTRUE_BIN, QA_POSTGREST_BIN y QA_CHROMIUM_BIN.

## Estado y costo

La cuenta Sandbox autorizada tiene configuración de tarjetas activa, pero la API de métodos de pago no expone el número de meses y no se pudo abrir el Dashboard para confirmar los valores. Por ello **MSI permanece desactivado por defecto; no hubo nueva compra real de Stripe Sandbox ni cargo LIVE ni cambios productivos**. Para habilitar, comprobar exclusivamente 3 meses en el Dashboard Sandbox, configurar evidencia explícita reciente en el servidor, probar una tarjeta elegible con el webhook auténtico y confirmar el margen/comisión. Stripe cobra actualmente 5% adicional para 3 meses, más impuestos aplicables; para $5,990 son $299.50 antes de IVA, además de comisión de tarjeta ordinaria. No transferir esa diferencia al alumno. No cambiar registro fiscal ni activar catálogo LIVE.

Fuentes oficiales: https://docs.stripe.com/payments/mx-installments ; https://docs.stripe.com/payments/meses-sin-intereses/accept-a-payment.md?payment-ui=checkout ; https://stripe.com/mx/pricing/local-payment-methods ; https://stripe.com/mx/legal/ssa-service-terms (México §15.3).
