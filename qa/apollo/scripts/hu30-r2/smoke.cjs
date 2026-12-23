const q=require('./lib.cjs');(async()=>{const e=async(n,u,o)=>{const r=await fetch(u,o);console.log(n,r.status);return r.status}
 let ok=await e('web /','http://localhost:5330/')===200; ok=await e('API por la web /api/','http://localhost:5330/api/')<500&&ok
 const sup=await q.sesion('sup.a','qa-hu30-a'),sup2=await q.sesion('sup2.a','qa-hu30-a');console.log('login supervisor 200')
 const c=await q.curso(),p=await q.capsula(c,'Sanity',1);console.log('guardar juego',(await q.guardar(sup,c,p,q.juego([{id:'foto-1',descripcion:'Foto del tablero.'}]))).s)
 const r=await q.imagenes(sup,c),n=await q.imagenes(sup2,c);console.log('lista de imágenes',r.s,'espacios',r.j.imagenes.length);console.log('negativa: otro supervisor',n.s)
 await q.cerrar();process.exit(ok&&r.s===200&&r.j.imagenes.length===1&&n.s===404?0:1)})().catch(e=>{console.error(e);process.exit(1)})
