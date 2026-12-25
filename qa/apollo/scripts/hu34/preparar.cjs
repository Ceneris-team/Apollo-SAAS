// QA HU-34 (APO-160): datos sobre la base temporal ya migrada. Secretos fuera del repo (QA_TMP).
const fs=require('fs'),crypto=require('crypto'),path=require('path'),R=path.resolve(__dirname,'../../../..'),T=process.env.QA_TMP
const req=require('module').createRequire(R+'/apps/api/package.json'),{Client}=req('pg'),lee=f=>fs.readFileSync(`${T}/${f}`,'utf8').trim()
const url=(u,p)=>`postgresql://${u}:${p}@127.0.0.1:5434/apollo_qa_hu34_r1?schema=public`,admin=url('postgres',lee('clave.txt')),run=url('apollo_runtime',lee('clave_run.txt'))
;(async()=>{const clave='Qa1!'+crypto.randomBytes(9).toString('hex'),c=new Client({connectionString:admin});await c.connect();const hash=await req('bcryptjs').hash(clave,10)
 await c.query(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password) values('34340000-0000-4000-8000-000000000001',null,'super','QA HU34','super.qa',$1,'SUPERADMIN',false) on conflict (id) do update set password_hash=$1`,[hash])
 fs.writeFileSync(`${T}/hu34.json`,JSON.stringify({admin,run,clave}))
 for(const h of ['30','31']){const p=`${h}${h}0000-0000-4000-8000-`,id=n=>p+String(n).padStart(12,'0'),U={'super.qa':'34340000-0000-4000-8000-000000000001'};let k=100
  for(const [n,l] of [[1,'a'],[2,'b']])await c.query('insert into empresas(id,razon_social,ruc,subdominio,limite_creditos_ia,actualizado_en) values($1,$2,$3,$4,10000000,now()) on conflict do nothing',[id(n),`QA HU${h} Empresa ${l.toUpperCase()}`,`20${h}${h}0000${n}`,`qa-hu${h}-${l}`])
  for(const [u,rol,e] of [['admin.a','ADMINISTRADOR_EMPRESA',1],['sup.a','SUPERVISOR',1],['sup2.a','SUPERVISOR',1],['trab.a','TRABAJADOR',1],['admin.b','ADMINISTRADOR_EMPRESA',2]]){U[u]=id(++k);await c.query(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password) values($1,$2,$3,$4,$5,$6,$7::"Rol",false) on conflict (id) do update set password_hash=$6`,[id(k),id(e),u.split('.')[0],'QA HU'+h,u,hash,rol])}
  const d=`${T}/reg/hu${h}`;if(fs.existsSync(d)){fs.writeFileSync(d+'/ids.json',JSON.stringify({A:id(1),B:id(2),U}));fs.writeFileSync(d+'/secretos.json',JSON.stringify({admin,run,usuario:clave,rol:'x'}))}}
 if(fs.existsSync(T+'/reg/base'))fs.writeFileSync(T+'/reg/base/hu32_r1.json',JSON.stringify({admin,run,clave}))
 const r=(await c.query("select rolsuper,rolbypassrls from pg_roles where rolname='apollo_runtime'")).rows[0];console.log('rol de la API',r,'· empresas',(await c.query('select count(*)::int n from empresas')).rows[0].n);await c.end()})().catch(e=>{console.error(e.message);process.exit(1)})
