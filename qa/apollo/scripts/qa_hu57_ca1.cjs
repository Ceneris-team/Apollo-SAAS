// CP-557 a CP-560, CP-562: emisión, identidad, nota mínima, concurrencia y ráfaga
const {id,sql,fin,sesion,pedir,finalizar,esperarPdf,ok,fs,resumen}=require('./qa_hu57_lib.cjs')
;(async()=>{
 const cert=async n=>(await sql('select * from certificados where usuario_id=$1 and capacitacion_id=$2',[id(3,n),id(4,1)]))
 let c=await sesion('trab1'); const t=Date.now(); let r=await finalizar(c,1,10); ok(557,'aprobar devuelve código',r.s===201&&r.j.codigo,`${r.s} nota ${r.j.nota}`)
 const p=await pedir(c,'GET',`/certificados/${r.j.codigo}/pdf`); ok(557,'mientras se genera responde 202 o 200',[200,202].includes(p.s),`${p.s} ${p.s===202?JSON.stringify(p.j):''}`)
 let f=await esperarPdf(r.j.codigo); ok(557,'PDF generado en menos de 60 s',f.estado_pdf==='GENERADO'&&+f.seg<60,`${(+f.seg).toFixed(1)} s`)
 const d=await pedir(c,'GET',`/certificados/${r.j.codigo}/pdf`); ok(557,'descarga real',d.s===200&&d.b.subarray(0,5).toString()==='%PDF-',`${d.b.length} bytes · ${d.h.get('content-type')} · ${d.h.get('content-disposition')?.slice(0,30)}`)
 fs.mkdirSync(__dirname+'/../_local/hu57/pdf',{recursive:true}); fs.writeFileSync(__dirname+'/../_local/hu57/pdf/cp557.pdf',d.b)
 for(const [n,e] of [[2,'sin envío'],[3,'PENDIENTE'],[4,'RECHAZADA']]){c=await sesion('trab'+n);r=await finalizar(c,1,10);const k=await cert(n);ok(558,`identidad ${e}: no se emite certificado`,k.length===0,`API ${r.s} codigo=${r.j.codigo?'emitido':'null'} · certificados en base: ${k.length}`)}
 c=await sesion('trab6');r=await finalizar(c,1,6);ok(559,'nota 12 con mínima 14: no emite',r.s===201&&!r.j.aprobada&&r.j.codigo===null&&(await cert(6)).length===0,`nota ${r.j.nota}`)
 c=await sesion('trab5');r=await finalizar(c,1,7);ok(559,'nota igual a la mínima (14): emite',r.j.aprobada&&!!r.j.codigo,`nota ${r.j.nota}`)
 c=await sesion('trab7');const rs=await Promise.all(Array.from({length:6},()=>finalizar(c,1,10)));ok(560,'6 envíos simultáneos: un solo certificado',(await cert(7)).length===1&&new Set(rs.map(x=>x.j.codigo)).size===1,rs.map(x=>x.s).join(','))
 const cs=[];for(let i=101;i<=150;i++)cs.push([i,await sesion('trab'+i)])
 const t0=Date.now();const fs50=await Promise.all(cs.map(([i,k])=>finalizar(k,1,10)));ok(562,'50 aprobaciones a la vez aceptadas',fs50.every(x=>x.s===201&&x.j.codigo),`${Date.now()-t0} ms · ${[...new Set(fs50.map(x=>x.s))]}`)
 const seg=[];for(const x of fs50)if(x.j.codigo)seg.push(await esperarPdf(x.j.codigo,90000))
 ok(562,'los 50 PDF en menos de 60 s',seg.length===50&&seg.every(x=>x.estado_pdf==='GENERADO'&&+x.seg<60),`generados ${seg.filter(x=>x.estado_pdf==='GENERADO').length} · más lento ${Math.max(...seg.map(x=>+x.seg)).toFixed(1)} s`)
 resumen();await fin()
})().catch(e=>{console.error(e);process.exit(1)})
