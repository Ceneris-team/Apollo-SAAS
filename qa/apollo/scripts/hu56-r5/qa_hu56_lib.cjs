// QA HU-56 · utilidades: sesión, firmas ficticias, cierre real de cursos, PDF y base.
const path=require('path'),fs=require('fs'),{execFileSync}=require('child_process'),req=require('module').createRequire(path.resolve(__dirname,'../../../../apps/api/package.json'))
const sharp=req('sharp'),{Client}=req('pg'),K=+(process.env.HU56_K??0),sec={...require('../../_local/hu56-r5/secretos.json')},API=`http://localhost:${3156+K}/api`; if(K) sec.admin=sec.admin.replace('/apollo_hu56_r5','/apollo_hu56_r5_k'+K); const _=0
const id=n=>'56560000-0000-4000-8000-'+String(n).padStart(12,'0')
const num=u=>u[0]==='t'?200+ +u.slice(1):300+ +u.slice(1), real=u=>/^[tb]\d+$/.test(u)?u[0]+u.slice(1).padStart(3,'0'):u, sub=u=>u==='super.qa'?undefined:/^b\d|\.b$/.test(u)?'qa-hu56-b':'qa-hu56-a'
const cookies={}; const ses=u=>cookies[u]??=(async()=>{const r=await fetch(API+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({subdominio:sub(u),usuario:real(u),password:sec.usuario})}); if(!r.ok) throw new Error(`login ${u}: ${r.status} ${await r.text()}`); return r.headers.getSetCookie().find(c=>c.startsWith('apollo_access=')).split(';')[0]})()
async function pedir(u,metodo,ruta,json){const form=json instanceof FormData; const r=await fetch(API+ruta,{method:metodo,headers:{...(u&&{cookie:await ses(u)}),...(json!==undefined&&!form&&{'content-type':'application/json'})},body:form?json:json!==undefined?JSON.stringify(json):undefined}); const buf=Buffer.from(await r.arrayBuffer()); let c; try{c=JSON.parse(buf.toString())}catch{c=buf.toString('latin1')} return {status:r.status,cuerpo:c,buf,tipo:r.headers.get('content-type')}}
async function sql(q,v){const c=new Client({connectionString:sec.admin});await c.connect();try{return (await c.query(q,v)).rows}finally{await c.end()}}
/** Trazo manuscrito ficticio sobre fondo transparente; el color identifica a la firma dentro del PDF. */
const trazo=(t,color='#123a8c',tipo='png')=>{const s=sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="170"><path d="M20 120 C90 10 130 170 190 70 S300 20 340 110 S430 90 465 60" fill="none" stroke="${color}" stroke-width="7"/><text x="60" y="158" font-size="30" font-style="italic" font-family="Georgia" fill="${color}">${t}</text></svg>`)); return tipo==='png'?s.png().toBuffer():s.flatten({background:'#fff'}).toFormat(tipo).toBuffer()}
const form=(campos,archivo,nombre='firma.png',type='image/png')=>{const f=new FormData(); for(const [k,v] of Object.entries(campos)) if(v!==undefined) f.append(k,v); if(archivo) f.append('imagen',new Blob([archivo],{type}),nombre); return f}
const crear=async(u,nombre,cargo,img,q='')=>pedir(u,'POST','/firmas'+q,form({nombre,cargo},img??await trazo(nombre)))
const catalogo=async(u='admin.a',q='')=>(await pedir(u,'GET','/firmas'+q)).cuerpo
const asignar=(u,curso,firmaIds,q='')=>pedir(u,'PUT',`/capacitaciones/${id(curso)}/configuracion-certificado${q}`,{fechaLimite:null,firmaIds})
const asignadas=async curso=>(await sql('select firma_id id from firmas_capacitacion where capacitacion_id=$1 order by orden',[id(curso)])).map(x=>x.id)
const subir=async(u,img)=>(await pedir(u,'POST','/configuracion-certificado/firmas',form({},img))).cuerpo.sha256
const predeterminar=(u,firmantes)=>pedir(u,'PUT','/configuracion-certificado/firmantes',{firmaIds:firmantes})
const predeterminados=async(u='admin.a')=>(await pedir(u,'GET','/configuracion-certificado/firmantes')).cuerpo.firmaIds
async function finalizar(u,curso,buenas=5){ const [c]=await sql('select version_capsulas vc,version_preguntas vp from capacitaciones where id=$1',[id(curso)]); const ps=await sql('select id from preguntas where capacitacion_id=$1 order by orden',[id(curso)])
  const version=`${c.vc}:${c.vp}`; const av=await pedir(u,'PUT',`/mis-capacitaciones/${id(curso)}/avance`,{version,completadas:[id(curso+100)],respuestas:{},posiciones:{}}); if(av.status!==200) throw Error(JSON.stringify(av.cuerpo)); const ex=await pedir(u,'POST',`/mis-capacitaciones/${id(curso)}/examen`); if(ex.status!==200) throw Error(JSON.stringify(ex.cuerpo)); return pedir(u,'POST',`/mis-capacitaciones/${id(curso)}/finalizar`,{version,secciones:[id(curso+100)],respuestas:Object.fromEntries(ex.cuerpo.preguntas.map((p,i)=>[p.id,[i<buenas?'v':'f']]))}) }
const certificado=async codigo=>(await sql('select * from certificados where codigo=$1',[codigo]))[0]
/** Espera el PDF real, lo guarda y devuelve su texto y sus imágenes. */
async function pdf(u,codigo,nombre){ let r; for(let i=0;i<75;i++){ r=await pedir(u,'GET',`/certificados/${codigo}/pdf`); if(r.status===200) break; await new Promise(z=>setTimeout(z,1000)) } if(r.status!==200) throw new Error('PDF '+r.status+JSON.stringify(r.cuerpo)); return leerPdf(r.buf,nombre) }
function leerPdf(buf,nombre){ const d=path.resolve(__dirname,'../../_local/hu56-r5/pdf'); fs.mkdirSync(d,{recursive:true}); const f=`${d}/${nombre}.pdf`; fs.writeFileSync(f,buf); const texto=execFileSync('pdftotext',['-enc','UTF-8','-layout',f,'-'],{encoding:'utf8'}).replace(/\s+/g,' ').normalize('NFC'); const imagenes=execFileSync('pdfimages',['-list',f],{encoding:'utf8'}).split('\n').slice(2).filter(l=>/^\s*\d+\s+\d+\s+image\s/.test(l)).length; return {buf,texto,imagenes,archivo:f} }
module.exports={id,num,real,ses,pedir,sql,sharp,trazo,form,crear,catalogo,asignar,asignadas,subir,predeterminar,predeterminados,finalizar,certificado,pdf,leerPdf,sec,API}



