// QA HU-24 · CP-619: web, API, sesión y pantalla del ticket responden.
const { API, WEB } = require('./qa_hu24_env.cjs'), { sesion, pide, curso, cerrar, guion, generar } = require('./qa_hu24_lib.cjs')
;(async () => { const v = (n, c, d) => { console.log(`${c ? 'PASA ' : 'FALLA'} CP-619 · ${n} · ${d}`); if (!c) process.exitCode = 1 }
  let r = await fetch(WEB + '/'); v('web /', r.ok, r.status); r = await fetch(API + '/api/'); v('API /api/', r.ok, r.status); r = await fetch(WEB + '/api/'); v('web → API por el mismo origen', r.ok, r.status)
  const k = await sesion('admin.a'); v('inicio de sesión', !!k, 'administrador de empresa'); const x = await curso(); r = await pide(k, 'GET', x.c + '/capsulas'); v('endpoint de cápsulas', r.s === 200 && r.j.materiales[0].transcripcionDisponible, r.s)
  await guion(); r = await generar(k, x); v('generar con la IA simulada', r.s === 201 && r.j.capsulas.length >= 2, `${r.s} ${r.msg} · ${r.j.capsulas?.length} cápsulas`); await cerrar() })()
