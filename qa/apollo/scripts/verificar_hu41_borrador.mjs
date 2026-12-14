// QA HU-41 · CP-462: la vista previa muestra el borrador recién guardado.
import { chromium, entrar, juegos, datos, sql, WEB } from './hu41_navegador_lib.mjs'
const c = datos.cursos.borradorAdmin
const j = juegos(c).find((x) => x.plantilla === 'drag_drop_blocks')
const marca = 'Apagar el equipo (QA borrador editado)'
const b = await chromium.launch({ channel: 'msedge' })
const { page } = await entrar(b, 'admin.qa', { width: 1366, height: 768 })
await page.goto(`${WEB}/admin/capacitaciones/${c}/capsulas/${j.id}/juego`)
const caja = page.getByRole('textbox')
await caja.waitFor()
await caja.fill((await caja.inputValue()).replace('"Apagar el equipo"', `"${marca}"`))
const previa = page.getByRole('button', { name: 'Vista previa', exact: true })
console.log(`${(await previa.isDisabled()) ? 'PASA ' : 'FALLA'} CP-462 · con cambios sin guardar, «Vista previa» queda deshabilitado`)
await page.getByRole('button', { name: 'Guardar borrador' }).click()
await page.getByRole('status').filter({ hasText: /Borrador/ }).first().waitFor()
await previa.click()
const act = page.getByRole('region', { name: 'Actividad interactiva' })
await act.getByRole('button', { name: marca, exact: true }).waitFor({ timeout: 15000 })
console.log(`PASA  CP-462 · la vista previa muestra el texto recién guardado «${marca}»`)
console.log(`      revisión en BD: ${sql(`select estado from juegos_revisiones where capsula_id='${j.id}'`)}`)
await page.screenshot({ path: 'qa/apollo/03_Evidencias/HU41/R1-adbada1/pantallas/borrador-editado.png' })
await b.close()
