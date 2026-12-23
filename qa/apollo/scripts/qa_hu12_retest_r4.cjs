const {req,curso,pregunta}=require('./qa_hu12_lib_r4.cjs');const m=r=>JSON.stringify(r.body.message??r.body).slice(0,260);
let malos=0;const ok=(n,r,e)=>{const b=r.status===e;if(!b)malos++;console.log(b?'OK  ':'FALLA',n,'→',r.status,b?'':'(esperado '+e+')',m(r))};
(async()=>{
console.log('== DEF-167 · CP-877 · PATCH de la ficha');
const c=await curso('sup.ambos','QA HU12 R4 con errata',0);
const ver=async()=>{const x=(await req('sup.ambos','GET','/capacitaciones')).body.find(x=>x.id===c.id);return [x.titulo,x.descripcion,x.categoria,x.duracionMinutos]};
console.log('antes',JSON.stringify(await ver()));
for(const d of [{titulo:'QA HU12 R4 corregida'},{descripcion:'Descripción nueva'},{categoria:'Salud'},{duracionMinutos:25},{titulo:'Dos campos',categoria:'Altura'},{titulo:'Completa',descripcion:'D',categoria:'C',duracionMinutos:30}]){ok(JSON.stringify(d),await req('sup.ambos','PATCH',c.base,d),200);console.log('   guardado',JSON.stringify(await ver()))}
ok('sin campos {}',await req('sup.ambos','PATCH',c.base,{}),400);
console.log('== Negativas');
for(const k of ['titulo','descripcion','categoria','duracionMinutos'])ok(k+': null',await req('sup.ambos','PATCH',c.base,{[k]:null}),400);
ok('titulo válido + descripcion null',await req('sup.ambos','PATCH',c.base,{titulo:'x',descripcion:null}),400);
for(const d of [{titulo:''},{titulo:'   '},{titulo:'x'.repeat(201)},{categoria:'x'.repeat(121)},{duracionMinutos:-1},{duracionMinutos:1.5},{duracionMinutos:'15'},{duracionMinutos:2147483648},{estado:'PUBLISHED'},{titulo:'a',notaMinima:1}])ok(JSON.stringify(d).slice(0,60),await req('sup.ambos','PATCH',c.base,d),400);
console.log('   sin cambios tras las negativas',JSON.stringify(await ver()));
ok('otro supervisor',await req('sup.otro','PATCH',c.base,{titulo:'x'}),404);
ok('supervisor empresa B',await req('sup.b','PATCH',c.base,{titulo:'x'},'qa12b'),404);
ok('admin empresa B',await req('admin','PATCH',c.base,{titulo:'x'},'qa12b'),404);
ok('trabajador',await req('t.lima.ops','PATCH',c.base,{titulo:'x'}),403);
console.log('== DEF-186 · CP-862 · envío con banco');
for(const n of [0,1,2,3]){const k=await curso('sup.ambos','QA HU12 R4 banco '+n,n);const v=await req('sup.ambos','GET',k.base+'/revision');console.log(n,'preguntas · el supervisor ve',JSON.stringify(v.body.faltantes));const r=await req('sup.ambos','POST',k.base+'/revision/enviar');console.log('   enviar',r.status,r.body.curso?.estado??m(r));
 if(n===1){await pregunta('sup.ambos',k.base,9);const q=await req('sup.ambos','POST',k.base+'/revision/enviar');console.log('   tras agregar la 2.ª pregunta',q.status,q.body.curso?.estado??m(q))}
 if(n===3)ok('PATCH en revisión',await req('sup.ambos','PATCH',k.base,{titulo:'x'}),409)}
console.log('== Flujo hasta publicar');
const k=await curso('sup.ambos','QA HU12 R4 flujo completo',2),R=k.base+'/revision';
ok('supervisor configura evaluación',await req('sup.ambos','PATCH',k.base+'/evaluacion',{notaMinima:11,preguntasEvaluacion:1}),403);
let r=await req('sup.ambos','POST',R+'/publicar');console.log('supervisor «publicar»',r.status,r.body.curso?.estado,'publicadaEn',r.body.publicadaEn);
r=await req('admin','GET',R);console.log('admin ve',r.status,JSON.stringify(r.body.pendientes));
ok('admin asigna trabajador',await req('admin','PUT',R+'/trabajadores/'+require('./qa_hu12_lib_r4.cjs').id(111)),200);
ok('admin publica sin configurar',await req('admin','POST',R+'/publicar'),400);
const e=await req('admin','PATCH',k.base+'/evaluacion',{notaMinima:11,preguntasEvaluacion:1});console.log('ADMIN CONFIGURA EN REVISIÓN',e.status,m(e));
r=await req('admin','POST',R+'/publicar');console.log('admin publica tras intentar configurar',r.status,r.body.curso?.estado??m(r));
if(r.status>=400){r=await req('admin','POST',R+'/devolver',{observaciones:'Configurar evaluación'});console.log('rodeo: devolver',r.status,r.body.curso?.estado);r=await req('admin','PATCH',k.base+'/evaluacion',{notaMinima:11,preguntasEvaluacion:1});console.log('rodeo: admin configura en Observada',r.status,m(r));r=await req('admin','POST',R+'/enviar');console.log('rodeo: el propio admin reenvía',r.status,r.body.curso?.estado??m(r));r=await req('admin','POST',R+'/publicar');console.log('rodeo: publica',r.status,r.body.curso?.estado??m(r))}
console.log('no cumplen lo esperado:',malos);
})().catch(e=>{console.error(e);process.exitCode=1})
