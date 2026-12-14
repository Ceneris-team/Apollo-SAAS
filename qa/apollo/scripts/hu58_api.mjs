// QA HU-58 · API de verificación pública de certificados (request/response a consola).
// Uso: node qa/apollo/scripts/hu58_api.mjs  (API local en 3158, datos de _local/hu58)
import { readFileSync } from 'node:fs'
const API = process.env.API ?? 'http://localhost:3158/api'
const sec = JSON.parse(readFileSync('qa/apollo/_local/hu58/secrets.json', 'utf8').replace(/^﻿/, ''))
const datos = JSON.parse(readFileSync('qa/apollo/_local/hu58/datos.json'))
const A = datos.andina58.codigo, B = datos.otra58.codigo
const mask = (s) => s.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, (u) => (u === A ? '{codigoA}' : u === B ? '{codigoB}' : u.slice(0, 8) + '…'))
let ok = 0, ko = 0
const res = []
async function pedir(metodo, ruta, { token, body } = {}) {
  const r = await fetch(API + ruta, {
    method: metodo,
    headers: { ...(token && { cookie: `apollo_access=${token}` }), ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  })
  const texto = await r.text()
  let json; try { json = JSON.parse(texto) } catch { json = texto }
  return { status: r.status, json, texto, headers: r.headers }
}
function caso(cp, nombre, cond, r, ruta) {
  const pasa = !!cond
  pasa ? ok++ : ko++
  res.push({ cp, nombre, pasa })
  console.log(`\n[${pasa ? 'PASA' : 'FALLA'}] ${cp} · ${nombre}`)
  console.log(`  > GET ${mask(ruta)}`)
  console.log(`  < ${r.status} ${mask(typeof r.json === 'string' ? r.json : JSON.stringify(r.json))}`)
}
async function login(sub) {
  const r = await pedir('POST', '/auth/login', { body: { subdominio: sub, usuario: 'trab.qa', password: sec.user } })
  if (r.status >= 300) throw new Error(`login ${sub}: ${r.status} ${r.texto}`)
  // La sesión viaja en la cookie HttpOnly apollo_access.
  const cookie = r.headers.getSetCookie().find((c) => c.startsWith('apollo_access='))
  return cookie.split(';')[0].slice('apollo_access='.length)
}

// CA-01 · datos visibles
let ruta = `/certificados/${A}`, r = await pedir('GET', ruta)
caso('CP-473', 'Código válido: nombre, capacitación, fecha y estado', r.status === 200 && r.json.nombre === 'Ana María Quispe Huamán' && r.json.curso && r.json.fecha && r.json.estado === 'Vigente', r, ruta)
// Det. 1 · lista blanca de campos
const permitidos = ['nombre', 'curso', 'fecha', 'estado']
caso('CP-478', 'Respuesta pública solo con nombre, curso, fecha y estado (sin DNI, nota ni IDs)', r.status === 200 && Object.keys(r.json).sort().join() === [...permitidos].sort().join() && !/45815801|17[.,]5|nota|dni|documento/i.test(r.texto), r, ruta)
// CA-02 · inexistente
ruta = `/certificados/3fe3b588-9ca6-4b09-a379-876fc103eab8`; r = await pedir('GET', ruta)
caso('CP-476', 'UUID inexistente: 404 «Certificado no encontrado» sin otros datos', r.status === 404 && r.json.message === 'Certificado no encontrado' && Object.keys(r.json).every((k) => ['message', 'error', 'statusCode'].includes(k)), r, ruta)
// CA-02 · bordes
const bordes = [
  ['no-es-uuid', 'texto que no es UUID'],
  [A.toUpperCase(), 'código válido en mayúsculas'],
  [' ' + A, 'código con espacio inicial (%20)'],
  ['x'.repeat(300), '300 caracteres'],
  ["' OR 1=1 --", 'inyección SQL'],
  ['%2e%2e%2fauth%2fme', 'path traversal codificado'],
]
for (const [cod, nombre] of bordes) {
  ruta = `/certificados/${encodeURIComponent(cod)}`; r = await pedir('GET', ruta)
  const esperado = nombre.includes('mayúsculas') ? r.status === 200 || r.status === 404 : r.status === 404
  caso('CP-477', `Borde: ${nombre} → ${nombre.includes('mayúsculas') ? '200 o 404 controlado' : '404 sin datos'}`, esperado && !/stack|prisma|sql|at \w+ \(/i.test(r.texto), r, ruta)
}
// CP-480 · mismo 404 para mal formado e inexistente
const m1 = await pedir('GET', '/certificados/abc'), m2 = await pedir('GET', '/certificados/00000000-0000-4000-8000-000000000000')
caso('CP-480', '404 idéntico para código mal formado e inexistente (no permite enumerar)', m1.status === m2.status && m1.texto === m2.texto, m2, '/certificados/{mal formado | inexistente}')
// CP-479 · documento
ruta = `/certificados/${A}/documento`; r = await pedir('GET', ruta)
caso('CP-479', '/documento sin sesión → 401', r.status === 401, r, ruta)
const tA = await login('andina58'), tB = await login('otra58')
r = await pedir('GET', ruta, { token: tA })
caso('CP-479', '/documento con sesión del titular → 200 con nota (solo con sesión)', r.status === 200 && r.json.nota === 17.5, r, ruta + ' [titular]')
r = await pedir('GET', ruta, { token: tB })
caso('CP-479', '/documento con sesión de otra empresa → 404 (aislamiento)', r.status === 404, r, ruta + ' [otra empresa]')
// Público no depende de la sesión: el certificado de la otra empresa también se verifica
ruta = `/certificados/${B}`; r = await pedir('GET', ruta, { token: tA })
caso('CP-473', 'Verificación pública de un certificado de otra empresa con sesión ajena → 200 con los 4 campos', r.status === 200 && Object.keys(r.json).length === 4, r, ruta)

console.log(`\nResultado: ${ok} pasan, ${ko} fallan, ${ok + ko} en total`)
process.exitCode = ko ? 1 : 0
