# HU-19: organizar la capacitación en cápsulas

## APO-94: modelo y endpoints (backend)

Estado: implementado y con pruebas automatizadas aprobadas al 01/12/2026. Faltan APO-95 (editor con arrastrar y soltar) y APO-96 (QA).

### Modelo

- Tabla `capsulas` (migración `20261201120000_hu19_capsulas`): tipo `VIDEO | DIAPOSITIVAS | JUEGO`, título (≤120), descripción opcional (≤1000), `orden` 1..n sin huecos, `contenido` JSONB y material opcional.
- Un CHECK de la base de datos obliga a que `JUEGO` no tenga material y a que los demás tipos sí lo tengan.
- `capacitaciones.version_capsulas`: aumenta con cada cambio del recorrido y sirve como control de concurrencia optimista.
- Un mismo material puede alimentar varias cápsulas (por ejemplo, un video dividido en fragmentos). El material no se puede borrar mientras una cápsula lo use (`RESTRICT`).

### Contenido según el tipo

| Tipo | Material | `contenido` | Validación |
|---|---|---|---|
| VIDEO | MP4/MOV en LISTO | `{inicioSeg, finSeg}` | Dentro de `metadatos.duracionSegundos`; mínimo 5 s (o el video completo si dura menos) |
| DIAPOSITIVAS | PDF/PPT/PPTX en LISTO | `{desde, hasta}` | Dentro de `paginas` / `diapositivas`. En PPT no se puede contar, así que `hasta` puede ser `null` (hasta el final) |
| JUEGO | — | `{}` | Sin rango. La configuración del juego queda para otra HU |

Si no se envía rango, se usa el material completo.

### Endpoints (ADMINISTRADOR_EMPRESA y SUPERVISOR)

| Método | Ruta | Uso |
|---|---|---|
| GET | `/capacitaciones/:id/capsulas` | Recorrido del editor, `version`, `editable` y materiales LISTO disponibles |
| POST | `/capacitaciones/:id/capsulas` | Crea la cápsula al final (CA1) |
| PATCH | `/capacitaciones/:id/capsulas/:capsulaId` | Edita título, descripción, material o rango; el tipo no cambia |
| DELETE | `/capacitaciones/:id/capsulas/:capsulaId?version=n` | Elimina la cápsula y compacta el orden |
| PUT | `/capacitaciones/:id/capsulas/orden` | `{version, ids}`: guarda el nuevo orden (CA2) |
| GET | `/capacitaciones/:id/recorrido` | Pasos en el orden guardado, como los verá el trabajador (vista previa) |

- Todas las modificaciones devuelven el recorrido completo actualizado, con su nueva `version`.
- `version` es obligatoria al reordenar y opcional en el resto. Si no coincide, o si la capacitación dejó de estar en DRAFT/OBSERVED, la API responde **409**.
- `ids` debe ser una permutación exacta de las cápsulas actuales; si no, responde 400.
- Los permisos son los mismos que en HU-18 (`capacitaciones/acceso.ts`): el supervisor solo ve y modifica las capacitaciones que creó; el administrador, las de su empresa. Solo se modifica en DRAFT u OBSERVED.
- Máximo 50 cápsulas por capacitación.

### Contrato compartido

`packages/shared/src/dtos/capsula.dto.ts`: `CapsulasDto`, `CapsulaDto`, `CrearCapsulaDto`, `ActualizarCapsulaDto`, `ReordenarCapsulasDto`, `RecorridoDto`.

### Evidencia

- API: 505 pruebas aprobadas en 14 suites (incluye `capsulas/politica.spec.ts`, `capsulas/capsulas.service.spec.ts` y la matriz de autorización con las 6 rutas nuevas).
- `nest build` aprobado; migración aplicada en la base local y sin diferencias con `schema.prisma` en las tablas de cápsulas.

### Preparación

```powershell
pnpm --filter api exec prisma generate
pnpm --filter api exec prisma migrate deploy
```
