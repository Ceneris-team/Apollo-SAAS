// QA HU-18 (APO-88) ronda 3 · DEF-39: pasa cada documento por el procesador real
// (apps/api/scripts/inspeccionar-material.cjs) en un proceso aparte, por el camino que
// elige el propio código y, si cabe en memoria, también forzando el camino en memoria,
// para comparar que las reglas son las mismas. Mide tiempo y memoria máxima.
// Uso (desde la raíz): node inspeccionar_hu18_r3.cjs <carpeta-fixtures> <salida.json> archivo...
const { execFileSync } = require('node:child_process')
const { statSync, writeFileSync } = require('node:fs')
const { join, resolve } = require('node:path')

if (process.argv[2] === '--hijo') {
  const [, , , ruta, ext] = process.argv
  const { inspeccionar } = require(resolve('apps/api/scripts/inspeccionar-material.cjs'))
  const t0 = Date.now()
  inspeccionar(ruta, ext)
    .then((ok) => ({ ok }))
    .catch((e) => ({ error: e.message }))
    .then((r) => {
      r.ms = Date.now() - t0
      r.maxRssMB = Math.round(process.resourceUsage().maxRSS / 1024)
      process.stdout.write(JSON.stringify(r))
    })
  return
}

const [dir, salida, ...archivos] = process.argv.slice(2)
const LIM = 200 * 1024 * 1024
const correr = (ruta, ext, env) =>
  JSON.parse(
    execFileSync(process.execPath, [__filename, '--hijo', ruta, ext], {
      env: { ...process.env, ...env },
      maxBuffer: 1 << 20,
    }).toString(),
  )
const res = []
for (const a of archivos) {
  const ruta = resolve(join(dir, a))
  const ext = a.split('.').pop()
  const bytes = statSync(ruta).size
  const r = { archivo: a, bytes, camino: bytes > LIM ? 'por partes' : 'en memoria', resultado: correr(ruta, ext, {}) }
  if (bytes > LIM && bytes < 2 ** 31 - 1)
    r.enMemoriaForzado = correr(ruta, ext, { INSPECCION_LIMITE_MEMORIA: String(2 ** 31) })
  if (bytes <= LIM) r.porPartesForzado = correr(ruta, ext, { INSPECCION_LIMITE_MEMORIA: '1' })
  res.push(r)
  console.log(JSON.stringify(r))
}
writeFileSync(salida, JSON.stringify({ fecha: new Date().toISOString(), resultados: res }, null, 2))
