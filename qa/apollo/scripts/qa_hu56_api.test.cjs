// QA HU-56 (APO-256) · API real con PostgreSQL. Requiere qa_hu56_preparar.cjs (base recién creada) y qa_hu56_api.cjs (:3156).
const {id,pedir,sql,sharp,trazo,form,crear,catalogo,asignar,asignadas,subir,predeterminar,predeterminados,finalizar,certificado,pdf,leerPdf}=require('./qa_hu56_lib.cjs'), A='admin.a'
const F={}; const E='?empresaId='+id(1)
beforeAll(async()=>{ for(const [k,n,c,col] of [['rosa','Ing. Rosa Ñahui Peña','Jefa de Seguridad','#123a8c'],['luis','Dr. Luis Íñigo Vargas','Médico Ocupacional','#8c1212'],['eva','Eva Ríos','Gerente General','#127a3c']]) F[k]=(await crear(A,n,c,await trazo(n,col))).cuerpo.id })

describe('CP-724 · CA-01: alta con nombre, cargo e imagen',()=>{
  test('responde 201, aparece en el catálogo y guarda la imagen como PNG',async()=>{ const r=await crear(A,'  Alta Uno  ','  Cargo Uno ',await trazo('Alta','#000','jpeg')); expect(r.status).toBe(201); expect(Object.keys(r.cuerpo)).toEqual(['id']); expect((await catalogo()).find(f=>f.id===r.cuerpo.id)).toEqual({id:r.cuerpo.id,nombre:'Alta Uno',cargo:'Cargo Uno',cursos:0}); const i=await pedir(A,'GET',`/firmas/${r.cuerpo.id}/imagen`); expect([i.status,i.tipo,(await sharp(i.buf).metadata()).format]).toEqual([200,'image/png','png']) })
  test('el catálogo admite más de dos firmantes',async()=>{ expect((await catalogo()).length).toBeGreaterThan(2) })
})
describe('CP-725 · CA-01: el firmante registrado queda disponible para la empresa',()=>{
  test('está disponible para todos los cursos de la empresa',async()=>{ for(const c of [402,403]) expect((await asignar(A,c,[F.rosa])).status).toBe(200); for(const c of [402,403]) await asignar(A,c,[]) })
  test('un firmante del catálogo «Firmas» está disponible en los firmantes predeterminados de la empresa, sin volver a crearlo',async()=>{ const r=await pedir(A,'GET','/configuracion-certificado/firmantes'); console.log('catálogo:',(await catalogo()).map(f=>f.nombre).join(' | '),'· lo que ofrece /configuracion-certificado/firmantes:',JSON.stringify(r.cuerpo)); expect(JSON.stringify(r.cuerpo)).toContain('Rosa') })
  test('un firmante registrado como predeterminado en «Certificado» está disponible para una capacitación',async()=>{ await predeterminar(A,[{nombre:'Predeterminado Único',cargo:'Gerente',imagenSha256:await subir(A,await trazo('Pred'))}]); const n=(await catalogo()).map(f=>f.nombre); await predeterminar(A,[]); expect(n).toContain('Predeterminado Único') })
  test('predeterminados: el mismo firmante dos veces → 400, igual que en el curso',async()=>{ const x={nombre:'Repetido',cargo:'C',imagenSha256:await subir(A,await trazo('R'))}; const r=await predeterminar(A,[x,x]); await predeterminar(A,[]); expect(r.status).toBe(400) })
})
describe('CP-726 · CA-01: disponible para una capacitación específica',()=>{
  test('se asigna a un curso, en el orden elegido, sin afectar a otro',async()=>{ expect((await asignar(A,404,[F.luis,F.rosa])).status).toBe(200); expect(await asignadas(404)).toEqual([F.luis,F.rosa]); expect((await pedir(A,'GET',`/capacitaciones/${id(404)}/configuracion-certificado`)).cuerpo.firmaIds).toEqual([F.luis,F.rosa]); expect(await asignadas(405)).toEqual([]); expect((await catalogo()).find(f=>f.id===F.luis).cursos).toBe(1) })
})
describe('CP-727 · Objetivo: el certificado sale firmado por el responsable',()=>{
  test('con dos firmas del curso: nombre, cargo e imagen en el PDF, en orden',async()=>{ const r=await finalizar('t1',404); expect(r.cuerpo.codigo).toBeTruthy(); const c=await certificado(r.cuerpo.codigo); expect(c.firmas.map(f=>[f.nombre,f.cargo])).toEqual([['Dr. Luis Íñigo Vargas','Médico Ocupacional'],['Ing. Rosa Ñahui Peña','Jefa de Seguridad']]); const p=await pdf('t1',r.cuerpo.codigo,'cp727-curso'); for(const t of ['Dr. Luis Íñigo Vargas','Médico Ocupacional','Ing. Rosa Ñahui Peña','Jefa de Seguridad']) expect(p.texto).toContain(t); expect(p.texto.indexOf('Luis')).toBeLessThan(p.texto.indexOf('Rosa')) })
  test('sin firmas del curso usa las predeterminadas',async()=>{ await predeterminar(A,[{nombre:'Predeterminado Único',cargo:'Gerente',imagenSha256:await subir(A,await trazo('Pred'))}]); const r=await finalizar('t1',405); const p=await pdf('t1',r.cuerpo.codigo,'cp727-predeterminado'); await predeterminar(A,[]); expect(p.texto).toContain('Predeterminado Único'); expect(p.texto).not.toContain('Rosa') })
  test('con el firmante registrado en el catálogo y sin asignarlo, el certificado sale con un responsable',async()=>{ const r=await finalizar('t2',405); const c=await certificado(r.cuerpo.codigo); const p=await pdf('t2',r.cuerpo.codigo,'cp727-sin-asignar'); console.log('firmas del certificado:',JSON.stringify(c.firmas),'· PDF:',p.texto.slice(-220)); expect(c.firmas.length).toBeGreaterThan(0) })
})
describe('CP-728 · CA-01: datos obligatorios y límites',()=>{
  const alta=async(n,c,q)=>{const r=await crear(A,n,c); if(r.status===201) await pedir(A,'DELETE','/firmas/'+r.cuerpo.id); return [r.status,r.cuerpo.message]}
  test.each([['vacío',''],['solo espacios','   '],['151 caracteres','x'.repeat(151)],['ausente',undefined]])('catálogo: nombre %s → 400 en español',async(_,n)=>{ expect(await alta(n,'Cargo')).toEqual([400,'Revisa el nombre y el cargo de la firma.']) })
  test('catálogo: 150 caracteres, tildes, ñ y apóstrofo se aceptan',async()=>{ expect((await alta('Ñ'.repeat(150),'Ú'.repeat(150)))[0]).toBe(201); expect((await alta("María D'Ángelo Núñez",'Jefa & Médica <SST>'))[0]).toBe(201) })
  test('catálogo: sin imagen → 400',async()=>{ const r=await pedir(A,'POST','/firmas',form({nombre:'Sin Imagen',cargo:'X'})); expect([r.status,r.cuerpo.message]).toEqual([400,'Adjunta la imagen de la firma.']) })
  test.each([['vacío',''],['solo espacios','  ']])('catálogo: cargo %s → 400',async(_,c)=>{ expect((await alta('Sin Cargo',c))[0]).toBe(400) })
  test('predeterminados: sin cargo → 400',async()=>{ const r=await predeterminar(A,[{nombre:'Sin Cargo',cargo:null,imagenSha256:await subir(A,await trazo('SC'))}]); await predeterminar(A,[]); expect(r.status).toBe(400) })
  test('predeterminados: sin imagen de firma → 400',async()=>{ const r=await predeterminar(A,[{nombre:'Sin Imagen',cargo:'Gerente',imagenSha256:null}]); await predeterminar(A,[]); expect(r.status).toBe(400) })
  test('un carácter nulo en el nombre no rompe el servidor',async()=>{ const r=await predeterminar(A,[{nombre:'Nulo\u0000QA',cargo:'X',imagenSha256:null}]); await predeterminar(A,[]); expect(r.status).toBeLessThan(500) })
})
describe('CP-729 · CA-01: archivo de la firma',()=>{
  const sube=async(b,t='image/png')=>{const r=await pedir(A,'POST','/firmas',form({nombre:'Archivo',cargo:'X'},b,'mi firma ñ.png',t)); if(r.status===201) await pedir(A,'DELETE','/firmas/'+r.cuerpo.id); return [r.status,r.cuerpo.message]}
  const relleno=async n=>{const p=await trazo('Peso'); return Buffer.concat([p,Buffer.alloc(n-p.length)])}
  test('PNG y JPG válidos',async()=>{ expect((await sube(await trazo('a')))[0]).toBe(201); expect((await sube(await trazo('a','#000','jpeg'),'image/jpeg'))[0]).toBe(201) })
  test.each([['texto con extensión png',async()=>Buffer.from('no soy una imagen')],['archivo vacío',async()=>Buffer.alloc(0)],['PNG cortado',async()=>(await trazo('a')).subarray(0,300)],['SVG',async()=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')],['WebP',()=>trazo('a','#000','webp')],['GIF',()=>trazo('a','#000','gif')]])('%s → 400 en español',async(_,b)=>{ const [s,m]=await sube(await b()); expect(s).toBe(400); expect(m).toMatch(/imagen/i) })
  test('2 MB exactos entra y 2 MB + 1 byte → 413 en español',async()=>{ expect((await sube(await relleno(2*1024*1024)))[0]).toBe(201); expect(await sube(await relleno(2*1024*1024+1))).toEqual([413,'La imagen de la firma no puede superar los 2 MB.']) })
  test('una imagen totalmente en blanco o transparente no se acepta como firma',async()=>{ const r=[]; for(const bg of ['#ffffff',{r:0,g:0,b:0,alpha:0}]) r.push((await sube(await sharp({create:{width:300,height:100,channels:4,background:bg}}).png().toBuffer()))[0]); expect(r).toEqual([400,400]) })
  test('la misma firma de 1,5 MB sirve en las dos pantallas',async()=>{ const b=await relleno(1.5*1024*1024); const r=await pedir(A,'POST','/configuracion-certificado/firmas',form({},b)); expect([(await sube(b))[0],r.status]).toEqual([201,201]) })
})
describe('CP-730 · CA-01: edición',()=>{
  const img=async i=>(await pedir(A,'GET',`/firmas/${i}/imagen`)).buf
  test('cambiar solo el cargo conserva la imagen; cambiar solo la imagen conserva el texto',async()=>{ const i=(await crear(A,'Edita','Antes')).cuerpo.id,a=await img(i); expect((await pedir(A,'PATCH','/firmas/'+i,form({cargo:'Después'}))).status).toBe(200); expect((await img(i)).equals(a)).toBe(true); expect((await pedir(A,'PATCH','/firmas/'+i,form({},await trazo('Otra','#f00')))).status).toBe(200); expect((await img(i)).equals(a)).toBe(false); expect((await catalogo()).find(f=>f.id===i)).toMatchObject({nombre:'Edita',cargo:'Después'}); await pedir(A,'DELETE','/firmas/'+i) })
  test('sin cambios → 400, inexistente → 404, id mal formado → 400',async()=>{ expect((await pedir(A,'PATCH','/firmas/'+F.eva,form({}))).status).toBe(400); expect((await pedir(A,'PATCH','/firmas/'+id(999),form({cargo:'X'}))).status).toBe(404); const r=await pedir(A,'PATCH','/firmas/abc',form({cargo:'X'})); console.log('id mal formado:',r.status,r.cuerpo.message); expect(r.status).toBe(400) })
})
describe('CP-731 · CA-01: eliminación',()=>{
  test('en uso → 409 y se conserva; sin uso → 204; repetida → 404',async()=>{ const r=await pedir(A,'DELETE','/firmas/'+F.luis); expect([r.status,r.cuerpo.message]).toEqual([409,'Quita la firma de los cursos que la utilizan antes de eliminarla.']); expect((await catalogo()).some(f=>f.id===F.luis)).toBe(true); const i=(await crear(A,'Borrar','X')).cuerpo.id; expect((await pedir(A,'DELETE','/firmas/'+i)).status).toBe(204); expect((await pedir(A,'DELETE','/firmas/'+i)).status).toBe(404) })
})
describe('CP-734 · CA-02: la API rechaza un tercero',()=>{
  test('curso: tres firmas → 400 y conserva las dos',async()=>{ const r=await asignar(A,404,[F.luis,F.rosa,F.eva]); expect([r.status,r.cuerpo.message]).toEqual([400,'Selecciona una fecha válida y hasta 2 firmas.']); expect(await asignadas(404)).toEqual([F.luis,F.rosa]) })
  test('curso: la misma firma dos veces (también en mayúsculas) → 400',async()=>{ for(const x of [F.luis,F.luis.toUpperCase()]){ const r=await asignar(A,404,[F.luis,x]); expect([r.status,r.cuerpo.message]).toEqual([400,'Selecciona firmas distintas.']) } expect(await asignadas(404)).toEqual([F.luis,F.rosa]) })
  test('superadmin: tampoco puede asignar tres',async()=>{ expect((await asignar('super.qa',404,[F.luis,F.rosa,F.eva],E)).status).toBe(400); expect(await asignadas(404)).toHaveLength(2) })
  test('predeterminados: tres → 400 y conserva los dos',async()=>{ const s=await subir(A,await trazo('P')),p=n=>({nombre:'Pred '+n,cargo:'C',imagenSha256:s}); expect((await predeterminar(A,[p(1),p(2)])).status).toBe(200); const r=await predeterminar(A,[p(1),p(2),p(3)]); expect([r.status,r.cuerpo.message]).toEqual([400,'Puedes asignar hasta 2 firmantes.']); expect((await predeterminados()).map(f=>f.nombre)).toEqual(['Pred 1','Pred 2']); await predeterminar(A,[]) })
})
describe('CP-735 · CA-02: la base rechaza un tercero',()=>{
  test('firmas_capacitacion (curso)',async()=>{ await expect(sql('insert into firmas_capacitacion(empresa_id,capacitacion_id,firma_id,orden) values($1,$2,$3,3)',[id(1),id(404),F.eva])).rejects.toThrow(/orden_check/) })
  test('firmantes_certificado (predeterminados)',async()=>{ const e=await sql(`insert into firmantes_certificado(id,empresa_id,orden,nombre,cargo,actualizado_por_id) values(gen_random_uuid(),$1,3,'Tercero','C',$2) returning orden`,[id(1),id(100)]).catch(x=>x.message); await sql('delete from firmantes_certificado where empresa_id=$1',[id(1)]); expect(e).toMatch(/orden_check/) })
})
describe('CP-736 · CA-02: guardados simultáneos',()=>{
  test('curso: 12 a la vez nunca dejan más de 2',async()=>{ const c=[[F.luis,F.rosa],[F.eva],[F.rosa,F.eva],[]]; const r=await Promise.all(Array.from({length:12},(_,i)=>asignar(A,406,c[i%4]))); expect(r.map(x=>x.status)).toEqual(Array(12).fill(200)); expect((await asignadas(406)).length).toBeLessThanOrEqual(2); await asignar(A,406,[]) })
  test('predeterminados: 12 a la vez, sin error del servidor y nunca más de 2',async()=>{ const r=await Promise.all(Array.from({length:12},(_,i)=>predeterminar(A,[{nombre:'Con '+i,cargo:'C'},{nombre:'Cur '+i,cargo:'C'}]))); const n=(await predeterminados()).length; await predeterminar(A,[]); console.log('estados:',r.map(x=>x.status).join(' ')); expect(n).toBeLessThanOrEqual(2); expect(r.filter(x=>x.status>=500)).toHaveLength(0) })
})
describe('CP-737 · Aislamiento entre empresas',()=>{
  const B='admin.b'
  test('B no ve, abre, edita ni borra firmas de A',async()=>{ expect(await catalogo(B)).toEqual([]); expect([(await pedir(B,'GET',`/firmas/${F.rosa}/imagen`)).status,(await pedir(B,'PATCH','/firmas/'+F.rosa,form({nombre:'Hack'}))).status,(await pedir(B,'DELETE','/firmas/'+F.rosa)).status]).toEqual([404,404,404]); expect((await catalogo()).find(f=>f.id===F.rosa).nombre).toBe('Ing. Rosa Ñahui Peña') })
  test('B no puede pedir la empresa A por parámetro',async()=>{ for(const [m,r,b] of [['GET','/firmas'+E],['DELETE',`/firmas/${F.rosa}${E}`],['POST','/firmas'+E,form({nombre:'X',cargo:'Y'},await trazo('x'))]]) expect((await pedir(B,m,r,b)).status).toBe(403) })
  test('B no asigna la firma de A ni toca sus cursos',async()=>{ expect((await asignar(B,410,[F.rosa])).status).toBe(400); expect(await asignadas(410)).toEqual([]); expect((await asignar(B,404,[])).status).toBe(404); expect(await asignadas(404)).toHaveLength(2) })
  test('B no usa la imagen predeterminada de A',async()=>{ const s=await subir(A,await trazo('Privada')); expect((await pedir(B,'GET','/configuracion-certificado/firmas/'+s)).status).toBe(404); expect((await predeterminar(B,[{nombre:'Robo',cargo:'C',imagenSha256:s}])).status).toBe(400) })
})
describe('CP-738 · Permisos',()=>{
  const rutas=[['GET','/firmas'],['POST','/firmas'],['PATCH','/firmas/'+id(1)],['DELETE','/firmas/'+id(1)],['GET',`/firmas/${id(1)}/imagen`],['GET',`/capacitaciones/${id(404)}/configuracion-certificado`],['PUT',`/capacitaciones/${id(404)}/configuracion-certificado`],['GET','/configuracion-certificado/firmantes'],['PUT','/configuracion-certificado/firmantes']]
  test.each([['sin sesión',null,401],['supervisor','sup.lima',403],['trabajador','t1',403]])('%s',async(_,u,s)=>{ for(const [m,r] of rutas) expect([r,m,(await pedir(u,m,r,m==='PUT'?{}:undefined)).status]).toEqual([r,m,s]) })
})
describe('CP-739 · Superadministrador',()=>{
  test('gestiona el catálogo de la empresa elegida; sin empresa → 403',async()=>{ expect((await pedir('super.qa','GET','/firmas')).status).toBe(403); const r=await crear('super.qa','Alta Plataforma','Asesor',undefined,'?empresaId='+id(2)); expect(r.status).toBe(201); expect((await catalogo('admin.b')).map(f=>f.nombre)).toEqual(['Alta Plataforma']); expect((await catalogo()).some(f=>f.nombre==='Alta Plataforma')).toBe(false); expect((await crear('super.qa','X','Y',undefined,'?empresaId='+id(999))).status).toBe(404) })
})
describe('CP-740 · Los certificados emitidos no cambian',()=>{
  test('editar y eliminar al firmante no altera el certificado ya emitido; el siguiente sale con el dato nuevo',async()=>{ const i=(await crear(A,'Firmante Original','Cargo Viejo')).cuerpo.id; await asignar(A,407,[i]); const c=(await finalizar('t3',407)).cuerpo.codigo,a=await pdf('t3',c,'cp740-antes'); await pedir(A,'PATCH','/firmas/'+i,form({nombre:'Firmante Cambiado',cargo:'Cargo Nuevo'},await trazo('Nueva','#f00'))); const n=(await finalizar('t4',407)).cuerpo.codigo; expect((await pdf('t4',n,'cp740-nuevo')).texto).toContain('Firmante Cambiado Cargo Nuevo'.split(' Cargo')[0]); await asignar(A,407,[]); expect((await pedir(A,'DELETE','/firmas/'+i)).status).toBe(204); const d=await pdf('t3',c,'cp740-despues'); expect(d.buf.equals(a.buf)).toBe(true); expect(d.texto).toContain('Firmante Original') })
})
describe('CP-741 · Datos históricos con tres firmas',()=>{
  test('el curso quedó con las dos primeras y el catálogo conserva las tres',async()=>{ expect(await asignadas(401)).toEqual([id(21),id(22)]); expect((await catalogo()).filter(f=>f.nombre.startsWith('Histórico'))).toHaveLength(3); const c=await certificado((await finalizar('t5',401)).cuerpo.codigo); expect(c.firmas.map(f=>f.nombre)).toEqual(['Histórico 1','Histórico 2']) })
})
