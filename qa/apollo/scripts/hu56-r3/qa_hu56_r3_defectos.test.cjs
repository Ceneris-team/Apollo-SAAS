// QA HU-56 (APO-256) ronda 3 · DEF-139 y DEF-141 por API real, al crear y al editar, y riesgos del arreglo e3cfd1d.
const L=require('./qa_hu56_lib.cjs'),A='admin.a',{sharp}=L
const ejecucion=Date.now().toString(36)
const plano=(bg,tipo='png')=>sharp({create:{width:300,height:100,channels:4,background:bg}}).flatten(tipo==='jpeg'?{background:'#fff'}:false).toFormat(tipo).toBuffer()
const svg=(c,w=2,tipo='png',fondo)=>{const s=sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="170">${fondo?`<rect width="480" height="170" fill="${fondo}"/>`:''}<path d="M20 120 C90 10 130 170 190 70 S300 20 340 110 S430 90 465 60" fill="none" stroke="${c}" stroke-width="${w}"/></svg>`));return tipo==='jpeg'?s.flatten({background:'#fff'}).jpeg({quality:60}).toBuffer():s.png().toBuffer()}
const alta=(n,c,b)=>L.pedir(A,'POST','/firmas',L.form({nombre:n,cargo:c},b))
const edita=(i,c,b)=>L.pedir(A,'PATCH','/firmas/'+i,L.form(c,b))
const img=async i=>(await L.pedir(A,'GET',`/firmas/${i}/imagen`)).buf
const SIN='La imagen debe tener un trazo de firma visible.'
let base,original
beforeAll(async()=>{base=(await alta('Base '+ejecucion,'Gerente',await L.trazo('Base'))).cuerpo.id;original=await img(base)})
describe('CP-729 · DEF-139: imagen sin trazo visible',()=>{
  const casos=[['blanca PNG',()=>plano('#ffffff')],['blanca JPG',()=>plano('#ffffff','jpeg')],['transparente',()=>plano({r:0,g:0,b:0,alpha:0})],['de un solo color',()=>plano('#335577')],['trazo blanco sobre transparente',()=>svg('#ffffff',7)]]
  test.each(casos)('%s: 400 al crear y al reemplazar; no cambia el catálogo',async(_,b)=>{const n=(await L.catalogo()).length,x=await b();const r=await alta('Vacía','Gerente',x),e=await edita(base,{},x);expect([r.status,r.cuerpo.message]).toEqual([400,SIN]);expect([e.status,e.cuerpo.message]).toEqual([400,SIN]);expect((await L.catalogo()).length).toBe(n);expect((await img(base)).equals(original)).toBe(true)})
})
describe('CP-729 · Riesgo 1: las firmas reales se siguen aceptando',()=>{
  test.each([['trazo fino negro de 1 px',()=>svg('#000',1)],['bolígrafo azul claro',()=>svg('#8fb4e8',2)],['lápiz gris claro',()=>svg('#c8c8c8',2)],['escaneo JPG con fondo crema',()=>svg('#1a2a5a',2,'jpeg','#f3efe4')],['trazo negro sobre transparente',()=>svg('#000',4)]])('%s: 201 y con trazo guardado',async(_,b)=>{const r=await alta('Real','Gerente',await b());expect(r.status).toBe(201);const s=await sharp(await sharp(await img(r.cuerpo.id)).flatten({background:'#fff'}).toBuffer()).stats();expect(Math.max(...s.channels.map(c=>c.max-c.min))).toBeGreaterThanOrEqual(16);await L.pedir(A,'DELETE','/firmas/'+r.cuerpo.id)})
})
describe('CP-728 · DEF-141: caracteres de control',()=>{
  test.each([['nombre',{nombre:'Nulo\u0000QA',cargo:'Cargo'}],['cargo',{nombre:'Nulo QA',cargo:'Car\u0000go'}]])('nulo en el %s: 400 en español al crear y al editar, sin guardar',async(k,d)=>{const n=(await L.catalogo()).length;const r=await alta(d.nombre,d.cargo,await L.trazo('Nulo')),e=await edita(base,{[k]:d[k]});const m=`El ${k} del firmante contiene caracteres de control.`;expect([r.status,r.cuerpo.message]).toEqual([400,m]);expect([e.status,e.cuerpo.message]).toEqual([400,m]);expect((await L.catalogo()).length).toBe(n);expect((await L.catalogo()).find(f=>f.id===base)).toMatchObject({nombre:'Base '+ejecucion,cargo:'Gerente'})})
  test.each(["María D'Ángelo Núñez","Dr. José Ñahui-Peña (CMP 1234)",'Zoë Müller & Asociados'])('riesgo 4 · nombre válido %s: 201',async n=>{const r=await alta(n,'Jefa de Área N.º 2',await L.trazo('Ok'));expect(r.status).toBe(201);expect((await L.catalogo()).find(f=>f.id===r.cuerpo.id).nombre).toBe(n);await L.pedir(A,'DELETE','/firmas/'+r.cuerpo.id)})
})
describe('CP-728 · Riesgo 3: nombre o cargo sin ningún carácter visible',()=>{
  test.each([['espacio de ancho cero U+200B','\u200b\u200b'],['relleno hangul U+3164','\u3164'],['braille vacío U+2800','\u2800']])('%s: 400',async(_,t)=>{const a=await alta(t,'Gerente',await L.trazo('Inv')),b=await alta('Con nombre',t,await L.trazo('Inv'));console.log(_,'nombre',a.status,'cargo',b.status);for(const r of [a,b])if(r.status===201)await L.pedir(A,'DELETE','/firmas/'+r.cuerpo.id);expect([a.status,b.status]).toEqual([400,400])})
})
describe('CP-727 · Riesgo 3: certificado con nombre invisible',()=>{
  test('no se emite un certificado sin nombre visible del firmante',async()=>{const r=await alta('\u200b\u200b','Gerente',await L.trazo('Inv'));if(r.status===201){const c=await L.asignar(A,402,[r.cuerpo.id]),z=await L.finalizar('t12',402);console.log('Nombre invisible · alta',r.status,'· curso',c.status,'· certificado',z.cuerpo.codigo?'emitido':'no emitido');const p=await L.pdf('t12',z.cuerpo.codigo,'cp727-nombre-invisible');console.log('PDF:',p.texto.slice(-260));await L.asignar(A,402,[])}expect(r.status).toBe(400)})
})
describe('CP-727 · Riesgo 2: firma en blanco guardada antes del arreglo',()=>{
  test('no se puede asignar o el certificado no sale con la firma vacía',async()=>{const i=require('crypto').randomUUID();await L.sql('insert into firmas_certificado(id,empresa_id,nombre,cargo,imagen) values($1,$2,$3,$4,$5)',[i,L.id(1),'Blanca previa '+ejecucion,'Gerente',await plano('#ffffff')]);const e=await L.predeterminar(A,[i]),c=await L.asignar(A,403,[i]);console.log('Firma blanca previa · empresa',e.status,e.cuerpo.message??'','· curso',c.status,c.cuerpo.message??'');if(c.status===200){const u=(await L.sql("select usuario from usuarios u where rol='TRABAJADOR' and empresa_id=$1 and usuario>='t010' and not exists(select 1 from certificados x where x.usuario_id=u.id and x.capacitacion_id=$2) order by usuario limit 1",[L.id(1),L.id(403)]))[0].usuario;const t='t'+ +u.slice(1),z=await L.finalizar(t,403);const p=await L.pdf(t,z.cuerpo.codigo,'cp727-blanca-previa');console.log('PDF emitido con el nombre:',p.texto.includes('Blanca previa'))}await L.predeterminar(A,[]);await L.asignar(A,403,[]);expect([e.status,c.status]).toEqual([400,400])})
})
describe('CP-727 · DEF-200: el certificado emitido lleva la imagen de la firma',()=>{
  test('dos firmantes válidos del curso: el PDF contiene el QR y las dos imágenes',async()=>{const a=(await alta('Firma Uno '+ejecucion,'Gerente',await L.trazo('Uno'))).cuerpo.id,b=(await alta('Firma Dos '+ejecucion,'Jefa',await L.trazo('Dos','#8c1212'))).cuerpo.id;expect((await L.asignar(A,406,[a,b])).status).toBe(200);const z=await L.finalizar('t13',406),p=await L.pdf('t13',z.cuerpo.codigo,'cp727-dos-firmas-validas');await L.asignar(A,406,[]);console.log('Nombres en el PDF:',p.texto.includes('Firma Uno'),p.texto.includes('Firma Dos'),'· imágenes en el PDF:',p.imagenes,'(QR + 2 firmas = 3)');expect(p.imagenes).toBe(3)})
})
