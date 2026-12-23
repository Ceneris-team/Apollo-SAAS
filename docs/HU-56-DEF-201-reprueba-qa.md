# HU-56 · Informe para QA de la corrección de DEF-201

**Referencia** · APO-256, informe de reprueba APO-638 v1.0 del 22/12/2026.

**Estado** · Corrección verificada en local en la rama `fix/hu56-def-201`, sobre `dev` en `aa7f5e7`. Pendiente de integración y reprueba en el entorno de QA.

## Correcciones

- **DEF-181 · CP-574.** QA ya cerró este hallazgo. Un campo multipart adicional devuelve HTTP 400 con «Se enviaron demasiados campos en la solicitud» en POST y PATCH. [PR #93](https://github.com/Ceneris-team/Apollo-SAAS/pull/93)
- **DEF-201 · CP-946.** El filtro traduce los errores conocidos de subida aunque la librería añada el nombre del campo, como en `Field value too long - nombre`. Cuando el nombre o el cargo supera 1 MiB, la API devuelve HTTP 400 con «El contenido de uno de los campos es demasiado largo.». [Filtro de subida](../apps/api/src/certificados/firma-tamano.filter.ts)

## Pruebas locales aprobadas

| Prueba | Resultado |
| --- | --- |
| **CP-946 · API y PostgreSQL** | Los cuatro casos devolvieron HTTP 400 en español. Se comprobó que el catálogo y la imagen guardada se conservaron después de los rechazos. [Prueba de integración](../apps/api/src/capacitaciones/firmas.rls.integration.test.ts) |
| **Regresión multipart** | Pasaron las comprobaciones de campos adicionales, archivos adicionales o en un campo inesperado, HTTP 413 por tamaño de imagen y mensajes de validación del controlador. [Pruebas de API](../apps/api/src/capacitaciones/certificados-configuracion.service.spec.ts) |

En total pasaron **9 pruebas de integración con PostgreSQL y 16 pruebas de API**, además de ESLint y Prettier.

## Pruebas pendientes para QA

Tras desplegar la corrección en el entorno de QA, iniciar sesión como administrador de empresa. Crear un firmante de prueba y conservar su ID, sus datos y su imagen para comparar. Enviar una imagen válida en cada solicitud multipart y usar **1 048 577 bytes** de texto ASCII en el campo indicado. El otro campo debe contener un valor válido.

| Caso | Solicitud | Campo que supera el límite |
| --- | --- | --- |
| CP-946 | `POST /api/firmas` | `nombre` |
| CP-946 | `POST /api/firmas` | `cargo` |
| CP-946 | `PATCH /api/firmas/:id` | `nombre` |
| CP-946 | `PATCH /api/firmas/:id` | `cargo` |

Los cuatro casos deben devolver **HTTP 400** y el mensaje exacto «El contenido de uno de los campos es demasiado largo.». Confirmar que las altas no agreguen firmantes y que las ediciones conserven el nombre, el cargo y la imagen originales. Como regresión, repetir CP-574 con un campo adicional y verificar el mensaje en español.

Registrar el commit desplegado, el código HTTP y el mensaje de cada caso. Adjuntar la comparación del catálogo y de la firma antes y después de las solicitudes.
