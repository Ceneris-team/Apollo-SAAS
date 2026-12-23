// QA HU-30 (APO-143): base aislada apollo_hu30_r2, rol sin BYPASSRLS y datos ficticios (prefijo 3030).
const path=require('path'),fs=require('fs'),crypto=require('crypto'),{execFileSync}=require('child_process')
const api=path.resolve('C:/Proyectos/APOLO/Apollo-SAAS/apps/api'),req=require('module').createRequire(api+'/package.json'),{Client}=req('pg')
const base=new URL(fs.readFileSync(api+'/.env','utf8').match(/^DATABASE_URL=["']?([^"'\r\n]+)/m)[1])
if(!['localhost','127.0.0.1'].includes(base.hostname)||base.port!=='5434') throw new Error('La base no es la QA local')
const id=n=>'30300000-0000-4000-8000-'+String(n).padStart(12,'0'),DB='apollo_hu30_r2'
;(async()=>{
  const f=__dirname+'/secretos.json',sec=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{rol:crypto.randomBytes(18).toString('hex'),usuario:'Qa1!'+crypto.randomBytes(9).toString('hex')}
  let c=new Client({connectionString:base.href}); await c.connect()
  await c.query(`drop database if exists ${DB} with (force)`); await c.query(`create database ${DB}`)
  if(!(await c.query("select 1 from pg_roles where rolname='qa_hu30_runtime'")).rowCount) await c.query('create role qa_hu30_runtime')
  await c.query(`alter role qa_hu30_runtime login password '${sec.rol}' nosuperuser nobypassrls`); await c.end()
  const admin=new URL(base.href); admin.pathname='/'+DB; const run=new URL(admin.href); run.username='qa_hu30_runtime'; run.password=sec.rol
  sec.admin=admin.href; sec.run=run.href; fs.writeFileSync(f,JSON.stringify(sec))
  for(const n of [1,2]) console.log('$ prisma migrate deploy ('+n+')\n'+execFileSync(process.execPath,[req.resolve('prisma/build/index.js'),'migrate','deploy'],{cwd:api,env:{...process.env,DATABASE_URL:admin.href},encoding:'utf8'}).replaceAll(base.password,'***').split('\n').slice(-4).join('\n'))
  c=new Client({connectionString:admin.href}); await c.connect()
  await c.query('grant usage on schema public to qa_hu30_runtime; grant select,insert,update,delete on all tables in schema public to qa_hu30_runtime; grant usage,select on all sequences in schema public to qa_hu30_runtime; grant execute on all functions in schema public to qa_hu30_runtime')
  const hash=await req('bcryptjs').hash(sec.usuario,10)
  for(const [n,l] of [[1,'a'],[2,'b']]) await c.query('insert into empresas(id,razon_social,ruc,subdominio,limite_creditos_ia,actualizado_en) values($1,$2,$3,$4,10000000,now())',[id(n),'QA HU30 Empresa '+l.toUpperCase(),'2030300000'+n,'qa-hu30-'+l])
  let k=100; const U={}
  for(const [u,rol,e] of [['admin.a','ADMINISTRADOR_EMPRESA',1],['sup.a','SUPERVISOR',1],['sup2.a','SUPERVISOR',1],['trab.a','TRABAJADOR',1],['admin.b','ADMINISTRADOR_EMPRESA',2],['super.qa','SUPERADMIN',null]]){ U[u]=id(++k)
    await c.query(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password) values($1,$2,$3,'QA HU30',$4,$5,$6::"Rol",false)`,[id(k),e&&id(e),u.split('.')[0],u,hash,rol]) }
  fs.writeFileSync(__dirname+'/ids.json',JSON.stringify({A:id(1),B:id(2),U},null,2))
  console.log('empresas 2, usuarios',Object.keys(U).length); await c.end()
})().catch(e=>{console.error(String(e.stdout||'')+String(e.stderr||e.message).replaceAll(base.password,'***'));process.exit(1)})
