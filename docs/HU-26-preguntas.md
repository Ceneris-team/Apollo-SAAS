# HU-26: agregar preguntas manuales

## APO-125: endpoint para preguntas manuales (backend)

Estado: implementado y con pruebas automatizadas aprobadas al 01/12/2026. Faltan APO-126 (formulario con tipo y minuto del video) y APO-127 (QA).

### Idea

Cada capacitación tiene **un solo banco de preguntas**. Una pregunta puede estar:

- **Suelta**: queda en el banco (por ejemplo, para la evaluación).
- **Anclada**: va atada a una cápsula de VIDEO y a un segundo. El video se pausa en ese momento para mostrarla (CA2).

El campo `origen` (`MANUAL | IA`) deja el banco listo para la HU de generación con IA: sus preguntas caerán en este mismo banco y el creador podrá completarlas o corregirlas con el mismo formulario.

### Modelo

- Tabla `preguntas` (migración `20261203120000_hu26_preguntas`): `tipo`, `origen`, `enunciado` (≤ 500), `opciones` JSONB `[{id, texto, correcta}]`, `explicacion` obligatoria (≤ 1000), `capsula_id` y `segundo` opcionales, y `orden` (1..n sin huecos).
- Un CHECK de la base obliga a que `capsula_id` y `segundo` vayan juntos o no vaya ninguno.
- `segundo` es el **segundo absoluto del material** y debe caer dentro del fragmento de la cápsula. Así el anclaje no cambia aunque el mismo video alimente varias cápsulas.
- `capacitaciones.version_preguntas`: control de concurrencia optimista del banco, independiente del recorrido.
- `capsula_id` tiene `RESTRICT`: una cápsula con preguntas ancladas no se borra sin desanclarlas antes (ver abajo).

### Tipos y validación (`preguntas/politica.ts`)

| Tipo | Opciones | Correctas |
|---|---|---|
| `OPCION_UNICA` | 2 a 6 | exactamente 1 |
| `OPCION_MULTIPLE` | 3 a 6 | al menos 2 y al menos 1 incorrecta |
| `VERDADERO_FALSO` | fijas: Verdadero / Falso (se envía `esVerdadera`) | 1 |

- Las opciones no pueden quedar vacías ni repetirse; se ignoran mayúsculas y espacios. Cada una admite hasta 200 caracteres.
- La API asigna los ids por posición (`a`, `b`, `c`…; en V/F, `v` y `f`). Mientras la capacitación sea editable no existen respuestas de trabajadores, así que regenerarlos al editar es seguro.
- Momento de la pregunta: entre `inicioSeg` y `finSeg - 1` de la cápsula, redondeado a décimas. Debe quedar al menos a **5 s** de otra pregunta de la misma cápsula. Cada cápsula admite hasta **10** preguntas.
- Una capacitación admite hasta **100** preguntas.

### Endpoints (ADMINISTRADOR_EMPRESA y SUPERVISOR)

| Método | Ruta | Uso |
|---|---|---|
| GET | `/capacitaciones/:id/preguntas` | Banco, `version`, `limites` y cápsulas de video con su fragmento (para el selector de momento) |
| POST | `/capacitaciones/:id/preguntas` | Crea la pregunta al final del banco (CA1); con `capsulaId` + `segundo` queda anclada (CA2) |
| PUT | `/capacitaciones/:id/preguntas/:preguntaId` | Reemplaza la pregunta completa; conserva `origen` y `orden` |
| DELETE | `/capacitaciones/:id/preguntas/:preguntaId?version=n` | Elimina la pregunta y compacta el orden |
| POST | `/capacitaciones/:id/preguntas/:preguntaId/duplicar?version=n` | Copia al final, como MANUAL y suelta (anclada chocaría con la original) |

- Los permisos son los mismos que en HU-18 y HU-19: el supervisor solo trabaja sobre las capacitaciones que creó; el administrador, sobre las de su empresa. Solo se modifica en DRAFT u OBSERVED.
- Todas las modificaciones devuelven el banco completo con su nueva `version`. Si la `version` enviada no coincide, la API responde **409**.
- Se usa PUT en lugar de PATCH porque el formulario siempre envía la pregunta completa. Así se evitan mezclas parciales de opciones.

### Cuidado del anclaje al editar cápsulas (cambio en HU-19)

Si al editar una cápsula de VIDEO cambia su fragmento o su material, o si se borra la cápsula, y alguna pregunta anclada queda fuera:

- `PATCH /capsulas/:id` y `DELETE /capsulas/:id` responden **409** con `codigo: 'PREGUNTAS_ANCLADAS'` y la lista `preguntas: [{id, enunciado, segundo}]`.
- Al repetir la llamada con `desanclarPreguntas: true` (en el cuerpo del PATCH) o `?desanclarPreguntas=true` (en el DELETE), esas preguntas quedan sueltas en el banco y sube `version_preguntas`. Nunca se pierde una pregunta sin aviso.
- Cambiar de material afecta a todas las preguntas ancladas, porque sus segundos pertenecían al video anterior.
- Cápsulas y preguntas bloquean la misma fila de `capacitaciones` en cada cambio, así que un recorte y un anclaje simultáneos no pueden cruzarse.

### Contrato compartido

- `packages/shared/src/dtos/pregunta.dto.ts`: `PreguntasDto`, `PreguntaDto`, `GuardarPreguntaDto`, `ConflictoPreguntasAncladasDto`.
- `capsula.dto.ts`: `ActualizarCapsulaDto.desanclarPreguntas`.
- `ai-generated.interface.ts`: las preguntas de la IA ahora usan `type`, `correctOptionIds[]`, `explanation` y `videoSecond`, alineadas con el banco manual.

### Fuera de alcance

- Guardar respuestas y calcular el puntaje del trabajador corresponde a la HU de ejecución.
- **Requisito para esa HU:** las respuestas que reciba el trabajador no deben incluir `correcta` ni `explicacion` antes de que responda.

### Evidencia

- API: 608 pruebas aprobadas en 21 suites. Incluye `preguntas/politica.spec.ts`, `preguntas/preguntas.service.spec.ts`, los casos HU26 de `capsulas/capsulas.service.spec.ts` y la matriz de autorización con las 5 rutas nuevas.
- `nest build` aprobado, `tsc` del cliente sin errores y `eslint` sin errores en `src/preguntas`.
- Migración aplicada en la base local; `prisma migrate diff` no muestra diferencias en las tablas de preguntas.

### Casos sugeridos para QA (APO-127)

| CA | Caso | Esperado |
|---|---|---|
| 1 | Crear opción única con enunciado, 3 opciones, 1 correcta y explicación | Se guarda al final del banco |
| 1 | Crear varias correctas con 2 correctas de 4 | Se guarda |
| 1 | Varias correctas con todas marcadas como correctas | 400: "Deja al menos una opción incorrecta" |
| 1 | Crear V/F con `esVerdadera: false` | Se guarda; la opción correcta es "Falso" |
| 1 | Pregunta sin explicación | 400 |
| 1 | Supervisor que no creó la capacitación | 404 |
| 1 | Capacitación en IN_REVIEW | 409 |
| 2 | Anclar en 0:42 de una cápsula de video 0:00–2:00 | Se guarda con `capsulaId` y `segundo: 42` |
| 2 | Anclar a 3 s de otra pregunta de la misma cápsula | 400: "Deja al menos 5 segundos entre preguntas" |
| 2 | Anclar fuera del fragmento o a una cápsula de diapositivas | 400 |
| 2 | Recortar la cápsula dejando fuera una pregunta | 409 `PREGUNTAS_ANCLADAS`; con `desanclarPreguntas` la pregunta queda suelta |
| 2 | Pausa del video en el minuto elegido | Se valida con APO-126 (vista "Probar como trabajador") |

### Preparación

```powershell
pnpm --filter api exec prisma generate
pnpm --filter api exec prisma migrate deploy
```
