// QA HU-31 (APO-147) · ronda 1 · API compilada de 9641444 (feature/hu31-subir-imagen), PostgreSQL con RLS.
const h=require('./hu31.cjs'),{sql,pide,curso,capsula,juego,imagenes,guardar,ids,subir,bajar,esquinas,F1,F2,plantillas,sharp}=h,fs=require('fs')
let admin,sup,sup2,trab,adminB,superadmin
beforeAll(async()=>{[admin,sup,sup2,trab,adminB,superadmin]=await Promise.all([['admin.a','qa-hu31-a'],['sup.a','qa-hu31-a'],['sup2.a','qa-hu31-a'],['trab.a','qa-hu31-a'],['admin.b','qa-hu31-b'],['super.qa']].map(x=>h.sesion(...x)))})
afterAll(h.cerrar)
const nuevo=async(j=juego([F1,F2]),autor='sup.a',k=sup)=>{const c=await curso(autor),p=await capsula(c,'Bloqueo',1,autor);const g=await guardar(k,c,p,j);expect([g.s,g.j.message]).toEqual([200,undefined]);return{c,p,rev:g.j}}
const banco=async()=>(await sql('select count(*)::int n from imagenes_banco'))[0].n
const contenido=async p=>(await sql(`select contenido,estado from juegos_revisiones where capsula_id=$1 order by estado`,[p]))
describe('CP-962 · CA1 JPG, PNG y WebP se asignan al espacio elegido',()=>{
  test.each(['horizontal.jpg','cuadrada.png','ancha.webp'])('%s',async a=>{const {c,p}=await nuevo();const r=await subir(sup,c,p,'foto-1',a);expect(r.s).toBe(201);const l=(await imagenes(sup,c)).j.imagenes;expect(l.map(i=>i.completada)).toEqual([true,false]);expect(l[0].imagenUrl).toBe(r.j.imagen.url)})
})
describe('CP-963 · CA1 límite de 10 MB',()=>{
  test('10 MB exactos se acepta',async()=>{const {c,p}=await nuevo();const r=await subir(sup,c,p,'foto-1','10mb-exactos.jpg');console.log('10 MB exactos',r.s,r.j.message);expect(r.s).toBe(201)})
  test('10 MB + 1 byte se rechaza y no guarda',async()=>{const {c,p}=await nuevo();const r=await subir(sup,c,p,'foto-1','10mb-mas-1.jpg');expect([r.s,r.j.message]).toEqual([413,'La imagen no puede superar los 10 MB.']);expect((await imagenes(sup,c)).j.imagenes[0].completada).toBe(false)})
})
describe('CP-964 · CA1 archivos no válidos',()=>{
  test.each([['foto.gif',/JPG, PNG o WebP/],['documento.jpg',/inválida|JPG, PNG/],['vacia.jpg',/inválida|vacía|Adjunta/],['danada.jpg',/dañada/],['animada.webp',/animadas/]])('%s: 400 en español',async(a,m)=>{const {c,p}=await nuevo();const r=await subir(sup,c,p,'foto-1',a);console.log(a,r.s,r.j.message);expect(r.s).toBe(400);expect(r.j.message).toMatch(m);expect((await imagenes(sup,c)).j.imagenes[0].completada).toBe(false)})
  test('sin archivo, espacio inexistente y espacio mal escrito',async()=>{const {c,p}=await nuevo();const r=[await subir(sup,c,p,'foto-1',null,{x:0}),await subir(sup,c,p,'foto-9','horizontal.jpg'),await subir(sup,c,p,'otro','horizontal.jpg')];console.log(r.map(x=>x.s+' '+x.j.message).join(' | '));expect(r.map(x=>x.s)).toEqual([400,404,400])})
})
describe('CP-965 · CA1 fotos de cámara de celular de menos de 10 MB',()=>{
  test.each(['12mp.jpg','48mp.jpg','50mp.jpg'])('%s se asigna',async a=>{const {c,p}=await nuevo();const r=await subir(sup,c,p,'foto-1',a);console.log(a,fs.statSync(h.img(a)).size,'bytes →',r.s,r.j.message??'asignada');expect(r.s).toBe(201)})
})