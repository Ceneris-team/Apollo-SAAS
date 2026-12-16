// QA HT-24: base aislada apollo_ht24, rol sin BYPASSRLS, datos ficticios y bucket local. Antes de las 2 migraciones de HT-24 deja un envío con fotos en la base (CP-708).
const path=require('path'),fs=require('fs'),{execSync}=require('child_process')
const raiz=path.resolve(__dirname,'../../..'),api=raiz+'/apps/api',L=path.resolve(__dirname,'../_local/ht24'),f=L+'/secretos.json'
const req=require('module').createRequire(api+'/package.json'); const {Client}=req('pg'),sharp=req('sharp')
const base=new URL(fs.readFileSync(api+'/.env','utf8').match(/^DATABASE_URL=["']?([^"'\r\n]+)/m)[1])
if(!['localhost','127.0.0.1'].includes(base.hostname)||base.port!=='5434') throw new Error('La base no es la QA local')
const id=n=>'42700000-0000-4000-8000-'+String(n).padStart(12,'0'), sec=JSON.parse(fs.readFileSync(f))
const migrar=(url,cfg='')=>execSync('node_modules\\.bin\\prisma migrate deploy'+(cfg&&` --config "${cfg}"`),{cwd:api,env:{...process.env,DATABASE_URL:url},encoding:'utf8'}).replaceAll(base.password,'***')
;(async()=>{
  let c=new Client({connectionString:base.href}); await c.connect()
  await c.query('drop database if exists apollo_ht24 with (force)'); await c.query('create database apollo_ht24')
  if(!(await c.query("select 1 from pg_roles where rolname='qa_ht24_runtime'")).rowCount) await c.query('create role qa_ht24_runtime')
  await c.query(`alter role qa_ht24_runtime login password '${sec.rol}' nosuperuser nobypassrls`); await c.end()
  const admin=new URL(base.href); admin.pathname='/apollo_ht24'; const run=new URL(admin.href); run.username='qa_ht24_runtime'; run.password=sec.rol
  Object.assign(sec,{admin:admin.href,run:run.href}); fs.writeFileSync(f,JSON.stringify(sec))
  const previas=L+'/previas'; fs.rmSync(previas,{recursive:true,force:true}); fs.cpSync(api+'/prisma',previas,{recursive:true}); for(const d of fs.readdirSync(previas+'/migrations')) if(d.includes('_ht24_')) {console.log('se aparta',d);fs.rmSync(previas+'/migrations/'+d,{recursive:true})}
  fs.writeFileSync(L+'/previas.config.mjs',`export default {schema:${JSON.stringify(previas+'/schema.prisma')},migrations:{path:${JSON.stringify(previas+'/migrations')}},datasource:{url:process.env.DATABASE_URL}}`)
  console.log('--- migraciones previas a HT-24\n'+migrar(admin.href,L+'/previas.config.mjs').split('\n').slice(-5).join('\n'))
  c=new Client({connectionString:admin.href}); await c.connect(); const hash=await req('bcryptjs').hash(sec.usuario,10)
  for(const [n,l] of [[1,'a'],[2,'b']]) await c.query('insert into empresas(id,razon_social,ruc,subdominio,actualizado_en) values($1,$2,$3,$4,now())',[id(n),'QA HT24 Empresa '+l.toUpperCase(),'2042710000'+n,'qa-ht24-'+l])
  for(const [n,e,nom] of [[11,1,'Lima'],[12,1,'Cusco'],[13,2,'Sede B']]) await c.query('insert into sedes(id,empresa_id,nombre) values($1,$2,$3)',[id(n),id(e),nom])
  const W='TRABAJADOR',A='ADMINISTRADOR_EMPRESA',S='SUPERVISOR',us=[[100,'Andrea','Revisora Uno','admin.a',A,1],[101,'Bruno','Revisor Dos','admin2.a',A,1],[102,'Sara','Supervisora Lima','sup.lima',S,1,11],[103,'Ciro','Supervisor Cusco','sup.cusco',S,1,12],[104,'Beto','Admin B','admin.b',A,2],[105,'Super','QA','super.qa','SUPERADMIN',null],
    ...['ana','beto','carla','dario','elsa','fabio','gina','hugo','irma','previa'].map((u,i)=>[110+i,u[0].toUpperCase()+u.slice(1),'Trabajador Ficticio',u,W,1,11,'DNI','7000011'+i])]
  for(const [n,nom,ape,u,rol,e,s,t,d] of us) await c.query(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password,activo,sede_id,tipo_documento,numero_documento) values($1,$2,$3,$4,$5,$6,$7::"Rol",false,true,$8,$9::"TipoDocumento",$10)`,[id(n),e&&id(e),nom,ape,u,hash,rol,s?id(s):null,t??null,d??null])
  const foto=await sharp({create:{width:400,height:260,channels:3,background:'#cfe3ff'}}).jpeg().toBuffer(),ver=req('node:crypto').createHash?null:null
  const fuente=fs.readFileSync(api+'/dist/auth/consentimiento-biometrico.js','utf8'); const {versionConsentimiento:v,textoConsentimiento:tx}=require(api+'/dist/auth/consentimiento-biometrico.js'); void fuente; void ver
  await c.query('insert into consentimientos_biometricos(empresa_id,usuario_id,version,texto) values($1,$2,$3,$4)',[id(1),id(119),v,tx])
  await c.query('insert into envios_identidad(empresa_id,usuario_id,version,anverso,reverso,selfie) values($1,$2,$3,$4,$4,$4)',[id(1),id(119),v,foto])
  const huella=async()=>(await c.query("select md5(anverso) a,md5(reverso) r,md5(selfie) s from envios_identidad where usuario_id=$1",[id(119)])).rows[0]; const antes=await huella(); console.log('envío previo con fotos en PostgreSQL',antes)
  for(let i=1;i<=2;i++) console.log(`--- prisma migrate deploy con HT-24 (${i} de 2)\n`+migrar(admin.href).split('\n').slice(-9).join('\n'))
  console.log('fotos previas intactas tras migrar:',JSON.stringify(antes)===JSON.stringify(await huella()))
  await c.query('grant usage on schema public to qa_ht24_runtime; grant select,insert,update,delete on all tables in schema public to qa_ht24_runtime; grant usage,select on all sequences in schema public to qa_ht24_runtime; grant execute on all functions in schema public to qa_ht24_runtime'); await c.end()
})().catch(e=>{console.error((String(e.stdout||'')+String(e.stderr||'')+e.message).replaceAll(base.password,'***'));process.exit(1)})
