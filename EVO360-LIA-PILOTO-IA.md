# ANDY y LIA: piloto de sugerencias del laboratorio
Cada acción es voluntaria: ANDY devuelve un encargo resumido y un punto por confirmar; LIA devuelve dos borradores separados. No hay chat abierto, herramientas, publicación, cobros, agenda ni mensajes. Se conserva la práctica por plantillas si el piloto está desactivado o no autorizado.

## Habilitación controlada
1. Validar `EVO360-LIA-PILOTO-IA.sql` en un proyecto de prueba. Su registro solo guarda IDs y consumo agregado; no recibe mensajes, prompts ni resultados. La lista inicial queda vacía.
2. Desplegar la función `supabase/functions/evo360-lia-pilot` con autenticación. La función comprueba la sesión también contra Auth. Mantener `EVO360_LIA_PILOT_ENABLED` apagado hasta validar identidad, acceso, modelo y presupuesto. El navegador no recibe ninguna clave privada.
3. Validar el modelo configurado en `EVO360_LIA_PILOT_MODEL` y la política de datos del proveedor. La función usa el secreto de servidor `GEMINI_API_KEY`; no usar un entorno de proveedor no aprobado para encargo real.
4. Con datos ficticios, habilitar una sola cuenta de piloto con fecha de expiración. Confirmar 3 solicitudes por persona y 20 por día total (incluidas fallas después de reservar); comprobar sesión ajena, expiración, rechazo de contactos evidentes, validación de salidas y regreso a plantillas. Si se aprueba habilitarlo, empezar con acceso interno, no con un grupo de alumnos.
5. Apagar el piloto con `EVO360_LIA_PILOT_ENABLED=false` ante anomalías. El borrador del alumno sigue guardado en su cuenta.
