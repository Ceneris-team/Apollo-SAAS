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

/*
 * DEF-183 (HU-20 · CA1): con un enlace directo a una cápsula, el visor y la ventana
 * del curso se descargaban recién después del paquete principal, uno detrás de otro
 * (medio segundo con 4G lento). Este complemento deja en el HTML la lista de sus
 * trozos para que el guion de arranque los pida en paralelo, y solo en esas URLs:
 * en el resto de las pantallas no se descarga nada de más.
 */
function listaDeTrozosDelVisor() {
  const entradas = [
    'features/diapositivas/VisorDiapositivasPage',
    'features/trabajador/CursoModulosPage',
  ]
  return {
    name: 'apollo-trozos-visor',
    enforce: 'post' as const,
    transformIndexHtml(
      html: string,
      ctx: {
        bundle?: Record<
          string,
          {
            type: string
            fileName: string
            facadeModuleId?: string | null
            imports?: string[]
            viteMetadata?: { importedCss?: Set<string> }
          }
        >
      },
    ) {
      if (!ctx.bundle) return html
      const porArchivo = new Map(Object.values(ctx.bundle).map((c) => [c.fileName, c]))
      const vistos = new Set<string>()
      const estilos = new Set<string>()
      const agregar = (archivo: string) => {
        const trozo = porArchivo.get(archivo)
        if (!trozo || trozo.type !== 'chunk' || vistos.has(archivo)) return
        vistos.add(archivo)
        // El CSS de cada trozo se pide recién cuando el trozo se ejecuta: también se adelanta.
        for (const hoja of trozo.viteMetadata?.importedCss ?? []) estilos.add(hoja)
        for (const hijo of trozo.imports ?? []) agregar(hijo)
      }
      for (const trozo of Object.values(ctx.bundle))
        if (
          trozo.type === 'chunk' &&
          entradas.some((e) => trozo.facadeModuleId?.replace(/\\/g, '/').includes(e))
        )
          agregar(trozo.fileName)
      // Los trozos del paquete principal ya los pide el propio HTML.
      const entrada = Object.values(ctx.bundle).find(
        (c) => c.type === 'chunk' && html.includes(c.fileName) && /index-/.test(c.fileName),
      )
      const propios = new Set<string>()
      if (entrada) {
        const marcar = (archivo: string) => {
          const trozo = porArchivo.get(archivo)
          if (!trozo || propios.has(archivo)) return
          propios.add(archivo)
          for (const hijo of trozo.imports ?? []) marcar(hijo)
        }
        marcar(entrada.fileName)
      }
      const lista = [...vistos].filter((a) => !propios.has(a)).map((a) => `/${a}`)
      const hojas = [...estilos].filter((a) => !html.includes(a)).map((a) => `/${a}`)
      return {
        html,
        tags: [
          {
            tag: 'script',
            injectTo: 'head-prepend' as const,
            children: `window.__apolloTrozos=${JSON.stringify(lista)};window.__apolloHojas=${JSON.stringify(hojas)}`,
          },
        ],
      }
    },
  }
}

export default defineConfig({
  plugins: [
    listaDeTrozosDelVisor(),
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
  build: {
    sourcemap: subirSourceMaps ? 'hidden' : false,
    rollupOptions: {
      output: {
        /*
         * DEF-183: `lucide-react` exporta un módulo por icono, así que Rollup creaba
         * un trozo por icono compartido: al abrir el visor con 4G eran diez peticiones
         * de 1 KB, cada una con su ida y vuelta (unos 400 ms en total). Van todos juntos.
         *
         * Nada de `experimentalMinChunkSize`: al fundir los trozos pequeños, el
         * reproductor de video y el de pantallas pasaban a ser dependencias fijas de
         * la ventana del curso y se descargaban (41 KB) también para una cápsula de
         * diapositivas.
         */
        manualChunks: (id) => (id.includes('lucide-react') ? 'iconos' : undefined),
      },
    },
  },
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
