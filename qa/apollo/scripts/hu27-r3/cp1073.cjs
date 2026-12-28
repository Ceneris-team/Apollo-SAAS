// CP-1073 · lo que SUPERADMIN ve de un juego que ya existe (aparte de HU-27)
const q=require('./lib.cjs'),{pide,nuevo,generar,sql}=q;(async()=>{const d=await nuevo();await generar('sup',d,'cp1073');console.log('En la base: juego',(await q.revs(d))[0].estado)
for(const k of ['sup','superadmin']){const c=await pide(k,'GET',d.u+'?contexto=1'),v=await pide(k,'GET',d.u+'/vista-previa');console.log(k.padEnd(10),'→ consulta del juego HTTP',c.s,'· juego:',c.j.revision?.estado??'ninguno','· vista previa HTTP',v.s,v.m)}process.exit()})()
