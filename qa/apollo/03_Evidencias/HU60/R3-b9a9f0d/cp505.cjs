// CP-505 · DEF-83: mismos pasos del Bug, con la respuesta literal y la fila en la base.
const L=require('../../scripts/qa_hu60_lib.cjs');(async()=>{
 const f=await L.foto('#ff0000'),n={anverso:f,reverso:f,selfie:f};await L.sql(`delete from consentimientos_biometricos where usuario_id=(select id from usuarios where usuario='trab3')`)
 const c=await L.login('trab3');console.log('Consentimiento PUT',(await L.aceptar(c)).status)
 for(const k of ['anverso','reverso','selfie']){const r=await L.enviar(c,{...n,[k]:L.rellenar(f,L.MB10+1)});console.log(`POST /api/perfil/identidad · ${k} ${L.MB10+1} bytes -> HTTP ${r.status} ${r.texto} · envíos guardados: ${(await L.fila('trab3')).length}`)}
 const r=await L.enviar(c,{anverso:L.rellenar(f,L.MB10),reverso:f,selfie:f});console.log(`POST /api/perfil/identidad · anverso ${L.MB10} bytes -> HTTP ${r.status} estado ${r.cuerpo.envio?.estado} · envíos guardados: ${(await L.fila('trab3')).length}`)
})().catch(e=>{console.error(e.message);process.exit(1)})
