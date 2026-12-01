# Apollo-SAAS

Apollo es una plataforma SaaS multiempresa de capacitaciones impulsada por Inteligencia Artificial. Permite a las empresas automatizar la creación de cursos, validar la identidad de los trabajadores, evaluar su aprendizaje y emitir certificados verificables.

## Desarrollo local

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Abre la URL que imprime Vite. El panel está en `/` y el diseño de inicio de sesión en `/login`.

Ejecuta `pnpm --filter api start:dev` en otra terminal para iniciar NestJS. Vite envía las solicitudes de `/api` a `http://localhost:3000` por defecto. Si NestJS usa otro puerto, define `APOLLO_API_URL` antes de iniciar Vite. El endpoint de inicio de sesión aún está pendiente.

Ejecuta `pnpm build` para compilar el cliente y el servidor.

## Estructura del monorepo

- `apps/client`: aplicación web React/Vite.
- `apps/api`: API NestJS y Prisma.
- `apps/worker`: runtime de workers con handlers registrables y transporte inyectable.
- `packages/shared`: contratos TypeScript existentes de API/cliente.
- `packages/schemas`: validación Zod compartida para mensajes, capacitaciones y plantillas.
- `packages/ui`: componentes React del sistema visual compartidos por aplicaciones web.
- `packages/game-templates`: catálogo tipado de plantillas de juegos.

Comandos en la raíz: `pnpm build`, `pnpm lint`, `pnpm test` y `pnpm format`. Turbo compila primero las dependencias de workspace. La configuración de ESLint y Prettier es compartida desde la raíz.

## Revisión de commits

Activa el chequeo local una vez por clon con Git que admita hooks configurados mediante `git config`.

```sh
git config --local --replace-all hook.apollo-check-commit.command "node scripts/check-commit.mjs"
git config --local --replace-all hook.apollo-check-commit.event pre-commit
git hook list pre-commit
```

El chequeo detiene el commit si el área de preparación contiene archivos ignorados, repositorios anidados o texto que coincide con ciertos formatos de credenciales. Para revisar el contenido, usa `git diff --cached`. Mantén las credenciales en archivos locales como `.env.local` y usa valores de ejemplo en `.env.example`.
