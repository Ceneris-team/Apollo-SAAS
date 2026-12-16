// QA HU-61 (APO-278) · API real con PostgreSQL. Requiere qa_hu61_preparar.cjs y qa_hu61_api.cjs (:3161).
const L=require('./qa_hu61_lib.cjs'); const {id,ses,pedir,sql,nuevo,enviar,decidir,listar,detalle,R,borrar}=L
const APR={estado:'APROBADA'}, REC=m=>({estado:'RECHAZADA',motivoRechazo:m})
const nombres=r=>r.cuerpo.items.map(i=>i.nombres).sort()
let A,A2,S,ref={}
beforeAll(async()=>{ await sql('delete from consentimientos_biometricos'); [A,A2,S]=[await ses('admin.a'),await ses('admin2.a'),await ses('sup.lima')]
  for(const u of ['maria','carlos','luis','rosa']) ref[u]=await enviar(u); ref.berta=await enviar('berta','qa-hu61-b') })
describe('CP-667 · CA-01: datos de la bandeja',()=>{
  test('cada fila trae tipo, número, fecha de carga y estado, sin fotos ni datos de más',async()=>{ const r=await listar(A,{q:'maria'}); expect(r.status).toBe(200)
    expect(r.cuerpo.items[0]).toEqual({usuarioId:id(110),...ref.maria,estado:'PENDIENTE',nombres:'María José',apellidos:'Núñez Ñahui',tipoDocumento:'DNI',numeroDocumento:'01234567',sede:{id:id(11),nombre:'Lima'}}); expect(r.headers.get('cache-control')).toContain('no-store') })
  test('un trabajador sin documento registrado también aparece',async()=>expect((await listar(A,{q:'rosa'})).cuerpo.items[0].numeroDocumento).toBeNull())
})
describe('CP-668 · CA-01: búsqueda por nombre',()=>{
  test.each([['maria','María José'],['MARÍA','María José'],['jose nunez','María José'],['Ñahui','María José'],['núñez maría','María José'],['García-López','Luis'],['garcia lopez','Luis'],['  carlos ','Carlos']])('«%s» encuentra a %s',async(q,n)=>expect(nombres(await listar(A,{q}))).toEqual([n]))
})
describe('CP-669 · CA-01: búsqueda por DNI o CE',()=>{
  test.each([['01234567',['María José']],['0123',['Luis','María José']],['567',['Carlos','María José']],['001234589',['Luis']],[' 45678912 ',['Carlos']],['99999999',[]]])('«%s»',async(q,n)=>expect(nombres(await listar(A,{q}))).toEqual(n))
})
describe('CP-670 · CA-01: filtro de estado y paginación',()=>{
  test('filtra por estado y combina con el nombre',async()=>{ await decidir(A,113,ref.rosa,APR)
    expect(nombres(await listar(A,{estado:'APROBADA'}))).toEqual(['Rosa']); expect(nombres(await listar(A,{estado:'PENDIENTE'}))).toEqual(['Carlos','Luis','María José']); expect(nombres(await listar(A,{estado:'PENDIENTE',q:'rosa'}))).toEqual([]) })
  test('pagina sin repetir ni perder filas, de más reciente a más antigua',async()=>{ const p1=(await listar(A,{pagina:1,tamano:2})).cuerpo,p2=(await listar(A,{pagina:2,tamano:2})).cuerpo; const t=[...p1.items,...p2.items]
    expect(p1).toMatchObject({total:4,paginas:2}); expect(new Set(t.map(i=>i.usuarioId)).size).toBe(4); expect(t.map(i=>i.enviadoEn)).toEqual(t.map(i=>i.enviadoEn).sort().reverse()) })
})
describe('CP-671 · Entradas raras en la búsqueda',()=>{
  test.each([['!!',400],['😀',400],['%',400],['_',400],['x'.repeat(101),400],['a\u0000b',200],["' or 1=1 --",200]])('«%s» no rompe la API',async(q,s)=>{const r=await listar(A,{q}); expect(r.status).toBe(s); if(s===200) expect(r.cuerpo.items).toEqual([])})
  test.each([['estado','X'],['pagina','0'],['pagina','1.5'],['tamano','101'],['empresaId',id(2)]])('%s=%s responde 400 en español',async(k,v)=>{const r=await listar(A,{[k]:v}); expect(r.status).toBe(400); expect(JSON.stringify(r.cuerpo.message)).not.toMatch(/must|should/)})
  test('una página fuera de rango numérico no causa error interno',async()=>expect((await listar(A,{pagina:'99999999999999999999'})).status).not.toBe(500))
})
describe('CP-672 · Fotos privadas del envío',()=>{
  test.each(['anverso','reverso','selfie'])('%s llega como JPEG sin caché',async f=>{const r=await detalle(A,110,ref.maria,'/fotos/'+f); expect(r.status).toBe(200); expect(r.headers.get('content-type')).toBe('image/jpeg'); expect(r.headers.get('cache-control')).toContain('no-store'); expect((await L.req_sharp(r.buf)).format).toBe('jpeg')})
  test('otra foto o sin referencia: 400',async()=>{expect((await detalle(A,110,ref.maria,'/fotos/x')).status).toBe(400); expect((await detalle(A,110,{})).status).toBe(400)})
})
describe('CP-673 · CA-02: el rechazo exige un motivo',()=>{
  let r; beforeAll(async()=>{r=await nuevo('elena')})
  test.each([['vacío',''],['espacios','   '],['saltos','\n\t'],['espacio duro',' '],['nulo',null],['sin campo',undefined],['número',5]])('%s: 400 y sigue pendiente',async(_,m)=>{const x=await decidir(A,115,r,REC(m)); expect(x.status).toBe(400); expect(x.cuerpo.message[0]).toBe('Indica el motivo del rechazo para el trabajador.'); expect((await sql('select estado from envios_identidad where usuario_id=$1',[id(115)]))[0].estado).toBe('PENDIENTE')})
  test.each([['U+200B','​​'],['U+3164','ㅤ']])('solo caracteres invisibles (%s): debe responder 400',async(_,m)=>{const x=await nuevo('elena'); expect((await decidir(A,115,x,REC(m))).status).toBe(400)})
  test('un carácter nulo en el motivo no debe causar error 500',async()=>{const x=await nuevo('elena'); expect((await decidir(A,115,x,REC('Foto\u0000borrosa'))).status).toBe(400)})
})
describe('CP-674 · CA-02: el trabajador recibe el motivo',()=>{
  test('llega completo, con tildes, saltos y sin espacios sobrantes',async()=>{const r=await nuevo('elena'), m='El reverso está borroso.\n<b>Ñandú</b> «€» 😀'; await decidir(A,115,r,REC('  '+m+'  ')); const c=await pedir('GET','/perfil/consentimiento-biometrico',{cookie:await ses('elena')}); expect(JSON.stringify(c.cuerpo)).toContain(JSON.stringify(m).slice(1,-1)) })
})
describe('CP-675 · CA-02: longitud del motivo',()=>{
  test('un motivo de 1 000 000 de caracteres debe rechazarse con un límite claro',async()=>{const r=await nuevo('elena'); expect((await decidir(A,115,r,REC('x'.repeat(1e6)))).status).toBe(400)})
  test('un cuerpo de más de 2 MB debe avisar en español',async()=>{const r=await nuevo('elena'); expect((await decidir(A,115,r,REC('x'.repeat(3e6)))).cuerpo.message).not.toBe('request entity too large')})
})
describe('CP-677 · CA-03: aprobar registra quién y cuándo',()=>{
  test('autor de la sesión y hora del servidor; visible en el detalle',async()=>{const r=await nuevo('pedro'),t0=Date.now(); const d=await decidir(A,116,r,APR); expect(d.status).toBe(201); const [f]=await sql('select * from verificaciones_identidad where usuario_id=$1',[id(116)]); expect(f).toMatchObject({estado:'APROBADA',motivo_rechazo:null,verificado_por_id:id(100)}); expect(Math.abs(f.verificado_en-t0)).toBeLessThan(5000)
    expect((await detalle(A2,116,r)).cuerpo).toMatchObject({estado:'APROBADA',verificacion:{verificadoPor:{id:id(100),nombres:'Andrea',apellidos:'Revisora Uno'}}}) })
  test('no se puede suplantar al verificador ni la fecha',async()=>{const r=await nuevo('pedro'); for(const x of [{verificadoPorId:id(101)},{verificadoEn:'2020-01-01T00:00:00.000Z'}]) expect((await decidir(A,116,r,{...APR,...x})).status).toBe(400); expect((await decidir(A,116,r,{...APR,motivoRechazo:'x'})).status).toBe(400); expect((await decidir(A,116,r,{estado:'PENDIENTE'})).status).toBe(400)})
})
describe('CP-678 · CA-03: rechazar registra y el historial se conserva',()=>{
  test('rechazo, reenvío y aprobación dejan dos registros con su autor',async()=>{const r1=await nuevo('elena'); await decidir(S,115,r1,REC('Foto borrosa')); const r2=await enviar('elena'); expect((await detalle(A,115,r2)).cuerpo).toMatchObject({estado:'PENDIENTE',motivoRechazo:null,verificacion:null}); await decidir(A,115,r2,APR)
    expect(await sql('select estado,motivo_rechazo,verificado_por_id from verificaciones_identidad where usuario_id=$1 order by verificado_en',[id(115)])).toEqual([{estado:'RECHAZADA',motivo_rechazo:'Foto borrosa',verificado_por_id:id(102)},{estado:'APROBADA',motivo_rechazo:null,verificado_por_id:id(100)}]) })
  test('la aplicación no puede modificar ni borrar el historial',async()=>{const {Client}=L.pg; const c=new Client({connectionString:L.sec.run}); await c.connect(); await c.query("select set_config('app.empresa_id',$1,false)",[id(1)]); const u=await c.query("update verificaciones_identidad set motivo_rechazo='x'"),d=await c.query('delete from verificaciones_identidad'); await c.end(); expect([u.rowCount,d.rowCount]).toEqual([0,0])})
})
describe('CP-679 · CA-03: una sola decisión por envío',()=>{
  test('10 decisiones simultáneas de dos administradores: una gana y nueve reciben 409',async()=>{const r=await nuevo('pedro'); const s=(await Promise.all(Array.from({length:10},(_,i)=>decidir(i%2?A:A2,116,r,i%2?APR:REC('Choque'))))).map(x=>x.status).sort(); expect(s).toEqual([201,...Array(9).fill(409)]); const [h]=await sql('select count(*)::int n, min(v.estado::text) v, min(e.estado::text) e from verificaciones_identidad v join envios_identidad e using(usuario_id) where usuario_id=$1',[id(116)]); expect(h.n).toBe(1); expect(h.v).toBe(h.e)})
  test('si el trabajador reemplazó las fotos, la decisión vieja recibe 409',async()=>{const r=await nuevo('elena'); await decidir(A,115,r,REC('Borrosa')); await enviar('elena'); const x=await decidir(A,115,r,APR); expect(x.status).toBe(409); expect(x.cuerpo.message).toBe('Este envío cambió o ya fue revisado. Actualiza la bandeja.')})
  test('no se puede cambiar una decisión ya tomada',async()=>{const r=await nuevo('pedro'); await decidir(A,116,r,APR); expect((await decidir(A2,116,r,REC('x'))).status).toBe(409)})
})
describe('CP-681 · Detalle 1: el supervisor verifica su sede',()=>{
  test('lista solo Lima y encuentra a su trabajador por DNI',async()=>{const r=await listar(S,{tamano:100}); expect(r.cuerpo.items.every(i=>i.sede.nombre==='Lima')).toBe(true); expect(nombres(await listar(S,{q:'01234567'}))).toEqual(['María José']); expect(nombres(await listar(S,{q:'carlos'}))).toEqual([])})
  test('no ve, no abre fotos ni decide sobre Cusco',async()=>{expect((await detalle(S,111,ref.carlos)).status).toBe(404); expect((await detalle(S,111,ref.carlos,'/fotos/selfie')).status).toBe(404); expect((await decidir(S,111,ref.carlos,APR)).status).toBe(404)})
  test('aprueba en su sede y queda como verificador',async()=>{const r=await nuevo('pedro'); expect((await decidir(S,116,r,APR)).cuerpo.verificadoPorId).toBe(id(102))})
  test('si el trabajador cambia de sede, deja de verlo al instante',async()=>{const r=await nuevo('pedro'); await sql('update usuarios set sede_id=$1 where id=$2',[id(12),id(116)]); try{expect((await decidir(S,116,r,APR)).status).toBe(404)}finally{await sql('update usuarios set sede_id=$1 where id=$2',[id(11),id(116)])}})
})
describe('CP-682 · Permisos y aislamiento entre empresas',()=>{
  const rutas=()=>[['GET',R],['GET',`${R}/${id(110)}?`+new URLSearchParams(ref.maria)],['GET',`${R}/${id(110)}/fotos/selfie?`+new URLSearchParams(ref.maria)],['POST',`${R}/${id(110)}/decision`,{...ref.maria,...APR}]]
  test.each([['sin sesión',null,401],['trabajador','maria',403],['superadmin','super.qa',403],['supervisor sin sede','sup.nada',403]])('%s: 4 rutas cerradas',async(_,u,s)=>{const cookie=u&&await ses(u,u==='super.qa'?null:undefined); for(const [m,r,json] of rutas()) expect((await pedir(m,r,{cookie,json})).status).toBe(s)})
  test('la empresa B no ve, abre ni decide sobre la empresa A, y al revés',async()=>{const B=await ses('admin.b','qa-hu61-b'); expect(nombres(await listar(B,{tamano:100}))).toEqual(['Berta']); for(const [m,r,json] of rutas().slice(1)) expect((await pedir(m,r,{cookie:B,json})).status).toBe(404); expect(nombres(await listar(A,{q:'01234599'}))).toEqual([]); expect((await decidir(A,114,ref.berta,APR)).status).toBe(404); expect((await sql('select estado from envios_identidad where usuario_id=$1',[id(110)]))[0].estado).toBe('PENDIENTE')})
})
describe('CP-684 · Cruce con HU-62: certificados retenidos',()=>{
  test('rechazar no los emite; aprobar emite uno por curso con su nota',async()=>{
    await sql('update avances_capacitacion set certificado_codigo=null where false'); const r=await nuevo('nora'); const codigos=async()=>(await sql('select mejor_nota,certificado_codigo c from avances_capacitacion where usuario_id=$1 order by mejor_nota',[id(117)]))
    if(!(await codigos()).length) for(const [n,t,nota] of [[301,'Curso Uno',15],[302,'Curso Dos',18]]){ await sql(`insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos) values($1,$2,$3,$4,'Ficticio','QA',10,3)`,[id(n),id(1),id(100),t]); await sql(`insert into avances_capacitacion(id,usuario_id,capacitacion_id,mejor_nota,aprobado_en,completado_en,actualizado_en) values($1,$2,$3,$4,now(),now(),now())`,[id(n+100),id(117),id(n),nota]) }
    const antes=await codigos(); if(antes.some(x=>x.c)) return expect(new Set(antes.map(x=>x.c)).size).toBe(2)
    await decidir(A,117,r,REC('Borrosa')); expect((await codigos()).map(x=>x.c)).toEqual([null,null]); await decidir(A,117,await enviar('nora'),APR); const f=await codigos(); expect(f.map(x=>x.mejor_nota)).toEqual([15,18]); expect(new Set(f.map(x=>x.c)).size).toBe(2); expect(f.every(x=>x.c)).toBe(true) })
})
