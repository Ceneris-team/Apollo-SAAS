# Consolidado Jira · APO-7 · HU-02

**NO PASA EL CIERRE · NO APTO**  
Ronda QA 3 · 30/11/2026 · dev 4a463b0 · Elliot_QA · Evidencia APO-457  
**Estado Jira propuesto** · En pruebas QA.

**Título del ticket** · APO-7 · HU-02 - Suspender o reactivar una empresa

**Descripción** · Como superadministrador de la plataforma, quiero suspender o reactivar una empresa para controlar su acceso. Al suspenderla, sus usuarios pierden el acceso y ven un mensaje claro. Al reactivarla, recuperan el acceso con sus datos intactos. Cada operación registra fecha y usuario en auditoría.

| Ronda | Fecha | Commit | Resultado | Hallazgos |
|---|---|---|---|---|
| 1 | 26/11/2026 | 795c7d8 | Apto con observaciones · 18/18 | Se registraron OBS-07, OBS-08 y OBS-09. |
| 2 | 26/11/2026 | 795c7d8 + cambios locales QA | Apto con observaciones · 18/18 | OBS-08 y OBS-09 pasaron en la rama QA. OBS-07 siguió abierta. |
| 3 | 30/11/2026 | dev 4a463b0 | No apto · 17/18 | OBS-08 y OBS-09 pasan en dev. Falla CP-038 por la regresión técnica de OBS-07. |

| Criterio | Resultado |
|---|---|
| CA-01 · Suspender y bloquear el acceso con aviso claro | Aprobado. La empresa pasa a Suspendida y se devuelve 403 a sus usuarios. |
| CA-02 · Reactivar y recuperar el acceso con los datos intactos | Aprobado. La empresa pasa a Activa y su administrador vuelve a entrar con la misma cuenta. |
| Detalles · Conservar información y auditar cada operación | Aprobado. Los datos se conservan y se registran fecha, actor, estados y motivo. |
| Transversal · Permisos y aislamiento entre empresas | Aprobado. Cambia el estado solo el superadministrador y otra empresa conserva el acceso. |
| Transversal · Regresión de integración CP-038 | Fallido. Falla el análisis estático y la suite unitaria en dev. |

| Subtarea | Resultado | Estado Jira propuesto |
|---|---|---|
| APO-11 · Pruebas QA | CP-038 fallido | En corrección |
| APO-10 · Acciones en el listado | Aprobado | Listo |
| APO-9 · Bloqueo de acceso | Aprobado | Listo |
| APO-8 · Cambio de estado de empresa | Aprobado | Listo |
| APO-457 · Negativas y exploratorias | Retest ejecutado | En pruebas QA |

| Hallazgo o vínculo | Veredicto y estado propuesto |
|---|---|
| OBS-09 · APO-492 | Aprobado · Listo. Motivo recibe el foco, el diálogo lo retiene y el menú de la fila lo recupera al cerrar. |
| OBS-08 · APO-491 | Aprobado · Listo. Primera visita sin aviso, credencial inválida y empresa suspendida con sus avisos. |
| OBS-07 · APO-490 | Fallido en dev · En corrección. El merge del PR #11 pasó los controles. |
| APO-2 · HU-01 | Bloquea APO-7 según captura. Figura En corrección. Confirmar el vínculo al cerrar. |

| Prueba | Resultado |
|---|---|
| Casos de HU-02 | 17/18 |
| Jest + Supertest con PostgreSQL | 14/14 casos de API |
| Edge + Playwright | 3/3 pruebas de navegador |
| E2E base API | 2/2 |
| ESLint, TypeScript y unitarias en el merge 7f9d593 | 0 errores y 0 avisos. TypeScript OK. 155/155 unitarias. |
| Backend en dev 4a463b0 | 116 errores y 10 avisos de ESLint. Dos errores de TypeScript. 175/176 unitarias y otra suite falla al inicializar. |

**Conclusión** · Los dos criterios funcionales pasan. Para cerrar APO-7 hay que corregir y repetir CP-038 en dev y confirmar el vínculo bloqueante de APO-2.

**Informe y evidencia** · Informe_QA_APO-7_HU-02_v1.2.pdf · APO-457 · CP-021 a CP-038.

## APO-11 · Pruebas QA de los criterios de aceptación

**Esperado** · Regresión automática y verificación estática en verde.
**Observado** · En `dev`, lint, TypeScript y la regresión unitaria fallan. E2E base 2/2.
**Veredicto** · No pasa. Estado propuesto · En corrección.
**Justificación** · CP-038, RQ-15, EV-HU02-R3-01, EV-HU02-R3-19 y EV-HU02-R3-21. Repetir tras corregir APO-490 en `dev`.

## APO-10 · Acciones en el listado de empresas

**Esperado** · El diálogo requiere confirmación, conserva el estado al cancelar y gestiona el foco.
**Observado** · Motivo recibe el foco. Tab y Shift+Tab quedan dentro. Cancelar, Escape y Confirmar devuelven el foco al menú de la fila. Solo confirmar cambia el estado.
**Veredicto** · Pasa. Estado propuesto · Listo.
**Justificación** · CP-035 y CP-037, EV-HU02-R3-09 y EV-HU02-R3-16 a EV-HU02-R3-18.

## APO-9 · Acceso de usuarios de empresas suspendidas

**Esperado** · Bloquear acceso con mensaje claro y recuperarlo al reactivar.
**Observado** · El inicio de sesión y las solicitudes de una sesión abierta de empresa suspendida recibieron 403. El mensaje se vio en login incluso con sessionStorage vacío. Tras reactivar, la misma cuenta recuperó el acceso.
**Veredicto** · Pasa. Estado propuesto · Listo.
**Justificación** · CP-022, CP-023, CP-025, CP-034, CP-036 y CP-037. EV-HU02-R3-07, EV-HU02-R3-09 y EV-HU02-R3-14 a EV-HU02-R3-15.

## APO-8 · Operaciones de suspensión y reactivación

**Esperado** · Cambiar estado con los permisos previstos, conservar datos y auditar estado, motivo, fecha y actor.
**Observado** · Ambos cambios pasaron. Los datos quedaron intactos y se escribió una entrada por acción efectiva en auditoría.
**Veredicto** · Pasa. Estado propuesto · Listo.
**Justificación** · CP-021, CP-024, CP-026 a CP-033. EV-HU02-R3-07.

## APO-457 · Pruebas negativas y exploratorias

**Esperado** · Ejecutar el retest y dejar evidencias reproducibles del resultado.
**Observado** · 17/18 casos aprobados, con CP-038 fallido. El informe incorpora HTML, consola y capturas de la ejecución.
**Veredicto** · Ronda ejecutada. Estado propuesto · En pruebas QA para repetir CP-038 tras la corrección.
**Justificación** · Los escenarios de API y navegador se ejecutaron en NestJS, PostgreSQL y Edge locales.

## APO-492 · OBS-09

**Esperado** · El foco entra a Motivo y vuelve al menú. Tab y Shift+Tab permanecen dentro.
**Observado** · Ambos diálogos pasaron Cancelar, Escape y Confirmar con teclado. Restablecer clave también devolvió el foco.
**Veredicto** · Pasa. Estado propuesto · Listo.
**Justificación** · CP-035 y CP-037. EV-HU02-R3-09, EV-HU02-R3-16 y EV-HU02-R3-17. Vínculo existente con APO-7.

## APO-491 · OBS-08

**Esperado** · Primera visita sin aviso falso, credencial inválida con aviso y suspensión con su mensaje.
**Observado** · Se cumplieron los tres caminos en Edge. El 403 de suspensión también mostró el mensaje sin usuario guardado en sesión.
**Veredicto** · Pasa. Estado propuesto · Listo.
**Justificación** · CP-036. EV-HU02-R3-09 y EV-HU02-R3-12 a EV-HU02-R3-15. Vínculo existente con APO-7.

## APO-490 · OBS-07, actualizar actividad existente

**Título** · APO-7 - Dev backend | Restablecer lint, TypeScript y unitarias de autenticación en dev

**Descripción**

**Esperado** · Desde `apps/api`, ESLint en `src/auth src/empresas test` devuelve 0 errores y 0 avisos, TypeScript pasa y Jest unitario carga y ejecuta todas las suites.

**Observado** · En `dev` `4a463b0`, ejecutar `npx eslint src/auth src/empresas test`, `npx tsc --noEmit` y `npm test -- --runInBand` tras generar Prisma. ESLint informa 116 errores y 10 avisos en `src/auth/auth.spec.ts`. TypeScript informa TS2339 por `result.token` y TS2304 por `UsuarioSesion`. Jest falla el caso de marca HT-08 y la suite de matriz de autorización no inicia porque falta una entrada esperada. Reproducido en la ejecución de integración. Los tres controles pasan en el merge `7f9d593`.

**Veredicto** · No pasa. Prioridad propuesta alta. Estado propuesto · En corrección.

**Justificación** · Bloquea CP-038 y el cierre de APO-7. Corregir la regresión preservando las reglas y los escenarios. Repetir los tres comandos y la suite HU-02 en el siguiente SHA de `dev`. Evidencia EV-HU02-R3-01, EV-HU02-R3-03, EV-HU02-R3-19 y EV-HU02-R3-21. Mantener el vínculo con APO-7.

## APO-2 · Dependencia visible

La captura lo muestra en corrección y con vínculo bloqueante hacia APO-7. Confirmar el estado y el vínculo antes de cerrar la historia. No se creó un ticket nuevo.

