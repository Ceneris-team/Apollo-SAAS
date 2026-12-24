// QA HU-31 (APO-147) · ronda 2 · riesgos del arreglo (CP-1009 a CP-1012) · dev b5fa7fe
const h=require('./hu31.cjs'),{sql,pide,curso,capsula,juego,imagenes,guardar,ids,subir,bajar,F1,F2,plantillas,sharp}=h,fs=require('fs')
let admin,sup,trab,adminB
beforeAll(async()=>{[admin,sup,trab,adminB]=await Promise.all([['admin.a','qa-hu31-a'],['sup.a','qa-hu31-a'],['trab.a','qa-hu31-a'],['admin.b','qa-hu31-b']].map(x=>h.sesion(...x)))})
afterAll(h.cerrar)
const nuevo=async(j=juego([F1,F2]),autor='sup.a',k=sup,emp=ids.A)=>{const c=await curso(autor,emp),p=await capsula(c,'Bloqueo',1,autor,emp);const g=await guardar(k,c,p,j);expect([g.s,g.j.message]).toEqual([200,undefined]);return{c,p,rev:g.j}}
const unica=()=>sharp({create:{width:800,height:600,channels:3,background:{r:Math.random()*255|0,g:Math.random()*255|0,b:Math.random()*255|0}}}).png().toBuffer()
const leer=(k,c,p)=>pide(k,'GET',`/capacitaciones/${c}/capsulas/${p}/juego`)
describe('CP-1009 · la foto se cambia en otra pestaña con el editor abierto',()=>{
  test('guardar el editor viejo no devuelve la foto anterior en silencio',async()=>{const {c,p}=await nuevo();const a=await subir(sup,c,p,'foto-1','horizontal.jpg');const viejo=(await leer(sup,c,p)).j.contenido;const b=await subir(sup,c,p,'foto-1','cuadrada.png');const g=await guardar(sup,c,p,viejo);const u=(await imagenes(sup,c)).j.imagenes[0].imagenUrl;console.log('PUT',g.s,'queda la foto',u===b.j.imagen.url?'NUEVA':u===a.j.imagen.url?'ANTERIOR':'otra');expect(g.s===409||u===b.j.imagen.url).toBe(true)})
  test('dos espacios: el que se subió después se conserva',async()=>{const {c,p}=await nuevo();await subir(sup,c,p,'foto-1','horizontal.jpg');const viejo=(await leer(sup,c,p)).j.contenido;await subir(sup,c,p,'foto-2','cuadrada.png');expect((await guardar(sup,c,p,viejo)).s).toBe(200);expect((await imagenes(sup,c)).j.imagenes.map(i=>i.completada)).toEqual([true,true])})
})
describe('CP-1009 · variante con «solo texto»',()=>{
  test('informativo: marcar solo texto en otra pestaña y guardar el editor viejo',async()=>{const {c,p}=await nuevo();await subir(sup,c,p,'foto-1','horizontal.jpg');const viejo=(await leer(sup,c,p)).j.contenido;const m=await pide(sup,'POST',`/capacitaciones/${c}/imagenes-juegos/${p}/foto-1/solo-texto`);const g=await guardar(sup,c,p,viejo);const i=(await imagenes(sup,c)).j.imagenes[0];console.log('marcar',m.s,'PUT',g.s,'queda',JSON.stringify({soloTexto:!!i.soloTexto,foto:!!i.imagenUrl}))})
})
describe('CP-1010 · la misma foto a la vez y entre empresas',()=>{
  test('dos juegos a la vez, 5 veces: una sola copia en el banco',async()=>{let rep=0;for(let i=0;i<5;i++){const m=await unica(),x=await nuevo(),y=await nuevo();const r=await Promise.all([subir(sup,x.c,x.p,'foto-1',m),subir(sup,y.c,y.p,'foto-1',m)]);expect(r.map(z=>z.s)).toEqual([201,201]);if(r[0].j.imagen.id!==r[1].j.imagen.id)rep++}console.log('repetidas',rep,'de 5');expect(rep).toBe(0)})
  test('otra empresa sube la misma foto: tiene su propia copia y no ve la ajena',async()=>{const m=await unica(),x=await nuevo(),y=await nuevo(juego([F1]),'admin.b',adminB,ids.B);const a=await subir(sup,x.c,x.p,'foto-1',m),b=await subir(adminB,y.c,y.p,'foto-1',m);expect([a.s,b.s]).toEqual([201,201]);expect(a.j.imagen.id).not.toBe(b.j.imagen.id);expect((await bajar(adminB,a.j.imagen.url)).s).toBe(404);expect((await bajar(sup,b.j.imagen.url)).s).toBe(404)})
})
describe('CP-1011 · fotos muy grandes',()=>{
  test.each(['64mp.jpg','108mp.jpg','108mp-progresiva.jpg','108mp.png'])('%s se asigna',async a=>{const {c,p}=await nuevo();const t=Date.now(),r=await subir(sup,c,p,'foto-1',a);console.log(a,fs.statSync(h.img(a)).size,'bytes →',r.s,r.j.message??'asignada',Date.now()-t,'ms');expect(r.s).toBe(201)})
  test('122 MP: rechazo que dice el límite real',async()=>{const {c,p}=await nuevo();const r=await subir(sup,c,p,'foto-1','122mp.jpg');console.log(r.s,r.j.message);expect(r.s).toBe(400);expect(r.j.message).toMatch(/120 megap/)})
})
describe('CP-1012 · lo que recibe el trabajador',()=>{
  const publicar=async(c,p)=>{await sql(`update juegos_revisiones set estado='PUBLISHED',publicado_en=now(),publicado_por_id=$2 where capsula_id=$1`,[p,ids.U['admin.a']]);await sql(`update capacitaciones set estado='PUBLISHED' where id=$1`,[c]);await sql('insert into asignaciones_trabajador(empresa_id,capacitacion_id,usuario_id) values($1,$2,$3)',[ids.A,c,ids.U['trab.a']]);return pide(trab,'GET',`/mis-capacitaciones/${c}/capsulas/${p}/juego`)}
  test('sin fotos o con el espacio pendiente: el juego abre y no muestra el pedido',async()=>{for(const j of [juego(),juego([F1])]){const {c,p}=await nuevo(j,'admin.a',admin);const r=await publicar(c,p);expect(r.s).toBe(200);expect(JSON.stringify(r.j)).not.toMatch(/candado puesto|espaciosImagen/)}})
  test.each(Object.keys(plantillas))('%s con foto: no revela la respuesta',async t=>{const {c,p}=await nuevo(plantillas[t],'admin.a',admin);await subir(admin,c,p,'foto-1','horizontal.jpg');const r=await publicar(c,p);expect(r.s).toBe(200);expect(JSON.stringify(r.j)).not.toMatch(/correctaId|explanation/)})
})
