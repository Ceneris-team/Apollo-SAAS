# Checksums de migraciones: diagnóstico, herramienta y procedimiento

Este documento explica la discrepancia de checksum detectada en Apollo DEV el
18/12/2026, qué se comprobó, y cómo verificar y desplegar cualquier entorno sin
improvisar.

## 1. Qué guarda Prisma y qué valida

Prisma registra cada migración aplicada en `_prisma_migrations` con el **sha256
del archivo `migration.sql` tal como estaba en disco** en la máquina que la
aplicó. No normaliza finales de línea: el mismo commit produce checksums
distintos en un checkout con CRLF y en uno con LF.

`prisma migrate deploy` **no valida ese checksum**. Verificado sobre el paquete
instalado en este repositorio (Prisma 7.10.1):

- El comando `migrate deploy` (`prisma/build/cli.js`) solo llama a
  `listMigrationDirectories()` y `applyMigrations()`.
- `applyMigrations` (engine, `schema-engine/commands/src/commands/apply_migrations.rs`)
  solo corta por migraciones **fallidas**: «migrate found failed migrations in
  the target database, new migrations will not be applied» (`P3009`).
- La detección de migraciones editadas (`editedMigrationNames`) está en
  `diagnoseMigrationHistory` y `devDiagnostic`, que usa `prisma migrate dev`.

Consecuencia: una migración aplicada cuyo archivo cambió después **no bloquea el
despliegue** y tampoco emite una advertencia. Sí aparece en el flujo local de
`prisma migrate dev` (`pnpm --filter api db:migrate`), que pedirá un reset de la
base. Por eso la verificación tiene que ser explícita: ver la sección 4.

## 2. El caso de `20261210120000_catalogos_nombre_sin_tildes`

|                          |                                                                    |
| ------------------------ | ------------------------------------------------------------------ |
| Versión original         | commit `8327376` (10/12/2026, DEF-29 y DEF-30)                     |
| Versión actual           | commit `8a711b4` (14/12/2026, DEF-60 de HU-14 y DEF-61 de HU-15)   |
| sha256 original (LF)     | `3c1def5d11c291d8009283a4037a85e662a47f67622aacd5386370df8130cd99` |
| sha256 actual (LF)       | `2d8615ffa7b099486c6c6af13ba8ad13a2712cff73e3d9dc752275342589fa0f` |
| sha256 actual (CRLF)     | `842c505ea09ee181bc3d8a6a80bed54037caf3d64d6ae5b4acd5742ace53c729` |
| Registrado en Apollo DEV | el original, `3c1def5d…`                                           |

El cambio del 14/12 afecta **solo** al bloque que renombra los duplicados
preexistentes a « (duplicado N)»: pasó de tres `UPDATE … row_number()` a un
bloque `DO $$` que busca el primer sufijo libre dentro de la empresa. La función
`clave_catalogo()` y los tres índices únicos finales son idénticos en ambas
versiones.

**La modificación era necesaria y correcta** (ver prueba 4): la versión original
falla cuando ya existe un nombre con sufijo «(duplicado N)». **La modificación no
cambia nada en una base donde la migración ya se aplicó con éxito**, porque esa
base no tenía colisiones: de haberlas tenido, la migración habría fallado y no
figuraría como aplicada.

Por eso no se creó una migración correctiva y no se tocó `_prisma_migrations`:
no hay diferencia funcional que corregir sobre datos ya migrados, y el registro
histórico describe correctamente lo que se ejecutó.

## 3. Pruebas ejecutadas (18/12/2026)

Todas sobre PostgreSQL 16.15 en un contenedor temporal, nunca contra la base
real ni el servidor.

| #   | Prueba                                                                         | Resultado                                                                                                                 |
| --- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | Las 77 migraciones sobre una base limpia                                       | ✅ «All migrations have been successfully applied»                                                                        |
| 2   | `migrate diff` entre la base resultante y `schema.prisma`                      | ✅ «No difference detected»                                                                                               |
| 3   | Reproducción de Apollo DEV: 71 migraciones con la versión original del 10/12   | ✅ checksum registrado `3c1def5d…`, idéntico al del servidor                                                              |
| 4   | `migrate status` sobre esa base, ya con el archivo modificado                  | ✅ salida idéntica a la del servidor: 77 encontradas, las mismas 6 pendientes, **ninguna mención a migración modificada** |
| 5   | Las 6 pendientes con `migrate deploy` sobre esa base                           | ✅ aplicadas sin error ni advertencia, pese al checksum distinto                                                          |
| 6   | Integridad de datos antes/después (conteos, nombres de catálogos y huella md5) | ✅ sin cambios; el checksum histórico tampoco se reescribió                                                               |
| 7   | `pg_dump --schema-only` de la base limpia vs. la base con historial            | ✅ **esquemas idénticos**                                                                                                 |
| 8   | Versión original del SQL sobre datos con «(duplicado 2)» preexistente          | ✅ reproduce el defecto: `P3018` / `23505`, «could not create unique index "sedes_empresa_id_nombre_key"»                 |
| 9   | Versión modificada sobre los mismos datos                                      | ✅ aplica y asigna «(duplicado 3)» sin tocar el registro más antiguo                                                      |
| 10  | `pnpm --filter api test` (jest + `node --test`)                                | ✅ 78 suites, 1623 pruebas                                                                                                |
| 11  | `pnpm --filter api test:rls` contra la base migrada, con rol restringido       | ✅ 6 suites, 28 pruebas (incluye `firmas.rls.integration.test.ts`, del PR #93)                                            |
| 12  | `node --test scripts/checksums-migraciones.test.cjs`                           | ✅ 23 pruebas (10 iniciales + 13 de carpeta sin SQL, modo estricto y lectura de `_prisma_migrations`)                      |

Detalle de la prueba 8, con los datos sembrados `Planta Lurin`, `Planta Lurín` y
`Planta Lurin (duplicado 2)`:

```
Applying migration `20261210120000_catalogos_nombre_sin_tildes`
Error: P3018   Database error code: 23505
ERROR: could not create unique index "sedes_empresa_id_nombre_key"
DETAIL: Key (empresa_id, clave_catalogo(nombre::text))=(…, planta lurin (duplicado 2)) is duplicated.
```

Con la versión del 14/12 la misma base queda así:

| creado_en  | nombre                       |
| ---------- | ---------------------------- |
| 2026-01-01 | `Planta Lurin`               |
| 2026-02-01 | `Planta Lurín (duplicado 3)` |
| 2026-03-01 | `Planta Lurin (duplicado 2)` |

**Las pruebas 10 y 11 necesitan un rol sin `BYPASSRLS`.** Con el rol dueño de la
base (superusuario) las pruebas de RLS fallan porque PostgreSQL le permite
saltarse las políticas incluso con `FORCE ROW LEVEL SECURITY`. El rol correcto
lo crea `scripts/configure-rls-role.cjs`, que `pnpm db:deploy` ejecuta antes y
después de migrar; esa segunda pasada es la que concede permisos sobre las
tablas creadas por las migraciones nuevas.

## 4. Verificar un entorno

### 4.1 Qué hace este diagnóstico y qué no

Son cuatro operaciones distintas y conviene no confundirlas:

| Operación                     | Herramienta                            | Qué hace                                                                                                              |
| ----------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Diagnóstico de checksums**  | `scripts/checksums-migraciones.cjs`    | Compara el SQL del repositorio con `_prisma_migrations`. **Solo lee** la base y no toca ningún archivo. No aplica nada. |
| **Estado de migraciones**     | `prisma migrate status`                | Pregunta a Prisma qué falta por aplicar. No compara el contenido del SQL contra lo registrado. Tampoco aplica nada.     |
| **Aplicación de migraciones** | `pnpm db:deploy` (`prisma migrate deploy`) | **Escribe**: aplica las pendientes y registra filas nuevas en `_prisma_migrations`.                                 |
| **Restauración de backup**    | `pg_restore`                           | **Escribe**: devuelve la base a un estado anterior. Es la única forma de deshacer una migración ya aplicada.            |

El diagnóstico responde a «¿el SQL que tengo en el repositorio es el que se
aplicó en esta base?». `migrate status` responde a «¿qué queda por aplicar?».
Ninguno de los dos sustituye al otro: `migrate deploy` no valida checksums
(sección 1), así que `migrate status` puede decir que todo está al día mientras
un archivo cambió después de aplicarse.

### 4.2 Ejecución

```powershell
node apps/api/scripts/checksums-migraciones.cjs
```

Usa `DATABASE_URL` o `DB_HOST`/`DB_PORT`/`DB_NAME`/`DB_USER`/`DB_PASSWORD`. Solo
lee: emite únicamente `SELECT` y nunca escribe en `_prisma_migrations`. Opciones:

- `--sin-bd`: solo las huellas del repositorio, sin conectarse. Sirve para
  comparar a mano contra un checksum que te pasen, y para detectar los problemas
  que se ven sin base (una carpeta sin `migration.sql`).
- `--estricto`: termina con código 2 si hay hallazgos. Pensado para encadenarlo
  en un despliegue automatizado.
- Un texto suelto: filtra las migraciones cuyo nombre lo contenga.

En Docker el comando es otro: ver la sección 4.5.

### 4.3 Estados

Estados y qué hacer con cada uno:

| Estado                    | Significado                                      | Qué hacer                                                                                                                                                                                                                                                          |
| ------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `APLICADA`                | El archivo coincide byte a byte con lo aplicado. | Nada.                                                                                                                                                                                                                                                              |
| `APLICADA_SOLO_EOL`       | La diferencia es únicamente de finales de línea. | Nada. No afecta a `migrate deploy`; con `.gitattributes` desaparece en los checkouts nuevos.                                                                                                                                                                       |
| `APLICADA_SQL_MODIFICADO` | El SQL cambió después de aplicarse.              | Revisar el diff con `git log -p` sobre el archivo. Si el cambio no altera el resultado en las bases que ya la aplicaron, no se hace nada: el registro describe lo ejecutado. Si lo altera, se crea una **migración correctiva nueva**; nunca se edita el checksum. |
| `PENDIENTE`               | Todavía no se aplicó en esa base.                | Se aplicará con `migrate deploy`.                                                                                                                                                                                                                                  |
| `FALLIDA`                 | Quedó sin terminar.                              | **Bloquea el despliegue** (`P3009`). Hay que resolverla con `prisma migrate resolve` tras revisar qué quedó a medias.                                                                                                                                              |
| `REVERTIDA`               | Marcada como revertida.                          | Revisar por qué y con quién.                                                                                                                                                                                                                                       |
| `REGISTRADA_SIN_ARCHIVO`  | Está en la base y en el repositorio **no hay ni carpeta**. | Señal de que la base viene de otra rama o de que se borró una migración. Investigar antes de desplegar. Nunca se borra la fila para «arreglarlo».                                                                                                         |
| `SIN_SQL_EN_REPOSITORIO`  | La **carpeta existe** en el repositorio pero le falta `migration.sql`, y la base no tiene fila. | Problema del repositorio, no del historial. Suele ser una carpeta creada a mano, una migración a medio generar o un `migration.sql` que no se llegó a confirmar. Recuperar el archivo (`git checkout`) o borrar la carpeta vacía. Si se despliega así, Prisma no aplicará nada para esa carpeta. |
| `REGISTRADA_SIN_SQL`      | La **carpeta existe** pero sin `migration.sql`, y la base **sí** tiene la fila. | El archivo se perdió después de aplicarse: no hay con qué verificar el checksum registrado. Recuperarlo del historial de git (`git log --diff-filter=D --stat`) antes de desplegar. No se toca `_prisma_migrations`.                                     |

### 4.4 Códigos de salida

Para encadenar el diagnóstico en un despliegue automatizado:

| Código | Cuándo                                                                                                                                                                                    |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0`    | Sin hallazgos, o con hallazgos pero **sin** `--estricto` (el modo normal informa y no falla).                                                                                              |
| `1`    | Error de ejecución: no hay migraciones, el filtro no coincide con ninguna, faltan las variables de conexión, no se pudo leer `_prisma_migrations` o un `migration.sql` no se pudo leer.     |
| `2`    | `--estricto` y al menos un hallazgo.                                                                                                                                                       |

Con `--estricto`, estos estados devuelven **2**:

- `APLICADA_SQL_MODIFICADO` — el SQL cambió después de aplicarse.
- `FALLIDA` — bloquea `migrate deploy` (`P3009`).
- `REVERTIDA`
- `REGISTRADA_SIN_ARCHIVO`
- `SIN_SQL_EN_REPOSITORIO`
- `REGISTRADA_SIN_SQL`

Y estos devuelven **0**:

- `APLICADA`
- `APLICADA_SOLO_EOL` — `migrate deploy` no valida checksums, así que no
  compromete el despliegue (sección 1).
- `PENDIENTE` — **a propósito**: es el estado normal de toda migración nueva
  antes de `migrate deploy`. Si fallara, el modo estricto frenaría cualquier
  despliegue que traiga migraciones, que es justo lo que se quiere desplegar.
  Para saber qué queda por aplicar está `migrate status` (sección 4.1); para que
  no quede ninguna pendiente **después** de desplegar, la comprobación de la
  sección 6.

`--sin-bd --estricto` solo puede devolver 2 por los dos estados que se detectan
sin base: `SIN_SQL_EN_REPOSITORIO` y `REGISTRADA_SIN_SQL`.

### 4.5 Ejecución en Docker

En el servidor las variables de PostgreSQL se inyectan por Compose (`env_file`
apuntando a `apps/api/.env`), **no están en el entorno del host**. Por eso
`node apps/api/scripts/checksums-migraciones.cjs` lanzado directamente en el
servidor suele terminar con código 1 y «Falta DATABASE_URL (o
DB_HOST/DB_PORT/…)»: el script no carga archivos `.env` por su cuenta. Hay que
ejecutarlo dentro de un contenedor que ya las reciba.

**Qué contenedor sirve.** No todos tienen el script. Según `apps/api/Dockerfile`:

| Servicio  | Target del Dockerfile | ¿Tiene el script y `prisma/migrations/`?                                                                                                                       |
| --------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api`     | `runtime`             | **No.** De `scripts/` solo copia `inspeccionar-material.cjs` y `renderizar-diapositivas.mjs`, y no copia `prisma/`. Un `exec api node scripts/checksums-migraciones.cjs` falla con *Cannot find module*. |
| `migrate` | `migrate`             | **Sí.** Sale de la etapa `build`, que copia `apps/api/` entera. `WORKDIR` es `/repo/apps/api`, así que las rutas relativas del comando funcionan tal cual.          |

Por eso el diagnóstico va sobre `migrate`, **sobrescribiendo su comando** para
que no ejecute el `pnpm db:deploy` que tiene por defecto:

```bash
docker compose -p apollo-dev -f docker-compose.server-dev.yml \
  run --rm --no-deps migrate node scripts/checksums-migraciones.cjs --estricto
```

Y el modo sin base:

```bash
docker compose -p apollo-dev -f docker-compose.server-dev.yml \
  run --rm --no-deps migrate node scripts/checksums-migraciones.cjs --sin-bd
```

Por qué cada parte:

- `run … migrate node scripts/…` **reemplaza** el `CMD ["pnpm", "db:deploy"]` del
  target `migrate`. Sin el comando al final, `run migrate` **aplicaría las
  migraciones**. El comando nunca se omite.
- `--no-deps` evita que Compose levante los servicios de los que dependa
  `migrate` en el archivo del servidor (que no está versionado aquí). En
  particular, **nunca uses `run` sobre `api`**: `api` declara
  `depends_on: migrate / service_completed_successfully`, así que
  `run api …` sin `--no-deps` ejecuta `db:deploy` antes de darte un *shell*. Es
  la forma más fácil de aplicar migraciones sin querer.
- `--rm` descarta el contenedor del diagnóstico al terminar.
- El contenedor hereda el `env_file` del servicio, de donde salen las variables
  de conexión. No hace falta pasar credenciales por la línea de comandos ni
  mostrarlas.

El servicio `api` tampoco sirve para `prisma migrate status`: la imagen
`runtime` instala solo dependencias de producción (`pnpm install --prod`) y
`prisma` es una dependencia de desarrollo, así que el CLI no está en esa imagen.
`migrate status` va igualmente sobre `migrate`, y tampoco aplica nada:

```bash
docker compose -p apollo-dev -f docker-compose.server-dev.yml \
  run --rm --no-deps migrate pnpm exec prisma migrate status
```

**Dos avisos importantes:**

1. El `migrate` de `docker-compose.yml` fija
   `DATABASE_URL: '${MIGRATION_DATABASE_URL:-}'`, y `environment` pisa al
   `env_file`. Si `MIGRATION_DATABASE_URL` no está definida, `DATABASE_URL`
   llega **vacía**; el script la ignora por estar vacía y cae a
   `DB_HOST`/`DB_PORT`/… Si tampoco están, termina con código 1 y lo dice. Para
   el diagnóstico, define `MIGRATION_DATABASE_URL` igual que para desplegar.
2. La imagen lleva las migraciones **del commit con que se construyó**, no las
   del checkout actual del servidor. Para la comprobación previa al despliegue
   eso es lo correcto —se diagnostica exactamente el commit que se va a
   desplegar—, pero hay que construir o traer la imagen de ese commit *antes* de
   diagnosticar. Si lo que quieres es contrastar el checkout del host, móntalo
   en solo lectura (`:ro`, para que el contenedor no pueda tocar los `.sql`
   del servidor):

   ```bash
   # Desde la raíz del checkout del servidor.
   docker compose -p apollo-dev -f docker-compose.server-dev.yml \
     run --rm --no-deps \
     -v "$PWD/apps/api/prisma/migrations:/repo/apps/api/prisma/migrations:ro" \
     migrate node scripts/checksums-migraciones.cjs --estricto
   ```

`docker-compose.server-dev.yml` es la configuración local del servidor DEV y no
está versionada en este repositorio; en otros entornos hay que sustituirla por
el archivo de Compose que corresponda.

## 5. Finales de línea

`core.autocrlf = true` y, hasta este cambio, sin `.gitattributes`: los checkouts
de Windows tienen CRLF y el contenedor de migración LF, de modo que el mismo
commit registra checksums distintos según dónde se haya migrado. El
`.gitattributes` de la raíz fija `*.sql text eol=lf`.

Esto aplica a los checkouts nuevos. Los existentes conservan CRLF hasta que se
renormalicen (`git add --renormalize .`), lo que cambiaría en disco **todos** los
`.sql` y, con ello, el checksum esperado de cada migración en las bases locales
ya migradas. Como `deploy` no valida checksums eso no rompe despliegues, pero
hará que `migrate dev` reporte historial editado en esas bases locales y que el
script informe `APLICADA_SOLO_EOL`. Conviene acordarlo con el equipo antes de
renormalizar.

## 6. Procedimiento de despliegue

Antes de desplegar:

1. Actualizar el checkout del servidor a la rama y commit previstos.
2. `node apps/api/scripts/checksums-migraciones.cjs --estricto` contra la base
   del entorno (en Docker, el comando de la sección 4.5). Si termina con código
   2, el despliegue se detiene hasta revisar el hallazgo: `FALLIDA`,
   `REGISTRADA_SIN_ARCHIVO`, `SIN_SQL_EN_REPOSITORIO` y `REGISTRADA_SIN_SQL`
   hay que resolverlos; `APLICADA_SQL_MODIFICADO` requiere revisar el diff
   según la sección 4.3 y dejar constancia de la decisión. `APLICADA_SOLO_EOL`
   y `PENDIENTE` no frenan nada (sección 4.4).
3. `prisma migrate status` para ver la lista de pendientes. Es otra pregunta
   distinta de la del paso 2: ver la sección 4.1.
4. Backup de la base **antes** de aplicar migraciones, y verificarlo con
   `pg_restore --list`.

Despliegue: el contenedor de migración ejecuta `pnpm db:deploy`
(`configure-rls-role.cjs && prisma migrate deploy && configure-rls-role.cjs`),
que aplica las pendientes y concede permisos al rol restringido sobre las tablas
nuevas. Después se levantan API y frontend.

Después de desplegar:

1. `node apps/api/scripts/checksums-migraciones.cjs` de nuevo: no debe quedar
   ninguna `PENDIENTE` ni `FALLIDA`.
2. `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma`
   debe decir «No difference detected».
3. Comprobar que los contenedores están `healthy` y que la aplicación responde.

## 7. Recuperación

Hay que distinguir dos cosas que no se revierten igual:

- **Aplicación**: volver a las imágenes anteriores de API y frontend es
  inmediato y no toca la base.
- **Base de datos**: Prisma **no genera migraciones inversas**. Una migración
  aplicada no se deshace sola. Si hay que volver atrás en el esquema, la única
  vía segura es restaurar el backup previo con `pg_restore`, asumiendo la
  pérdida de lo escrito desde entonces.

Si una migración falla a mitad, queda registrada como `FALLIDA` y `migrate
deploy` no aplicará ninguna otra hasta resolverla. En ese caso: leer el error,
decidir si el SQL se aplicó parcialmente, y usar `prisma migrate resolve`
(`--rolled-back` o `--applied` según corresponda) antes de reintentar. Las seis
migraciones de este despliegue corren cada una en su transacción y son
aditivas, así que un fallo deja la base en el estado anterior a esa migración.
