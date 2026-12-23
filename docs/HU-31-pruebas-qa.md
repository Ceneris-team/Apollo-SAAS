# HU-31 · Subir una foto a un espacio de imagen

**Resultado del 22/12/2026** · Los tres criterios de aceptación y el aviso de privacidad de la conversación se implementaron y verificaron en local sobre la rama `feature/hu31-subir-imagen` (API de Apollo, PostgreSQL 18 con rol restringido `apollo_runtime` sin `BYPASSRLS` y pruebas de interfaz en Vitest/jsdom).

## Criterios de aceptación

| Criterio                                                                          | Resultado observado en QA                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Veredicto             |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| **CA-01 · Subir imagen JPG, PNG o WebP de hasta 10 MB y asignarla al espacio**    | Se validó la subida de imágenes JPG, PNG y WebP de hasta 10 MB vía `POST /api/capacitaciones/:cursoId/imagenes-juegos/:juegoId/:espacioId` y desde el componente `CargaImagenEspacio` (selección y arrastre/suelta). El espacio pasa de **Pendiente** a **Completado** con su `imagenUrl`. Archivos > 10 MB responden HTTP 413 en español («La imagen no puede superar los 10 MB.»), formatos no permitidos (GIF) responden HTTP 400 («Selecciona una imagen JPG, PNG o WebP.») y campos multipart extra responden HTTP 400 en español.                                                                                                 | **Aprobado en local** |
| **CA-02 · Recorte automático y ajuste manual cuando tiene otras proporciones**    | Imágenes panorámicas (`1600×500`, `1600×600`) y verticales (`400×1200`, `600×900`) se recortan automáticamente al centro a proporción uniforme `4:3` (`960×720`). En el editor visual (`EditorRecorteImagen`) se muestra el aviso de otra proporción y se permite ajustar encuadre por arrastre, zoom (`1×`–`3×`), posición horizontal/vertical y restablecer recorte. La prueba HTTP + PostgreSQL con imagen bicolor (`200×100` roja/azul) confirmó que el WebP guardado y descargado corresponde exactamente a la mitad recortada manualmente (`x=0.5, y=0, ancho=0.5, alto=1`). Coordenadas inválidas responden HTTP 400 en español. | **Aprobado en local** |
| **CA-03 · Optimización en WebP y registro en el banco de imágenes de la empresa** | Toda imagen guardada se optimiza en formato `webp` (`960×720`), se registra en `imagenes_banco` con `sha256`, `ancho`, `alto` y `bytes`, aparece en `GET /api/imagenes-banco` y se sirve como `image/webp` en `GET /api/imagenes-banco/:id` con cabeceras de seguridad (`Content-Security-Policy: default-src 'none'; sandbox`, `X-Content-Type-Options: nosniff`).                                                                                                                                                                                                                                                                     | **Aprobado en local** |

**Detalle de la conversación y permisos aprobados.**

- **Privacidad de rostros:** el componente de carga muestra explícitamente la recomendación _«Se recomienda no subir fotos con rostros reconocibles sin autorización.»_.
- **Permisos y aislamiento RLS:** un supervisor creador puede subir imágenes a sus cursos en borrador; un supervisor ajeno al curso recibe HTTP 404; un trabajador recibe HTTP 403 al intentar subir pero puede visualizar las imágenes WebP de su propia empresa; usuarios de otra empresa reciben lista vacía (`[]`) en `GET /api/imagenes-banco` y HTTP 404 en `GET /api/imagenes-banco/:id`.

## Regresión automatizada

- **Integración API y PostgreSQL con RLS · 7/7 suites (34/34 pruebas):**
  - [Suite RLS de HU-31](../apps/api/src/juegos/imagenes-banco.rls.integration.test.ts) (`3/3`)
  - [Suite RLS de HU-30](../apps/api/src/capacitaciones/propuesta-ia.rls.integration.test.ts) (`2/2`)
  - Resto de suites RLS (`verificacion-identidad`, `firmas`, `rls`, `certificados`, `matriz-puestos`) sin regresiones (`29/29`).
- **Pruebas unitarias API y autorización · 4/4 suites (709/709 pruebas):**
  - [Procesamiento y filtro Multer](../apps/api/src/juegos/imagenes-banco.spec.ts)
  - [Servicio de juegos](../apps/api/src/juegos/juegos.service.spec.ts)
  - [Delegados RLS](../apps/api/src/prisma/delegados-rls.spec.ts)
  - [Matriz automática de autorización](../apps/api/src/auth/authorization-matrix.spec.ts)
- **Interfaz cliente · 4/4 suites (13/13 pruebas):**
  - [Geometría de recorte](../apps/client/src/features/admin/capacitaciones/recorteImagen.test.ts) (`5/5`)
  - [Componente de carga y recorte](../apps/client/src/features/admin/capacitaciones/CargaImagenEspacio.test.tsx) (`4/4`)
  - [Página de imágenes de juegos](../apps/client/src/features/admin/capacitaciones/ImagenesJuegosPage.test.tsx) (`2/2`)
  - [Cabecera de capacitación](../apps/client/src/features/admin/capacitaciones/CabeceraCapacitacion.test.tsx) (`2/2`)
- **Calidad y compilación:** `eslint`, `oxlint`, `nest build`, `tsc -b && vite build` y `prettier --check` en verde.
