const {req,curso}=require('./qa_hu12_lib_r4.cjs');(async()=>{
for(const [n,u] of [['web','http://127.0.0.1:5213/'],['api','http://127.0.0.1:3112/api/']])console.log('SMOKE',n,(await fetch(u)).status);
for(const p of ['/capacitaciones','/espacios/reportes'])console.log('SMOKE sup.ambos',p,(await req('sup.ambos','GET',p)).status);
const c=await curso('sup.ambos','Sanity HU12 R4',2);
let r=await req('sup.ambos','PATCH',c.base,{titulo:'Sanity HU12 R4 corregida'});console.log('SANITY solo título',r.status,JSON.stringify(r.body));
r=await req('sup.ambos','PATCH',c.base,{duracionMinutos:0});console.log('SANITY duración 0',r.status,JSON.stringify(r.body));
r=await req('sup.ambos','POST',c.base+'/revision/enviar');console.log('SANITY enviar con 2 preguntas en banco',r.status,r.body.curso?.estado??JSON.stringify(r.body));
r=await req('admin','POST',c.base+'/revision/publicar');console.log('SANITY admin publica sin configurar',r.status,JSON.stringify(r.body.message??r.body));
r=await req('admin','PATCH',c.base+'/evaluacion',{notaMinima:11,preguntasEvaluacion:1});console.log('SANITY admin configura en revisión',r.status,JSON.stringify(r.body));
})().catch(e=>{console.error(e);process.exitCode=1})
