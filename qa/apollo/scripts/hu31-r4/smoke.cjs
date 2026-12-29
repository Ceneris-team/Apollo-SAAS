const h=require('./hu31.cjs'),q=h;(async()=>{const e=async(n,u)=>{const r=await fetch(u);console.log(n,r.status);return r.status}
 let ok=await e('web /','http://localhost:5331/')===200; ok=await e('API por la web /api/','http://localhost:5331/api/')<500&&ok
 const k=await q.sesion('sup.a','qa-hu31-a');console.log('login supervisor 200')
 const c=await q.curso(),p=await q.capsula(c,'Sanity',1);await q.guardar(k,c,p,q.juego([h.F1]));const l=await q.imagenes(k,c);console.log('lista de imágenes',l.s,'espacios',l.j.imagenes.length)
 const s=await h.subir(k,c,p,'foto-1','horizontal.jpg'),v=await q.pide(k,'GET',`/capacitaciones/${c}/capsulas/${p}/juego/vista-previa`);const ve=JSON.stringify(v.j).includes(s.j.imagen.id);console.log('sanity: subir foto',s.s,'· llega a la vista previa:',ve)
 const n=await h.subir(k,c,p,'foto-1','foto.gif');console.log('sanity negativa: GIF',n.s,n.j.message)
 await q.cerrar();process.exit(ok&&l.s===200&&s.s===201&&ve&&n.s===400?0:1)})().catch(e=>{console.error(e);process.exit(1)})
