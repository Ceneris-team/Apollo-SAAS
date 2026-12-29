#!/usr/bin/env node
// Genera el PDF del dev y el comentario de Jira desde un solo JSON, para que nunca se contradigan.
// Uso: node informe.mjs <datos.json> [--perfil ruta] [--borrador]   (plantilla: ../assets/plantilla-datos.json)
// Solo se genera si todo pasa y está integrado; --borrador lo adelanta cuando el dev lo pide.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { arbolActual, buscarNavegador, cargarPerfil, carpetaTicket, consultarPr, corta, estaIntegrado, git, haySinCommit, salir, TIPOS_PRUEBA, VERSION } from './motor.mjs'

const { values: op, positionals: [archivo] } = parseArgs({ allowPositionals: true, options: { perfil: { type: 'string' }, borrador: { type: 'boolean' } } })
if (!archivo) salir('Uso: node informe.mjs <datos.json>')
const raiz = git('rev-parse', '--show-toplevel')
const perfil = await cargarPerfil(raiz, op.perfil)
const d = JSON.parse(readFileSync(archivo, 'utf8').replace(/^\uFEFF/,''))

// --- Validación: corto y completo ---
const errores = []
const texto = (valor, campo, maximo) => {
  if (typeof valor !== 'string' || !valor.trim() || valor.startsWith('<')) errores.push(`${campo}: falta completarlo`)
  else if (valor.length > maximo) errores.push(`${campo}: ${valor.length} caracteres, máximo ${maximo}`)
}
const lista = (valor, campo, minimo, maximo) => {
  if (Array.isArray(valor) && valor.length >= minimo && valor.length <= maximo) return valor
  errores.push(`${campo}: entre ${minimo} y ${maximo} elementos`)
  return []
}
const opcion = (valor, campo, opciones) => opciones.includes(valor) || errores.push(`${campo}: usa ${opciones.join(', ')}`)
const RESULTADOS = ['Pasa', 'Falla', 'No probado']
const APP = 'En pantalla'

if (!/^[A-Z][A-Z0-9]*-\d+$/.test(d.clave ?? '')) errores.push('clave: por ejemplo APO-147')
texto(d.codigo, 'codigo', 12)
texto(d.titulo, 'titulo', 120)
texto(d.dev, 'dev', 60)
texto(d.rama, 'rama', 100)
lista(d.que_cambio, 'que_cambio', 1, 6).forEach((x, i) => texto(x, `que_cambio[${i}]`, 140))
lista(d.donde, 'donde', 1, 6).forEach((x, i) => {
  texto(x.lugar, `donde[${i}].lugar`, 90)
  texto(x.ruta, `donde[${i}].ruta`, 110)
  texto(x.rol, `donde[${i}].rol`, 40)
  texto(x.que_mirar, `donde[${i}].que_mirar`, 140)
})
texto(d.datos_para_probar, 'datos_para_probar', 240)
lista(d.criterios, 'criterios', 1, 15).forEach((x, i) => {
  texto(x.id, `criterios[${i}].id`, 12)
  texto(x.texto, `criterios[${i}].texto`, 140)
  texto(x.como, `criterios[${i}].como`, 160)
  lista(x.tipos, `criterios[${i}].tipos`, x.resultado === 'No probado' ? 0 : 1, 4).forEach((t) => opcion(t, `criterios[${i}].tipos`, [...TIPOS_PRUEBA, APP]))
  opcion(x.resultado, `criterios[${i}].resultado`, RESULTADOS)
})
lista(d.defectos, 'defectos', 0, 15).forEach((x, i) => {
  texto(x.id, `defectos[${i}].id`, 12)
  texto(x.arreglo, `defectos[${i}].arreglo`, 140)
  texto(x.verificar, `defectos[${i}].verificar`, 160)
  opcion(x.resultado, `defectos[${i}].resultado`, RESULTADOS)
  // El archivo se comprueba: así nadie declara una prueba que no existe.
  if (x.prueba?.length > 200) errores.push(`defectos[${i}].prueba: máximo 200 caracteres`)
  const [ruta, nombre] = String(x.prueba ?? '').split(' · ')
  if (!/^Sin prueba: .{10,}/.test(x.prueba ?? '') && !(nombre && existsSync(join(raiz, ruta)))) errores.push(`defectos[${i}].prueba: usa «ruta/archivo · nombre de la prueba», con un archivo que exista, o «Sin prueba: motivo»`)
})
if (d.ci) {
  opcion(d.ci.estado, 'ci.estado', ['Verde', 'Roja', 'En curso', 'Sin confirmar'])
  if (d.ci.estado === 'Verde' && !/^https:\/\//.test(d.ci.enlace ?? '')) errores.push('ci.enlace: pega el enlace de la ejecución en verde')
}
const sv = d.servidor_pruebas ?? {}
if (typeof sv.necesario !== 'boolean') errores.push('servidor_pruebas.necesario: true o false')
texto(sv.motivo, 'servidor_pruebas.motivo', 200)
if (sv.necesario) {
  lista(sv.que_probar, 'servidor_pruebas.que_probar', 1, 5).forEach((x, i) => texto(x, `servidor_pruebas.que_probar[${i}]`, 140))
  texto(sv.requisitos, 'servidor_pruebas.requisitos', 200)
  opcion(sv.estado, 'servidor_pruebas.estado', ['Desplegado', 'Por desplegar', 'Sin confirmar'])
}
lista(d.puede_afectar, 'puede_afectar', 0, 5).forEach((x, i) => texto(x, `puede_afectar[${i}]`, 140))
lista(d.pendiente, 'pendiente', 0, 6).forEach((x, i) => texto(x, `pendiente[${i}]`, 160))
if (d.observaciones !== undefined) lista(d.observaciones, 'observaciones', 0, 6).forEach((x, i) => texto(x, `observaciones[${i}]`, 240))
const carpeta = carpetaTicket(raiz, /^[A-Z][A-Z0-9]*-\d+$/.test(d.clave ?? '') ? d.clave : 'sin-clave')
const rutaResumen = join(carpeta, 'resumen.json')
if (!existsSync(rutaResumen)) errores.push('primero ejecuta pruebas.mjs: no hay resultados de pruebas de este ticket')
const p = existsSync(rutaResumen) ? JSON.parse(readFileSync(rutaResumen, 'utf8')) : { filas: [] }
// Un criterio no puede apoyarse en un tipo de prueba que no se ejecutó.
const corrieron = new Set(p.filas.filter((f) => f.estado !== 'No aplica').map((f) => f.tipo))
// Lo escribe navegador.mjs al recorrer la app: así nadie declara un recorrido que no hizo.
const rutaRecorrido = join(carpeta, 'recorrido.json')
const rec = existsSync(rutaRecorrido) ? JSON.parse(readFileSync(rutaRecorrido, 'utf8')) : { hechos: [] }
const hechos = rec.hechos.map((x, i) => ({ ...x, id: `R${i + 1}` }))
if (hechos.length) corrieron.add(APP)
if (d.sin_recorrido) {
  texto(d.sin_recorrido, 'sin_recorrido', 200)
  if (p.tipo !== 'ht') errores.push('sin_recorrido: solo vale en una HT sin nada visible; en una HU o un bug hay que recorrer la app')
}
// Una historia se prueba también en celular y con quien no debe poder, o se dice por qué no aplica.
const omitido = d.no_aplica ?? {}
const faltaRecorrido = p.tipo !== 'hu' || !hechos.length ? [] : [
  ['celular', 'recorrerla en celular', (h) => h.pantalla === 'celular'],
  ['sin_permiso', 'recorrerla con un rol que no debe poder (sin_permiso: true)', (h) => h.sin_permiso],
].filter(([campo, , cumple]) => !omitido[campo]?.trim() && !hechos.some(cumple)).map(([campo, que]) => `falta ${que}, o el motivo en no_aplica.${campo}`)
for (const x of d.criterios ?? []) {
  if (hechos.length && x.tipos?.includes(APP) && !hechos.some((h) => h.criterios.includes(x.id))) errores.push(`criterio ${x.id}: dice «${APP}», pero ningún recorrido lo cubre`)
}
for (const x of p.filas.length ? (d.criterios ?? []) : []) {
  for (const t of [x.tipos ?? []].flat().filter((t) => [...TIPOS_PRUEBA, APP].includes(t) && !corrieron.has(t))) errores.push(`criterio ${x.id}: dice «${t}», pero ese tipo de prueba no se ejecutó`)
}
if (errores.length) salir(`Corrige ${archivo}:\n- ${errores.join('\n- ')}`)

// --- Veredicto: lo calculan los datos, no quien llena el JSON ---
const integracion = perfil.rama_integracion ?? (perfil.base ?? p.rama_base).replace('origin/', '')
const commit = git('rev-parse', '--short', 'HEAD')
const arbol = arbolActual(perfil)
const sinCommit = haySinCommit(perfil)
const pr = perfil.ci?.control && (!perfil.ci.proveedor || perfil.ci.proveedor === 'github') ? consultarPr(d.pr, perfil.ci.control) : undefined
const integrado = !sinCommit && estaIntegrado(integracion)
const ci = !perfil.ci && !p.evidencia_ci ? undefined : pr ? {estado: pr.commit === git('rev-parse','HEAD') ? pr.ci : 'Sin confirmar', enlace: pr.enlace, fuente:'GitHub'} : {estado: d.ci?.commit === git('rev-parse','HEAD') && d.ci?.enlace?.trim() ? d.ci.estado : 'Sin confirmar', enlace:d.ci?.enlace, fuente:'registro del proyecto'}
for (const f of p.filas.filter((x) => x.estado === 'En CI')) Object.assign(f, { en_ci: true, estado: { Verde: 'Pasa', Roja: 'Falla' }[ci?.estado] ?? 'Aviso', detalle: `CI del PR: ${(ci?.estado ?? 'Sin confirmar').toLowerCase()}` })
const malos = (items) => items.filter((x) => x.resultado !== 'Pasa').map((x) => x.id)
// Lo que no funciona o no se probó: se corrige.
const fallas = [...d.pendiente]
// Lo que depende de otra persona (desplegar, confirmar una regla) se avisa arriba, pero no bloquea:
// los criterios, las pruebas, el recorrido y la CI siguen decidiendo.
const planGuardado = existsSync(join(carpeta, 'plan.json')) ? JSON.parse(readFileSync(join(carpeta, 'plan.json'), 'utf8').replace(/^\uFEFF/, '')) : {}
const observaciones = [...new Set([
  ...(sv.necesario && sv.estado !== 'Desplegado' ? [`Falta ${sv.estado === 'Por desplegar' ? 'desplegar' : 'confirmar el despliegue'} en ${perfil.servidor?.nombre ?? 'el servidor de pruebas'}${perfil.servidor?.despliega ? ` (${perfil.servidor.despliega})` : ''}. Sin probar en el servidor: ${sv.que_probar.map((x) => x[0].toLowerCase() + x.slice(1).replace(/\.$/, '')).join('; ')}.`] : []),
  ...(planGuardado.observaciones ?? []),
  ...(d.observaciones ?? []),
])]
const referencia = p.evidencia_ci
if (p.filas.some(f=>f.en_ci)) {
  const rutaCi = join(carpeta,'ci.json')
  if (!referencia || !existsSync(rutaCi) ||
      JSON.stringify(JSON.parse(readFileSync(rutaCi,'utf8').replace(/^\uFEFF/,''))) !== JSON.stringify(referencia) ||
      referencia.commit !== git('rev-parse','HEAD') || referencia.ticket !== d.clave ||
      referencia.estado !== 'Verde' || sinCommit || ci?.estado !== 'Verde') {
    fallas.push('actualizar evidencia de CI y repetir el plan')
  }
}
if (p.ticket !== d.clave || !p.verde || !p.filas.some(f=>f.estado==='Pasa')) fallas.push('corrida sin confirmar para el ticket')
if (hechos.some(h=>!h.fotos?.length || h.fotos.some(f=>!existsSync(join(carpeta,f.archivo))))) fallas.push('faltan capturas del recorrido')
if (referencia && referencia.enlace !== d.ci?.enlace) fallas.push('confirmar enlace de CI en datos.json')
if (existsSync(join(carpeta,'plan.json'))) {
 const plan = JSON.parse(readFileSync(join(carpeta,'plan.json')))
 if(plan.clave!==d.clave || plan.casos.some(x=>!d.criterios.some(y=>y.id===x.id))) fallas.push('reconciliar criterios del plan')
 if(plan.dudas.length) fallas.push('resolver dudas del plan')
}
if (!p.completa) fallas.push('la última corrida de pruebas fue parcial')
if (ci?.estado === 'Roja') fallas.push(`la CI del PR falló: ${ci.enlace}`)
for (const f of p.filas.filter((x) => !x.en_ci && ['Falla', 'Bloqueado'].includes(x.estado))) fallas.push(`${f.tipo}, ${f.paso.toLowerCase()}: ${f.estado.toLowerCase()}`)
if (malos(d.criterios).length) fallas.push(`criterios sin aprobar: ${malos(d.criterios).join(', ')}`)
if (malos(d.defectos).length) fallas.push(`defectos sin cerrar: ${malos(d.defectos).join(', ')}`)
if (!hechos.length && !d.sin_recorrido) fallas.push('la skill todavía no recorrió la app en pantalla')
fallas.push(...faltaRecorrido)
for (const x of hechos.filter((h) => h.resultado !== 'Pasa')) fallas.push(`falla en pantalla: ${x.que[0].toLowerCase()}${x.que.slice(1)}`)
// Lo que funciona pero QA todavía no puede probar: se recuerda al dev, no se hace por él.
const entrega = []
if (sinCommit) entrega.push('hacer commit de los cambios')
if (ci && !['Verde', 'Roja'].includes(ci.estado)) entrega.push(`la CI del PR en verde (${ci.estado.toLowerCase()})`)
if (!integrado) entrega.push(`integrar en ${integracion}`)
// Se compara el contenido, no el commit: hacer commit de lo ya probado no obliga a repetir.
const cambio = p.arbol !== arbol || (hechos.length > 0 && rec.arbol !== arbol)
if (cambio) entrega.push('repetir las pruebas y el recorrido: el código cambió después de probarlo')
const listo = !fallas.length && !entrega.length
const tono = listo ? 'ok' : fallas.length ? 'no' : 'am'
const veredicto = { ok: observaciones.length ? 'LISTO PARA QA, CON OBSERVACIONES' : 'LISTO PARA QA', no: 'NO LISTO', am: integrado ? `INTEGRADO EN ${integracion.toUpperCase()}, FALTA ${cambio ? 'REPETIR LAS PRUEBAS' : 'CONFIRMAR LA CI'}` : `PRUEBAS APROBADAS, FALTA INTEGRAR EN ${integracion.toUpperCase()}` }[tono]
const motivos = [...fallas, ...entrega.map((x) => `falta ${x}`)]
rmSync(join(carpeta,'motivos.json'),{force:true})
if (!listo) {
 writeFileSync(join(carpeta,'motivos.json'),JSON.stringify(motivos))
 salir('NO LISTO · '+motivos.join(' · ')+' · Registra impedimento con flujo.mjs')
}
const avisos = p.filas.filter((f) => f.estado === 'Aviso' && !f.en_ci).map((f) => `${f.paso.toLowerCase()} (${f.detalle})`)
const mayuscula = (t) => t[0].toUpperCase() + t.slice(1)
const fecha = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date())
const nombrePdf = `POST_DEV_${d.clave}_${d.codigo}_${commit}_${listo ? 'LISTO_PARA_QA' : 'BORRADOR'}.pdf`
const bien = (items) => items.filter((x) => x.resultado === 'Pasa').length

// Una entrada por tipo de prueba, con su peor resultado y cuántas pruebas pasaron.
const peor = (estados) => (estados.some((x) => !['Pasa', 'Aviso'].includes(x)) ? 'no' : estados.includes('Aviso') ? 'am' : 'ok')
const ejecutadas = p.filas.filter((f) => f.estado !== 'No aplica')
const tipos = TIPOS_PRUEBA.map((tipo) => {
  const suyas = ejecutadas.filter((f) => f.tipo === tipo)
  return { tipo, tono: peor(suyas.map((f) => f.estado)), cantidad: suyas.reduce((n, f) => n + (f.cantidad ?? 0), 0), hay: suyas.length > 0 }
}).filter((x) => x.hay)
if (!d.sin_recorrido) tipos.push({ tipo: APP, tono: hechos.length ? peor(hechos.map((x) => x.resultado)) : 'no', cantidad: hechos.length, nota: !hechos.length ? 'sin hacer' : bien(hechos) < hechos.length ? `${bien(hechos)} de ${hechos.length}` : '' })
const miles = (n) => new Intl.NumberFormat('es-PE').format(n)
const cuenta = (x) => x.nota || (x.cantidad ? miles(x.cantidad) : '')

// --- Comentario de Jira ---
const icono = { ok: '✅', am: '⚠️', no: '❌' }
const servidorTexto = sv.necesario ? `sí · ${sv.estado.toLowerCase()}. ${sv.motivo}` : `no hace falta. ${sv.motivo}`
// En Jira basta el nombre del archivo; la ruta completa va en el PDF.
const corto = (prueba) => (prueba.startsWith('Sin prueba') ? prueba : prueba.replace(/^\S*\//, ''))
const noAplica = Object.entries({ celular: 'Celular', sin_permiso: 'Rol sin permiso' }).filter(([campo]) => omitido[campo]?.trim()).map(([campo, nombre]) => `${nombre}, no aplica: ${omitido[campo].trim()}`)
const comentario = [
  `**${icono[tono]} Post-dev · ${d.codigo} · ${listo ? '' : 'BORRADOR · '}${veredicto}**`,
  `\`${d.rama} @ ${commit}\`${d.pr ? ` · ${d.pr}` : ''} · En ${integracion}: ${integrado ? 'sí' : 'no'}${ci ? ` · CI: ${ci.estado.toLowerCase()}${ci.estado === 'Sin confirmar' ? '' : `, ${ci.fuente}`}${ci.enlace ? ` (${ci.enlace})` : ''}` : ''}`,
  ...(listo ? [] : ['', `**${tono === 'no' ? 'Por resolver' : 'Para entregar'}:** ${motivos.join(' · ')}`]),
  ...(avisos.length ? ['', `**Avisos:** ${avisos.join(' · ')}`] : []),
  '',
  `**Pruebas:** ${tipos.map((x) => `${icono[x.tono]} ${x.tipo}${cuenta(x) ? ` (${cuenta(x)})` : ''}`).join(' · ')}`,
  `**Criterios:** ${bien(d.criterios)}/${d.criterios.length}${d.defectos.length ? ` · **Defectos:** ${bien(d.defectos)}/${d.defectos.length} corregidos` : ''}`,
  ...(noAplica.length ? [noAplica.join(' · ')] : []),
  '',
  ...(d.defectos.length ? ['**Defectos corregidos**', ...d.defectos.map((x) => `- ${x.resultado === 'Pasa' ? '✅' : '❌'} ${x.id}: ${x.arreglo}${x.resultado === 'Pasa' ? '' : ` (${x.resultado.toLowerCase()})`} · ${corto(x.prueba)}`), ''] : []),
  ...(observaciones.length ? ['**Observaciones**', ...observaciones.map((x) => `- ⚠️ ${x}`), ''] : []),
  '**Qué cambió**',
  ...d.que_cambio.map((x) => `- ${x}`),
  '',
  '**Dónde probar**',
  ...d.donde.map((x) => `- ${x.lugar} · ${x.rol} → ${x.que_mirar}`),
  '',
  `**Servidor de pruebas:** ${servidorTexto}`,
  ...(sv.necesario ? sv.que_probar.map((x) => `- ${x}`) : []),
  ...(d.puede_afectar.length ? ['', `**Revisar también:** ${d.puede_afectar.join(' · ')}`] : []),
  ...(d.pendiente.length ? ['', `**Pendiente:** ${d.pendiente.join(' · ')}`] : []),
  '',
  ...(referencia ? ['CI reutilizada · '+referencia.pasos.filter(x=>p.filas.some(f=>f.en_ci&&f.id===x.id)).map(x=>x.control).join(', ')+' · '+referencia.enlace] : []),
  `Detalle: ${nombrePdf} · /post-dev v${VERSION}`,
].join('\n')

// --- PDF: la marca sale del perfil del proyecto ---
const e = (valor) => String(valor).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf' }
const incrustar = (ruta) => `data:${mime[extname(ruta).toLowerCase()] ?? 'image/png'};base64,${readFileSync(ruta).toString('base64')}`
const delRepo = (ruta) => ruta && existsSync(join(raiz, ruta)) && incrustar(join(raiz, ruta))
const logo = delRepo(perfil.logo)
const fuente = delRepo(perfil.fuente)
const { fondo = '#1f2a37', acento = '#2563a8' } = perfil.colores ?? {}
const iniciales = perfil.proyecto.split(/[\s-]+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase()

const trazo = { ok: '<path d="M4.5 8.3l2.4 2.4 4.7-5.2"/>', no: '<path d="M5.2 5.2l5.6 5.6M10.8 5.2l-5.6 5.6"/>', am: '<path d="M8 4.3v4.6M8 11.5v.1"/>' }
const marca = (tono) => `<svg class="marca ${tono}" viewBox="0 0 16 16"><circle cx="8" cy="8" r="8"/>${trazo[tono]}</svg>`
const pastilla = (estado, tono = peor([estado])) => `<span class="pastilla ${tono}">${e(estado)}</span>`
const puntos = (items) => `<ul>${items.map((x) => `<li>${e(x)}</li>`).join('')}</ul>`
const tabla = (columnas, filas) =>
  `<table><colgroup>${columnas.map(([, ancho]) => `<col style="width:${ancho}%">`).join('')}</colgroup><thead><tr>${columnas.map(([nombre]) => `<th>${nombre}</th>`).join('')}</tr></thead><tbody>${filas.map((f) => `<tr>${f.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
// Las secciones cortas no se parten entre páginas; las largas sí.
const seccion = (titulo, cuerpo, filas = 0) => (cuerpo ? `<section class="${filas > 8 ? '' : 'junta'}"><h2>${titulo}</h2>${cuerpo}</section>` : '')
const dato = (nombre, valor) => `<div><dt>${nombre}</dt><dd>${e(valor)}</dd></div>`
const camino = (lugar) => lugar.split('›').map((x) => `<span>${e(x.trim())}</span>`).join('<i>›</i>')
const total = (nombre, items) => (items.length ? `<div class="total ${bien(items) === items.length ? 'ok' : 'no'}"><b>${bien(items)}<small> de ${items.length}</small></b>${nombre}</div>` : '')
const infoServidor = perfil.servidor ?? {}

const servidor = sv.necesario
  ? `<div class="servidor si"><div class="cab">${pastilla('Sí, hay que probarlo ahí', 'am')}<p>${e(sv.motivo)}</p></div>
<div class="cols"><div><h3>Qué probar en el servidor</h3>${puntos(sv.que_probar)}</div><dl>${dato('Estado', sv.estado)}${infoServidor.nombre ? `${dato('Servidor', infoServidor.nombre)}${infoServidor.url ? dato('Dirección', infoServidor.url.replace('https://', '')) : ''}` : ''}${infoServidor.despliega ? dato('Despliega', infoServidor.despliega) : ''}${dato('Antes de desplegar', sv.requisitos)}</dl></div></div>`
  : `<div class="servidor"><div class="cab">${pastilla('No hace falta', 'ok')}<p>${e(sv.motivo)}</p></div></div>`

// Una fila por tipo; lo que no pasó lleva su propio estado para que se vea cuál fue.
const filasPruebas = [...TIPOS_PRUEBA, 'Control del cambio'].flatMap((tipo) => {
  const suyas = ejecutadas.filter((f) => f.tipo === tipo)
  if (!suyas.length) return []
  const tono = peor(suyas.map((f) => f.estado))
  const linea = (f) => `<span class="${f.estado === 'Pasa' ? 'prueba' : 'prueba sola'}">${f.estado === 'Pasa' ? '' : `${pastilla(f.estado)} `}<b>${e(f.paso)}:</b> ${e(f.detalle)}</span>`
  return [[`<b>${tipo}</b>`, suyas.map(linea).join(' '), pastilla({ ok: 'Pasa', am: 'Aviso', no: 'Falla' }[tono], tono)]]
})
const chips = (items) => items.map((x) => `<span class="chip">${e(x)}</span>`).join(' ')

// Todas las de una falla y, si son muchas, al menos una de cada recorrido.
const todas = hechos.flatMap((h) => h.fotos.map((f, i) => ({ ...f, id: h.id, pantalla: h.pantalla, orden: h.resultado === 'Pasa' ? i : -1 })))
const elegidas = new Set([...todas].sort((a, b) => a.orden - b.orden).slice(0, 10))
const capturas = todas.filter((x) => elegidas.has(x)).sort((a, b) => (a.pantalla === 'celular') - (b.pantalla === 'celular'))

const html = `<!doctype html><html lang="es"><meta charset="utf-8"><title>${e(nombrePdf)}</title><style>
${fuente ? `@font-face{font-family:Marca;src:url(${fuente});font-weight:200 800}` : ''}
@page{size:A4;margin:12mm 13mm 15mm;@bottom-left{content:"${e(perfil.proyecto)} · Post-dev v${VERSION} ${e(d.clave)} · No reemplaza la ronda de QA";font:7pt "Segoe UI",Arial;color:#5a6578}@bottom-right{content:"Pág. " counter(page) " de " counter(pages);font:7pt "Segoe UI",Arial;color:#5a6578}}
:root{--fondo:${fondo};--acento:${acento};--suave:color-mix(in srgb,var(--acento) 7%,#fff);--tinta:#0e1a2b;--gris:#5a6578;--linea:#e3e8ef;--ok:#15803d;--ok-f:#e8f6ee;--am:#96590a;--am-f:#fbf3e2;--no:#b91c1c;--no-f:#fceded}
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:8.6pt/1.45 ${fuente ? 'Marca,' : ''}"Segoe UI","Noto Sans",Arial,sans-serif;color:var(--tinta);word-spacing:${fuente ? '.11em' : 'normal'}}
.cabecera{background:var(--fondo);color:#fff;border-radius:14pt;padding:14pt 16pt}
.linea{display:flex;align-items:center;gap:9pt;font-size:8.4pt;font-weight:600}.linea small{display:block;font-size:7.6pt;font-weight:400;opacity:.75}
.logo{height:34pt;min-width:34pt;border-radius:8pt;background:#fff;color:var(--fondo);display:grid;place-items:center;font-size:12pt;font-weight:700;padding:3pt}.logo img{height:28pt;max-width:74pt;object-fit:contain;display:block}
.codigos{margin-left:auto;display:flex;gap:5pt}.codigos span{background:rgb(255 255 255/.14);border-radius:20pt;padding:2.5pt 9pt;font-weight:700;font-size:8pt}
h1{font-size:19pt;line-height:1.22;font-weight:700;letter-spacing:-.01em;margin:12pt 0 10pt;text-wrap:balance}
dt{font-size:7.2pt}dd{font-weight:600;overflow-wrap:anywhere}
.cabecera dl{display:grid;grid-template-columns:1fr .8fr 2fr .9fr .9fr;gap:10pt}.cabecera dt{opacity:.72}.cabecera dd{font-size:8.4pt}
.tipos{border-top:.6pt solid rgb(255 255 255/.2);margin-top:11pt;padding-top:10pt}.tipos p{font-size:7.2pt;opacity:.72;margin-bottom:5pt}
.tipos div{display:flex;flex-wrap:wrap;gap:5pt}.tipos span{display:inline-flex;align-items:center;gap:5pt;background:#fff;color:var(--tinta);border-radius:20pt;padding:2.6pt 7.5pt 2.6pt 3.5pt;font-size:7.6pt;font-weight:600}.tipos span i{font-style:normal;font-weight:400;color:var(--gris)}.tipos .marca{width:10.5pt;height:10.5pt}
.veredicto{display:flex;gap:11pt;align-items:center;border-radius:14pt;padding:11pt 15pt;margin-top:8pt}
.veredicto.ok{background:var(--ok-f)}.veredicto.no{background:var(--no-f)}.veredicto.am{background:var(--am-f)}.veredicto>.marca{width:25pt;height:25pt;flex:none}.veredicto h2{font-size:14.5pt;margin:0;line-height:1.2}
.veredicto.ok h2,.total.ok b{color:var(--ok)}.veredicto.am h2{color:var(--am)}.veredicto.no h2,.total.no b{color:var(--no)}
.totales{margin-left:auto;display:flex;gap:16pt;flex:none}.total{font-size:7.6pt;color:var(--gris);text-align:right}.total b{display:block;font-size:14pt;line-height:1.2}.total small{font-size:8.6pt;font-weight:600;color:var(--gris)}
section{margin-top:12pt}.junta{break-inside:avoid}
h2{font-size:12pt;font-weight:700;color:var(--fondo);margin-bottom:6pt;break-after:avoid}h3{font-size:8.6pt;font-weight:700;margin-bottom:2pt}
ul{list-style:none}li{position:relative;padding-left:11pt;margin:2.2pt 0}li::before{content:"";position:absolute;left:1pt;top:4.6pt;width:4pt;height:4pt;border-radius:50%;background:var(--acento)}
.lugar{display:grid;grid-template-columns:19pt 1fr auto;gap:0 9pt;padding:7.5pt 11pt 7.5pt 9pt;background:var(--suave);border-radius:12pt;margin-bottom:5pt;break-inside:avoid}
.num{width:19pt;height:19pt;border-radius:50%;background:var(--acento);color:#fff;font-weight:700;display:grid;place-items:center}
.camino{font-weight:700;font-size:9.2pt;color:var(--fondo)}.camino i{font-style:normal;color:var(--acento);margin:0 4pt}
.rol{align-self:start;background:#fff;color:var(--acento);border-radius:20pt;padding:2pt 9pt;font-size:7.6pt;font-weight:600}
.lugar p{margin:1pt 0}.ruta{color:var(--gris);font:7.2pt Consolas,"Courier New",monospace;overflow-wrap:anywhere}
.nota{margin-top:6pt}
.servidor{border:.8pt solid var(--linea);border-radius:12pt;padding:9pt 12pt}.servidor.si{border-color:#ecd9ae}.cab{display:flex;gap:9pt;align-items:baseline}
.cols{display:grid;grid-template-columns:1.25fr 1fr;gap:16pt;margin-top:8pt;padding-top:8pt;border-top:.6pt solid var(--linea)}.cols dl{display:grid;gap:4pt}.cols dl div{display:grid;grid-template-columns:74pt 1fr;gap:6pt}.cols dt{color:var(--gris);font-size:7.8pt}.cols dd{font-size:8.2pt}
.dos{display:grid;grid-template-columns:1fr 1fr;gap:20pt;break-inside:avoid;margin-top:12pt}
table{width:100%;border-collapse:collapse;table-layout:fixed}thead{display:table-header-group}tr{break-inside:avoid}
th{text-align:left;font-size:7.6pt;font-weight:600;color:var(--gris);padding:0 7pt 4pt;border-bottom:1pt solid #cfd6e1}td{padding:4pt 7pt;border-bottom:.6pt solid var(--linea);vertical-align:top;overflow-wrap:break-word}
th:first-child,td:first-child{padding-left:0}th:last-child,td:last-child{text-align:right;padding-right:0}.id{font-weight:700;color:var(--acento);white-space:nowrap}
.pastilla,.chip{display:inline-block;border-radius:20pt;padding:1.5pt 8pt;font-size:7.6pt;font-weight:700;white-space:nowrap}.pastilla.ok{background:var(--ok-f);color:var(--ok)}.pastilla.am{background:var(--am-f);color:var(--am)}.pastilla.no{background:var(--no-f);color:var(--no)}

.codigo{white-space:nowrap}
.prueba{margin-right:12pt}.prueba b{font-weight:600}.prueba.sola{display:block;margin:2pt 0}
.chip{background:var(--suave);color:var(--acento);font-weight:600;margin-bottom:2pt}
.marca{fill:none;stroke:#fff;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.marca circle{stroke:none}.marca.ok circle{fill:var(--ok)}.marca.no circle{fill:var(--no)}.marca.am circle{fill:var(--am)}
.capturas{display:grid;grid-template-columns:repeat(6,1fr);gap:9pt;align-items:start;margin-bottom:9pt}figure{grid-column:span 3;border:.8pt solid var(--linea);border-radius:12pt;padding:7pt;break-inside:avoid;text-align:center}figure.celular{grid-column:span 2}figure img{max-width:100%;max-height:10.5cm;border-radius:6pt}figcaption{font-size:7.8pt;margin-top:4pt}
</style><body>
<header class="cabecera">
<div class="linea"><div class="logo">${logo ? `<img src="${logo}">` : e(iniciales)}</div><div>${e(perfil.proyecto)}<small>Post-dev del desarrollador</small></div><div class="codigos"><span>${{ hu: 'Historia', ht: 'Historia técnica', bug: 'Corrección' }[p.tipo]}</span><span>${e(d.clave)}</span><span>${e(d.codigo)}</span></div></div>
<h1>${e(d.titulo)}</h1>
<dl>${dato('Desarrollador', d.dev)}${dato('Fecha', fecha)}${dato('Rama y commit', `${d.rama} @ ${commit}`)}${dato('Pull request', d.pr || 'Sin PR')}${ci ? dato('CI del PR', ci.estado) : ''}${dato(`Integrado en ${integracion}`, integrado ? 'Sí' : 'No')}</dl>
<div class="tipos"><p>Pruebas realizadas</p><div>${tipos.map((x) => `<span>${marca(x.tono)}${x.tipo}${cuenta(x) ? `<i>${cuenta(x)}</i>` : ''}</span>`).join('')}</div></div>
</header>
<div class="veredicto ${tono}">${marca(tono)}<div><h2>${listo ? (observaciones.length ? 'Listo para QA, con observaciones' : 'Listo para QA') : tono === 'am' ? integrado ? `Borrador: ya integrado, falta ${cambio ? 'repetir las pruebas' : 'confirmar la CI'}` : `Borrador: pruebas aprobadas, falta integrar en ${e(integracion)}` : `Borrador. No listo para QA: ${motivos.length === 1 ? '1 punto' : `${motivos.length} puntos`} por resolver`}</h2><p>${listo ? (observaciones.length ? 'Cumple los criterios. Las observaciones dependen de otras personas.' : avisos.length ? 'Pasa, pero con avisos.' : 'Todo lo que le toca al ticket está probado e integrado.') : `${e(motivos.map(mayuscula).join('. '))}.`}${avisos.length ? ` <b>Avisos:</b> ${e(avisos.join('. '))}.` : ''}</p></div><div class="totales">${total('criterios', d.criterios)}${total('defectos', d.defectos)}${hechos.length ? total('en pantalla', hechos) : d.sin_recorrido ? '' : '<div class="total no"><b>0</b>en pantalla</div>'}</div></div>
${observaciones.length ? seccion('Observaciones', puntos(observaciones)) : ''}
${seccion('Qué cambió', puntos(d.que_cambio))}
${seccion('Dónde probarlo', d.donde.map((x, i) => `<div class="lugar"><div class="num">${i + 1}</div><div><div class="camino">${camino(x.lugar)}</div><p>${e(x.que_mirar)}</p><div class="ruta">${e(x.ruta)}</div></div><div class="rol">${e(x.rol)}</div></div>`).join('') + `<p class="nota"><b>Datos necesarios:</b> ${e(d.datos_para_probar)}</p>`, d.donde.length > 3 ? 9 : 0)}
${seccion('¿Hay que probarlo en el servidor de pruebas?', servidor)}
<div class="dos"><div><h2>Qué más puede verse afectado</h2>${d.puede_afectar.length ? puntos(d.puede_afectar) : '<p>Nada identificado.</p>'}</div><div><h2>Pendiente o no verificado</h2>${d.pendiente.length ? puntos(d.pendiente) : '<p>Nada.</p>'}</div></div>
${seccion('Criterios de aceptación', tabla([['Código', 9], ['Criterio', 31], ['Tipo de prueba', 16], ['Cómo se probó', 31], ['Resultado', 13]], d.criterios.map((x) => [`<span class="id">${e(x.id)}</span>`, e(x.texto), chips(x.tipos), e(x.como), pastilla(x.resultado)])), d.criterios.length)}
${seccion('Defectos corregidos', d.defectos.length ? tabla([['Código', 11], ['Qué se corrigió', 25], ['Cómo verificarlo', 27], ['Prueba que lo cubre', 24], ['Resultado', 13]], d.defectos.map((x) => [`<span class="id">${e(x.id)}</span>`, e(x.arreglo), e(x.verificar), `<span style="overflow-wrap:anywhere">${e(x.prueba)}</span>`, pastilla(x.resultado)])) : '', d.defectos.length)}
${seccion('Prueba en pantalla', hechos.length ? tabla([['Código', 9], ['Qué se recorrió', 40], ['Cubre', 17], ['Rol y pantalla', 21], ['Resultado', 13]], hechos.map((x) => [`<span class="id">${x.id}</span>`, `${e(x.que)}${x.problema ? `<br><b>Falló:</b> ${e(x.problema)}` : ''}`, x.criterios.map((c) => `<span class="codigo">${e(c)}</span>`).join(', '), `${e(x.rol)}, ${e(x.pantalla)}`, pastilla(x.resultado)])) + noAplica.map((x) => `<p class="nota">${e(x)}</p>`).join('') : d.sin_recorrido ? `<p>No aplica: ${e(d.sin_recorrido)}</p>` : `<p>${pastilla('Sin hacer', 'no')} La skill todavía no recorrió la app.</p>`, hechos.length)}
${seccion('Pruebas automáticas', tabla([['Tipo', 19], ['Qué se probó', 68], ['Resultado', 13]], filasPruebas))}
${seccion('Capturas de la prueba', capturas.length ? ['laptop', 'celular'].map((tamano) => `<div class="capturas">${capturas.filter((x) => x.pantalla === tamano).map((x) => `<figure class="${x.pantalla}"><img src="${incrustar(join(carpeta, x.archivo))}"><figcaption><b>${x.id}</b> · ${e(x.texto)}</figcaption></figure>`).join('')}</div>`).join('') : '', 9)}
</body></html>`

const temporal = mkdtempSync(join(tmpdir(), 'pre-qa-'))
const pdf = join(carpeta, nombrePdf)
rmSync(pdf, { force: true })
writeFileSync(join(temporal, 'informe.html'), html)
// Chrome a veces tarda en cerrarse después de escribir el PDF: se sigue apenas el archivo está completo.
const completo = () => existsSync(pdf) && readFileSync(pdf).subarray(-32).includes('%%EOF')
const chrome = spawn(buscarNavegador(raiz, perfil), ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${join(temporal, 'perfil')}`, '--no-pdf-header-footer', `--print-to-pdf=${pdf}`, pathToFileURL(join(temporal, 'informe.html')).href], { stdio: 'ignore' })
let abierto = true
chrome.on('close', () => (abierto = false)).on('error', () => (abierto = false))
for (const limite = Date.now() + 60_000; abierto && !completo() && Date.now() < limite; ) await new Promise((r) => setTimeout(r, 200))
chrome.kill()
for (let i = 0; abierto && i < 15; i++) await new Promise((r) => setTimeout(r, 200))
try {
  rmSync(temporal, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
} catch {} // queda en la carpeta temporal del sistema
if (!completo()) salir('No se pudo crear el PDF: Chrome no lo terminó en 60 s. Cierra otros programas y repite.')
writeFileSync(join(carpeta, 'comentario-jira.md'), `${comentario}\n`)
if (p.sugiere_servidor?.length && !sv.necesario) console.log(`Revisa «servidor_pruebas»: dice que no hace falta, pero ${p.sugiere_servidor.join(' y ')}.\n`)
console.log('VALIDACIÓN TÉCNICA APROBADA · falta verificar entrega en Jira · '+nombrePdf)
