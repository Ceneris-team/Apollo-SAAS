# ❌ QA APO-43 · Ronda 1 (validación) · PENDIENTE DE VALIDACIÓN

**Commit probado** · `dev c85c03a` · **Fecha** · 30/11/2026 · **Evidencia** · APO-461

**No pasa.** Los cuatro criterios de aceptación aprobaron. La asignación automática de capacitaciones por puesto queda pendiente de validación.

**Título del ticket** · APO-43 · HU-09 - Cargar usuarios desde Excel

**Descripción** · Carga masiva de trabajadores desde Excel con plantilla, validación por fila, reporte de errores, límite de 5.000 filas, resumen, contraseñas protegidas y asignación automática de capacitaciones por puesto.

**Estado Jira de APO-43** · Por verificar → **En testeo**, con CP-117 bloqueado.

| Hallazgo | Esperado | Observado | Veredicto | Justificación |
|---|---|---|---|---|
| OBS-22 / IMP-04 · Asignación de capacitaciones por puesto | RQ-50. El trabajador importado recibe las capacitaciones elegibles de su puesto. | La API rechazó `puestoId` con HTTP 400 en un intento. Sin puesto creó un borrador. El trabajador sí quedó registrado con su puesto. | ⚠️ Bloqueado · CP-117 | Bloquea el cierre. Confirmar cómo configurar una capacitación elegible, importar un trabajador y comprobar su asignación. EV-HU09-HTTP-DATOS y EV-HU09-PG-TXT. |

| Pruebas | Resultado |
|---|---|
| Casos QA de la ronda | 11/12 ✅ · 1 bloqueado |
| Criterios de aceptación Jira | 4/4 ✅ |
| Suite unitaria API (Jest) | 382/382 ✅ |
| API real (Supertest y PostgreSQL, corrida confirmatoria) | 10/10 ✅ · Incluye el control de la precondición de CP-117 |
| E2E en Edge | 1/1 ✅ |
| Regresión puntual (alta individual y búsqueda del importado) | 2/2 ✅ |

| Subtarea | Estado Jira en la captura | Estado Jira propuesto |
|---|---|---|
| APO-48 · Pruebas QA de HU-09 | Por hacer | **En testeo** · Pendiente CP-117 |
| APO-47 · Pantalla de carga masiva con resumen | Por hacer | **Listo** |
| APO-46 · Reporte de errores por fila | Por hacer | **Listo** |
| APO-45 · Procesar el archivo y validar cada fila | Por hacer | **Listo** |
| APO-44 · Plantilla Excel de carga | Por hacer | **Listo** |
| APO-461 · Pruebas negativas, de límite e integridad | Por hacer | **Listo** |

**Actividad vinculada** · APO-38 · HU-08 - Crear un usuario · Bloquea APO-43. Estado en la captura y propuesto **En corrección**. Confirmar en Jira si el vínculo bloqueante sigue vigente.

**Informe** · [Informe_QA_APO-43_HU-09_v1.0.pdf](Informe_QA_APO-43_HU-09_v1.0.pdf)

Creado por Elliot_QA | Aseguramiento de Calidad

## Comentarios individuales

### APO-48 · Pruebas QA de los criterios de aceptación de HU-09

**Estado Jira en la captura** · Por hacer

**Estado Jira propuesto** · En testeo

- **Esperado** · Verificar los cuatro CA y los detalles obligatorios.
- **Observado** · Pasaron los cuatro CA. La asignación de capacitaciones quedó bloqueada.
- **Veredicto** · Pendiente.
- **Justificación** · CP-117, RQ-50, OBS-22 y EV-HU09-PG-TXT. Retest con capacitación elegible.

### APO-47 · Construir pantalla de carga masiva con resumen

**Estado Jira en la captura** · Por hacer

**Estado Jira propuesto** · Listo

- **Esperado** · Mostrar totales de creados, omitidos y errores, con descargas.
- **Observado** · Edge mostró 1/1/1 sobre 3 filas y descargó ambos archivos.
- **Veredicto** · Pasa.
- **Justificación** · CP-115 y CP-116, EV-HU09-UI-RESUMEN y EV-HU09-UI-ACCESO.

### APO-46 · Generar reporte de errores por fila

**Estado Jira en la captura** · Por hacer

**Estado Jira propuesto** · Listo

- **Esperado** · Detallar número de fila, estado y motivo.
- **Observado** · El reporte HTTP coincidió con las filas 2, 3 y 4 y sus motivos.
- **Veredicto** · Pasa.
- **Justificación** · CP-111, EV-HU09-ERRORES y EV-HU09-HTTP-DATOS.

### APO-45 · Procesar el archivo y validar cada fila

**Estado Jira en la captura** · Por hacer

**Estado Jira propuesto** · Listo

- **Esperado** · Crear válidas, omitir duplicados y rechazar archivos fuera del límite.
- **Observado** · La carga de 7 filas dio 2/2/3. 5.001 filas dieron 400 sin altas.
- **Veredicto** · Pasa.
- **Justificación** · CP-110 y CP-112 a CP-114, EV-HU09-HTTP-DATOS y EV-HU09-PG-TXT.

### APO-44 · Generar plantilla Excel de carga de usuarios

**Estado Jira en la captura** · Por hacer

**Estado Jira propuesto** · Listo

- **Esperado** · Entregar columnas requeridas y una fila de ejemplo.
- **Observado** · Se abrieron las tres hojas y se verificaron columnas, ejemplo y catálogos.
- **Veredicto** · Pasa.
- **Justificación** · CP-109, EV-HU09-PLANTILLA.

### APO-461 · APO-43 - QA · Pruebas negativas, de límite e integridad en la carga

**Estado Jira en la captura** · Por hacer

**Estado Jira propuesto** · Listo

- **Esperado** · Cubrir rechazos, límites, persistencia e independencia de empresa.
- **Observado** · Pasaron los controles 401/403, ambas empresas y el límite.
- **Veredicto** · Pasa.
- **Justificación** · CP-110 a CP-114 y CP-118, EV-HU09-HTTP-DATOS y EV-HU09-PG-TXT.

## Actividades Jira que requieren acción

### OBS-22 · Decisión del PO

**Acción** · Registrar la decisión en APO-48.

**Título** · APO-43 · Confirmar el alcance de la asignación automática de capacitaciones por puesto

**Descripción**

- **Contexto** · APO-43 (HU-09) incluye la asignación de las capacitaciones del puesto a los trabajadores importados.
- **Observado** · En `dev` @ `c85c03a`, el trabajador quedó registrado con su puesto. El flujo disponible no permitió configurar una capacitación elegible para ese puesto.
- **Esperado** · Confirmar si la asignación se entregará con APO-43 e identificar la historia o el flujo que la habilita. Si se difiere, registrar la decisión y la historia que asumirá el requisito.
- **Veredicto** · Decisión del PO abierta. Bloquea el cierre.
- **Justificación** · RQ-50 sigue en el alcance aprobado. La decisión define qué necesita verificar QA antes de cerrar APO-43.

### IMP-04 · Dependencia técnica y retest

**Acción** · Actualizar APO-48 y vincular la historia que provea el flujo de asignación, cuando esté identificada.

**Título** · APO-43 · Habilitar y verificar la asignación de capacitaciones al importar usuarios

**Descripción**

- **Contexto** · CP-117 quedó bloqueado durante la ronda 1 de APO-43.
- **Observado** · En un control, `POST /api/capacitaciones` rechazó `puestoId` con HTTP 400. Sin ese dato, creó una capacitación en borrador. El trabajador importado quedó registrado con el puesto esperado.
- **Esperado** · Configurar una capacitación elegible por puesto en `dev`, importar un trabajador de ese puesto y confirmar que se le asigna automáticamente.
- **Veredicto** · CP-117 bloqueado. Requiere retest si RQ-50 se mantiene en APO-43.
- **Justificación** · EV-HU09-HTTP-DATOS y EV-HU09-PG-TXT sustentan la precondición pendiente. El retest debe comprobar la asignación efectiva.

### APO-38 · Revisión del vínculo bloqueante

**Acción** · Actualizar la actividad vinculada APO-38.

**Título** · APO-38 · Confirmar si los pendientes de alta individual siguen bloqueando APO-43

**Descripción**

- **Contexto** · APO-38 (HU-08) figura En corrección y tiene un vínculo que bloquea APO-43.
- **Observado** · En `dev` @ `c85c03a`, el alta individual devolvió HTTP 201 y la búsqueda encontró al usuario importado. Los pendientes propios de APO-38 siguen por verificar.
- **Esperado** · Revisar esos pendientes, registrar cuál impide cerrar APO-43 y actualizar el vínculo si se confirma que ninguno afecta la carga masiva.
- **Veredicto** · Regresión puntual aprobada. La vigencia del bloqueo queda por confirmar.
- **Justificación** · RG-011 y RG-012 respaldan los escenarios de alta y búsqueda ejecutados. Revisar el alcance pendiente de APO-38 antes de resolver el vínculo.

No se propone un Bug nuevo en esta ronda.
