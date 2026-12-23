// QA HT-14 R3 · DEF-120, DEF-121 y CP-989 en la app real (/admin/contenido-ia), con las variables antiguas definidas.
const { sec, CTRL_API, CTRL_IA, WEB, RAIZ, L } = require('./qa_ht14_env.cjs'), assert = require('assert')
const { chromium } = require(process.env.PLAYWRIGHT_PATH), { Client } = require('module').createRequire(RAIZ + '/apps/api/package.json')('pg')
const post = (u, b) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }), out = n => `${L}/evid-r3/${n}.png`
;(async () => {
  const c = new Client({ connectionString: sec.admin }); await c.connect(); const b = await chromium.launch({ channel: 'msedge' }), p = await b.newPage({ viewport: { width: 1366, height: 900 } })
  const consumo = async () => { const f = (await c.query("select u.operacion,u.proveedor,u.modelo,u.tokens_entrada entrada,u.tokens_salida salida,u.costo_usd::float8 costo,e.razon_social empresa,k.titulo capacitacion,u.capacitacion_id from usos_ia_modelo u join empresas e on e.id=u.empresa_id left join capacitaciones k on k.id=u.capacitacion_id order by u.creado_en")).rows; for (const x of f) console.log('  ', JSON.stringify(x)); return f }
  await p.goto(WEB + '/login'); await p.getByLabel('Subdominio de la empresa').fill('qa-ht14-a'); await p.locator('#usuario').fill('admin.a'); await p.locator('input[type=password]').fill(sec.usuario); await p.getByRole('button', { name: 'Ingresar' }).click(); await p.waitForURL(u => !u.pathname.startsWith('/login'))
  await post(CTRL_API + '/env', { CAPACITACION_IA_URL: CTRL_IA + '/directo', CAPACITACION_IA_MODELO: 'otro-modelo' })
  const flujo = async (titulo, guion, ruta) => {
    await post(CTRL_IA + '/__guion', guion); await c.query('delete from usos_ia_modelo'); await p.goto(WEB + '/admin/contenido-ia'); await p.evaluate(() => { for (const k of Object.keys(sessionStorage)) if (k.startsWith('apollo-propuesta-ia')) sessionStorage.removeItem(k) }); await p.reload()
    await p.locator('#tema-ia').fill('Trabajo en altura para personal de mantenimiento'); await p.getByRole('button', { name: 'Generar propuesta' }).click(); await p.getByRole('button', { name: 'Validar y crear borrador' }).waitFor(); if (ruta) await p.screenshot({ path: out(ruta) }); await p.getByRole('button', { name: 'Validar y crear borrador' }).click()
    console.log(titulo)
  }
  const fin = async (n, llamadas) => { const a = p.getByRole('link', { name: 'Abrir recorrido del borrador' }); await a.waitFor({ timeout: 40000 }); const curso = (await a.getAttribute('href')).split('/')[3]; await p.screenshot({ path: out(n) }); const f = await consumo(), l = await (await fetch(CTRL_IA + '/__llamadas')).json(); console.log('   llamadas:', l.map(x => x.via + ':' + x.modelo).join(', '), '· curso creado', curso); assert.equal(f.length, llamadas); assert(f.every(x => x.capacitacion_id === curso && x.modelo === 'qa.modelo-1' && x.costo > 0)); assert(l.every(x => x.via === 'bedrock')); console.log('PASA') }
  await flujo('DEF-120 y DEF-121 · propuesta creada en pantalla, con CAPACITACION_IA_URL y CAPACITACION_IA_MODELO definidas', [], 'ui-vista-previa'); await fin('ui-propuesta-creada', 1)
  await flujo('CP-989 · propuesta rechazada, «Corregir con IA» y creada', [{ texto: '{"ficha":{}}' }, { texto: '{"ficha":{}}' }]); await p.getByRole('button', { name: 'Corregir con IA' }).click({ timeout: 40000 }); await p.getByRole('button', { name: 'Validar y crear borrador' }).click(); await fin('ui-correccion-manual', 3)
  await post(CTRL_API + '/env', {}); await c.end(); process.exit()
})().catch(e => { console.error('FALLA', e.message); process.exit(1) })
