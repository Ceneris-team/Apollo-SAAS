import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: { include: ['@apollo/schemas'] },
  build: {
    commonjsOptions: { include: [/node_modules/, /packages[\\/]schemas[\\/]dist/] },
  },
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
