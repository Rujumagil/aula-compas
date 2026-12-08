# Portada pública: ANDY recibe, ADRE orienta
La primera conversación debe demostrar el ecosistema antes de pedir registro.
- ANDY da la bienvenida. ADRE responde sobre método, cursos, paquetes, precio/disponibilidad, agentes y recomendaciones.
- La versión de revisión es guiada por respuestas verificadas y admite preguntas escritas. No afirma que los dos agentes estén conectados en vivo.
- Para datos no confirmados, como precio o fechas, ofrece atención humana. Nada de promesas, compras, inscripciones, envíos ni captura invisible.
- El único pase al equipo abre WhatsApp comercial al pulsar el enlace. El texto solo lleva un objetivo aprobado por el visitante; no copia la conversación, teléfonos, correos ni nombres.

## Siguiente activación: ADRE en vivo
Usar `getLive(question)` del módulo como punto de integración, sin entregar herramientas de envío al proveedor. El servidor debe devolver solo un código de tema permitido (nunca instrucciones o enlaces); la respuesta comercial sigue siendo la aprobada. Probar con preguntas ficticias, comparar calidad con la guía, confirmar protección contra abuso y límite diario, y no habilitar en portada pública hasta verificar el modelo y un mecanismo de límites. Si falla, las respuestas guiadas siguen disponibles.
