// QA HU-60 · utilidades: sesión, base, imágenes ficticias.
const path = require('path')
const req = require('module').createRequire(path.resolve(__dirname, '../../../apps/api/package.json'))
const sharp = req('sharp'), { Client } = req('pg')
const sec = require(process.env.HU60_SEC ?? '../_local/hu60-r2/secretos.json')
const API = process.env.API ?? 'http://localhost:3160/api'
const MB10 = 10 * 1024 * 1024
async function login(usuario, subdominio = 'qa-hu60-a') {
  const r = await fetch(API + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...(subdominio && { subdominio }), usuario, password: sec.usuario }) })
  if (!r.ok) throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`)
  return r.headers.getSetCookie().find((c) => c.startsWith('apollo_access=')).split(';')[0]
}
async function pedir(metodo, ruta, { cookie, json, form } = {}) {
  const r = await fetch(API + ruta, { method: metodo, headers: { ...(cookie && { cookie }), ...(json !== undefined && { 'content-type': 'application/json' }) }, body: form ?? (json !== undefined ? JSON.stringify(json) : undefined) })
  const texto = await r.text(); let cuerpo; try { cuerpo = JSON.parse(texto) } catch { cuerpo = texto }
  return { status: r.status, cuerpo, texto, headers: r.headers }
}
async function aceptar(cookie) {
  const a = await pedir('GET', '/perfil/consentimiento-biometrico', { cookie })
  return pedir('PUT', '/perfil/consentimiento-biometrico', { cookie, json: { acepto: true, version: a.cuerpo.version } })
}
const foto = (color, { w = 800, h = 500, formato = 'jpeg' } = {}) => sharp({ create: { width: w, height: h, channels: 3, background: color } }).toFormat(formato).toBuffer()
const rellenar = (b, total) => Buffer.concat([b, Buffer.alloc(total - b.length)])
function formulario(fotos, tipo = 'image/jpeg') {
  const f = new FormData()
  for (const [campo, v] of Object.entries(fotos)) for (const b of [].concat(v)) f.append(campo, new Blob([b], { type: tipo }), campo + '.jpg')
  return f
}
const enviar = (cookie, fotos, tipo) => pedir('POST', '/perfil/identidad', { cookie, form: formulario(fotos, tipo) })
async function sql(texto, valores, url = sec.admin) {
  const c = new Client({ connectionString: url }); await c.connect()
  try { return await c.query(texto, valores) } finally { await c.end() }
}
const fila = async (u) => (await sql('select e.* from envios_identidad e join usuarios u on u.id=e.usuario_id where u.usuario=$1', [u])).rows
const rechazar = (u, motivo) => sql(`update envios_identidad set estado='RECHAZADA', motivo_rechazo=$2 where usuario_id=(select id from usuarios where usuario=$1)`, [u, motivo])
const limpiar = () => sql('delete from consentimientos_biometricos')
module.exports = { API, MB10, sec, sharp, Client, login, pedir, aceptar, foto, rellenar, formulario, enviar, sql, fila, rechazar, limpiar }
