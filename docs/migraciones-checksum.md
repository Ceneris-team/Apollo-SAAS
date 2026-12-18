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
| 12  | `node --test scripts/checksums-migraciones.test.cjs`                           | ✅ 10 pruebas                                                                                                             |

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

```powershell
node apps/api/scripts/checksums-migraciones.cjs
```

Usa `DATABASE_URL` o `DB_HOST`/`DB_PORT`/`DB_NAME`/`DB_USER`/`DB_PASSWORD`. Solo
lee: nunca escribe en `_prisma_migrations`. Opciones: `--sin-bd` (solo huellas
del repositorio), `--estricto` (termina con código 2 si hay hallazgos) y un
texto suelto para filtrar por nombre.

Estados y qué hacer con cada uno:

| Estado                    | Significado                                      | Qué hacer                                                                                                                                                                                                                                                          |
| ------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `APLICADA`                | El archivo coincide byte a byte con lo aplicado. | Nada.                                                                                                                                                                                                                                                              |
| `APLICADA_SOLO_EOL`       | La diferencia es únicamente de finales de línea. | Nada. No afecta a `migrate deploy`; con `.gitattributes` desaparece en los checkouts nuevos.                                                                                                                                                                       |
| `APLICADA_SQL_MODIFICADO` | El SQL cambió después de aplicarse.              | Revisar el diff con `git log -p` sobre el archivo. Si el cambio no altera el resultado en las bases que ya la aplicaron, no se hace nada: el registro describe lo ejecutado. Si lo altera, se crea una **migración correctiva nueva**; nunca se edita el checksum. |
| `PENDIENTE`               | Todavía no se aplicó en esa base.                | Se aplicará con `migrate deploy`.                                                                                                                                                                                                                                  |
| `FALLIDA`                 | Quedó sin terminar.                              | **Bloquea el despliegue** (`P3009`). Hay que resolverla con `prisma migrate resolve` tras revisar qué quedó a medias.                                                                                                                                              |
| `REVERTIDA`               | Marcada como revertida.                          | Revisar por qué y con quién.                                                                                                                                                                                                                                       |
| `REGISTRADA_SIN_ARCHIVO`  | Está en la base pero no en el repositorio.       | Señal de que la base viene de otra rama o de que se borró una migración. Investigar antes de desplegar.                                                                                                                                                            |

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
   del entorno. Un estado `FALLIDA` o `REGISTRADA_SIN_ARCHIVO` detiene el
   despliegue hasta resolverlo; `APLICADA_SOLO_EOL` y
   `APLICADA_SQL_MODIFICADO` solo requieren haber leído la sección 4.
3. `prisma migrate status` para ver la lista de pendientes.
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
