# Apollo-SAAS

Apollo es una plataforma SaaS multiempresa de capacitaciones impulsada por Inteligencia Artificial. Permite a las empresas automatizar la creación de cursos, validar la identidad de los trabajadores, evaluar su aprendizaje y emitir certificados verificables.

## Contenido

- [Estructura del monorepo](#estructura-del-monorepo)
- [Desarrollo local](#desarrollo-local)
- [Docker Compose](#docker-compose)
- [Revisión de commits](#revisión-de-commits)

## Estructura del monorepo

- `apps/client`: aplicación web React/Vite.
- `apps/api`: API NestJS y Prisma.
- `apps/worker`: runtime de workers con handlers registrables y transporte inyectable.
- `packages/shared`: contratos TypeScript existentes de API/cliente.
- `packages/schemas`: validación Zod compartida para mensajes, capacitaciones y plantillas.
- `packages/ui`: componentes React del sistema visual compartidos por aplicaciones web.
- `packages/game-templates`: catálogo tipado de plantillas de juegos.

Comandos en la raíz: `pnpm build`, `pnpm lint`, `pnpm test` y `pnpm format`. Turbo compila primero las dependencias de workspace. La configuración de ESLint y Prettier es compartida desde la raíz.

## Desarrollo local

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Abre la URL que imprime Vite. El panel está en `/` y el diseño de inicio de sesión en `/login`.

Ejecuta `pnpm --filter api start:dev` en otra terminal para iniciar NestJS. Vite envía las solicitudes de `/api` a `http://localhost:3000` por defecto. Si NestJS usa otro puerto, define `APOLLO_API_URL` antes de iniciar Vite. El endpoint de inicio de sesión aún está pendiente.

Ejecuta `pnpm build` para compilar el cliente y el servidor.

### Datos de demostración (HT-28)

Con las migraciones aplicadas y la conexión a PostgreSQL configurada en `apps/api/.env`, ejecuta desde la raíz:

```sh
pnpm --filter api seed:demo
```

Inicia sesión en la empresa `minera-demo` con los accesos que imprime el script. La empresa incluye dos sedes, un administrador, dos trabajadores, dos cursos publicados con juegos y dos firmas de muestra. `operario.demo` tiene una identidad verificada **ficticia** (DNI de prueba `00000000`, imágenes sintéticas y verificación del administrador demo). Abre **Mis capacitaciones** y aprueba **Práctica rápida de bloqueo** para emitir el certificado con ambos firmantes. `tecnico.demo` comienza sin verificación para demostrar la retención de certificados (HU-62).

Al repetir el comando sin opciones, se restauran los dos cursos originales y las cuentas iniciales, se limpian las sesiones de juego temporizadas abiertas o respondidas, los intentos de juego y los avances sin aprobación histórica o certificado. Se conservan las aprobaciones registradas, los certificados emitidos, los eventos inmutables y los datos agregados manualmente fuera de los cursos restaurados. Se generan nuevas contraseñas para las tres cuentas demo.

Para crear un par de cursos nuevos sin modificar los recorridos ni el avance de los cursos de una demo anterior, utiliza un lote con nombre único:

```sh
pnpm --filter api seed:demo -- --lote qa-r2
pnpm --filter api seed:demo -- --lote qa-r3
```

Cada lote añade dos cursos publicados con títulos identificados y IDs independientes. Repetir el **mismo** lote restaura únicamente sus cursos; no duplica filas. El lote admite hasta 40 letras minúsculas, números y guiones. Las cuentas y los catálogos de la empresa demo son compartidos entre lotes. Usa un lote nuevo para preparar una demo desde cero sin perder aprobaciones previas.

**Solo datos ficticios:** no se deben subir documentos ni fotos reales a estas cuentas. Si `operario.demo` tiene un envío externo de identidad que ya no es válido, el script se detiene antes de sobreescribir sus archivos; resuélvelo desde el flujo autorizado de identidad.

## Docker Compose

### Inicio rápido

Desde la raíz del monorepo, crea un archivo local `.env` con `JWT_ACCESS_SECRET` de al menos 32 bytes. Puedes generar el valor con `node -p "require('node:crypto').randomBytes(32).toString('hex')"`.

```sh
docker compose up -d --build --wait
docker compose ps -a
```

Abre `http://localhost:8080`. Nginx sirve el frontend y reenvía `/api` a NestJS con el mismo origen.

### Acceso y frontend

- Puedes cambiar el puerto local con `APOLLO_HTTP_PORT`.
- Para acceder desde un navegador remoto, sirve el sitio mediante HTTPS para que funcionen las cookies de producción.
- Para iniciar sesión en una empresa desde `localhost`, escribe su subdominio en el formulario. Puedes prellenarlo con `VITE_APOLLO_DEFAULT_TENANT` antes de construir el frontend.

### Base de datos y migraciones

- PostgreSQL usa `localhost:5434` para conexiones desde el host y `db:5432` dentro de Compose. Para arrancar únicamente la base de datos, ejecuta `docker compose up -d db`.
- `migrate` aplica las migraciones de Prisma antes de que arranque la API. Su estado esperado al terminar es `Exited (0)`.
- Los datos de PostgreSQL y los archivos que sube la API tienen volúmenes separados.
- `POSTGRES_PASSWORD` tiene un valor predeterminado para desarrollo. Si tu contraseña contiene caracteres especiales, define también `APOLLO_DATABASE_URL` con la contraseña codificada para una URL y el host `db:5432`.
- `migrate` crea y mantiene el rol `apollo_runtime`, que no es propietario ni tiene `BYPASSRLS`; la API se conecta con ese rol. Para personalizarlo, define `APOLLO_RUNTIME_DB_USER` y `APOLLO_RUNTIME_DB_PASSWORD`; si la contraseña contiene caracteres especiales, define además `APOLLO_RUNTIME_DATABASE_URL`.

### PostgreSQL externo (RDS)

Para usar RDS u otro PostgreSQL externo, configura `MIGRATION_DATABASE_URL` en el `.env` de la raíz con las credenciales de migración. En `apps/api/.env`, configura `DATABASE_URL` con la conexión del rol de runtime, `APP_DB_USER`, `APP_DB_PASSWORD` y `JWT_ACCESS_SECRET`. El contenedor `migrate` utiliza la conexión de migración para preparar el rol restringido y aplicar las migraciones; la API usa `DATABASE_URL`:

```sh
docker compose -f docker-compose.yml up -d --build --wait
```

Pasar solo el archivo principal omite el PostgreSQL local.

## Revisión de commits

Activa el chequeo local una vez por clon con Git que admita hooks configurados mediante `git config`.

```sh
git config --local --replace-all hook.apollo-check-commit.command "node scripts/check-commit.mjs"
git config --local --replace-all hook.apollo-check-commit.event pre-commit
git hook list pre-commit
```

El chequeo detiene el commit si el área de preparación contiene archivos ignorados, repositorios anidados o texto que coincide con ciertos formatos de credenciales. Para revisar el contenido, usa `git diff --cached`. Mantén las credenciales en archivos locales como `.env.local` y usa valores de ejemplo en `.env.example`.
