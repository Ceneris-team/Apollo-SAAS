// QA HT-24 · sesión exploratoria: qué queda en el bucket tras un fallo de la base o del borrado, y tras reintentar.
const L=require('./qa_ht24_lib.cjs'),{id,sql,subir,enviar,objetos,limpiar,envio,rechazar,ses,proxy}=L
const estado=async(n,t)=>{const o=await objetos(n),v=(await envio(n))?.objeto_id;console.log(`   ${t}: ${o.length} fotos en el bucket, ${o.filter(k=>!v||!k.includes(v)).length} sin referencia en la base`)}
;(async()=>{
  console.log('1. La base falla al registrar el envío (DEF-136)');await limpiar(112)
  await sql(`create or replace function qa_falla() returns trigger language plpgsql as $$ begin raise exception 'QA: base no disponible'; end $$; create or replace trigger qa_falla before insert on envios_identidad for each row execute function qa_falla()`)
  try{for(let i=1;i<=2;i++){const r=await subir('carla');console.log(`   intento ${i}: HTTP ${r.status}`)}}finally{await sql('drop trigger if exists qa_falla on envios_identidad')}await estado(112,'tras 2 fallos')
  console.log('   la base se recupera y la persona reintenta: HTTP '+(await subir('carla')).status);await estado(112,'después')
  console.log('2. S3 falla al borrar las fotos reemplazadas (DEF-137)');await limpiar(111);const a=await ses('admin.a');let ref=await enviar('beto');await rechazar(a,111,ref)
  await proxy('reglas',[{metodo:'DELETE',texto:'.jpg'}]);ref=await enviar('beto');await proxy('reglas',[]);await estado(111,'reenvío con fallo de borrado');await rechazar(a,111,ref);await enviar('beto');await estado(111,'otro reenvío, con S3 ya recuperado')
  console.log('3. Envío anterior a HT-24 (DEF-135)');const f=await envio(119);console.log(`   fotos en PostgreSQL: ${['anverso','reverso','selfie'].filter(c=>f[c]).length}; en el bucket: ${(await objetos(119)).length}`)
})().catch(e=>{console.error(e.message);process.exitCode=1})
