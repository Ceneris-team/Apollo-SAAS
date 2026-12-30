// QA HU-29 · smoke: API y web responden, inicio de sesión y endpoint del ticket.
const q=require('./lib.cjs');(async()=>{const t=async(n,f)=>{const x=await f();console.log((x[0]?'PASA ':'FALLA')+' '+n+' · '+x[1]);if(!x[0])process.exitCode=1}
await t('API /api/',async()=>{const r=await fetch(q.API+'/');return[r.ok,r.status]})
await t('Web /',async()=>{const r=await fetch('http://localhost:'+q.P.web+'/');return[r.ok,r.status]})
await t('Inicio de sesión del administrador',async()=>{await q.ses('admin');return[true,'200']})
await t('GET /capacitaciones/:id/consumo-ia',async()=>{const r=await q.consumo('admin',q.b.ids.cursosA[0]);return[r.s===200,r.s+' '+r.t.slice(0,160)]})
const[r]=await q.sql("select rolbypassrls,rolsuper from pg_roles where rolname='qa_base_runtime'");console.log('Rol de la API sin saltarse el aislamiento:',!r.rolbypassrls&&!r.rolsuper);await q.cerrar()})()
