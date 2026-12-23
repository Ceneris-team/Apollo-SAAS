# HU-56 · Informe de correcciones para QA

**Referencia** · APO-256, informe QA v1.2 del 22/12/2026, ronda 3.

**Estado** · Correcciones verificadas localmente en `fix/hu56-def-198-200`, sobre `dev` en `9c3a615`. Pendientes de integración y de reprueba en el entorno de QA.

## Correcciones y evidencia local

| Hallazgo | Corrección | Resultado verificado |
| --- | --- | --- |
| **DEF-200 · CP-727** | El generador entrega a la plantilla las imágenes de las firmas junto con el nombre y el cargo. | El PDF emitido con Chromium contiene las dos imágenes de firma y el QR en una sola página. [Prueba de emisión](../apps/api/src/certificados/generador.spec.ts) |
| **DEF-198 · CP-727** | La asignación comprueba el trazo de las firmas ya guardadas. Una imagen en blanco devuelve HTTP 400 con una indicación para reemplazarla en **Firmas**. | Se bloqueó la asignación a la empresa y al curso, se conservó la selección anterior y el mismo firmante pudo asignarse después de reemplazar la imagen. [Pruebas de integración](../apps/api/src/capacitaciones/firmas.rls.integration.test.ts) |
| **DEF-199 · CP-728** | El formulario y la API exigen que el nombre y el cargo contengan al menos un carácter visible. | El formulario impidió guardar valores invisibles y la API respondió HTTP 400 al crear o editar. Los nombres con tildes y eñes siguieron admitiéndose. [Prueba del formulario](../apps/client/src/features/firmas/FirmaModal.test.tsx) |

Pasaron **36 pruebas de API y PDF**, **16 de integración con PostgreSQL** y **13 de interfaz**, además de ESLint y la verificación de tipos. La integración cubrió también el límite de dos firmantes y los guardados simultáneos.

## Criterios de aceptación

- **CA-01 · Registrar y reutilizar el firmante.** Correcciones verificadas en local. El cierre queda sujeto a la reprueba de CP-727 y CP-728.
- **CA-02 · Asignar un máximo de dos firmantes.** Aprobado por QA en la ronda 3. La regresión local confirmó que la API sigue rechazando al tercero.

## Reprueba pendiente en el entorno de QA

Ejecutar los siguientes pasos con datos de prueba después de desplegar el commit que integre las correcciones. Registrar la versión desplegada junto con los resultados.

| Caso | Pasos y resultado esperado | Evidencia |
| --- | --- | --- |
| **CP-727 · Emisión del certificado** | Registrar dos firmantes con imágenes distintas y visibles. Emitir un certificado para un curso con esos firmantes asignados y otro para un curso que use los predeterminados de la empresa. Descargar los **PDF emitidos** desde el flujo del trabajador. En ambos deben aparecer las dos imágenes con su nombre y cargo, además del QR. Usar emisiones nuevas porque los PDF ya generados conservan su archivo original. | PDF de prueba de cada variante. |
| **CP-727 · Firma histórica en blanco** | Usar un firmante de prueba con una imagen en blanco guardada antes de la corrección. Intentar asignarlo en **Certificado** y en la configuración de un curso. Ambas operaciones deben devolver HTTP 400, indicar que se reemplace la imagen en **Firmas** y conservar la selección anterior. Reemplazar la imagen y comprobar que ambas asignaciones se guardan. | Avisos de rechazo y confirmaciones posteriores al reemplazo. |
| **CP-728 · Nombre o cargo invisible** | Probar el carácter de ancho cero U+200B como único valor del nombre y, por separado, del cargo, tanto al crear como al editar. El formulario debe identificar el campo y la API debe devolver HTTP 400 en español, sin crear ni modificar el registro. Repetir con valores visibles como «Lucía Ñáñez» y «Dirección» y comprobar que se guardan. | Capturas del formulario y respuestas de la API. |
