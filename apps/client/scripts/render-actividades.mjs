import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

/** Compila el componente de la aplicación al generar la página local, sin servidor HTTP. */
export async function renderActividades(casos) {
  const vite = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false,
    envFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  try {
    const { RevisionActividad } = await vite.ssrLoadModule(
      '/src/features/admin/capacitaciones/RevisionActividad.tsx',
    )
    return casos.map(({ pregunta }) =>
      renderToStaticMarkup(createElement(RevisionActividad, { actividad: pregunta })),
    )
  } finally {
    await vite.close()
  }
}
