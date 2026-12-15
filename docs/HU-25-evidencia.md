# Evidencia de implementación — HU-25 (APO-120 / APO-121 / APO-122 / APO-123)

Rama: `feature/hu25-revisar-preguntas` (creada desde `origin/dev`)

## Cambios implementados

### Fase 0 · Datos y migración
- `apps/api/prisma/schema.prisma`: agregados `fuente Json?`, `regeneraciones Int @default(0)`, `editadaPorHumano Boolean @default(false)` y `revisada Boolean @default(false)` en `Pregunta`.
- `apps/api/prisma/migrations/20261215140000_hu25_pregunta_fuente_revision/migration.sql`: migración + backfill de preguntas `origen = 'IA'` existentes derivando su fuente desde su cápsula (`VIDEO` o `DIAPOSITIVAS`).

### Fase 1 · Guardado de `sourceReference` en generación IA
- `packages/schemas/src/contenido.ts`: exportado `ReferenciaFuenteSchema` y agregado `sourceReference` opcional en `PreguntaSchema`.
- `apps/api/src/capsulas/capsulas-ia.service.ts`: exige y valida `sourceReference` dentro del fragmento de video, y persiste `fuente` con `{ tipo: 'VIDEO', inicioSeg, finSeg, texto }`.
- `apps/api/src/capacitaciones/paquete-ia.service.ts`: exige y valida `sourceReference` dentro del fragmento de video o rango de diapositivas, y persiste `fuente` en cada pregunta creada.

### Fase 2 · Endpoints (APO-121)
- `apps/api/src/preguntas/preguntas.service.ts` y `preguntas.controller.ts`:
  - `GET /api/capacitaciones/:cursoId/preguntas`: incluye cápsulas `DIAPOSITIVAS` con `materialId` (corrigiendo el bug preexistente que las mostraba como «Solo banco»), devuelve `fuente` resuelta por pregunta, `iaDisponible`/`iaMotivo`, `regeneraciones`, `editadaPorHumano` y `revisada`.
  - `GET /api/capacitaciones/:cursoId/preguntas/:id/fuente`: devuelve el tramo de transcripción con segmentos resaltados para `VIDEO`, o URL firmada + `lqip` + dimensiones para `DIAPOSITIVA`.
  - `POST /api/capacitaciones/:cursoId/preguntas/:id/regenerar`: valida editabilidad, `origen = 'IA'`, fuente disponible y `version` (409); consume créditos `GENERAR_PREGUNTAS` (y los devuelve si la IA falla); regenera en sitio manteniendo `id`, `orden`, `capsulaId` y `segundo`.
  - `PATCH /api/capacitaciones/:cursoId/preguntas/:id/revisar`: marca/desmarca `revisada`.
  - `PUT /api/capacitaciones/:cursoId/preguntas/:id`: conserva `fuente` y marca `editadaPorHumano = true`.
- `apps/api/src/auth/authorization-matrix.spec.ts`: agregadas las rutas nuevas para `ADMINISTRADOR_EMPRESA` y `SUPERVISOR`.

### Fase 3 · Pantalla de revisión (APO-122)
- `apps/client/src/features/preguntas/PreguntasPage.tsx`: vista maestro-detalle (lista + panel sticky, drawer en `<1024px`), filtro `Generadas por IA`, navegación por teclado (`↑`/`↓`/`Enter`), contador de revisadas, edición inline con `EditorPregunta` compacto, regeneración con instrucción opcional, skeleton `aria-busy` y comparación antes/después reversible (`Conservar la nueva` / `Volver a la anterior`).
- `apps/client/src/features/preguntas/PanelFuentePregunta.tsx`: única tarjeta marino (`--strong`) de la vista, con reproductor recortado + salto al minuto + transcripción resaltada (sin amarillo), o miniatura de diapositiva con `aspect-ratio` fijo y `lqip` de fondo.

## Verificaciones ejecutadas

- `@apollo/schemas` (`tsc` + `node --test`): **25/25** pruebas pasaron.
- `apps/api` Jest (`politica.spec.ts`, `preguntas-hu25.spec.ts`, `preguntas.service.spec.ts`, `authorization-matrix.spec.ts`): **4 suites, 620/620** pruebas pasaron.
- `apps/api` Jest (`capsulas-ia.service.spec.ts`, `paquete-ia.service.spec.ts`): **2 suites, 7/7** pruebas pasaron.
- `apps/api` TypeScript (`tsc -p tsconfig.build.json --noEmit`): **0 errores**.
- `apps/client` TypeScript (`tsc -b --noEmit`): **0 errores**.
- `apps/client` `oxlint src/features/preguntas/`: **0 warnings, 0 errors**.
- `apps/client` Vitest (`src/features/preguntas/PreguntasPage.test.tsx`): **2/2** pruebas pasaron.

## Verificación en la app real (2026-12-15)

Entorno: BD `apollo_hu25` (copia de `apollo` con las migraciones de dev aplicadas), API en 3000 y cliente en 5173, empresa `rediseno-demo`, usuario `lcampos`, curso «[Demo HU-44] Borrador no publicado».

| Criterio | Resultado |
| --- | --- |
| CA1 · video: chip «Inspección previa del arnés · 0:42» y panel de fuente con el tramo de transcripción y el segmento de origen resaltado | OK |
| CA1 · diapositiva: chip «Diapositiva 3» y panel «Diapositiva 3 de 5» con la cápsula, el enlace al visor y la vista previa | OK (la imagen no carga: el objeto S3 del seed no existe; la URL se firma correctamente y se muestra el `lqip`) |
| CA1 · backfill: las preguntas IA existentes conservan su fuente; la manual queda sin fuente | OK |
| CA2 · editar solo esa pregunta (video y diapositiva), conservando `fuente` y marcando `editadaPorHumano` | OK tras corregir el defecto de abajo |
| CA2 · eliminar solo esa pregunta, con confirmación | OK |
| Marcar revisada y contador «n de m revisadas»; filtro «Generadas por IA» | OK |
| CA2 · regenerar | **No verificado**: el entorno local no tiene `AI_GATEWAY_MODEL_ID` ni las tarifas de tokens. Se comprobó el camino de IA no configurada: el botón queda deshabilitado con el motivo. La llamada real al modelo queda pendiente de un entorno con Bedrock habilitado. |

### Defecto encontrado y corregido

Una pregunta anclada a una cápsula de diapositivas del material (donde la ancla la IA) **no se podía editar**: `anclaje()` solo aceptaba cápsulas de video y pantallas propias (`materialId` nulo), así que guardar respondía 400 «Selecciona una cápsula de video o una pantalla propia», y el selector «¿Dónde aparece?» del editor no representaba ese anclaje. Corregido en la API (se acepta la cápsula de diapositivas, sin momento de video y con el tope de `MAX_POR_CAPSULA`) y en `EditorPregunta.tsx` (la opción pasa a ser «En una diapositiva o pantalla» y lista las cápsulas de diapositivas). Regresión cubierta en `preguntas.service.spec.ts`.

### Otro arreglo

`20261215140000_hu25_pregunta_fuente_revision` colisionaba en timestamp con `20261215140000_hu56_reemision_pdf` de dev; con las dos repetidas `prisma migrate status` no listaba la de HU-25 entre las pendientes. Renombrada a `20261215150000_hu25_pregunta_fuente_revision`.
