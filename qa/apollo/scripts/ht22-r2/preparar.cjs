// QA HT-22 (datos base de HU-57): base aislada apollo_ht22_r2, rol sin BYPASSRLS, 3 empresas (logo PNG, SVG y sin logo) y cursos con preguntas.
const path=require('path'),fs=require('fs'),crypto=require('crypto'),{execSync}=require('child_process')
const api='C:/Proyectos/APOLO/Apollo-SAAS/apps/api'
const req=require('module').createRequire(api+'/package.json')
const {versionConsentimiento:VC}=require(api+'/dist/auth/consentimiento-biometrico.js')
const {Client}=req('pg'), sharp=req('sharp')
const base=new URL(fs.readFileSync(api+'/.env','utf8').match(/^DATABASE_URL=["']?([^"'\r\n]+)/m)[1])
if(!['localhost','127.0.0.1'].includes(base.hostname)||base.port!=='5434') throw new Error('La base no es la QA local')
const id=(g,n)=>`41800000-0000-4000-8${String(g).padStart(3,'0')}-`+String(n).padStart(12,'0')
;(async()=>{
  const f=__dirname+'/../../_local/ht22r2/secretos.json'
  const sec=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{rol:crypto.randomBytes(18).toString('hex'),usuario:'Qa1!'+crypto.randomBytes(9).toString('hex')}
  let c=new Client({connectionString:base.href}); await c.connect()
  await c.query('drop database if exists apollo_ht22_r2 with (force)'); await c.query('create database apollo_ht22_r2')
  if(!(await c.query("select 1 from pg_roles where rolname='qa_ht22_runtime'")).rowCount) await c.query('create role qa_ht22_runtime')
  await c.query(`alter role qa_ht22_runtime login password '${sec.rol}' nosuperuser nobypassrls`); await c.end()
  const admin=new URL(base.href); admin.pathname='/apollo_ht22_r2'
  const run=new URL(admin.href); run.username='qa_ht22_runtime'; run.password=sec.rol
  sec.admin=admin.href; sec.run=run.href; fs.writeFileSync(f,JSON.stringify(sec))
  console.log(execSync('node_modules\\.bin\\prisma migrate deploy',{cwd:api,env:{...process.env,DATABASE_URL:admin.href},encoding:'utf8'}).split('\n').slice(-4).join('\n'))
  c=new Client({connectionString:admin.href}); await c.connect()
  await c.query('grant usage on schema public to qa_ht22_runtime; grant select,insert,update,delete on all tables in schema public to qa_ht22_runtime; grant usage,select on all sequences in schema public to qa_ht22_runtime; grant execute on all functions in schema public to qa_ht22_runtime')
  const logos=__dirname+'/../../_local/ht22r2/run/uploads/logos'; fs.mkdirSync(logos,{recursive:true})
  const svg=(t,col)=>`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="120"><rect width="400" height="120" rx="20" fill="${col}"/><text x="200" y="78" font-size="48" font-family="Arial" font-weight="bold" fill="white" text-anchor="middle">${t}</text></svg>`
  fs.writeFileSync(logos+'/logo-a.png',await sharp(Buffer.from(svg('ANDINA QA','#0f766e'))).png().toBuffer())
  fs.writeFileSync(logos+'/logo-b.svg',svg('BORAX QA','#9d174d'))
  const hash=await (req('bcryptjs')).hash(sec.usuario,10)
  const emp=[[1,'a','Minera Andina QA S.A.C.','/api/uploads/logos/logo-a.png','#0f766e','#b45309'],[2,'b','Bórax Ñandú QA S.A.','/api/uploads/logos/logo-b.svg','#9d174d','#1d4ed8'],[3,'c','Servicios Sin Logo QA E.I.R.L.',null,null,null]]
  for(const [n,l,r,logo,c1,c2] of emp) await c.query('insert into empresas(id,razon_social,ruc,subdominio,logo_url,color_primario,color_acento,actualizado_en) values($1,$2,$3,$4,$5,$6,$7,now())',[id(1,n),r,'2041800000'+n,'qa-ht22-'+l,logo,c1,c2])
  const u=async(g,n,nom,ape,usu,rol,e,tipo,doc)=>c.query(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password,activo,tipo_documento,numero_documento) values($1,$2,$3,$4,$5,$6,$7::"Rol",false,true,$8::"TipoDocumento",$9)`,[id(g,n),e&&id(1,e),nom,ape,usu,hash,rol,tipo||null,doc||null])
  await u(2,1,'Admin','A','admin.a','ADMINISTRADOR_EMPRESA',1); await u(2,2,'Admin','B','admin.b','ADMINISTRADOR_EMPRESA',2); await u(2,3,'Admin','C','admin.c','ADMINISTRADOR_EMPRESA',3)
  await u(2,4,'Sup','A','sup.a','SUPERVISOR',1); await u(2,5,'Super','QA','super.qa','SUPERADMIN',null)
  // trabajadores con nombre especial por caso
  const T=(n,nom,ape,tipo,doc,e=1)=>u(3,n,nom,ape,'trab'+n,'TRABAJADOR',e,tipo,doc)
  await T(1,'María José','Núñez Ibáñez','DNI','70000001'); await T(2,'Sin','Envío','DNI','70000002'); await T(3,'Identidad','Pendiente','DNI','70000003'); await T(4,'Identidad','Rechazada','DNI','70000004')
  await T(5,'Nota','Mínima','DNI','70000005'); await T(6,'Nota','Debajo','DNI','70000006'); await T(7,'Doble','Envío','DNI','70000007'); await T(8,'Ese Tres','Caído','DNI','70000008')
  await T(9,'Wojciech Łukasz','Đorđević Şahin','CE','001234567'); await T(10,'Sin','Documento',null,null)
  await T(11,'Maximiliano Bartolomé Constantino de los Ángeles Francisco Javier Sebastián Alejandro Wenceslao Maximiliano Bartolomé Co'.slice(0,120),'Montenegro de la Torre y Villavicencio Goicoechea Huamanchumo Quispehuanca Mamani Condorcanqui Montenegro de la Torre y V'.slice(0,120),'DNI','70000011')
  await T(12,'Luis','Logo SVG','DNI','70000012',2); await T(13,'Carla','Sin Logo','DNI','70000013',3); await T(14,'Sesión','Navegador','DNI','70000014'); await T(15,'Reactivada','Conserva','DNI','70000015'); await T(16,'Otra','Compañera','DNI','70000016'); await T(17,'Fecha','Lima','DNI','70000017'); await T(18,'Proceso','Caído','DNI','70000018'); await T(19,'Movil','Uno','DNI','70000019'); await T(20,'Movil','Dos','DNI','70000020')
  for(let i=101;i<=150;i++) await T(i,'Ráfaga',String(i),'DNI','7000'+String(i).padStart(4,'0'))
  // identidad: todos APROBADA salvo 2 (sin envío), 3 (pendiente) y 4 (rechazada)
  for(const r of (await c.query("select id,empresa_id,usuario from usuarios where rol='TRABAJADOR'")).rows){ const n=+r.usuario.slice(4); if(n===2) continue
    await c.query("insert into consentimientos_biometricos(usuario_id,empresa_id,version,texto) values($1,$2,$3,'qa')",[r.id,r.empresa_id,VC])
    await c.query(`insert into envios_identidad(empresa_id,usuario_id,version,anverso,reverso,selfie,estado,motivo_rechazo) values($1,$2,$5,'x','x','x',$3::"EstadoIdentidad",$4)`,[r.empresa_id,r.id,n===3?'PENDIENTE':n===4?'RECHAZADA':'APROBADA',n===4?'Foto borrosa':null,VC]) }
  await c.query('update envios_identidad e set version_datos=u.version_datos_identidad from usuarios u where u.id=e.usuario_id')
  await c.query(`insert into verificaciones_identidad(empresa_id,usuario_id,version,enviado_en,estado,verificado_por_id,nombre_verificado,tipo_documento_verificado,numero_documento_verificado) select e.empresa_id,e.usuario_id,e.version,e.enviado_en,'APROBADA',case e.empresa_id when $1 then $4::uuid when $2 then $5::uuid when $3 then $6::uuid end,u.nombres||' '||u.apellidos,u.tipo_documento,u.numero_documento from envios_identidad e join usuarios u on u.id=e.usuario_id where e.estado='APROBADA' on conflict do nothing`,[1,2,3].map(n=>id(1,n)).concat([1,2,3].map(n=>id(2,n))))
  // cursos: 1=10 preguntas mín 14 (A) · 2=título de 200 (A) · 3=3 preguntas mín 13 (A) · 4=curso de B · 5=curso de C
  const largo=('Procedimiento de bloqueo y etiquetado de energías peligrosas en plantas concentradoras, talleres de mantenimiento, subestaciones eléctricas y áreas de almacenamiento de sustancias químicas reguladas por la norma nacional vigente').slice(0,200)
  const cursos=[[1,1,'Bloqueo y etiquetado de energía (LOTO)',14,10],[2,1,largo,11,1],[3,1,'Señalización y tránsito',13,3],[4,2,'Trabajo en altura',11,1],[5,3,'Primeros auxilios',11,1]]
  for(const [n,e,t,min,np] of cursos){
    await c.query(`insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,nota_minima,intentos,estado,publicada_en) values($1,$2,$3,$4,'QA','Seguridad',10,$5,3,'PUBLISHED',now())`,[id(4,n),id(1,e),id(2,e),t,min])
    await c.query(`insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) values($1,$2,$3,$4,'DIAPOSITIVAS','Introducción',1,'{"texto":"Lee y continúa."}',now())`,[id(5,n),id(1,e),id(4,n),id(2,e)])
    for(let p=1;p<=np;p++) await c.query(`insert into preguntas(id,empresa_id,capacitacion_id,creado_por_id,tipo,enunciado,opciones,explicacion,orden,actualizado_en) values($1,$2,$3,$4,'VERDADERO_FALSO',$5,'[{"id":"v","texto":"Verdadero","correcta":true},{"id":"f","texto":"Falso","correcta":false}]','Porque sí.',$6,now())`,[id(6,n*100+p),id(1,e),id(4,n),id(2,e),'Pregunta '+p+' de prueba',p])
    await c.query(`insert into asignaciones_trabajador(empresa_id,capacitacion_id,usuario_id) select $1,$2,id from usuarios where rol='TRABAJADOR' and empresa_id=$1`,[id(1,e),id(4,n)])
  }
  // HT-22: sedes, áreas y alcance de supervisores para el reporte
  for(const [g,n,e,nom] of [[7,1,1,'Sede Lima'],[7,2,1,'Sede Cusco Ñawi'],[7,3,2,'Sede B']]) await c.query('insert into sedes(id,empresa_id,nombre) values($1,$2,$3)',[id(g,n),id(1,e),nom])
  for(const [g,n,e,nom] of [[8,1,1,'Operaciones'],[8,2,1,'Mantenimiento'],[8,3,2,'Área B']]) await c.query('insert into areas(id,empresa_id,nombre) values($1,$2,$3)',[id(g,n),id(1,e),nom])
  const zona=(desde,hasta,s,a)=>c.query("update usuarios set sede_id=$1,area_id=$2 where empresa_id=$3 and rol='TRABAJADOR' and substring(usuario from 5)::int between $4 and $5",[id(7,s),id(8,a),id(1,1),desde,hasta])
  await zona(1,20,1,1); await zona(101,125,2,2); await zona(126,150,2,1)
  await c.query('update usuarios set sede_id=$1,area_id=$2 where id=$3',[id(7,1),id(8,1),id(2,4)])
  await u(2,6,'Sup','Cusco','sup.cusco','SUPERVISOR',1); await c.query('update usuarios set sede_id=$1,area_id=$2 where id=$3',[id(7,2),id(8,2),id(2,6)])
  await u(2,7,'Sup','Sin Alcance','sup.sin','SUPERVISOR',1)
  console.log((await c.query('select rol,count(*)::int n from usuarios group by 1')).rows); await c.end()
})().catch(e=>{console.error(String(e.stdout||'')+String(e.stderr||e.message).replaceAll(base.password,'***'));process.exit(1)})
