<content>
`plaintext
src/
  app/                # Global App Configuration
    providers/      # App Providers (QueryClient, Theme, Toast)
    router/         # Routing & Guards (AuthGuard, RoleGuard)
    styles/         # Tailwind CSS & Global Styles

features/           # Domain Modules
  auth/             # Login, Session
  superadmin/       # SuperAdmin Management (Tenants, Global Users)
  admin/            # CompanyAdmin Management (Company Users, Settings)
  trainings/        # Training Content Management
  execution/        # PWA Training Player
  identity/         # Identity/Selfie Verification
  certificates/     # Certificates & QR Verifier
  reports/          # Analytics & Reports

shared/             # Reusable Code
  api/              # API Client (Axios), Interceptors
  components/       # Generic Components
    ui/             # Shadcn Primitives (Button, Toaster, etc.)
  hooks/            # Generic Hooks
  lib/              # Third-party Abstractions (toast.ts)
  types/            # Frontend-specific Types
`"@

## Sistema de diseño (HT-08)

- **Tokens** (`src/index.css`): capa semántica en `:root` con los nombres de shadcn/ui
  (`--primary`, `--background`, `--border`…) más extensiones propias (`--success`, `--field`…),
  expuesta a Tailwind con `@theme inline` (`bg-primary`, `text-muted-foreground`…). Los nombres
  `ds-*` del rediseño V2 son alias de esa capa. Como son variables CSS, el tema de cada empresa
  se aplica sobrescribiéndolas en tiempo de ejecución.
- **`shared/components/ui/base/`**: primitivas de shadcn/ui (Radix + cva), generadas por el CLI.
  Se añaden con `pnpm ui:add <componente>` (no con `shadcn add` directo: el script corrige el
  import de `cn` que el CLI escribe mal en este proyecto).
- **`shared/components/ui/*.tsx`**: componentes del design system con API en español
  (`Button`, `Modal`, `ActionMenu`…), construidos sobre las primitivas. Las pantallas usan estos.
- `cn` (`shared/lib/cn.ts`) = `clsx` + `tailwind-merge` configurado con las escalas propias.
- **Catálogo (Storybook)**: `pnpm --filter client storybook` → http://localhost:6006. Stories en
  `shared/components/ui/docs/`; el selector «Tema de empresa» de la barra aplica los temas de
  ejemplo igual que la app. Cada componente nuevo del sistema de diseño debe tener su story.
- **Tema por empresa**: colores en `Empresa.colorPrimario` / `colorAcento`, enviados en la sesión
  (`usuario.empresa`) y aplicados con `aplicarTema()` (`shared/lib/tema.ts`) antes del primer render.
