// QA HT-14 · CP-636: arranque real (dist/main.js), API, sesión y un flujo que usa el gateway.
const { env, sec, API, CTRL_IA, WEB, RAIZ, L } = require('./qa_ht14_env.cjs'), { spawn } = require('child_process')
const p = spawn(process.execPath, [RAIZ + '/apps/api/dist/main.js'], { cwd: L + '/run', env: { ...process.env, ...env }, stdio: 'ignore' })
const v = (n, c, d) => { console.log(`${c ? 'PASA ' : 'FALLA'} CP-636 · ${n} · ${d}`); if (!c) process.exitCode = 1 }
;(async () => { let r; for (let i = 0; i < 40 && !r; i++) r = await fetch(API + '/api/').catch(() => new Promise(s => setTimeout(s, 1000)))
  v('arranca dist/main.js y /api/ responde', r?.ok, r?.status); await fetch(CTRL_IA + '/__guion', { method: 'POST', body: '[]' })
  const post = (u, b, h) => fetch(API + u, { method: 'POST', headers: { 'content-type': 'application/json', origin: WEB, ...h }, body: JSON.stringify(b) })
  r = await post('/api/auth/login', { usuario: 'admin.a', password: sec.usuario, subdominio: 'qa-ht14-a' }); v('inicio de sesión de administrador', r.ok, r.status); const cookie = r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
  r = await post('/api/capacitaciones/sugerir-con-ia', { tema: 'altura' }, { cookie }); v('sugerir ficha a través del gateway', r.status === 200, r.status)
})().finally(() => p.kill())
