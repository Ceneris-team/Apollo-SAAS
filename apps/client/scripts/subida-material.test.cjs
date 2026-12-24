const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const fuente = fs.readFileSync(
  path.join(__dirname, '../src/features/admin/capacitaciones/subidaMaterial.ts'),
  'utf8',
)
const codigo = ts.transpileModule(fuente, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
function preparar({
  rechazar = false,
  perderRespuesta = false,
  corteAntesDeRecibir = false,
  previas = [],
} = {}) {
  const partes = [...previas]
  let transferencias = 0
  let completadas = 0
  class XHR {
    upload = {}
    open() {}
    setRequestHeader() {}
    send(blob) {
      transferencias++
      queueMicrotask(() => {
        this.upload.onprogress({ loaded: blob.size })
        if (rechazar) {
          this.status = 403
          this.responseText = '<Error><Code>AccessDenied</Code></Error>'
          this.onload()
          return
        }
        if (corteAntesDeRecibir && transferencias === 1) {
          this.onerror()
          return
        }
        partes.push({ numero: previas.length + 1, bytes: blob.size })
        if (perderRespuesta && transferencias === 1) {
          this.onerror()
          return
        }
        this.status = 200
        this.onload()
      })
    }
  }
  const exports = {}
  const apiFetch = async (url) => {
    let data
    if (url.endsWith('/completar')) {
      completadas++
      data = {}
    } else if (url.includes('/partes/'))
      data = { url: 'https://example.invalid/parte', checksum: 'hash' }
    else data = { estado: 'SUBIENDO', partes: [...partes] }
    return { ok: true, status: 200, json: async () => data }
  }
  vm.runInNewContext(codigo, {
    exports,
    // Todos los imports del módulo: apiFetch y la precarga de DEF-183 (aquí, sin nada precargado).
    require: () => ({ apiFetch, tomarPrecargaApi: () => undefined }),
    XMLHttpRequest: XHR,
    DOMException,
    Error,
    navigator: { onLine: true },
    setTimeout: (fn) => setTimeout(fn, 0),
    clearTimeout,
  })
  const file = new Blob([Buffer.alloc(previas.length ? 20 : 10)])
  const progreso = []
  const ejecutar = () =>
    exports.subirPartes(
      '/api/materiales',
      { id: 'id', hashes: previas.length ? ['hash', 'hash'] : ['hash'] },
      file,
      10,
      new AbortController().signal,
      (bytes, texto) => progreso.push({ bytes, texto }),
    )
  return {
    ejecutar,
    progreso,
    get transferencias() {
      return transferencias
    },
    get completadas() {
      return completadas
    },
  }
}
test('un rechazo 403 detiene la carga sin reenviar el archivo', async () => {
  const caso = preparar({ rechazar: true })
  await assert.rejects(caso.ejecutar(), /permisos/)
  assert.equal(caso.transferencias, 1)
  assert.equal(caso.completadas, 0)
  assert.ok(caso.progreso.every((p) => p.bytes < 10))
})
test('recupera una respuesta perdida sin retransmitir la parte recibida', async () => {
  const caso = preparar({ perderRespuesta: true })
  await caso.ejecutar()
  assert.equal(caso.transferencias, 1)
  assert.equal(caso.completadas, 1)
  assert.equal(caso.progreso.at(-1).bytes, 10)
})
test('retransmite una parte que realmente se perdió y completa', async () => {
  const caso = preparar({ corteAntesDeRecibir: true })
  await caso.ejecutar()
  assert.equal(caso.transferencias, 2)
  assert.equal(caso.completadas, 1)
})
test('al reanudar conserva las partes previas', async () => {
  const caso = preparar({ previas: [{ numero: 1, bytes: 10 }] })
  await caso.ejecutar()
  assert.equal(caso.transferencias, 1)
  assert.equal(caso.progreso[0].bytes, 10)
  assert.equal(caso.progreso.at(-1).bytes, 20)
})
