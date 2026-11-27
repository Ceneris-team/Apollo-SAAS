/**
 * Envoltorio de `shadcn add` (uso: `pnpm ui:add dialog select …`).
 *
 * El CLI de shadcn, en este proyecto, reescribe `@/lib/utils` como `cn` (paquete npm
 * ajeno) e instala ese paquete. Este script ejecuta el CLI y luego corrige los imports
 * de los componentes de `ui/base` y quita la dependencia `cn` si se añadió.
 */
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
if (args.length === 0) {
  console.error('Uso: pnpm ui:add <componente> [...componentes]')
  process.exit(1)
}

const opciones = { stdio: 'inherit', shell: true }
const r = spawnSync('pnpm', ['dlx', 'shadcn@latest', 'add', ...args], opciones)
if (r.status !== 0) process.exit(r.status ?? 1)

const dir = join('src', 'shared', 'components', 'ui', 'base')
for (const archivo of readdirSync(dir)) {
  const ruta = join(dir, archivo)
  const antes = readFileSync(ruta, 'utf8')
  const despues = antes.replace(/from ["']cn["']/g, 'from "@/shared/lib/utils"')
  if (antes !== despues) writeFileSync(ruta, despues)
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
if (pkg.dependencies?.cn) spawnSync('pnpm', ['remove', 'cn'], opciones)
