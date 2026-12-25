// QA HU-34 (APO-160) R1 · API y datos · dev 1dd323ef
const q=require('./lib.cjs'),{empresa,curso,E,foto,subir,asignar,lista,banco,texto,juegoDe,pide,sql,publicar,plantillas,jugar}=q
afterAll(q.cerrar)
let e,otra;beforeAll(async()=>{[e,otra]=await Promise.all([empresa(['admin','sup','sup2','trab']),empresa(['admin','sup'])])})
const revs=async p=>sql('select estado,contenido from juegos_revisiones where capsula_id=$1 order by estado',[p])
describe('CP-1039 · marcar deja el espacio completado con tarjeta de texto',()=>{
  test.each(['admin','sup'])('%s: 201, completado, sin imagen y los demás siguen pendientes',async r=>{const x=await curso(e,E('Tablero','Guantes','Casco'),{autor:r});expect((await lista(e.K[r],x)).map(i=>i.completada)).toEqual([false,false,false]);const m=await texto(e.K[r],x,'foto-2');expect([m.s,m.j]).toEqual([201,{espacioId:'foto-2',juegoId:x.p,completada:true,soloTexto:true}]);const l=await lista(e.K[r],x);expect(l.map(i=>[i.completada,i.soloTexto,i.imagenUrl])).toEqual([[false,undefined,undefined],[true,true,undefined],[false,undefined,undefined]])})
  test('repetir la llamada no cambia nada',async()=>{const x=await curso(e,E('A'));await texto(e.K.sup,x,'foto-1');const a=await revs(x.p);expect((await texto(e.K.sup,x,'foto-1')).s).toBe(201);expect(await revs(x.p)).toEqual(a)})
})
describe('CP-1044 · códigos de respuesta',()=>{
  let x;beforeAll(async()=>{x=await curso(e,E('A'))})
  const ruta=(c,p,f)=>`/capacitaciones/${c}/imagenes-juegos/${p}/${f}/solo-texto`
  test.each([['foto_1',400],['FOTO-1',400],['x',400],['foto-99',404]])('espacio «%s» → %i',async(f,s)=>{const r=await pide(e.K.sup,'POST',ruta(x.c,x.p,f));console.log(f,r.s,r.j.message);expect(r.s).toBe(s)})
  test('identificadores mal formados 400; curso o juego inexistente 404',async()=>{const n=require('crypto').randomUUID();expect([(await pide(e.K.sup,'POST',ruta('abc',x.p,'foto-1'))).s,(await pide(e.K.sup,'POST',ruta(x.c,'abc','foto-1'))).s,(await pide(e.K.sup,'POST',ruta(n,x.p,'foto-1'))).s,(await pide(e.K.sup,'POST',ruta(x.c,n,'foto-1'))).s]).toEqual([400,400,404,404])})
  test('sin sesión 401; trabajador 403; supervisor que no creó el curso 404',async()=>{expect([(await texto(null,x,'foto-1')).s,(await texto(e.K.trab,x,'foto-1')).s,(await texto(e.K.sup2,x,'foto-1')).s]).toEqual([401,403,404]);expect((await lista(e.K.sup,x))[0].completada).toBe(false)})
  test('juego sin configurar 404',async()=>{const y=await curso(e,E('A'));await sql('delete from juegos_revisiones where capsula_id=$1',[y.p]);const r=await texto(e.K.sup,y,'foto-1');console.log(r.s,r.j.message);expect(r.s).toBe(404)})
  test('juego en revisión y curso en revisión: 409 y no cambia',async()=>{const y=await curso(e,E('A')),z=await curso(e,E('A'));expect((await pide(e.K.sup,'POST',`/capacitaciones/${y.c}/capsulas/${y.p}/juego/${y.rev}/enviar`)).s).toBe(201);await sql(`update capacitaciones set estado='IN_REVIEW' where id=$1`,[z.c]);const a=await texto(e.K.sup,y,'foto-1'),b=await texto(e.K.admin,z,'foto-1');console.log(a.s,a.j.message,'|',b.s,b.j.message);expect([a.s,b.s]).toEqual([409,409]);for(const w of [y,z])expect((await lista(e.K.sup,w))[0].completada).toBe(false)})
})
describe('CP-1049 · otra empresa',()=>{
  test('no puede marcar ni ver el espacio (administrador y supervisor)',async()=>{const x=await curso(e,E('Secreto'));for(const r of ['admin','sup']){expect((await texto(otra.K[r],x,'foto-1')).s).toBe(404);const l=await pide(otra.K[r],'GET',`/capacitaciones/${x.c}/imagenes-juegos`);expect(l.s).toBe(404);expect(JSON.stringify(l.j)).not.toContain('Secreto')}const y=await curso(otra,E('Propio'));expect((await texto(e.K.sup,{c:y.c,p:x.p},'foto-1')).s).toBe(404);expect((await texto(e.K.sup,{c:x.c,p:y.p},'foto-1')).s).toBe(404);expect((await lista(e.K.sup,x))[0].completada).toBe(false)})
})
describe('CP-1040 · lo que recibe el trabajador en cada juego',()=>{
  test.each(Object.keys(plantillas))('%s: llega «solo texto», no el pendiente, y no revela la respuesta',async t=>{const x=await curso(e,E('Marcado como texto','Sigue pendiente'),{autor:'admin',plantilla:t});await texto(e.K.admin,x,'foto-1');await publicar(e,x);const r=await jugar(e.K.trab,x);expect(r.s).toBe(200);expect(r.j.payload.espaciosImagen).toEqual([{id:'foto-1',descripcion:'Marcado como texto',soloTexto:true}]);expect(JSON.stringify(r.j)).not.toMatch(/correctaId|explanation|Sigue pendiente/)})
})
