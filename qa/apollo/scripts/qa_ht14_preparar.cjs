// QA HT-14: base aislada apollo_ht14 (todas las migraciones, dos veces), rol sin BYPASSRLS y 2 empresas sintéticas.
const fs = require('fs'), crypto = require('crypto'), { execSync } = require('child_process'), { L, RAIZ, id } = require('./qa_ht14_env.cjs'), api = RAIZ + '/apps/api', req = require('module').createRequire(api + '/package.json'), { Client } = req('pg')
const base = new URL(fs.readFileSync(api + '/.env', 'utf8').match(/^DATABASE_URL=["']?([^"'\r\n]+)/m)[1])
if (!['localhost', '127.0.0.1'].includes(base.hostname) || base.port !== '5434') throw Error('La base no es la QA local')
;(async () => {
  const sec = { rol: crypto.randomBytes(18).toString('hex'), usuario: 'Qa1!' + crypto.randomBytes(9).toString('hex') }
  let c = new Client({ connectionString: base.href }); await c.connect()
  await c.query('drop database if exists apollo_ht14 with (force)'); await c.query('create database apollo_ht14')
  if (!(await c.query("select 1 from pg_roles where rolname='qa_ht14_runtime'")).rowCount) await c.query('create role qa_ht14_runtime')
  await c.query(`alter role qa_ht14_runtime login password '${sec.rol}' nosuperuser nobypassrls`); await c.end()
  const a = new URL(base.href); a.pathname = '/apollo_ht14'; const r = new URL(a.href); r.username = 'qa_ht14_runtime'; r.password = sec.rol
  sec.admin = a.href; sec.run = r.href; fs.mkdirSync(L + '/run', { recursive: true }); fs.writeFileSync(L + '/secretos.json', JSON.stringify(sec))
  for (let i = 1; i < 3; i++) { const o = execSync('node_modules\\.bin\\prisma migrate deploy', { cwd: api, env: { ...process.env, DATABASE_URL: a.href }, encoding: 'utf8' }); console.log(`migrate deploy, ${i}.ª vez: ${(o.match(/Applying migration/g) || []).length} aplicadas · ${o.trim().split('\n').pop()}`) }
  c = new Client({ connectionString: a.href }); await c.connect()
  await c.query('grant usage on schema public to qa_ht14_runtime;grant select,insert,update,delete on all tables in schema public to qa_ht14_runtime;grant usage,select on all sequences in schema public to qa_ht14_runtime;grant execute on all functions in schema public to qa_ht14_runtime')
  const t = (await c.query("select relrowsecurity r,relforcerowsecurity f from pg_class where relname='usos_ia_modelo'")).rows[0]; console.log(`usos_ia_modelo: RLS ${t.r ? 'activa' : 'INACTIVA'}, forzada ${t.f ? 'sí' : 'NO'}`)
  const h = await req('bcryptjs').hash(sec.usuario, 10)
  for (const [n, l] of [[1, 'a'], [2, 'b']]) {
    await c.query('insert into empresas(id,razon_social,ruc,subdominio,actualizado_en) values($1,$2,$3,$4,now())', [id(1, n), 'QA HT14 Empresa ' + l.toUpperCase(), '2037900000' + n, 'qa-ht14-' + l])
    await c.query(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password,activo) values($1,$2,$3,'QA',$4,$5,'ADMINISTRADOR_EMPRESA',false,true)`, [id(2, n), id(1, n), 'Admin ' + l.toUpperCase(), 'admin.' + l, h])
  }
  await c.query('update empresas set limite_creditos_ia=100000000') // los créditos (HU-03) no deben cortar las corridas repetidas
  await c.end(); console.log('Listo: 2 empresas y 2 administradores sintéticos')
})().catch(e => { console.error(e.stdout || e); process.exit(1) })
