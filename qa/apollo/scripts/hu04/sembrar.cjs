// QA HU-04 (APO-17): datos propios sobre la copia hu04_r2. Horas en Perú (-05). Todo ficticio.
const q=require('./lib.cjs'),{E,sql,uuid}=q
const U=[ // empresa, fecha en hora de Perú, entrada, salida, caché lectura, caché escritura, costo
 ['A','2026-11-05T10:00-05',1000,250,0,0,'0.002250000000'],['A','2026-11-20T15:30-05',5000,1200,0,0,'0.011000000000'],
 ['A','2026-10-31T23:30-05',7000,700,0,0,'0.010500000000'],['A','2026-11-30T20:00-05',9000,900,0,0,'0.013500000000'],
 ['A','2025-12-31T21:00-05',3000,300,0,0,'0.004500000000'],
 ['B','2026-11-10T09:00-05',400,100,0,0,'0.000900123456'],['C','2026-11-12T09:00-05',800,200,0,0,'0.001800000000'],
 ['A','2026-08-10T09:00-05',2000000000,0,0,0,'2000'],['A','2026-08-11T09:00-05',2000000000,147483647,0,0,'2737.418235'],
 ['B','2026-07-10T09:00-05',100,50,40000,0,'0.004350000000']]
const M=[['A','manual.pdf','LISTO',2500000000,'2026-10-10T10:00-05'],['A','video.mp4','LISTO',1250000000,'2026-12-15T10:00-05'],['A','anulado.mp4','CANCELADO',900000000,'2026-11-10T10:00-05'],['B','ficha.pdf','LISTO',400000,'2026-11-10T10:00-05'],['C','norma.pdf','LISTO',333333333,'2026-09-10T10:00-05']]
;(async()=>{
 for(const [e,n,ruc,sub,est] of [['C','Áridos Ñandú & Cía. S.A.C. (ficticia)','20777000003','qa-hu04-c','SUSPENDIDA'],['D','=1+1 Sin Consumo S.A.C. (ficticia)','20777000004','qa-hu04-d','ACTIVA']])
  await sql(`insert into empresas(id,razon_social,ruc,subdominio,estado,actualizado_en) values($1,$2,$3,$4,$5::"EstadoEmpresa",now())`,[E[e],n,ruc,sub,est])
 await sql(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password) values('04040000-0000-4000-8000-000000000103',$1,'Admin','QA Ficticio','admin.c','','ADMINISTRADOR_EMPRESA',false)`,[E.C])
 const curC=uuid();await sql(`insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos) values($1,$2,'04040000-0000-4000-8000-000000000103','Curso C','QA','SST',30,2)`,[curC,E.C])
 const cur={A:q.b.ids.cursosA[0],B:q.b.ids.cursoB,C:curC},aut={A:'34ad882a-67e1-4e50-9407-000000000006',B:'7a7a0000-0000-4000-8000-000000000011',C:'04040000-0000-4000-8000-000000000103'}
 for(const [e,f,i,o,cl,ce,c] of U)await sql(`insert into usos_ia_modelo(id,empresa_id,proveedor,modelo,operacion,tokens_entrada,tokens_salida,tokens_cache_lectura,tokens_cache_escritura,costo_usd,creado_en) values($1,$2,'bedrock','qa.modelo','QA',$3,$4,$5,$6,$7,$8)`,[uuid(),E[e],i,o,cl,ce,c,f])
 for(const [e,n,s,by,f] of M){const id=uuid();await sql(`insert into materiales_capacitacion(id,empresa_id,capacitacion_id,creado_por_id,cliente_id,nombre,extension,bytes,hashes,clave_s3,estado,creado_en,actualizado_en) values($1,$2,$3,$4,$5,$6,$7,$8,'[]',$9,$10::"EstadoMaterial",($11::timestamptz at time zone 'utc'),(($11::timestamptz + interval '1 hour') at time zone 'utc'))`,[id,E[e],cur[e],aut[e],uuid(),n,n.split('.')[1],by,'qa/'+id,s,f])}
 console.log('usos',U.length,'materiales',M.length,'empresas',(await sql('select count(*)::int n from empresas'))[0].n);await q.cerrar()
})().catch(e=>{console.error(e.message);process.exit(1)})
