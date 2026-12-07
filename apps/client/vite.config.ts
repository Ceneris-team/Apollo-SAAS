import { fileURLToPath } from 'node:url'
import { sentryVitePlugin } from '@sentry/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// HT-25: con SENTRY_AUTH_TOKEN (solo en CI) se generan los source maps, se suben a Sentry
// para ver la línea real de cada error y se borran antes de publicar: nunca llegan a S3.
// Si la subida falla, el build falla: mejor no desplegar que publicar los .map.
const subirSourceMaps = Boolean(
  process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT_CLIENT,
)

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    subirSourceMaps &&
      sentryVitePlugin({
        org: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT_CLIENT,
        authToken: process.env.SENTRY_AUTH_TOKEN,
        telemetry: false,
        sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
      }),
  ],
  build: { sourcemap: subirSourceMaps ? 'hidden' : false },
  optimizeDeps: { include: ['@apollo/schemas'] },
  resolve: {
    // Alias `@/` → `src/` (lo usan los componentes de shadcn/ui y components.json).
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    proxy: {
      '/api': process.env.APOLLO_API_URL ?? 'http://localhost:3000',
    },
  },
})
