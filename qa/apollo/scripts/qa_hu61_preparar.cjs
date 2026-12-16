// QA HU-61: base aislada apollo_hu61 (contenedor apollo-qa-db), rol sin BYPASSRLS y datos ficticios. Los secretos se generan en _local.
const path=require('path'),fs=require('fs'),crypto=require('crypto'),{execSync}=require('child_process')
const api=path.resolve(__dirname,'../../../apps/api'), f=path.resolve(__dirname,'../_local/hu61/secretos.json')
const req=require('module').createRequire(api+'/package.json'); const {Client}=req('pg')
const base=new URL(fs.readFileSync(api+'/.env','utf8').match(/^DATABASE_URL=["']?([^"'\r\n]+)/m)[1])
if(!['localhost','127.0.0.1'].includes(base.hostname)||base.port!=='5434') throw new Error('La base no es la QA local')
const id=n=>'61610000-0000-4000-8000-'+String(n).padStart(12,'0')
;(async()=>{
  const sec=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{rol:crypto.randomBytes(18).toString('hex'),usuario:'Qa1!'+crypto.randomBytes(9).toString('hex')}
  let c=new Client({connectionString:base.href}); await c.connect()
  if(!(await c.query("select 1 from pg_database where datname='apollo_hu61'")).rowCount) await c.query('create database apollo_hu61')
  if(!(await c.query("select 1 from pg_roles where rolname='qa_hu61_runtime'")).rowCount) await c.query('create role qa_hu61_runtime')
  await c.query(`alter role qa_hu61_runtime login password '${sec.rol}' nosuperuser nobypassrls`); await c.end()
  const admin=new URL(base.href); admin.pathname='/apollo_hu61'
  const run=new URL(admin.href); run.username='qa_hu61_runtime'; run.password=sec.rol
  Object.assign(sec,{admin:admin.href,run:run.href}); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,JSON.stringify(sec))
  for(let i=1;i<=2;i++) console.log(`--- prisma migrate deploy (${i} de 2)\n`+execSync('node_modules\\.bin\\prisma migrate deploy',{cwd:api,env:{...process.env,DATABASE_URL:admin.href},encoding:'utf8'}).replaceAll(base.password,'***').split('\n').slice(-6).join('\n'))
  c=new Client({connectionString:admin.href}); await c.connect()
  await c.query('grant usage on schema public to qa_hu61_runtime; grant select,insert,update,delete on all tables in schema public to qa_hu61_runtime; grant usage,select on all sequences in schema public to qa_hu61_runtime; grant execute on all functions in schema public to qa_hu61_runtime')
  const hash=await (req('bcryptjs')).hash(sec.usuario,10)
  for(const [n,l] of [[1,'a'],[2,'b']]) await c.query(`insert into empresas(id,razon_social,ruc,subdominio,actualizado_en) values($1,$2,$3,$4,now()) on conflict do nothing`,[id(n),'QA HU61 Empresa '+l.toUpperCase(),'2061610000'+n,'qa-hu61-'+l])
  for(const [n,e,nom] of [[11,1,'Lima'],[12,1,'Cusco'],[13,2,'Sede B']]) await c.query('insert into sedes(id,empresa_id,nombre) values($1,$2,$3) on conflict do nothing',[id(n),id(e),nom])
  const W='TRABAJADOR', us=[ // n, nombres, apellidos, usuario, rol, empresa, sede, tipo, numero
    [100,'Andrea','Revisora Uno','admin.a','ADMINISTRADOR_EMPRESA',1],[101,'Bruno','Revisor Dos','admin2.a','ADMINISTRADOR_EMPRESA',1],
    [102,'Sara','Supervisora Lima','sup.lima','SUPERVISOR',1,11],[103,'Saúl','Sin Sede','sup.nada','SUPERVISOR',1],[104,'Beto','Admin B','admin.b','ADMINISTRADOR_EMPRESA',2],[105,'Super','QA','super.qa','SUPERADMIN',null],
    [110,'María José','Núñez Ñahui','maria',W,1,11,'DNI','01234567'],[111,'Carlos','Quispe Mamani','carlos',W,1,12,'DNI','45678912'],[112,'Luis','García-López','luis',W,1,11,'CE','001234589'],
    [113,'Rosa','Sin Documento','rosa',W,1,11],[114,'Berta','Núñez Empresa B','berta',W,2,13,'DNI','01234599'],[115,'Elena','Flujo Rechazo','elena',W,1,11,'DNI','70000115'],[116,'Pedro','Flujo Aprobación','pedro',W,1,11,'DNI','70000116'],
    [117,'Nora','Certificado Retenido','nora',W,1,11,'DNI','70000117'],[118,'Celia','Celular Lima','celia',W,1,11,'DNI','70000118'],[119,'Tito','Sin Envío','tito',W,1,11,'DNI','70000119'],
    ...Array.from({length:14},(_,i)=>[130+i,'Lista '+String(i+1).padStart(2,'0'),'Paginada','lista'+(i+1),W,1,i%2?12:11,'DNI','8000'+String(1000+i)])]
  for(const [n,nom,ape,u,rol,e,s,t,d] of us) await c.query(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password,activo,sede_id,tipo_documento,numero_documento) values($1,$2,$3,$4,$5,$6,$7::"Rol",false,true,$8,$9::"TipoDocumento",$10) on conflict(id) do update set password_hash=excluded.password_hash`,[id(n),e&&id(e),nom,ape,u,hash,rol,s?id(s):null,t??null,d??null])
  console.log('usuarios',JSON.stringify((await c.query("select rol,count(*)::int n from usuarios group by 1 order by 1")).rows)); await c.end()
})().catch(e=>{console.error((String(e.stdout||'')+String(e.stderr||e.message)).replaceAll(base.password,'***'));process.exit(1)})
