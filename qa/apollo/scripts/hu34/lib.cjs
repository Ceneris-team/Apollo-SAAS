// QA HU-34 (APO-160): cada prueba crea su propia empresa sobre la base temporal (basado en la lib de HU-32).
const crypto=require('crypto'),R=require('path').resolve(__dirname,'../../../..'),req=require('module').createRequire(R+'/apps/api/package.json')
const {Client}=req('pg'),sharp=req('sharp'),sec=require(process.env.QA_TMP+'/hu34.json')
const API='http://127.0.0.1:3134',db=new Client({connectionString:sec.admin});let con,hash
const sql=async(q,p)=>{con??=db.connect();await con;return(await db.query(q,p)).rows}
const cerrar=()=>con&&db.end()
const sesion=async(usuario,subdominio)=>{const r=await fetch(API+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({usuario,password:sec.clave,...(subdominio?{subdominio}:{})})});if(!r.ok)throw Error('login '+usuario+' '+r.status);return r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')}
const pide=async(k,m,u,b)=>{const t0=Date.now(),r=await fetch(API+'/api'+u,{method:m,headers:{...(b===undefined?{}:{'content-type':'application/json'}),...(k?{cookie:k}:{})},body:b===undefined?undefined:typeof b==='string'?b:JSON.stringify(b)});const t=await r.text();let j;try{j=JSON.parse(t)}catch{j=t}return{s:r.status,j,h:r.headers,ms:Date.now()-t0,n:t.length}}
async function empresa(roles=['admin','sup']){hash??=(await sql("select password_hash h from usuarios where usuario='super.qa'"))[0].h
 const id=crypto.randomUUID(),x=id.slice(0,8),sub='qa-hu34-'+x,U={},K={},ROL={admin:'ADMINISTRADOR_EMPRESA',sup:'SUPERVISOR',sup2:'SUPERVISOR',trab:'TRABAJADOR'}
 await sql("insert into empresas(id,razon_social,ruc,subdominio,actualizado_en) values($1,$2,$3,$4,now())",[id,'QA HU34 '+x,'20'+String(parseInt(x,16)%1e9).padStart(9,'0'),sub])
 for(const r of roles){U[r]=crypto.randomUUID();await sql(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password) values($1,$2,$3,'QA Ficticio',$4,$5,$6::"Rol",false)`,[U[r],id,r,r+'.'+x,hash,ROL[r]])}
 for(const r of roles)K[r]=await sesion(r+'.'+x,sub)
 return{id,x,sub,U,K,usuario:r=>r+'.'+x}}
const cfg={pointsPerHit:1,passingScore:1,requireCompletion:true}
const orden=esp=>({templateId:'drag_drop_blocks',version:'1.0',espaciosImagen:esp,config:cfg,data:{steps:[1,2,3].map(i=>({id:'s'+i,texto:'Paso '+i,explanation:'Porque sí.'}))}})
const op=(...x)=>x.map((texto,i)=>({id:'o'+(i+1),texto})),it=(id,texto,ids,ok)=>({id,texto,opcionesIds:ids,correctaId:ok,explanation:'Porque sí.'}),sel=(t,data)=>esp=>({templateId:t,version:'1.0',espaciosImagen:esp,config:cfg,data})
const plantillas={drag_drop_blocks:orden,
 classify_blocks:sel('classify_blocks',{opciones:op('Seguro','Inseguro'),items:[it('i1','Casco puesto',['o1','o2'],'o1'),it('i2','Cable pelado',['o1','o2'],'o2'),it('i3','Guantes puestos',['o1','o2'],'o1'),it('i4','Piso mojado',['o1','o2'],'o2')]}),
 match_pairs:sel('match_pairs',{opciones:op('Cabeza','Manos','Pies'),items:[it('i1','Casco',['o1','o2','o3'],'o1'),it('i2','Guantes',['o1','o2','o3'],'o2'),it('i3','Botas',['o1','o2','o3'],'o3')]}),
 true_false:sel('true_false',{segundos:20,opciones:op('Verdadero','Falso'),items:[1,2,3,4,5].map(n=>it('i'+n,'Afirmación '+n+' sobre el bloqueo.',['o1','o2'],'o1'))}),
 decision_scenario:sel('decision_scenario',{opciones:[{id:'o1',texto:'Reportar',consecuencia:'Se evita el accidente.'},{id:'o2',texto:'Usarlo',consecuencia:'Hay riesgo.'}],items:[it('i1','Ves un enchufe roto.',['o1','o2'],'o1')]})}
const E=(...d)=>d.map((descripcion,i)=>({id:'foto-'+(i+1),descripcion}))
async function curso(e,esp,{autor='sup',plantilla='drag_drop_blocks',titulo='Seguridad en planta'}={}){const c=crypto.randomUUID(),p=crypto.randomUUID()
 await sql(`insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos,estado) values($1,$2,$3,$4,'Curso QA','SST',30,3,'DRAFT')`,[c,e.id,e.U[autor],titulo])
 await sql(`insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) values($1,$2,$3,$4,'JUEGO','Juego de seguridad',1,'{}',now())`,[p,e.id,c,e.U[autor]])
 const g=await pide(e.K[autor],'PUT',`/capacitaciones/${c}/capsulas/${p}/juego/borrador`,plantillas[plantilla](esp));if(g.s!==200)throw Error(JSON.stringify(g.j));return{c,p,rev:g.j.id}}
let color=0
const foto=async t=>{const h=(color+=47)%360;const l=t.length>16?[t.slice(0,t.lastIndexOf(' ',16)+1||16),t.slice(t.lastIndexOf(' ',16)+1||16)]:[t];return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="hsl(${h},55%,42%)"/><circle cx="${Math.random()*800|0}" cy="${Math.random()*150|0}" r="${60+Math.random()*40|0}" fill="hsl(${(h+40)%360},70%,60%)"/>${l.map((x,i)=>`<text x="400" y="${330+i*85}" font-family="Arial" font-weight="bold" font-size="74" fill="#fff" text-anchor="middle">${x.trim()}</text>`).join('')}</svg>`)).jpeg().toBuffer()}
async function subir(k,c,p,e,buf,nombre='IMG_2041.jpg'){const f=new FormData();f.append('imagen',new Blob([buf],{type:'image/jpeg'}),nombre);const r=await fetch(`${API}/api/capacitaciones/${c}/imagenes-juegos/${p}/${e}`,{method:'POST',headers:{cookie:k},body:f});return{s:r.status,j:await r.json()}}
// Llena el banco por el camino real: un juego por cada 5 fotos y se sube una a cada espacio (etiquetas puestas por la app).
async function llenar(e,fotos,k='sup'){const r=[];for(const [d,rotulo,nombre] of fotos){const x=await curso(e,E(d),{autor:k,titulo:'Origen de fotos'});const s=await subir(e.K[k],x.c,x.p,'foto-1',await foto(rotulo??d.slice(0,20)),nombre);if(s.s!==201)throw Error(JSON.stringify(s.j));r.push({...s.j.imagen,d,...x})}return r}
const sugerir=(k,q,limite=6)=>pide(k,'GET','/imagenes-banco?'+new URLSearchParams({...(q?{q}:{}),limite}))
const asignar=(k,{c,p},e,imagenId)=>pide(k,'POST',`/capacitaciones/${c}/imagenes-juegos/${p}/${e}/banco`,{imagenId})
const lista=async(k,{c})=>(await pide(k,'GET',`/capacitaciones/${c}/imagenes-juegos`)).j.imagenes
const banco=async e=>(await sql('select count(*)::int n from imagenes_banco where empresa_id=$1',[e.id]))[0].n
async function publicar(e,{c,p}){await sql(`update juegos_revisiones set estado='PUBLISHED',publicado_en=now(),publicado_por_id=$2 where capsula_id=$1`,[p,e.U.admin]);await sql(`update capacitaciones set estado='PUBLISHED' where id=$1`,[c]);await sql('insert into asignaciones_trabajador(empresa_id,capacitacion_id,usuario_id) values($1,$2,$3)',[e.id,c,e.U.trab])}
// 12 fotos de una empresa real: 6 de extintores/incendio y 6 de otros temas
const DOCE=[['Extintor de polvo químico seco colgado en la pared','EXTINTOR PQS'],['Casco de seguridad con barbiquejo','CASCO'],['Señal de ubicación del extintor','SEÑAL EXTINTOR'],['Guantes dieléctricos clase 2','GUANTES'],['Revisión mensual de la tarjeta del extintor','TARJETA EXTINTOR'],['Botas con punta de acero','BOTAS'],['Extintor de CO2 junto al tablero eléctrico','EXTINTOR CO2'],['Arnés de cuerpo completo en andamio','ARNÉS'],['Manómetro del extintor en zona verde','MANÓMETRO'],['Montacargas en almacén','MONTACARGAS'],['Gabinete contra incendio con extintor y manguera','GABINETE'],['Lentes de protección claros','LENTES']]
// Descripciones con la forma que pide el prompt de la app: qué debe verse y en qué parte del juego se usa
const COMO_IA=['Foto de guantes dieléctricos; se usa en el paso de protección.','Foto de una escalera de tijera; se usa en el paso de acceso.','Foto de un arnés colgado; se usa en el paso de altura.','Foto de botas con punta de acero; se usa en el paso de ingreso.','Foto de lentes claros; se usa en el paso de limpieza.','Foto de un montacargas; se usa en el paso de traslado.','Foto de una manguera enrollada; se usa en el paso de cierre.']
module.exports={COMO_IA,sec,sql,cerrar,sesion,pide,empresa,curso,plantillas,E,foto,subir,llenar,sugerir,asignar,lista,banco,publicar,DOCE,API,sharp}
// --- propio de HU-34
const texto=(k,{c,p},e)=>pide(k,'POST',`/capacitaciones/${c}/imagenes-juegos/${p}/${e}/solo-texto`)
const juegoDe=async(k,{c,p})=>(await pide(k,'GET',`/capacitaciones/${c}/capsulas/${p}/juego`)).j
const guion=(...g)=>{const d=process.env.QA_TMP+'/reg/nube/';require('fs').writeFileSync(d+'guion.json',JSON.stringify(g));require('fs').writeFileSync(d+'llamadas.jsonl','')}
const jugar=(k,{c,p})=>pide(k,'GET',`/mis-capacitaciones/${c}/capsulas/${p}/juego`)
// Asigna al trabajador para que el curso tenga destinatario
const asignarTrab=(e,x)=>sql('insert into asignaciones_trabajador(empresa_id,capacitacion_id,usuario_id) values($1,$2,$3)',[e.id,x.c,e.U.trab])
Object.assign(module.exports,{texto,juegoDe,guion,jugar,asignarTrab})
