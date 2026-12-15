# HU-57 — Emitir el certificado PDF al aprobar

Jira: APO-260. Subtareas: APO-262 (plantilla con QR), APO-263 (bloquear edición), APO-261 (generar PDF al aprobar).

> YO COMO Plataforma, QUIERO emitir un certificado PDF al aprobar, con firma, nota, fecha y código único,
> CON EL OBJETIVO DE que el trabajador tenga evidencia de su capacitación.

## Criterios de aceptación

1. DADO QUE el trabajador aprobó y su identidad está verificada, CUANDO se registra la aprobación, ENTONCES se genera el certificado PDF en menos de 1 minuto.
2. DADO QUE el certificado fue emitido, CUANDO alguien intenta modificarlo, ENTONCES el sistema no lo permite.
3. DADO QUE se genera el certificado, CUANDO lo abro, ENTONCES muestra nombre, DNI, capacitación, nota, fecha, firmas y un código QR.

Detalle de la conversación: el certificado usa la plantilla y el logo de la empresa.

## Punto de partida en `dev`

La PR #39 (HT-17/HU-42, commits `db3ca25` y `5e5dc4b`) ya trae una primera versión:

| Requisito                   | Hoy en `dev`                                                                                                                                                                                                           | Falta                                                                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| CA1 PDF al aprobar, < 1 min | `cierre-curso.service.ts` guarda `certificadoCodigo` y `certificadoDatos {nombre, curso, fecha, nota}` en `avances_capacitacion`. El PDF se arma en el navegador (`html-to-image` → PNG → `pdf-lib`) en cada descarga. | PDF vectorial generado en servidor al aprobar, guardado en S3 y medido (< 60 s).                                           |
| CA1 identidad verificada    | Solo la interfaz `packages/shared/src/dtos/identity.dto.ts` (selfie). Sin código.                                                                                                                                      | Depende de otra HU (ver D1).                                                                                               |
| CA2 inmutable               | Los datos están en una fila mutable; `reiniciar()` administrado reescribe `certificadoDatos`. `avances_capacitacion` no tiene `empresa_id` ni RLS.                                                                     | Tabla propia con trigger que bloquea UPDATE/DELETE, PDF no sobrescribible en S3 y hash guardado.                           |
| CA3 campos                  | Nombre, curso, nota, fecha y QR. Sin DNI. Firmas aceptadas pero nunca cargadas ("Firma institucional Apollo").                                                                                                         | DNI en la copia de datos y origen de las firmas (D2).                                                                      |
| Plantilla y logo            | "Apollo" fijo.                                                                                                                                                                                                         | `Empresa.logoUrl` + colores HT-08. Los logos están en disco (`uploads/logos`), PNG o SVG: el SVG se rasteriza con `sharp`. |

## Diseño

- **Tabla `certificados`** con `empresa_id` y RLS. Copia de datos al aprobar: nombre, tipo y número de documento, título del curso, nota, fecha de aprobación, razón social, logo, firmas y versión de plantilla. Además `estado_pdf` (PENDIENTE, GENERADO, ERROR), clave S3, `sha256` del PDF, `emitido_en`, `generado_en`.
  - Trigger: los datos copiados no cambian; solo se permite PENDIENTE → GENERADO una vez (con clave y hash). DELETE da error.
  - Migración: los certificados existentes en `avances_capacitacion` pasan a la tabla conservando el mismo código (los QR ya emitidos siguen valiendo).
- **Al aprobar**: en la transacción de `finalizar()` (ya tiene bloqueo consultivo) se inserta el certificado y se encola `certificado.generar` (HT-10).
- **Generación**: procesador en `JobProcessorRegistry` con `pdf-lib`, `qrcode` y fuente TTF embebida (ñ, tildes). Sube a S3 con `IfNoneMatch: '*'` y guarda el hash. Idempotente.
- **Endpoints**: se mantienen `GET /certificados/:codigo` (público) y `GET /certificados/:codigo/documento`. Nuevo `GET /certificados/:codigo/pdf` → PDF (`200`) o `{ estado }` (`202`) mientras se genera (trabajador dueño, admin de su empresa, superadmin). Sin PUT/PATCH/DELETE. La verificación pública muestra el DNI enmascarado (Ley 29733) y debe tener límite de peticiones.
- **Cliente**: "Descargar" consulta el endpoint del servidor y descarga el PDF; mientras está PENDIENTE reintenta hasta completar o mostrar el estado de preparación.

## Orden de trabajo

1. **APO-263** Bloquear la edición: migración de `certificados` + RLS + trigger + traslado de existentes; `reiniciar()` deja de tocar el certificado.
2. **APO-262** Plantilla con QR: `renderCertificadoPdf(datos) → bytes` (A4 horizontal, logo y colores de empresa, campos CA3, 0–3 firmas, QR y código). Configuración de firmantes si se aprueba D2.
3. **APO-261** Generar al aprobar: copia de datos y encolado en `finalizar()`, procesador, S3, endpoint `/pdf`, botón del cliente, condición de identidad (D1) y medición del tiempo.

## Casos de prueba

- **CA1**: aprobar con nota igual a la mínima genera el PDF en < 60 s; desaprobar no genera nada; sin identidad verificada no se emite; dos envíos simultáneos → un solo certificado; fallo de S3 o del trabajo → reintento y error en Sentry; reabrir un curso aprobado no duplica.
- **CA2**: PUT/PATCH/DELETE → 404/405; UPDATE en SQL falla; el certificado no cambia si cambian nombre/DNI del trabajador, logo de la empresa o título del curso; la reactivación del admin no lo altera; el hash del PDF coincide.
- **CA3**: aparecen los 7 datos; nota `15,5 / 20`; fecha en hora de Lima; el QR lleva a la verificación; DNI y CE.
- **Seguridad**: empresa B no descarga PDF de empresa A; la verificación pública no muestra el DNI completo; actualizar `authorization-matrix.spec.ts`.

## Decisiones

- **D1 Identidad**: comprobación `identidadVerificada()` que por ahora aprueba siempre, hasta que exista la HU de selfie.
- **D2 Firmas**: configuración por empresa de 1 a 3 firmantes (nombre, cargo, imagen PNG).
- **D3 Trabajador sin documento**: se emite igual con "—" y se avisa al admin.
- **D4 Reaprobación tras reactivación**: se conserva el primer certificado.

## Riesgos de conflicto

- HU-45 (worktree `hu45`, sin commits) toca `schema.prisma`, `App.tsx`, `authorization-matrix.spec.ts` y el módulo `mis-capacitaciones`. La lógica de HU-57 va en `apps/api/src/certificados/` y en los archivos compartidos solo se registra lo nuevo.
- HU-27 usa la marca `20261210140000`, igual que `hu28_publicacion_cursos` en `dev`: debe renombrar sus migraciones. Las de HU-57 van después de la última de `dev` (`20261211150000`) y de las de HU-27.
- `cierre-curso.service.ts` y `CertificadoPage.tsx` son de la PR #39: avisar a su autor.
- `packages/shared/src/dtos/certificate.dto.ts` no se usa: reutilizarlo o borrarlo, no mantener dos contratos.
- Los PDF de certificados no cuentan para el límite de almacenamiento (HU-03).

## Estado de la implementación (2026-12-14)

| Subtarea | Commit      | Qué quedó                                                                                                                                                                                                                                             |
| -------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| APO-263  | `5e9a5d8`   | Tabla `certificados` con RLS, trigger que impide modificar o borrar, traslado de los certificados de la PR #39 con el mismo código.                                                                                                                   |
| APO-262  | `7226bb8`   | Plantilla PDF v1 (`src/certificados/plantilla.ts`), firmantes por empresa con imágenes inmutables, pantalla `/admin/certificado` con vista previa.                                                                                                    |
| APO-261  | este commit | Worker que genera el PDF (la fila es la cola, cada 5 s), S3 en `empresas/<empresa>/certificados/<código>.pdf` con escritura condicional, descarga `GET /certificados/:codigo/pdf` que comprueba el hash, aviso D3 y punto de control de identidad D1. |

Medido en local: 1,5 s desde la emisión hasta el PDF guardado. Sobrescribir en S3 responde 412 y modificar en la BD lo rechaza el trigger.

Pendiente fuera de esta HU: la verificación de identidad por selfie (D1) y mostrar el documento enmascarado en la verificación pública.
