# APO-7 · HU-02 · Ronda 4 · ❌ NO APTO · ADVERTENCIA 1

**Decisión de cierre** · No pasa

**Retest** · 01/12/2026 · `dev` `902860e` · Evidencia APO-457

**Estado visible en la captura** · Listo para QA

**Estado propuesto** · En corrección

> **Advertencia 1.** APO-7 se movió a **Listo para QA** sin haber corregido todos los defectos y hallazgos pendientes. El retest confirmó que **APO-490 / OBS-07 sigue abierto** y que **CP-038 continúa fallando por ESLint**, con **117 errores y 9 avisos** en `auth.spec.ts`.

**Título del ticket** · APO-7 · HU-02 – Suspender o reactivar una empresa

**Descripción** · El superadministrador puede suspender una empresa para bloquear el acceso de sus usuarios con un mensaje claro y reactivarla para restablecer el acceso con sus datos intactos. Cada cambio registra la fecha y el usuario que lo realizó.

## Comparación de rondas

| Ronda | Rama y commit | Resultado | Diferencia |
|---|---|---|---|
| 1 · 26/11 | `795c7d8` | Apto con observaciones · **18/18** | Se registraron OBS-07, OBS-08 y OBS-09. |
| 2 · 26/11 | `795c7d8` + cambios en rama QA | Apto con observaciones · **18/18** | OBS-08 y OBS-09 pasaron en la rama QA. OBS-07 quedó abierta. |
| 3 · 30/11 | `dev` `4a463b0` | No apto · **17/18** | OBS-08 y OBS-09 pasaron en `dev`. CP-038 falló por ESLint, TypeScript y Jest. |
| **4 · 01/12** | **`dev` `902860e`** | **No apto · CP-038 fallido** | TypeScript y las suites de autenticación y autorización ya pasan. ESLint sigue fallando. La suite global registró un fallo de renderizado de HU-20 en el entorno local. |

La ronda 4 se centró en **CP-038**. Los 17 casos funcionales aprobados corresponden a la ronda 3.

## Hallazgos y pruebas de la ronda 4

| Hallazgo | Esperado | Observado | Veredicto | Justificación |
|---|---|---|---|---|
| **APO-490 · OBS-07 · CP-038** | ESLint y TypeScript limpios, con la regresión en verde. | `auth.spec.ts` registró **117 errores y 9 avisos**. El fallo se reprodujo en el análisis global y en el focalizado. | **Fallido** | El lint de autenticación sigue incumpliendo el criterio de cierre. |
| **Jest global · HU-20** | La suite completa pasa. | El renderizado de materiales falló en ambas ejecuciones locales. El entorno no pudo resolver `@napi-rs/canvas`. | **Fallido en el entorno local** | Falta confirmar el resultado con las dependencias completas. |
| **APO-2 · Dependencia de cierre** | APO-2 supera su retest. | APO-2 siguió **No apto** en `902860e`. Se reprodujeron 11 altas inválidas vinculadas a APO-496. | **Pendiente de resolución** | El bloqueo técnico sigue vigente en el mismo commit. |

| Prueba | Resultado |
|---|---|
| ESLint de autenticación | **117 errores y 9 avisos**. En la ronda 3 hubo 116 errores y 10 avisos. |
| ESLint de toda la API | **530 errores y 35 avisos**. |
| TypeScript | **Aprobado**. Se corrigieron los dos errores de la ronda 3. |
| Jest de autenticación y autorización | **286/286**. Pasan la prueba que fallaba y la matriz que antes no iniciaba. |
| Jest global de la API | **614/615**. Falló el renderizado de HU-20 en el entorno local. |
| E2E base de API | **2/2**. |

## Subtareas y actividades vinculadas

| Subtarea | Resultado QA | Estado propuesto |
|---|---|---|
| **APO-11** · Pruebas de aceptación y regresión | CP-038 sigue fallido. | **En corrección** |
| **APO-10** · Acciones en el listado | Aprobado en ronda 3. | Listo |
| **APO-9** · Bloqueo de acceso | Aprobado en ronda 3. | Listo |
| **APO-8** · Operaciones de suspensión y reactivación | Aprobado en ronda 3. | Listo |
| **APO-457** · Evidencia QA | Ronda 4 ejecutada. Pendiente de repetir CP-038 tras la corrección. | En pruebas QA |

- **APO-492 · OBS-09.** El foco del diálogo y la navegación por teclado pasaron en la ronda 3. Estado propuesto **Listo**.
- **APO-491 · OBS-08.** Los avisos de sesión y suspensión pasaron en la ronda 3. Estado propuesto **Listo**.
- **APO-490 · OBS-07.** Registrar la corrección parcial y el fallo de ESLint confirmado en la ronda 4. Estado propuesto **En corrección**.
- **APO-2 · HU-01.** Confirmar la resolución de APO-496 para levantar la dependencia de cierre.

**Conclusión.** Para cerrar APO-7, queda corregir el lint de autenticación, repetir CP-038 en `dev` y confirmar la resolución del bloqueo de APO-2. [Informe QA de ronda 4 con evidencias](../../../../06_Informes/Informe_QA_APO-7_HU-02_v1.3.pdf)

*Creado por Elliot_QA | Aseguramiento de Calidad*
