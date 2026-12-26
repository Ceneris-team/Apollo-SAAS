// QA APO-515 (HU-19): datos ficticios sobre la base temporal ya migrada. Secretos fuera del repo (QA_TMP).
const fs=require('fs'),crypto=require('crypto'),path=require('path')
const R=path.resolve(__dirname,'../../../..'),T=process.env.QA_TMP
const req=require('module').createRequire(R+'/apps/api/package.json'),{Client}=req('pg')
const lee=f=>fs.readFileSync(`${T}/${f}`,'utf8').trim()
const url=(u,p)=>`postgresql://${u}:${p}@127.0.0.1:5434/apollo_qa_apo515_r1?schema=public`
const admin=url('postgres',lee('clave.txt')),run=url('apollo_runtime',lee('clave_run.txt'))
const id=n=>`51500000-0000-4000-8000-${String(n).padStart(12,'0')}`
;(async()=>{
  const clave='Qa1!'+crypto.randomBytes(9).toString('hex'),c=new Client({connectionString:admin})
  await c.connect()
  const hash=await req('bcryptjs').hash(clave,10)
  for(const [n,l] of [[1,'a'],[2,'b'],[3,'susp']])
    await c.query('insert into empresas(id,razon_social,ruc,subdominio,actualizado_en) values($1,$2,$3,$4,now()) on conflict do nothing',[id(n),`QA APO515 Empresa ${l.toUpperCase()}`,`2051500000${n}`,`qa-apo515-${l}`])
  const U={}
  const usuarios=[[101,'admin','ADMINISTRADOR_EMPRESA',1],[102,'sup','SUPERVISOR',1],[103,'trab','TRABAJADOR',1],[104,'temporal','ADMINISTRADOR_EMPRESA',1,true],[105,'baja','ADMINISTRADOR_EMPRESA',1],[106,'admin.b','ADMINISTRADOR_EMPRESA',2],[107,'admin.s','ADMINISTRADOR_EMPRESA',3]]
  for(const [n,u,rol,e,temporal] of usuarios){U[u]=id(n)
    await c.query(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password) values($1,$2,$3,'QA Ficticio',$4,$5,$6::"Rol",$7) on conflict (id) do update set password_hash=$5`,[id(n),id(e),u,u,hash,rol,!!temporal])}
  const curso=async(n,titulo,estado)=>{
    await c.query(`insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos,estado) values($1,$2,$3,$4,'Curso ficticio de QA','SST',30,3,$5::"EstadoCapacitacion") on conflict do nothing`,[id(n),id(1),U.sup,titulo,estado])
    for(const [i,t] of ['Casco y barbiquejo','Uso del arnés','Punto de anclaje'].entries())
      await c.query(`insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) values($1,$2,$3,$4,'JUEGO',$5,$6,'{}',now()) on conflict do nothing`,[id(n*10+i),id(1),id(n),U.sup,t,i+1])}
  await curso(201,'Trabajo en altura QA','DRAFT');await curso(202,'Curso publicado QA','PUBLISHED')
  await c.query('insert into asignaciones_trabajador(empresa_id,capacitacion_id,usuario_id) values($1,$2,$3) on conflict do nothing',[id(1),id(202),U.trab])
  await c.query(`insert into certificados(id,codigo,empresa_id,usuario_id,capacitacion_id,nombre_completo,capacitacion_titulo,nota,aprobado_en,empresa_razon_social) values($1,$2,$3,$4,$5,'trab QA Ficticio','Curso publicado QA',18,now(),'QA APO515 Empresa A') on conflict do nothing`,[id(301),id(302),id(1),U.trab,id(202)])
  fs.writeFileSync(`${T}/apo515.json`,JSON.stringify({admin,run,clave,U,A:id(1),B:id(2),S:id(3),curso:id(201),publicado:id(202),capsula:id(2010),capsulaPub:id(2020),codigo:id(302),jwt:crypto.randomBytes(32).toString('hex')}))
  const r=(await c.query("select rolsuper,rolbypassrls from pg_roles where rolname='apollo_runtime'")).rows[0]
  console.log('rol de la API',r,'· usuarios',(await c.query('select count(*)::int n from usuarios')).rows[0].n)
  await c.end()
})().catch(e=>{console.error(e.message);process.exit(1)})
