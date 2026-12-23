# HU-34 · Marcar un espacio de imagen como «solo texto»

**Resultado del 23/12/2026** · El criterio de aceptación y el detalle de reversión se implementaron y verificaron en local sobre la rama `feature/hu34-espacio-solo-texto` (API de Apollo, PostgreSQL 18 con rol restringido `apollo_runtime` sin `BYPASSRLS` y pruebas de interfaz en Vitest/jsdom).

## Criterios de aceptación

| Criterio                                                                                             | Resultado observado en QA                                                                                                                                                                                                                                                                                                                                                               | Veredicto             |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| **CA-01 · Marcar un espacio como «Solo texto» muestra tarjeta de texto y quita el estado pendiente** | Al pulsar **Solo texto** en un espacio sin foto (`POST /api/capacitaciones/:cursoId/imagenes-juegos/:juegoId/:espacioId/solo-texto`), el espacio pasa inmediatamente de **Pendiente** a **Completado** (`completada: true`, `soloTexto: true` sin `imagenUrl`) y se muestra en el marco `4:3` con el componente `TarjetaSoloTexto` (distintivo «Solo texto» y descripción del espacio). | **Aprobado en local** |

**Detalle de la conversación y permisos aprobados.**

- **Reversión subiendo una imagen después:** desde un espacio marcado como «Solo texto» se muestra el aviso _«Puedes revertirlo en cualquier momento subiendo una imagen»_ y el botón **Subir imagen**. Al subir una foto (verificado con WebP en integración RLS y en la prueba de página), el backend elimina `soloTexto`, asigna `assets[espacioId]` y la interfaz reemplaza la tarjeta de texto por la miniatura de la imagen.
- **Permisos y estados:** el administrador de empresa y el supervisor creador pueden marcar «Solo texto» en cursos editables; un supervisor ajeno recibe HTTP 404; un trabajador recibe HTTP 403; una revisión en `IN_REVIEW` responde HTTP 409; y un espacio inexistente responde HTTP 404.

## Regresión automatizada

- **Integración API y PostgreSQL con RLS · 7/7 suites (35/35 pruebas):**
  - [Suite RLS de HU-31 y HU-34](../apps/api/src/juegos/imagenes-banco.rls.integration.test.ts) (`4/4`)
  - [Suite RLS de HU-30](../apps/api/src/capacitaciones/propuesta-ia.rls.integration.test.ts) (`2/2`)
  - Resto de suites RLS (`verificacion-identidad`, `firmas`, `rls`, `certificados`, `matriz-puestos`) sin regresiones (`29/29`).
- **Pruebas unitarias API y autorización · 4/4 suites (715/715 pruebas):**
  - [Servicio de juegos](../apps/api/src/juegos/juegos.service.spec.ts)
  - [Procesamiento y filtro Multer](../apps/api/src/juegos/imagenes-banco.spec.ts)
  - [Delegados RLS](../apps/api/src/prisma/delegados-rls.spec.ts)
  - [Matriz automática de autorización](../apps/api/src/auth/authorization-matrix.spec.ts)
- **Interfaz cliente · 4/4 suites (15/15 pruebas):**
  - [Componente de carga, recorte y solo texto](../apps/client/src/features/admin/capacitaciones/CargaImagenEspacio.test.tsx) (`5/5`)
  - [Página de imágenes de juegos](../apps/client/src/features/admin/capacitaciones/ImagenesJuegosPage.test.tsx) (`3/3`)
  - [Geometría de recorte](../apps/client/src/features/admin/capacitaciones/recorteImagen.test.ts) (`5/5`)
  - [Cabecera de capacitación](../apps/client/src/features/admin/capacitaciones/CabeceraCapacitacion.test.tsx) (`2/2`)
- **Calidad y compilación:** `eslint`, `oxlint`, `nest build`, `tsc -b && vite build` y `prettier --check` en verde.
