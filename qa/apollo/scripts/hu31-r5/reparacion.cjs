// CP-1147 (DEF-227) · script reparar-referencias-hu31.sql de c4c3864f sobre una base que ya recibió una versión antigua. Uso: node reparacion.cjs CP-1147 52a7e7cd|7b0e3f75
// Basado en CP-1122 y CP-1123 (DEF-227) · variantes de la migración 20261224103000. Uso: node migracion_variantes.cjs CP-1122|CP-1123
const R='C:/Proyectos/APOLO/Apollo-SAAS',A=R+'/apps/api',fs=require('fs'),path=require('path'),crypto=require('crypto'),{execFileSync}=require('child_process'),req=require('module').createRequire(A+'/package.json'),{Client}=req('pg'),sec=require('./secretos.json')
const modo=process.argv[2],V=process.argv[3]||'52a7e7cd',MIG='20261224103000_hu31_unique_imagen_banco_sha256',DB='apollo_hu31_r5_'+modo.replace('-','').toLowerCase()+'_'+V,D=A+'/prisma/migrations/',uid=()=>crypto.randomUUID()
const tapa=s=>String(s).replaceAll(new URL(sec.admin).password,'***')
;(async()=>{let c=new Client({connectionString:sec.admin});await c.connect();await c.query(`drop database if exists ${DB} with (force)`);await c.query(`create database ${DB}`);await c.end()
 const u=new URL(sec.admin);u.pathname='/'+DB;c=new Client({connectionString:u.href});await c.connect();const q=async(t,p)=>(await c.query(t,p)).rows
 const tmp=path.join(__dirname,'mig-'+modo+V);fs.rmSync(tmp,{recursive:true,force:true});fs.mkdirSync(tmp+'/migrations',{recursive:true});fs.copyFileSync(A+'/prisma/schema.prisma',tmp+'/schema.prisma');fs.copyFileSync(D+'migration_lock.toml',tmp+'/migrations/migration_lock.toml')
 for(const m of fs.readdirSync(D).filter(x=>/^\d/.test(x)&&x<MIG))fs.cpSync(D+m,tmp+'/migrations/'+m,{recursive:true})
 fs.writeFileSync(tmp+'/prisma.config.mjs',`export default {schema:${JSON.stringify(tmp+'/schema.prisma')},migrations:{path:${JSON.stringify(tmp+'/migrations')}},datasource:{url:process.env.DATABASE_URL}}`)
 const migrar=cfg=>{const s=execFileSync(process.execPath,[req.resolve('prisma/build/index.js'),'migrate','deploy',...(cfg?['--config',cfg]:[])],{cwd:A,env:{...process.env,DATABASE_URL:u.href,PRISMA_HIDE_UPDATE_MESSAGE:'1'},encoding:'utf8',stdio:'pipe'});return s.split('\n').map(x=>x.trim()).filter(x=>/applied|pending|modified|checksum/i.test(x)).join(' | ')}
 console.log('esquema anterior a 20261224103000:',migrar(tmp+'/prisma.config.mjs'))
 const E={A:uid(),B:uid()},U={},K={};for(const [k,n] of [['A',1],['B',2]]){U[k]=uid();K[k]=uid();await q("insert into empresas(id,razon_social,ruc,subdominio,actualizado_en) values($1,$2,$3,$4,now())",[E[k],'QA '+k,'2031310010'+n,'qa-mig-'+k.toLowerCase()]);await q("insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password) values($1,$2,'sup','QA',$3,'x','SUPERVISOR',false)",[U[k],E[k],'sup.'+k]);await q("insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos,estado) values($1,$2,$3,'Curso','x','SST',30,3,'PUBLISHED')",[K[k],E[k],U[k]])}
 let t=0;const foto=async(k,sha)=>{const id=uid();await q("insert into imagenes_banco(id,empresa_id,subido_por_id,nombre_original,descripcion,ancho,alto,bytes,sha256,contenido,creado_en) values($1,$2,$3,'x.jpg','Extintor',960,720,1,$4,'x',now()+($5||' min')::interval)",[id,E[k],U[k],sha.repeat(64),String(t++)]);return id}
 const url=(id,m)=>'/api/imagenes-banco/'+id+(m?'?tamano=movil':'')
 const a1=await foto('A','a'),a2=await foto('A','a'),a3=await foto('A','a'),ax=await foto('A','c'),b1=await foto('B','a'),b2=await foto('B','a')
 const J=[];const juego=async(n,k,estado,assets,final)=>{const p=uid(),r=uid(),cont={templateId:'drag_drop_blocks',version:'1.0',espaciosImagen:Object.keys(assets).map(id=>({id,descripcion:'Descripción con «comillas», tilde y \\ barra'})),assets,data:{steps:[{id:'s1',texto:'Paso 100 % seguro',explanation:'Porque sí.'}]}};await q("insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) values($1,$2,$3,$4,'JUEGO',$5,$6,'{}',now())",[p,E[k],K[k],U[k],n,J.length+1]);const pub=estado==='PUBLISHED';await q(`insert into juegos_revisiones(id,capsula_id,empresa_id,estado,contenido,publicado_en,publicado_por_id) values($1,$2,$3,$4::"EstadoJuegoRevision",$5,$6,$7)`,[r,p,E[k],estado,JSON.stringify(cont),pub?new Date():null,pub?U[k]:null]);J.push({n,k,r,cont,final:{...cont,assets:final}})}
 await juego('publicado, 2.ª copia','A','PUBLISHED',{f1:url(a2)},{f1:url(a1)})
 await juego('borrador, 3.ª copia','A','DRAFT',{f1:url(a3)},{f1:url(a1)})
 await juego('en revisión, 2.ª copia','A','IN_REVIEW',{f1:url(a2)},{f1:url(a1)})
 await juego('dos espacios, dos copias','A','PUBLISHED',{f1:url(a1),f2:url(a2)},{f1:url(a1),f2:url(a1)})
 await juego('copia con ?tamano=movil','A','PUBLISHED',{f1:url(a2,1)},{f1:url(a1,1)})
 await juego('foto sin repetir (control)','A','PUBLISHED',{f1:url(ax)},{f1:url(ax)})
 await juego('empresa B, 2.ª copia','B','PUBLISHED',{f1:url(b2)},{f1:url(b1)})
 const sinResp=uid();await juego('foto que no está en el respaldo','A','PUBLISHED',{f1:url(sinResp)},{f1:url(sinResp)});if(V==='52a7e7cd')await juego('empresa B que cita una copia borrada de A','B','PUBLISHED',{f1:url(a2)},{f1:url(a2)})
 const orden=o=>o&&typeof o==='object'&&!Array.isArray(o)?Object.fromEntries(Object.keys(o).sort().map(k=>[k,orden(o[k])])):Array.isArray(o)?o.map(orden):o
 const revisar=async tit=>{let mal=0;console.log('--',tit);for(const j of J){const [{contenido:x}]=await q('select contenido from juegos_revisiones where id=$1',[j.r]);let rota=0;for(const v of Object.values(x.assets))if(!(await q('select 1 from imagenes_banco where id=$1 and empresa_id=$2',[v.split('/').pop().split('?')[0],E[j.k]])).length)rota++;const igual=JSON.stringify(orden(x))===JSON.stringify(orden(j.final));if(rota||(modo==='CP-1122'&&!igual))mal++;console.log('  '+j.n+':',rota?'FOTO ROTA':'su foto existe',modo==='CP-1122'?(igual?'· resto del juego sin cambios':'· CONTENIDO DISTINTO'):'')}
  const n=await q('select empresa_id e,count(*)::int n from imagenes_banco group by 1');console.log('  fotos en el banco: A',n.find(x=>x.e===E.A).n,'· B',n.find(x=>x.e===E.B).n);return mal}
 const N='apollo-qa-db',dir='/tmp/'+DB,dk=(...a)=>execFileSync('docker',a,{encoding:'utf8',stdio:'pipe',env:{...process.env,MSYS_NO_PATHCONV:'1'}})
 const usr=decodeURIComponent(u.username),psql=(db,...a)=>{try{return dk('exec','-e','PGPASSWORD='+decodeURIComponent(u.password),'-w',dir,N,'sh','-c','psql -h 127.0.0.1 -U "$0" -d "$1" "${@:2}" 2>&1'.replace('"${@:2}"',a.map(x=>"'"+x+"'").join(' ')),usr,db)}catch(e){return'SALIDA '+e.status+': '+e.stdout}}
 dk('exec',N,'sh','-c','rm -rf '+dir+'; mkdir -p '+dir)
 const foto2=async()=>JSON.stringify(await q('select id,contenido from juegos_revisiones order by id'))
 fs.writeFileSync(tmp+'/r.sql',execFileSync('git',['-C',R,'show','c4c3864f:apps/api/scripts/reparar-referencias-hu31.sql']));dk('cp',tmp+'/r.sql',N+':'+dir+'/r.sql')
 console.log('sin respaldo, el script se detiene:',psql(DB,'-v','aplicar=true','-f','r.sql').split('\n').filter(x=>/SALIDA|error|No such/i.test(x)).join(' | '))
 console.log('respaldo previo:',psql(DB,'-c',"\\copy (SELECT empresa_id, id, sha256 FROM imagenes_banco) TO hu31-imagenes-respaldo.csv WITH (FORMAT csv, HEADER true)").trim())
 fs.mkdirSync(tmp+'/migrations/'+MIG);fs.writeFileSync(tmp+'/migrations/'+MIG+'/migration.sql',execFileSync('git',['-C',R,'show',V+':apps/api/prisma/migrations/'+MIG+'/migration.sql']))
 console.log('versión antigua de la migración ('+V+'):',migrar(tmp+'/prisma.config.mjs'));console.log('actualizar a dev e620853:',migrar())
 const ver=async tit=>{console.log('--',tit);let rotas=0,dif=0;for(const j of J){const [{contenido:x}]=await q('select contenido from juegos_revisiones where id=$1',[j.r]);let r=0;for(const v of Object.values(x.assets))if(!(await q('select 1 from imagenes_banco where id=$1 and empresa_id=$2',[v.split('/').pop().split('?')[0],E[j.k]])).length)r++;const ig=JSON.stringify(orden(x))===JSON.stringify(orden(j.final));rotas+=!!r;dif+=!ig;console.log('  '+j.n+':',r?'FOTO ROTA':'su foto existe','·',ig?'contenido esperado':'contenido aún sin reparar')}return{rotas,dif}}
 const lim=x=>x.split('\n').filter(l=>/NOTICE|^ +\d+$|COMMIT|ROLLBACK|ERROR|SALIDA/.test(l)).map(l=>l.trim()).join(' | ')
 const r0=await ver('antes del script (sigue igual tras actualizar a dev)'),a0=await foto2()
 console.log('script sin aplicar:',lim(psql(DB,'-f','r.sql')));const seco=a0===await foto2();console.log('  no cambió nada:',seco)
 console.log('script con aplicar=true:',lim(psql(DB,'-v','aplicar=true','-f','r.sql')));const r1=await ver('después del script'),a1b=await foto2()
 console.log('segunda pasada:',lim(psql(DB,'-v','aplicar=true','-f','r.sql')));const idem=a1b===await foto2();console.log('  no cambió nada:',idem)
 // cuenta sin visibilidad de todas las empresas (rol de la API)
 const ru=new URL(sec.run);await q(`grant usage on schema public to ${ru.username}`);await q(`grant all on imagenes_banco,juegos_revisiones to ${ru.username}`);await q("update juegos_revisiones set contenido=$2 where id=$1",[J[0].r,JSON.stringify(J[0].cont)])
 const sinRls=(()=>{try{return dk('exec','-e','PGPASSWORD='+decodeURIComponent(ru.password),'-w',dir,N,'sh','-c','psql -h 127.0.0.1 -U '+ru.username+' -d '+DB+' -v aplicar=true -f r.sql 2>&1')}catch(e){return'SALIDA '+e.status+': '+e.stdout}})()
 console.log('con el rol de la API (no ve las empresas) y un juego roto a propósito:',lim(sinRls))
 dk('exec',N,'rm','-rf',dir);const ok=seco&&idem&&r1.dif===0&&r1.rotas===(V==='52a7e7cd'?2:1)
 console.log('resultado:',ok?'el script repara los '+(r0.rotas-r1.rotas)+' juegos con respaldo y deja sin tocar los controles':'REVISAR',JSON.stringify({r0,r1}));await c.end();fs.rmSync(tmp,{recursive:true});process.exit(ok?0:1)})().catch(e=>{console.error(tapa(e.stderr||e.stack));process.exit(2)})
