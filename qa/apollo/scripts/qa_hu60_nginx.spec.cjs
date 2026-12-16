// QA HU-60 · CP-506 · subida a través del Nginx del proyecto (apps/client/nginx.conf). Uso: API=http://localhost:5262/api jest -c qa_hu60_nginx.config.cjs
const { MB10, login, aceptar, foto, rellenar, enviar, sql, fila } = require('./qa_hu60_lib.cjs')
const MSJ = { statusCode: 413, message: 'Cada foto debe pesar como máximo 10 MB.', error: 'Archivo demasiado grande' }
describe('CP-506 · Subida a través de Nginx', () => {
  let c, f
  beforeAll(async () => { f = await foto('#ff0000'); await sql(`delete from consentimientos_biometricos where usuario_id=(select id from usuarios where usuario='trab17')`); c = await login('trab17'); await aceptar(c) })
  const tres = (n) => ({ anverso: rellenar(f, n), reverso: rellenar(f, n), selfie: rellenar(f, n) })
  it('una foto de 10 MB + 1 byte: 413 en español (API)', async () => { const r = await enviar(c, { anverso: f, reverso: f, selfie: rellenar(f, MB10 + 1) }); expect([r.status, r.cuerpo]).toEqual([413, MSJ]) })
  it('tres fotos de 11 MB, más de 31 MB en total: 413 en español (Nginx)', async () => { const r = await enviar(c, tres(11 * 1024 * 1024)); expect([r.status, r.cuerpo]).toEqual([413, MSJ]); expect(r.headers.get('content-type')).toMatch(/json/); expect(r.headers.get('server')).toMatch(/nginx/) })
  it('ninguna de las anteriores se guarda', async () => { expect(await fila('trab17')).toHaveLength(0) })
  it('tres fotos de 10 MB exactos se guardan y quedan pendientes', async () => { const r = await enviar(c, tres(MB10)); expect(r.status).toBe(201); expect(r.cuerpo.envio.estado).toBe('PENDIENTE'); expect(await fila('trab17')).toHaveLength(1) })
})
