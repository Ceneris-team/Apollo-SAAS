# HU-32 · Elegir una imagen del banco

**Resultado del 23/12/2026** · El criterio de aceptación y el aislamiento exclusivo del banco por empresa se implementaron y verificaron en local sobre la rama `feature/hu32-elegir-imagen-banco` (API de Apollo, PostgreSQL 18 con rol restringido `apollo_runtime` sin `BYPASSRLS` y pruebas de interfaz en Vitest/jsdom).

## Criterios de aceptación

| Criterio                                                                                                   | Resultado observado en QA                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Veredicto             |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| **CA-01 · Al seleccionar «Elegir del banco» se sugieren las 6 imágenes más parecidas según sus etiquetas** | Al pulsar **Elegir del banco** en un espacio de imagen, `SelectorBancoImagenes` consulta `GET /api/imagenes-banco?q=<descripción>&limite=6`. La API normaliza las etiquetas en español (sin tildes ni _stopwords_), puntúa coincidencias exactas/prefijo/parciales y devuelve como máximo **6 imágenes** ordenadas por relevancia. Al elegir una con **Usar esta imagen** (`POST /api/capacitaciones/:cursoId/imagenes-juegos/:juegoId/:espacioId/banco`), se asigna al espacio sin duplicar registros en el banco y la fila pasa de **Pendiente** a **Completado** mostrando la foto. | **Aprobado en local** |

**Detalle de la conversación y permisos aprobados.**

- **Banco exclusivo por empresa (RLS):** en PostgreSQL con `apollo_runtime` (`NOBYPASSRLS`), una imagen de la Empresa B con etiquetas idénticas a la consulta **nunca** aparece en las 6 sugerencias de la Empresa A, y cualquier intento de asignar un `imagenId` de la Empresa B a un curso de la Empresa A responde HTTP 404.
- **Permisos y estados:** solo `ADMINISTRADOR_EMPRESA` y `SUPERVISOR` (creador del curso editable) pueden consultar sugerencias y asignar imágenes del banco; asignar una imagen del banco sobre un espacio en modo «solo texto» revierte automáticamente `soloTexto`; revisiones en `IN_REVIEW` responden HTTP 409 y UUIDs inválidos responden HTTP 400 en español.

## Regresión automatizada

- **Integración API y PostgreSQL con RLS · 7/7 suites (40/40 pruebas):**
  - [Suite RLS de HU-31, HU-32 y HU-34](../apps/api/src/juegos/imagenes-banco.rls.integration.test.ts) (`6/6`)
  - [Suite RLS de HU-30](../apps/api/src/capacitaciones/propuesta-ia.rls.integration.test.ts) (`2/2`)
  - Resto de suites RLS (`verificacion-identidad`, `firmas`, `rls`, `certificados`, `matriz-puestos`) sin regresiones (`32/32`).
- **Esquemas compartidos (`@apollo/schemas`) · 37/37 pruebas** (`schemas.test.js` + `salidas-ia.test.js`).
- **Pruebas unitarias API y autorización · 5/5 suites (740/740 pruebas):**
  - [Extracción y ranking por etiquetas](../apps/api/src/juegos/etiquetas-banco.spec.ts)
  - [Servicio de juegos](../apps/api/src/juegos/juegos.service.spec.ts)
  - [Procesamiento y filtro Multer](../apps/api/src/juegos/imagenes-banco.spec.ts)
  - [Delegados RLS](../apps/api/src/prisma/delegados-rls.spec.ts)
  - [Matriz automática de autorización](../apps/api/src/auth/authorization-matrix.spec.ts)
- **Interfaz cliente · 5/5 suites (37/37 pruebas):**
  - [Selector del banco de imágenes](../apps/client/src/features/admin/capacitaciones/SelectorBancoImagenes.test.tsx) (`2/2`)
  - [Página de imágenes de juegos](../apps/client/src/features/admin/capacitaciones/ImagenesJuegosPage.test.tsx) (`4/4`)
  - [Componente de carga, recorte y solo texto](../apps/client/src/features/admin/capacitaciones/CargaImagenEspacio.test.tsx) (`6/6`)
  - [Geometría de recorte](../apps/client/src/features/admin/capacitaciones/recorteImagen.test.ts) (`5/5`)
  - [Motor de juegos](../apps/client/src/features/player/juegos/components/GameEngine.test.tsx) (`20/20`)
- **Calidad y compilación:** `eslint`, `oxlint`, `nest build`, `tsc -b && vite build` y `prettier --check` en verde.
