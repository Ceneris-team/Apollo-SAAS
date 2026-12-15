# HT-22: certificados y reportes PDF con código QR

## Evidencia de criterios de aceptación

| Criterio | Evidencia automatizada | Resultado |
| --- | --- | --- |
| Certificado PDF con QR en menos de 10 segundos | `documentos-pdf.service.spec.ts` inicia Chromium antes de medir, genera un certificado real y valida la cabecera PDF, página A4 horizontal y duración inferior a 10 segundos. El servicio limita la generación a 8,5 segundos. | Aprobado en prueba local con Chromium. |
| El QR lleva a verificación pública | La prueba de plantillas verifica que el QR y el certificado incluyen `PUBLIC_APP_URL/certificados/:codigo`. `CierreCursoService.verificar` está expuesto en la ruta pública `GET /api/certificados/:codigo`. | Ruta y enlace comprobados por pruebas unitarias; pendiente recorrido manual integrado. |
| Descarga y permisos del PDF | Pruebas focalizadas cubren la descarga del certificado y la autorización del PDF de reportes. | Aprobado. |
| Reportes PDF | Pruebas de espacios verifican el alcance autorizado y la generación del documento; la plantilla incluye resultados y progreso. | Aprobado. |

## Validaciones ejecutadas

- `pnpm --filter api build`: aprobado.
- `pnpm --filter api test`: 48 suites y 1065 pruebas aprobadas; además, 14 pruebas de scripts aprobadas.
- Pruebas focalizadas de API: 4 suites, 492 pruebas aprobadas, incluida la generación real con Chromium.
- Prueba cliente de descarga PDF/PNG: aprobada.
- Pruebas CDK: 9 aprobadas, incluida la variable `PUBLIC_APP_URL`.
- Lint de API y formato Prettier de los archivos modificados: aprobados.

## Verificación pendiente y defectos

- No se ejecutó el flujo completo mediante Docker contra un entorno integrado ni se escaneó el QR con un dispositivo. La prueba automatizada verifica el destino público configurado, pero no sustituye esa comprobación manual.
- El build completo del cliente está bloqueado por un error preexistente en `GameReview.tsx`: importa `EvaluatedGame`, que no está exportado por `@apollo/game-templates`. No corresponde a HT-22.
- No se encontraron defectos en las pruebas ejecutadas. Registrar cualquier incidencia de la verificación integrada antes de cerrar QA.
