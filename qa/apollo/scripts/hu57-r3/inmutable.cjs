// QA HU-57 R3 · CP-563: la base rechaza cambiar o borrar un certificado emitido.
const L=require('./lib.cjs');(async()=>{for(const[n,q]of[['UPDATE','update certificados set nota=1 where usuario_id=$1'],['DELETE','delete from certificados where usuario_id=$1']]){let m='';try{await L.sql(q,[L.id(201)])}catch(e){m=e.message}L.ok('CP-563',n+' rechazado',!!m,m)}L.fin()})()
