// QA HT-14 R3: base propia para test:rls (apollo_ht14_rls), mismo rol sin BYPASSRLS. Imprime solo «listo».
const { execSync } = require('child_process'), fs = require('fs'), { sec, L, RAIZ } = require('./qa_ht14_env.cjs'), api = RAIZ + '/apps/api', { Client } = require('module').createRequire(api + '/package.json')('pg')
;(async () => {
  let c = new Client({ connectionString: sec.admin }); await c.connect(); await c.query('drop database if exists apollo_ht14_rls with (force)'); await c.query('create database apollo_ht14_rls'); await c.end()
  const a = sec.admin.replace(/\/apollo_ht14$/, '/apollo_ht14_rls'), r = sec.run.replace(/\/apollo_ht14$/, '/apollo_ht14_rls')
  execSync('node_modules\\.bin\\prisma migrate deploy', { cwd: api, env: { ...process.env, DATABASE_URL: a } })
  c = new Client({ connectionString: a }); await c.connect(); await c.query('grant usage on schema public to qa_ht14_runtime;grant select,insert,update,delete on all tables in schema public to qa_ht14_runtime;grant usage,select on all sequences in schema public to qa_ht14_runtime;grant execute on all functions in schema public to qa_ht14_runtime'); await c.end()
  fs.writeFileSync(L + '/rls.env', `export DATABASE_URL='${a}'\nexport RLS_TEST_DATABASE_URL='${r}'\n`); console.log('listo')
})().catch(e => { console.error(e.message); process.exit(1) })
