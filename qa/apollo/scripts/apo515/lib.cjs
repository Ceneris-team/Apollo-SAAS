// QA APO-515: ayudas comunes. Cada pestaña es una Page del mismo contexto: comparte cookies y NO comparte sessionStorage.
const path=require('path'),R=path.resolve(__dirname,'../../../..'),req=require('module').createRequire(R+'/apps/api/package.json')
const {Client}=req('pg'),sec=require(process.env.QA_TMP+'/apo515.json')
const EV=process.env.QA_EV||path.resolve(__dirname,'../../03_Evidencias/HU19/APO-515_R1-1dd323ef')
const sql=async(q,p)=>{const c=new Client({connectionString:sec.admin});await c.connect();try{return(await c.query(q,p)).rows}finally{await c.end()}}
const SUB={'admin.b':'qa-apo515-b','admin.s':'qa-apo515-susp'}
const cred=u=>({usuario:u,password:sec.clave,subdominio:SUB[u]??'qa-apo515-a'})
// Inicia sesión sin pasar por ninguna pestaña: toda pestaña que se abra después está «vacía», como al pegar la URL.
const entrar=async(ctx,u)=>{const r=await ctx.request.post('/api/auth/login',{data:cred(u)});if(!r.ok())throw Error(`login ${u} ${r.status()}`);return r.json()}
// A los 5 min el navegador descarta apollo_access (Max-Age=300) y conserva apollo_refresh (30 min): se reproduce borrando solo la primera.
const vencerAcceso=ctx=>ctx.clearCookies({name:'apollo_access'})
const PROHIBIDO=/No tienes permiso|No se pudo verificar tu sesión/
// Anota cada texto que llega a mostrarse, aunque dure un instante y luego la página cambie.
async function vigilar(ctx){const vistos=[];await ctx.exposeFunction('qaVisto',(ruta,t)=>vistos.push(`${ruta} → ${t}`))
  await ctx.addInitScript(()=>{const re=/No tienes permiso[^.]*\.|No se pudo verificar tu sesión|Verificando tu sesión|Inicia sesión para ver tu certificado/g;const ya=new Set()
    const mirar=()=>{for(const m of (document.body?.innerText??'').match(re)??[])if(!ya.has(m)){ya.add(m);window.qaVisto(location.pathname,m)}}
    new MutationObserver(mirar).observe(document,{childList:true,subtree:true,characterData:true})})
  return{vistos,malos:()=>vistos.filter(v=>PROHIBIDO.test(v))}}
const c=sec.curso
const CURSO=e=>({cápsulas:`/${e}/capacitaciones/${c}/capsulas`,materiales:`/${e}/capacitaciones/${c}/materiales`,recorrido:`/${e}/capacitaciones/${c}/recorrido`,capacitaciones:`/${e}/capacitaciones`})
const RESTO=e=>({imágenes:`/${e}/capacitaciones/${c}/imagenes`,preguntas:`/${e}/capacitaciones/${c}/preguntas`,nota:`/${e}/capacitaciones/${c}/nota`,revisión:`/${e}/capacitaciones/${c}/revision`,'vista previa':`/${e}/capacitaciones/${c}/vista-previa`,...(e==='admin'?{resultados:`/admin/capacitaciones/${c}/resultados`,'matriz de puestos':'/admin/capacitaciones/matriz-puestos',usuarios:'/admin/usuarios',firmas:'/admin/firmas',certificado:'/admin/certificado',inicio:'/admin'}:{equipo:'/supervisor/equipo',archivos:'/supervisor/archivos',inicio:'/supervisor'})})
const ruta=p=>new URL(p.url()).pathname
module.exports={sec,EV,sql,cred,entrar,vencerAcceso,vigilar,CURSO,RESTO,ruta,TITULO:'Trabajo en altura QA'}
