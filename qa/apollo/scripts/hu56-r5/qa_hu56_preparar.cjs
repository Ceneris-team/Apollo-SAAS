// QA HU-56 (APO-256): base nueva apollo_hu56_r5 (contenedor apollo-qa-db), rol sin BYPASSRLS, dos empresas y cursos. CP-741: las migraciones se aplican en dos tramos, con 3 firmas asignadas antes de «maximo_dos_firmas». Secretos en _local.
const path=require('path'),fs=require('fs'),crypto=require('crypto'),{execSync}=require('child_process')
const api=path.resolve(__dirname,'../../../../apps/api'),L=path.resolve(__dirname,'../../_local/hu56-r5'),f=L+'/secretos.json'
const req=require('module').createRequire(api+'/package.json'); const {Client}=req('pg'),sharp=req('sharp')
const base=new URL(fs.readFileSync(api+'/.env','utf8').match(/^DATABASE_URL=["']?([^"'\r\n]+)/m)[1])
if(!['localhost','127.0.0.1'].includes(base.hostname)||base.port!=='5434') throw new Error('La base no es la QA local')
const id=n=>'56560000-0000-4000-8000-'+String(n).padStart(12,'0')
const migrar=(url,cfg)=>execSync('node_modules\\.bin\\prisma migrate deploy'+(cfg?` --config "${cfg}"`:''),{cwd:api,env:{...process.env,DATABASE_URL:url},encoding:'utf8'}).replaceAll(base.password,'***').split('\n').slice(-5).join('\n')
;(async()=>{
  const sec=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{rol:crypto.randomBytes(18).toString('hex'),usuario:'Qa1!'+crypto.randomBytes(9).toString('hex'),jwt:crypto.randomBytes(48).toString('hex')}
  let c=new Client({connectionString:base.href}); await c.connect()
  await c.query('drop database if exists apollo_hu56_r5 with (force)'); await c.query('create database apollo_hu56_r5')
  if(!(await c.query("select 1 from pg_roles where rolname='qa_hu56_r5_runtime'")).rowCount) await c.query('create role qa_hu56_r5_runtime')
  await c.query(`alter role qa_hu56_r5_runtime login password '${sec.rol}' nosuperuser nobypassrls`); await c.end()
  const admin=new URL(base.href); admin.pathname='/apollo_hu56_r5'; const run=new URL(admin.href); run.username='qa_hu56_r5_runtime'; run.password=sec.rol
  Object.assign(sec,{admin:admin.href,run:run.href}); fs.mkdirSync(L,{recursive:true}); fs.writeFileSync(f,JSON.stringify(sec))
  const previas=L+'/previas'; fs.rmSync(previas,{recursive:true,force:true}); fs.cpSync(api+'/prisma',previas,{recursive:true})
  for(const d of fs.readdirSync(previas+'/migrations')) if(/^\d/.test(d)&&d>='20261214170000_hu56') fs.rmSync(previas+'/migrations/'+d,{recursive:true})
  fs.writeFileSync(L+'/previas.config.mjs',`export default {schema:${JSON.stringify(previas+'/schema.prisma')},migrations:{path:${JSON.stringify(previas+'/migrations')}},datasource:{url:process.env.DATABASE_URL}}`)
  console.log('--- migraciones anteriores a hu56_maximo_dos_firmas\n'+migrar(admin.href,L+'/previas.config.mjs'))
  c=new Client({connectionString:admin.href}); await c.connect(); const hash=await req('bcryptjs').hash(sec.usuario,10)
  for(const [n,l,r] of [[1,'a','Minera Andina QA S.A.C.'],[2,'b','Bórax Ñandú QA S.A.']]) await c.query('insert into empresas(id,razon_social,ruc,subdominio,actualizado_en) values($1,$2,$3,$4,now())',[id(n),r,'2056560000'+n,'qa-hu56-'+l])
  for(const [n,e,nom] of [[11,1,'Lima'],[13,2,'Sede B']]) await c.query('insert into sedes(id,empresa_id,nombre) values($1,$2,$3)',[id(n),id(e),nom])
  const u=(n,nom,ape,usu,rol,e,s,doc)=>c.query(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password,activo,sede_id,tipo_documento,numero_documento) values($1,$2,$3,$4,$5,$6,$7::"Rol",false,true,$8,$9::"TipoDocumento",$10)`,[id(n),e&&id(e),nom,ape,usu,hash,rol,s?id(s):null,doc?'DNI':null,doc??null])
  await u(100,'Andrea','Admin Uno','admin.a','ADMINISTRADOR_EMPRESA',1); await u(101,'Beto','Admin B','admin.b','ADMINISTRADOR_EMPRESA',2); await u(102,'Sara','Supervisora Lima','sup.lima','SUPERVISOR',1,11); await u(105,'Super','QA','super.qa','SUPERADMIN',null)
  for(let i=1;i<=20;i++) await u(200+i,'Trabajador '+i,'Ficticio Lima','t'+String(i).padStart(3,'0'),'TRABAJADOR',1,11,String(70560000+i))
  for(let i=1;i<=3;i++) await u(300+i,'Trabajador B'+i,'Ficticio B','b'+String(i).padStart(3,'0'),'TRABAJADOR',2,13,String(70570000+i))
  const cursos=[[401,1,'Curso histórico con tres firmas'],[402,1,'Bloqueo y etiquetado'],[403,1,'Señalización y tránsito'],[404,1,'Primeros auxilios'],[405,1,'Trabajo en altura'],[406,1,'Espacios confinados'],[407,1,'Izaje de cargas'],[410,2,'Trabajo en altura B']]
  for(const [n,e,t] of cursos){ const ad=id(e===1?100:101)
    await c.query(`insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,nota_minima,intentos,estado,publicada_en) values($1,$2,$3,$4,'Ficticio','Seguridad',10,14,3,'PUBLISHED',now())`,[id(n),id(e),ad,t])
    await c.query(`insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) values($1,$2,$3,$4,'DIAPOSITIVAS','Introducción',1,'{"texto":"Lee y continúa."}',now())`,[id(n+100),id(e),id(n),ad])
    for(let p=1;p<=5;p++) await c.query(`insert into preguntas(id,empresa_id,capacitacion_id,creado_por_id,tipo,enunciado,opciones,explicacion,orden,actualizado_en) values($1,$2,$3,$4,'VERDADERO_FALSO',$5,'[{"id":"v","texto":"Verdadero","correcta":true},{"id":"f","texto":"Falso","correcta":false}]','Porque sí.',$6,now())`,[id(n*100+p),id(e),id(n),ad,`Pregunta ${p} de prueba`,p])
    await c.query(`insert into asignaciones_trabajador(empresa_id,capacitacion_id,usuario_id) select $1,$2,id from usuarios where rol='TRABAJADOR' and empresa_id=$1`,[id(e),id(n)]) }
  const img=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><path d="M10 70 C60 5 90 100 140 40 S240 20 290 60" fill="none" stroke="#335577" stroke-width="5"/></svg>')).png().toBuffer()
  for(let i=1;i<=3;i++){ await c.query('insert into firmas_certificado(id,empresa_id,nombre,cargo,imagen) values($1,$2,$3,$4,$5)',[id(20+i),id(1),'Histórico '+i,'Cargo '+i,img]); await c.query('insert into firmas_capacitacion(empresa_id,capacitacion_id,firma_id,orden) values($1,$2,$3,$4)',[id(1),id(401),id(20+i),i]) }
  const foto=async m=>console.log(m,JSON.stringify((await c.query(`select (select count(*)::int from firmas_certificado) catalogo,(select json_agg(json_build_object('orden',fc.orden,'nombre',f.nombre) order by orden) from firmas_capacitacion fc join firmas_certificado f on f.id=fc.firma_id where capacitacion_id='${id(401)}') asignadas`)).rows[0]))
  await foto('CP-741 antes de migrar:')
  for(let i=1;i<=2;i++) console.log(`--- prisma migrate deploy completo (${i} de 2)\n`+migrar(admin.href))
  await foto('CP-741 después de migrar:')
  const {versionConsentimiento:v,textoConsentimiento:tx}=require(api+'/dist/auth/consentimiento-biometrico.js')
  for(const r of (await c.query("select id,empresa_id from usuarios where rol='TRABAJADOR'")).rows){ await c.query('insert into consentimientos_biometricos(usuario_id,empresa_id,version,texto) values($1,$2,$3,$4)',[r.id,r.empresa_id,v,tx]); await c.query(`insert into envios_identidad(empresa_id,usuario_id,version,anverso,reverso,selfie,estado) values($1,$2,$3,'x','x','x','APROBADA')`,[r.empresa_id,r.id,v]) }
  await c.query('grant usage on schema public to qa_hu56_r5_runtime; grant select,insert,update,delete on all tables in schema public to qa_hu56_r5_runtime; grant usage,select on all sequences in schema public to qa_hu56_r5_runtime; grant execute on all functions in schema public to qa_hu56_r5_runtime'); await c.end()
})().catch(e=>{console.error((String(e.stdout||'')+String(e.stderr||'')+e.message).replaceAll(base.password,'***'));process.exit(1)})


