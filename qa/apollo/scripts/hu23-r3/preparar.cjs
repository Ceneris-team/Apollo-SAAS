// QA HU-23 R3: copia de la base de la ronda 2 (con pg_dump, sin tocar la original), migraciones nuevas y rol sin BYPASSRLS.
const path=require('path'),fs=require('fs'),crypto=require('crypto'),{execFileSync}=require('child_process')
const api='C:/Proyectos/APOLO/Apollo-SAAS/apps/api',req=require('module').createRequire(api+'/package.json'),{Client}=req('pg')
const base=new URL(fs.readFileSync(api+'/.env','utf8').match(/^DATABASE_URL=["']?([^"'\r\n]+)/m)[1])
if(!['localhost','127.0.0.1'].includes(base.hostname)||base.port!=='5434') throw new Error('La base no es la QA local')
const DB='apollo_hu23_r3_qa',RLS='apollo_hu23_r3_rls',ROL='qa_hu23_r3_runtime'
;(async()=>{ const f=__dirname+'/secretos.json',sec=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{rol:crypto.randomBytes(18).toString('hex')}
 let c=new Client({connectionString:base.href});await c.connect()
 for(const d of [DB,RLS]){await c.query(`drop database if exists ${d} with (force)`);await c.query(`create database ${d}`)}
 if(!(await c.query('select 1 from pg_roles where rolname=$1',[ROL])).rowCount) await c.query('create role '+ROL)
 await c.query(`alter role ${ROL} login password '${sec.rol}' nosuperuser nobypassrls`);await c.end()
 execFileSync('docker',['exec','apollo-qa-db','sh','-c',`pg_dump -U apollo apollo_hu23_r2_qa | psql -q -U apollo -d ${DB} -v ON_ERROR_STOP=1`],{stdio:'pipe'})
 for(const [d,k] of [[DB,''],[RLS,'Rls']]){const a=new URL(base.href);a.pathname='/'+d;const r=new URL(a.href);r.username=ROL;r.password=sec.rol;sec['admin'+k]=a.href;sec['run'+k]=r.href
  for(const n of d===DB?[1,2]:[1]) console.log(`$ prisma migrate deploy · ${d} (${n})\n`+execFileSync(process.execPath,[req.resolve('prisma/build/index.js'),'migrate','deploy'],{cwd:api,env:{...process.env,DATABASE_URL:a.href},encoding:'utf8'}).replaceAll(base.password,'***').split('\n').filter(Boolean).slice(d===DB?1:-1).join('\n'))
  c=new Client({connectionString:a.href});await c.connect();await c.query(`grant usage on schema public to ${ROL};grant select,insert,update,delete on all tables in schema public to ${ROL};grant usage,select on all sequences in schema public to ${ROL};grant execute on all functions in schema public to ${ROL}`);await c.end()}
 fs.writeFileSync(f,JSON.stringify(sec));fs.writeFileSync(__dirname+'/rls.env',`A='${sec.adminRls}'\nR='${sec.runRls}'\n`)
})().catch(e=>{console.error(String(e.stdout||'')+String(e.stderr||e.message).replaceAll(base.password,'***'));process.exit(1)})
