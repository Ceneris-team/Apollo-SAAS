const {req,curso,id}=require('./qa_hu12_lib_r4.cjs');const m=r=>JSON.stringify(r.body.message??r.body).slice(0,260);
let malos=0;const ok=(n,r,e)=>{const b=r.status===e;if(!b)malos++;console.log(b?'OK  ':'FALLA',n,'→',r.status,b?'':'(esperado '+e+')',m(r))};
const igual=(n,a,b)=>{const x=JSON.stringify(a)===JSON.stringify(b);if(!x)malos++;console.log(x?'OK  ':'FALLA',n,JSON.stringify(a),x?'':'(esperado '+JSON.stringify(b)+')')};
const ev=(u,c,d,s)=>req(u,'PATCH',c.base+'/evaluacion',d,s);
const pesos=(u,c,d,s)=>req(u,'PUT',c.base+'/pesos-nota',d,s);
const ver=async c=>{const x=(await req('admin','GET','/capacitaciones')).body.find(x=>x.id===c.id);return{estado:x.estado,nota:Number(x.notaMinima),preguntas:x.preguntasEvaluacion,tiempo:x.tiempoExamenMinutos,intentos:x.intentos,espera:x.esperaIntentosHoras}};
(async()=>{
console.log('== CP-1002 · nulos y límites de la evaluación en revisión');
const c=await curso('sup.ambos','QA HU12 R4 evaluación nulos',2);ok('supervisor envía',await req('sup.ambos','POST',c.base+'/revision/enviar'),201);
const base={notaMinima:14,preguntasEvaluacion:1,tiempoExamenMinutos:30,intentos:4,esperaIntentosHoras:2};
ok('configurar los cinco datos',await ev('admin',c,base),200);const g={estado:'IN_REVIEW',nota:14,preguntas:1,tiempo:30,intentos:4,espera:2};igual('guardado',await ver(c),g);
for(const d of [{intentos:null},{esperaIntentosHoras:null},{notaMinima:null},{intentos:0},{intentos:101},{esperaIntentosHoras:-1},{esperaIntentosHoras:721},{preguntasEvaluacion:0},{notaMinima:21},{estado:'PUBLISHED'}])ok('rechaza '+JSON.stringify(d),await ev('admin',c,{notaMinima:14,...d}),400);
igual('sin cambios tras las negativas',await ver(c),g);
ok('omitir intentos y espera',await ev('admin',c,{notaMinima:12}),200);igual('conserva lo no enviado',await ver(c),{...g,nota:12});
ok('preguntas y tiempo nulos se aceptan',await ev('admin',c,{notaMinima:12,preguntasEvaluacion:null,tiempoExamenMinutos:null}),200);igual('guardado',await ver(c),{...g,nota:12,preguntas:null,tiempo:null});
console.log('== CP-1003 · quién configura evaluación y pesos en revisión');
const lee=await req('admin','GET',c.base+'/pesos-nota');igual('admin: editable',lee.body.capacitacion.editable,true);
const sup=await req('sup.ambos','GET',c.base+'/pesos-nota');igual('supervisor: editable',sup.body.capacitacion.editable,false);
console.log('   actividades',JSON.stringify(lee.body.actividades));
const p={pesos:Object.fromEntries(lee.body.actividades.map((a,i,t)=>[a.id,i?0:100])),redondeo:'DOS_DECIMALES'};
ok('admin guarda pesos en revisión',await pesos('admin',c,p),200);
ok('admin: pesos que no suman 100',await pesos('admin',c,{...p,pesos:Object.fromEntries(Object.keys(p.pesos).map(k=>[k,50.5]))}),400);
for(const [n,u,s,e] of [['supervisor autor','sup.ambos',undefined,409],['otro supervisor','sup.otro',undefined,404],['supervisor empresa B','sup.b','qa12b',404],['admin empresa B','admin','qa12b',404],['trabajador','t.lima.ops',undefined,403]])ok('pesos · '+n,await pesos(u,c,p,s),e);
for(const [n,u,s,e] of [['supervisor autor','sup.ambos',undefined,403],['otro supervisor','sup.otro',undefined,403],['supervisor empresa B','sup.b','qa12b',403],['admin empresa B','admin','qa12b',404],['trabajador','t.lima.ops',undefined,403]])ok('evaluación · '+n,await ev(u,c,{notaMinima:1},s),e);
ok('admin no edita la ficha en revisión',await req('admin','PATCH',c.base,{titulo:'x'}),409);
console.log('== DEF-197 · pesos configurados, cambiar preguntas y publicar sin devolver');
ok('admin configura 1 pregunta por intento',await ev('admin',c,{notaMinima:12,preguntasEvaluacion:1}),200);
let v=await req('admin','GET',c.base+'/revision');console.log('   pendientes del admin',JSON.stringify(v.body.faltantes));
ok('admin asigna trabajador',await req('admin','PUT',c.base+'/revision/trabajadores/'+id(111)),200);
let r=await req('admin','POST',c.base+'/revision/publicar');ok('admin publica sin devolver',r,201);igual('estado',r.body.curso?.estado,'PUBLISHED');
console.log('== Publicado: nadie cambia evaluación ni pesos');
ok('admin evaluación',await ev('admin',c,{notaMinima:1}),409);ok('admin pesos',await pesos('admin',c,p),409);ok('supervisor pesos',await pesos('sup.ambos',c,p),409);
igual('publicado intacto',await ver(c),{...g,estado:'PUBLISHED',nota:12,preguntas:1,tiempo:null});
console.log('== Publicar y configurar a la vez');
for(let i=0;i<5;i++){const k=await curso('sup.ambos','QA HU12 R4 carrera '+i,2);await req('sup.ambos','POST',k.base+'/revision/enviar');await ev('admin',k,{notaMinima:11,preguntasEvaluacion:1});await req('admin','PUT',k.base+'/revision/trabajadores/'+id(111));
 const [a,b]=await Promise.all([req('admin','POST',k.base+'/revision/publicar'),ev('admin',k,{notaMinima:11,preguntasEvaluacion:2})]);const f=await ver(k);const mal=f.estado==='PUBLISHED'&&f.preguntas===2;if(mal)malos++;console.log(mal?'FALLA':'OK  ','carrera',i,'publicar',a.status,'configurar',b.status,JSON.stringify(f))}
console.log('no cumplen lo esperado:',malos);
})().catch(e=>{console.error(e);process.exitCode=1})
