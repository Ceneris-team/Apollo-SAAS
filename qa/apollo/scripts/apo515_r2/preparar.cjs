// QA APO-515 R2: datos ficticios del ticket sobre una copia de la base común. Uso: node preparar.cjs a|b  (a = dev, b = control con la web de la ronda 1)
const fs=require('fs'),crypto=require('crypto'),path=require('path'),R=path.resolve(__dirname,'../../../..'),k=process.argv[2],T=`${R}/qa/apollo/_local/apo515-r2/${k}`
const req=require('module').createRequire(R+'/apps/api/package.json'),{Client}=req('pg'),base=require(`${R}/qa/apollo/_local/base/apo515_r2_${k}.json`)
const id=n=>`51500000-0000-4000-8000-${String(n).padStart(12,'0')}`
;(async()=>{fs.mkdirSync(T,{recursive:true})
  const clave=base.clave,c=new Client({connectionString:base.admin});await c.connect();const hash=await req('bcryptjs').hash(clave,10),U={}
  for(const [n,l] of [[1,'a'],[2,'b'],[3,'susp']])await c.query('insert into empresas(id,razon_social,ruc,subdominio,actualizado_en) values($1,$2,$3,$4,now())',[id(n),`QA APO515 Empresa ${l.toUpperCase()}`,`2051500000${n}`,`qa-apo515-${l}`])
  for(const [n,u,rol,e,temporal] of [[101,'admin','ADMINISTRADOR_EMPRESA',1],[102,'sup','SUPERVISOR',1],[103,'trab','TRABAJADOR',1],[104,'temporal','ADMINISTRADOR_EMPRESA',1,true],[105,'baja','ADMINISTRADOR_EMPRESA',1],[106,'admin.b','ADMINISTRADOR_EMPRESA',2],[107,'admin.s','ADMINISTRADOR_EMPRESA',3],[108,'trab.baja','TRABAJADOR',1],[109,'trab.s','TRABAJADOR',3],[110,'trab.temporal','TRABAJADOR',1,true]]){U[u]=id(n)
    await c.query(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password) values($1,$2,$3,'QA Ficticio',$4,$5,$6::"Rol",$7)`,[id(n),id(e),u,u,hash,rol,!!temporal])}
  const curso=async(n,titulo,estado,e,autor)=>{await c.query(`insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos,estado) values($1,$2,$3,$4,'Curso ficticio de QA','SST',30,3,$5::"EstadoCapacitacion")`,[id(n),id(e),autor,titulo,estado])
    for(const [i,t] of ['Casco y barbiquejo','Uso del arnés','Punto de anclaje'].entries())await c.query(`insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) values($1,$2,$3,$4,'JUEGO',$5,$6,'{}',now())`,[id(n*10+i),id(e),id(n),autor,t,i+1])}
  await curso(201,'Trabajo en altura QA','DRAFT',1,U.sup);await curso(202,'Curso publicado QA','PUBLISHED',1,U.sup);await curso(203,'Curso suspendida QA','PUBLISHED',3,U['admin.s'])
  await c.query('insert into asignaciones_trabajador(empresa_id,capacitacion_id,usuario_id) values($1,$2,$3)',[id(1),id(202),U.trab])
  const cert={};for(const [n,u,e,cu] of [[301,'trab',1,202],[311,'trab.baja',1,202],[321,'trab.s',3,203],[331,'trab.temporal',1,202]]){cert[u]=id(n+1)
    await c.query(`insert into certificados(id,codigo,empresa_id,usuario_id,capacitacion_id,nombre_completo,capacitacion_titulo,nota,aprobado_en,empresa_razon_social) values($1,$2,$3,$4,$5,$6,'Curso publicado QA',18,now(),'QA APO515')`,[id(n),id(n+1),id(e),U[u],id(cu),u+' QA Ficticio'])}
  fs.writeFileSync(`${T}/apo515.json`,JSON.stringify({admin:base.admin,run:base.run,clave,U,cert,A:id(1),B:id(2),S:id(3),curso:id(201),publicado:id(202),capsula:id(2010),capsulaPub:id(2020),codigo:id(302),jwt:crypto.randomBytes(32).toString('hex')}))
  console.log(k,'rol de la API',(await c.query("select rolname,rolsuper,rolbypassrls from pg_roles where rolname='qa_base_runtime'")).rows[0],'· usuarios',(await c.query('select count(*)::int n from usuarios')).rows[0].n);await c.end()
})().catch(e=>{console.error(e.message);process.exit(1)})
