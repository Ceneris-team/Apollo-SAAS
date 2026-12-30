// QA HU-29: datos de pantalla en la copia QA_K. Todo ficticio.
const q=require('./lib.cjs'),{id,curso,uso,sql}=q,G=n=>'29290000-0000-4000-9000-'+String(n).padStart(12,'0')
;(async()=>{
 await curso(id(1),'QA HU-29 Bloqueo de energía');const c1=id(1)
 for(const g of[1,2]){await sql(`insert into generaciones_paquete_ia(id,empresa_id,capacitacion_id,usuario_id,estado,actualizado_en) values($1,$2,$3,$4,'COMPLETADO',now())`,[G(g),q.A,c1,q.U.admin])}
 await uso(c1,{op:'GENERAR_CAPACITACION',e:1007,s:511,l:20013,w:317,costo:'0.018000000000',f:'2026-12-28T10:00-05'})
 await uso(c1,{op:'GENERAR_PAQUETE_CAPACITACION',gen:G(1),e:8000,s:2100,l:0,w:5000,costo:'0.074250000000',f:'2026-12-28T11:00-05'})
 await uso(c1,{op:'GENERAR_PAQUETE_CAPACITACION',gen:G(1),e:9500,s:2300,l:5000,w:0,costo:'0.064500000000',f:'2026-12-28T11:01-05'})
 await uso(c1,{op:'GENERAR_CAPSULAS',e:3000,s:900,costo:'0.022500000000',f:'2026-12-29T09:00-05'})
 await uso(c1,{op:'REGENERAR_PREGUNTA',e:700,s:200,costo:'0.005100000000',f:'2026-12-29T23:30-05'})
 await uso(c1,{op:'GENERAR_ESCENARIO',e:900,s:600,costo:'0.011700000000',f:'2026-12-30T00:15-05'})
 await curso(id(2),'QA HU-29 Sin consumo')
 await curso(id(3),'QA HU-29 Una llamada');await uso(id(3),{e:1200,s:300,costo:'0.008100000000'})
 await curso(id(4),'QA HU-29 Límites');await uso(id(4),{e:1,s:0,costo:'0.000000100000',f:'2026-12-01T09:00-05'});await uso(id(4),{e:2000000000,s:2000000000,l:2000000000,costo:'36000.123456789012',f:'2026-12-02T09:00-05'})
 await curso(id(5),'QA HU-29 200 llamadas');for(let i=0;i<200;i++)await uso(id(5),{e:1000+i,f:new Date(Date.UTC(2026,11,1)+i*36e5).toISOString()})
 await curso(id(6),'QA HU-29 Del supervisor','sup');await uso(id(6),{e:640,s:320,costo:'0.006720000000'})
 console.log('sembrado',q.K);await q.cerrar()})().catch(e=>{console.error(e.message);process.exit(1)})
