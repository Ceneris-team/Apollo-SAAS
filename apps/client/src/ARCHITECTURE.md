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
