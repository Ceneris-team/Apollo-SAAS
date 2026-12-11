import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      // Evita que Vite sirva una copia optimizada antigua después de recompilar el workspace.
      {
        find: /^@apollo\/schemas$/,
        replacement: fileURLToPath(new URL('../../packages/schemas/src/index.ts', import.meta.url)),
      },
    ],
  },
  server: {
    proxy: {
      '/api': process.env.APOLLO_API_URL ?? 'http://localhost:3000',
    },
  },
})
