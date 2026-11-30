# No pasa · NO APTO · APO-28 · HU-06

**Estado** · En corrección.

Ronda 1 · 2026-11-30 · dev @ `4a463b09cbbf17170e7f584f4567ba713459d766` · QA Elliot_QA · APO-32 / APO-458.

**Título del ticket** · APO-28 · HU-06 - Iniciar sesión con usuario y contraseña

**Descripción** · Permite iniciar sesión por nombre de usuario y contraseña para llegar al inicio de su rol y empresa. Define error genérico, bloqueo de 15 minutos tras cinco fallos, Argon2id, inactividad de 30 minutos e ingreso sin correo.

**Estado de APO-28 · En corrección.** CA 1 incumplido. En 2/2 cuentas de trabajador de empresas distintas se abrió el panel de Administración. Aprobaron 8 de 9 casos funcionales y 5 de 6 requisitos.

**Resultados** · 9 diseñados y ejecutados · 8 aprobados · 1 fallido · 0 bloqueados · 0 pendientes. Cobertura diseñada 6/6 (100 %) y aprobada 5/6 (83,3 %).

| Criterio | Resultado | Casos |
|---|---|---|
| CA 1 de Jira · RQ-36 | No pasa · Credenciales válidas llevan al inicio de su rol y empresa. | CP-089 |
| CA 2 de Jira · RQ-37 | Pasa · Credenciales incorrectas reciben el mismo mensaje genérico. | CP-091 |
| CA 3 de Jira · RQ-38 | Pasa · Cinco fallos consecutivos bloquean la cuenta durante 15 minutos. | CP-092, CP-097 |
| Detalle 1 de Jira · RQ-39 | Pasa · Las contraseñas se almacenan con Argon2id. | CP-095, CP-096 |
| Detalle 2 de Jira · RQ-40 | Pasa · La sesión expira a los 30 minutos de inactividad. | CP-093, CP-094 |
| Detalle 3 de Jira · RQ-41 | Pasa · El login por usuario funciona sin correo electrónico. | CP-090 |

| Subtarea | Esperado | Observado | Estado | Justificación |
|---|---|---|---|---|
| APO-32 · Pruebas QA de los criterios de aceptación de HU-06 | Aprobar los criterios de la historia. | 8 de 9 casos aprobados. CP-089 falló en dos empresas. | En corrección | La ronda queda ejecutada. Retestar DEF-07 y revisar la regresión de autenticación. |
| APO-31 · Configurar expiración de sesión por inactividad | Renovar con actividad y expirar a los 30 minutos. | Los límites de API pasaron y Edge volvió al login con sesión vencida. | Listo para validación | CP-093 y CP-094. EV-HU06-R1-HB e IDLE. |
| APO-30 · Construir pantalla de inicio de sesión | Llegar al inicio correspondiente al rol y empresa. | El trabajador recibe el panel administrativo en 2/2 cuentas. | En corrección | CP-089, DEF-07. EV-HU06-R1-WORK-A y WORK-B. El ingreso sin correo pasó en CP-090. |
| APO-29 · Crear endpoint de inicio de sesión con bloqueo por intentos | Validar credenciales, bloqueo temporal y almacenamiento de contraseña. | Mensaje genérico, bloqueo de 15 minutos y Argon2id verificados. | Listo para validación | CP-091, CP-092, CP-095 y CP-096. EV-HU06-R1-HB y PSQL. |
| APO-458 · APO-28 - QA \| Pruebas negativas y de borde de inicio de sesión | Ejecutar negativas y límites aprobados en la estrategia. | Pasaron los mensajes, los límites de bloqueo e inactividad y los campos obligatorios. | Listo para validación | CP-091 a CP-094 y CP-097. EV-HU06-R1-HB y WB. |

## Actividades vinculadas

- **APO-33** · HU-07 · Cambiar la contraseña temporal · APO-28 bloquea · Listo para QA. La regresión dirigida de cambio temporal pasó en CP-095.
- **APO-203** · HU-44 · Ver mis capacitaciones pendientes · APO-28 bloquea · Por hacer. La ronda verificó el punto de entrada del trabajador. DEF-07 afecta ese acceso.
- **APO-342** · HT-06 · Implementar la autenticación · Bloquea APO-28 · Listo para QA. Controles HTTP de alcance y sesión pasaron. La matriz automatizada requiere ajuste.
- **APO-351** · HT-08 · Crear el sistema de diseño · Bloquea APO-28 · En desarrollo. Marca de empresa visible. Ajustar la prueba de tema tras el cambio de contrato de autenticación.

## Hallazgos y actividades que requieren acción

**Acción** · Crear Bug DEF-07, vincular como bloqueante de APO-28 y referenciar APO-30. Severidad y prioridad altas.

**Título** · [BUG][APO-28 · HU-06] El trabajador llega al panel de Administración al iniciar sesión

**Descripción** · APO-28 exige que cada usuario llegue al inicio de su rol y empresa. En la ronda 1 de QA sobre `dev` (`4a463b0`), se abrió el formulario de inicio de sesión en Edge con una cuenta ficticia de trabajador por empresa. El inicio que se muestra al seleccionar **Ingresar** determina si se cumple el CA 1.

| Esperado | Observado | Veredicto | Justificación |
|---|---|---|---|
| La cuenta de trabajador abre una pantalla de inicio correspondiente a su rol y empresa. | En 2 de 2 cuentas de empresas distintas, el sistema autenticó al usuario como trabajador y mostró el panel de Administración con «Gestión de Trabajadores» y el encabezado «Supervisor Titular SST». | Fallido. Bloquea el cierre de APO-28. | CP-089 confirma que la interfaz no dirige al usuario al inicio de su rol. Las rutas administrativas comprobadas respondieron 403 para ese perfil. Tras integrar la corrección en `dev`, repetir con trabajadores de dos empresas y comprobar los otros roles. Evidencias `EV-HU06-R1-WORK-A` y `EV-HU06-R1-WORK-B`. |

**Acción** · Actualizar APO-342 con OBS-21. Prioridad alta.

**Título** · [APO-342 · HT-06] La matriz de autorización por rol no inicia durante la regresión de APO-28

**Descripción** · Durante la validación de APO-28, se ejecutó en `dev` (`4a463b0`) la suite `authorization-matrix.spec.ts` de HT-06 para comprobar la autorización por rol y alcance. La ejecución se repitió para confirmar el resultado.

| Esperado | Observado | Veredicto | Justificación |
|---|---|---|---|
| La suite inicia y ejecuta la matriz completa de autorización por rol y alcance. | En 2 de 2 corridas, Jest se detuvo antes de ejecutar los casos al leer `publico` sobre una entrada sin definir. | Automatización bloqueada. La regresión completa sigue pendiente para el cierre de APO-28. | El control HTTP confirmó las rutas seleccionadas. Para acreditar la cobertura completa, corregir la inicialización de la matriz y volver a ejecutar la suite en `dev`. Evidencias `EV-HU06-R1-UA`, `EV-HU06-R1-UB` y `EV-HU06-R1-HE`. |

**Acción** · Actualizar APO-351 con OBS-20. Prioridad media.

**Título** · [APO-351 · HT-08] Falla la prueba de marca de empresa al comprobar la sesión de APO-28

**Descripción** · En la ronda 1 de APO-28 sobre `dev` (`4a463b0`), se comprobó que el inicio de sesión mantiene el contexto de la empresa. La validación incluyó la prueba de marca de HT-08 en `auth.spec.ts` y controles por HTTP y en Edge.

| Esperado | Observado | Veredicto | Justificación |
|---|---|---|---|
| La prueba verifica la marca de la empresa autenticada usando el contrato vigente de la sesión. | La aserción falló en 2 de 2 corridas. La prueba lee `result.token` y el servicio devuelve `accessToken`. La marca de la empresa se comprobó por HTTP y en Edge. | Observación de automatización. Sin bloqueo de cierre por este hallazgo. | Los controles funcionales confirmaron la marca en las empresas QA. Actualizar la prueba para usar `accessToken` y reejecutarla en `dev`. Evidencias `EV-HU06-R1-UA`, `EV-HU06-R1-UB`, `EV-HU06-R1-HE` y `EV-HU06-R1-WB`. |

| Prueba | Resultado |
|---|---|
| Jest + Supertest + PostgreSQL | 8/8 casos de la suite HTTP y 1/1 control adicional de roles. |
| Playwright + Edge | 9/11 comprobaciones. Los dos fallos corresponden a CP-089. |
| Jest del repositorio | En cada una de dos corridas, 19/20 pruebas unitarias aprobaron y la suite de autorización no inició. |
| Prisma Migrate y psql | 10 migraciones y persistencia Argon2id verificadas. |

**Conclusión** · Corregir el inicio del trabajador y recuperar la ejecución completa de la matriz de autorización.

**Informe** · Informe_QA_APO-28_HU-06_v1.1.pdf. Evidencias originales adjuntas al PDF y disponibles en 03_Evidencias/HU06/R1-4a463b0.

## Comentarios individuales

### APO-32 · Pruebas QA de los criterios de aceptación de HU-06

**Esperado** · Aprobar los criterios de la historia.

**Observado** · 8 de 9 casos aprobados. CP-089 falló en dos empresas.

**Estado** · En corrección

**Justificación** · La ronda queda ejecutada. Retestar DEF-07 y revisar la regresión de autenticación.

### APO-31 · Configurar expiración de sesión por inactividad

**Esperado** · Renovar con actividad y expirar a los 30 minutos.

**Observado** · Los límites de API pasaron y Edge volvió al login con sesión vencida.

**Estado** · Listo para validación

**Justificación** · CP-093 y CP-094. EV-HU06-R1-HB e IDLE.

### APO-30 · Construir pantalla de inicio de sesión

**Esperado** · Llegar al inicio correspondiente al rol y empresa.

**Observado** · El trabajador recibe el panel administrativo en 2/2 cuentas.

**Estado** · En corrección

**Justificación** · CP-089, DEF-07. EV-HU06-R1-WORK-A y WORK-B. El ingreso sin correo pasó en CP-090.

### APO-29 · Crear endpoint de inicio de sesión con bloqueo por intentos

**Esperado** · Validar credenciales, bloqueo temporal y almacenamiento de contraseña.

**Observado** · Mensaje genérico, bloqueo de 15 minutos y Argon2id verificados.

**Estado** · Listo para validación

**Justificación** · CP-091, CP-092, CP-095 y CP-096. EV-HU06-R1-HB y PSQL.

### APO-458 · APO-28 - QA | Pruebas negativas y de borde de inicio de sesión

**Esperado** · Ejecutar negativas y límites aprobados en la estrategia.

**Observado** · Pasaron los mensajes, los límites de bloqueo e inactividad y los campos obligatorios.

**Estado** · Listo para validación

**Justificación** · CP-091 a CP-094 y CP-097. EV-HU06-R1-HB y WB.
