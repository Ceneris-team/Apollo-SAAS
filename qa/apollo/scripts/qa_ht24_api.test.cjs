// QA HT-24 (APO-427) · API real + PostgreSQL + S3 local con cifrado y credenciales. Datos y fotos ficticios.
const L=require('./qa_ht24_lib.cjs'),{id,R,B,ses,pedir,abrir,sql,comoApi,subir,enviar,objetos,limpiar,enlace,accesos,envio,rechazar,proxy,S3,s3,login}=L
const FOTOS=['anverso','reverso','selfie'],espera=ms=>new Promise(r=>setTimeout(r,ms)); let admin
beforeAll(async()=>{admin=await ses('admin.a');await proxy('reglas',[])}); afterEach(()=>proxy('reglas',[]))
const listo=async(n,u)=>{await limpiar(n);return enviar(u)}
const url=async(c,n,ref,f)=>{const r=await enlace(c,n,ref,f);expect(r.status).toBe(200);return r.cuerpo.url}

describe('CP-706 · Las tres fotos quedan cifradas en el bucket',()=>{
  it('anverso, reverso y selfie están en S3 con AES256 y la base solo guarda la referencia',async()=>{
    await limpiar(110);await proxy('limpiar');await enviar('ana');const f=await envio(110),p=`empresas/${id(1)}/identidad/${id(110)}/${f.objeto_id}/`
    expect([f.anverso,f.reverso,f.selfie]).toEqual([null,null,null]);expect(await objetos(110)).toEqual(FOTOS.map(x=>p+x+'.jpg'))
    for(const Key of await objetos(110)){const h=await s3.send(new S3.HeadObjectCommand({Bucket:B,Key}));expect(h).toMatchObject({ServerSideEncryption:'AES256',ContentType:'image/jpeg',CacheControl:'private, no-store'})}
    const puts=(await proxy('log')).filter(x=>x.metodo==='PUT');expect(puts).toHaveLength(3);expect(puts.every(x=>x.sse==='AES256'&&!x.acl)).toBe(true)})
  it('la foto que abre el revisor es la misma que está en el bucket',async()=>{
    const ref=await listo(110,'ana');for(const c of FOTOS){const r=await abrir(admin,await url(admin,110,ref,c));expect(r.status).toBe(200);expect(r.headers.get('content-type')).toBe('image/jpeg');expect(r.headers.get('cache-control')).toBe('private, no-store');const o=await s3.send(new S3.GetObjectCommand({Bucket:B,Key:(await objetos(110)).find(k=>k.endsWith(c+'.jpg'))}));expect(Buffer.from(await o.Body.transformToByteArray()).equals(r.buf)).toBe(true)}})
})
describe('CP-707 · El bucket rechaza el acceso directo',()=>{
  it('sin credenciales no se lee ni se lista',async()=>{await listo(110,'ana');const h=`http://${B}.s3.localhost.localstack.cloud:4624/`;for(const k of await objetos(110))expect((await fetch(h+k)).status).toBe(403);expect((await fetch(h+'?list-type=2')).status).toBe(403)})
  it('el enlace de la API no revela la dirección ni la clave del objeto',async()=>{const ref=await listo(110,'ana'),r=await enlace(admin,110,ref),d=await pedir('GET',`${R}/${id(110)}?`+new URLSearchParams(ref),{cookie:admin}),o=(await envio(110)).objeto_id;expect(r.cuerpo.url).toMatch(/^\/api\/verificaciones-identidad\//);expect(JSON.stringify([r.cuerpo,d.cuerpo])).not.toContain(o)})
})
describe('CP-708 · Fotos guardadas antes de HT-24',()=>{
  const ref=async()=>{const f=await envio(119);return{version:f.version,enviadoEn:f.enviado_en.toISOString()}}
  it('se abren con enlace temporal y quedan en la auditoría',async()=>{await sql('delete from accesos_fotos_identidad where usuario_id=$1',[id(119)]);expect((await abrir(admin,await url(admin,119,await ref()))).status).toBe(200);expect(await accesos(119)).toHaveLength(1)})
  it('también quedan en el bucket cifrado y no en PostgreSQL',async()=>{const f=await envio(119);expect({enBucket:(await objetos(119)).length,enPostgreSQL:FOTOS.filter(c=>f[c]).length}).toEqual({enBucket:3,enPostgreSQL:0})})
})
describe('CP-709 · Falla S3 al guardar o al borrar',()=>{
  it.each(FOTOS)('si falla al subir %s: 503 en español, sin envío y sin restos',async campo=>{await limpiar(111);await proxy('reglas',[{metodo:'PUT',texto:campo+'.jpg'}]);const r=await subir('beto');expect(r.status).toBe(503);expect(r.cuerpo.message).toBe('No se pudieron guardar las fotos de identidad.');expect(await envio(111)).toBeUndefined();expect(await objetos(111)).toEqual([]);await proxy('reglas',[]);expect((await subir('beto')).status).toBe(201)},60000)
  it('un reenvío fallido conserva las fotos del intento anterior',async()=>{const ref=await listo(111,'beto');await rechazar(admin,111,ref);const a=await objetos(111);await proxy('reglas',[{metodo:'PUT',texto:'selfie.jpg'}]);expect((await subir('beto')).status).toBe(503);expect(await objetos(111)).toEqual(a);expect((await envio(111)).estado).toBe('RECHAZADA')},60000)
  it('si falla el borrado de las fotos reemplazadas, se eliminan cuando S3 se recupera',async()=>{const ref=await listo(111,'beto');await rechazar(admin,111,ref);await proxy('reglas',[{metodo:'DELETE',texto:'.jpg'}]);expect((await subir('beto')).status).toBe(201);await proxy('reglas',[]);const v=(await envio(111)).objeto_id;const limite=Date.now()+125000;while(Date.now()<limite&&(await objetos(111)).some(k=>!k.includes(v)))await espera(1000);expect((await objetos(111)).filter(k=>!k.includes(v))).toEqual([])},150000)
})
describe('CP-710 · Falla la base después de subir a S3',()=>{
  const trigger=e=>sql(`create or replace function qa_falla() returns trigger language plpgsql as $$ begin raise exception 'QA: base no disponible'; end $$; drop trigger if exists qa_falla on envios_identidad; create trigger qa_falla before ${e} on envios_identidad for each row execute function qa_falla()`)
  afterEach(()=>sql('drop trigger if exists qa_falla on envios_identidad'))
  it('primer envío: no quedan fotos sin registro en el bucket',async()=>{await limpiar(112);await trigger('insert');const r=await subir('carla');expect(r.status).toBe(500);expect(await envio(112)).toBeUndefined();expect(await objetos(112)).toEqual([])})
  it('reenvío: no quedan fotos sin registro en el bucket',async()=>{const ref=await listo(112,'carla');await rechazar(admin,112,ref);const v=(await envio(112)).objeto_id;await trigger('update');expect((await subir('carla')).status).toBe(500);expect((await objetos(112)).filter(k=>!k.includes(v))).toEqual([])})
})
describe('CP-711 · Envíos simultáneos',()=>{
  it('doble envío y doble reenvío: gana uno y solo quedan sus tres fotos',async()=>{await limpiar(113);await subirPrevio();for(const vuelta of [1,2]){const s=(await Promise.all([subir('dario','A'),subir('dario','B')])).map(r=>r.status).sort();expect(s).toEqual([201,409]);const f=await envio(113);expect(await objetos(113)).toHaveLength(3);expect((await objetos(113)).every(k=>k.includes(f.objeto_id))).toBe(true);if(vuelta===1)expect((await rechazar(admin,113,{version:f.version,enviadoEn:f.enviado_en.toISOString()})).status).toBe(201)}},60000)
  async function subirPrevio(){const c=await ses('dario'),a=await pedir('GET','/perfil/consentimiento-biometrico',{cookie:c});await pedir('PUT','/perfil/consentimiento-biometrico',{cookie:c,json:{acepto:true,version:a.cuerpo.version}})}
})
describe('CP-712 · Producción sin bucket configurado',()=>{
  it('rechaza el envío con 503 y no guarda las fotos en la base',async()=>{await limpiar(114);const r=await subir('elsa','','http://localhost:3125/api');expect(r.status).toBe(503);expect(r.cuerpo.message).toBe('El almacenamiento de identidad no está disponible.');expect(await envio(114)).toBeUndefined()})
})
describe('CP-713 · El enlace vence a los 60 segundos',()=>{
  it('abre a los 50 s y se rechaza pasados los 60 s',async()=>{const ref=await listo(115,'fabio'),u=await url(admin,115,ref);await espera(50000);expect((await abrir(admin,u)).status).toBe(200);await espera(11000);const r=await abrir(admin,u);expect(r.status).toBe(403);expect(r.cuerpo.message).toBe('El enlace de la foto venció o no es válido.');expect(await accesos(115)).toHaveLength(1)},90000)
})
describe('CP-714 · Enlaces incompletos o alterados',()=>{
  it('no entrega la foto ni la audita',async()=>{const ref=await listo(116,'gina'),otra=await listo(115,'fabio'),u=await url(admin,116,ref),q=new URL('http://x'+u),t=q.searchParams.get('token'),con=f=>{const x=new URL(q);f(x);return x.pathname+x.search}
    const r={};for(const [n,v] of Object.entries({'sin token':con(x=>x.searchParams.delete('token')),'token vacío':con(x=>x.searchParams.set('token','')),'vencimiento ampliado':con(x=>x.searchParams.set('token',(Number(t.split('.')[0])+3600)+'.'+t.split('.')[1])),'firma alterada':con(x=>x.searchParams.set('token',t.slice(0,-2)+(t.endsWith('AA')?'BB':'AA'))),'otra foto':con(x=>{x.pathname=x.pathname.replace('selfie','anverso')}),'otra persona':con(x=>{x.pathname=x.pathname.replace(id(116),id(115));x.searchParams.set('enviadoEn',otra.enviadoEn)}),'otro intento':con(x=>x.searchParams.set('enviadoEn',otra.enviadoEn)),'token repetido':u+'&token='+t}))r[n]=(await abrir(admin,v)).status
    expect(r).toEqual({'sin token':400,'token vacío':403,'vencimiento ampliado':403,'firma alterada':403,'otra foto':403,'otra persona':403,'otro intento':403,'token repetido':400});expect([...await accesos(116),...await accesos(115)]).toEqual([])})
  it('el mensaje del enlace sin token está en español',async()=>{const ref=await listo(116,'gina'),r=await pedir('GET',`${R}/${id(116)}/fotos/selfie?`+new URLSearchParams(ref),{cookie:admin});expect(r.status).toBe(400);expect(JSON.stringify(r.cuerpo.message)).not.toMatch(/must be|should/)})
  it('tras reenviar, el enlace del intento anterior ya no abre',async()=>{const ref=await listo(116,'gina'),u=await url(admin,116,ref);await rechazar(admin,116,ref);await enviar('gina');expect((await abrir(admin,u)).status).toBe(404)})
})
describe('CP-715 · Solo abre quien tiene permiso',()=>{
  it('emisión: administrador y supervisor de la sede sí; el resto no',async()=>{const ref=await listo(116,'gina'),r={};for(const [u,s] of [['admin.a'],['sup.lima'],['sup.cusco'],['admin.b','qa-ht24-b'],['gina'],['super.qa',null]])r[u]=(await enlace(await ses(u,s),116,ref)).status;r['sin sesión']=(await enlace(undefined,116,ref)).status;expect(r).toEqual({'admin.a':200,'sup.lima':200,'sup.cusco':404,'admin.b':404,gina:403,'super.qa':403,'sin sesión':401})})
  it('apertura: un enlace válido no sirve a otra cuenta ni sin sesión',async()=>{const ref=await listo(116,'gina'),u=await url(admin,116,ref),r={};for(const [c,s] of [['admin2.a'],['sup.lima'],['sup.cusco'],['admin.b','qa-ht24-b'],['gina'],['super.qa',null]])r[c]=(await abrir(await ses(c,s),u)).status;r['sin sesión']=(await abrir(undefined,u)).status;expect(Object.values(r).every(x=>[401,403,404].includes(x))).toBe(true);expect(r['sin sesión']).toBe(401);expect(await accesos(116)).toEqual([])})
})
describe('CP-716 · El permiso se revisa al abrir',()=>{
  it('supervisor cambiado de sede con un enlace vigente',async()=>{const ref=await listo(116,'gina'),c=await login('sup.lima'),u=await url(c,116,ref);try{await sql('update usuarios set sede_id=$1 where id=$2',[id(12),id(102)]);expect([401,403,404]).toContain((await abrir(c,u)).status)}finally{await sql('update usuarios set sede_id=$1 where id=$2',[id(11),id(102)])}expect(await accesos(116)).toEqual([])})
  it('revisor desactivado con un enlace vigente',async()=>{const ref=await listo(116,'gina'),c=await login('admin2.a'),u=await url(c,116,ref);try{await sql('update usuarios set activo=false where id=$1',[id(101)]);expect([401,403]).toContain((await abrir(c,u)).status)}finally{await sql('update usuarios set activo=true where id=$1',[id(101)])}expect(await accesos(116)).toEqual([])})
  it('sesión cerrada con un enlace vigente',async()=>{const ref=await listo(116,'gina'),c=await login('admin2.a'),u=await url(c,116,ref);const s=await pedir('POST','/auth/logout',{cookie:c});expect(s.status).toBeLessThan(300);const r=await abrir(c,u);console.log('apertura tras cerrar sesión:',r.status);expect(r.status).toBe(401)})
})
describe('CP-717 · La auditoría registra cada apertura',()=>{
  it('quién, de quién, qué foto, qué envío y cuándo; pedir el enlace no cuenta',async()=>{const ref=await listo(117,'hugo'),sup=await ses('sup.lima'),t0=Date.now()-1000;const u=await url(sup,117,ref,'anverso');expect(await accesos(117)).toHaveLength(0);await abrir(sup,u);await abrir(sup,u);await abrir(admin,await url(admin,117,ref,'reverso'));const a=await accesos(117);expect(a.map(x=>[x.empresa_id,x.usuario_id,x.actor_id,x.foto,x.version,x.enviado_en.toISOString()])).toEqual([[id(102),'anverso'],[id(102),'anverso'],[id(100),'reverso']].map(([q,f])=>[id(1),id(117),q,f,ref.version,ref.enviadoEn]));expect(a.every(x=>x.consultado_en>=t0&&x.consultado_en<=Date.now()+1000)).toBe(true)})
  it('el registro se conserva después de reenviar las fotos',async()=>{const ref=await listo(117,'hugo');await abrir(admin,await url(admin,117,ref));await rechazar(admin,117,ref);await enviar('hugo');expect(await accesos(117)).toHaveLength(1)})
})
describe('CP-718 · Sin auditoría no hay foto',()=>{
  it('si falla el registro, no se entrega la imagen',async()=>{const ref=await listo(118,'irma'),u=await url(admin,118,ref);try{await sql(`create or replace function qa_falla() returns trigger language plpgsql as $$ begin raise exception 'QA'; end $$; create trigger qa_falla_a before insert on accesos_fotos_identidad for each row execute function qa_falla()`);const r=await abrir(admin,u);expect(r.status).toBe(500);expect(r.headers.get('content-type')).not.toContain('image')}finally{await sql('drop trigger if exists qa_falla_a on accesos_fotos_identidad')}})
  it('si S3 no entrega la foto: 503 en español y sin registro',async()=>{const ref=await listo(118,'irma'),u=await url(admin,118,ref);await proxy('reglas',[{metodo:'GET',texto:'selfie.jpg'}]);const r=await abrir(admin,u);expect(r.status).toBe(503);expect(r.cuerpo.message).toBe('No se pudo cargar la foto de identidad.');expect(await accesos(118)).toEqual([])},30000)
})
describe('CP-719 · El historial está protegido en la base (rol de la API)',()=>{
  it('no se edita, borra, vacía ni lee desde otra empresa, ni admite registros ajenos',async()=>{const ref=await listo(118,'irma');await abrir(admin,await url(admin,118,ref));const T='accesos_fotos_identidad'
    expect((await comoApi(id(1),`select * from ${T} where usuario_id=$1`,[id(118)])).rowCount).toBe(1);expect((await comoApi(id(2),`select * from ${T}`)).rowCount).toBe(0);expect((await comoApi('',`select * from ${T}`)).rowCount).toBe(0)
    expect((await comoApi(id(1),`update ${T} set actor_id=$1`,[id(101)])).rowCount).toBe(0);expect((await comoApi(id(1),`delete from ${T}`)).rowCount).toBe(0);await expect(comoApi(id(1),`truncate ${T}`)).rejects.toThrow(/permission denied/)
    const ins=(emp,actor)=>comoApi(id(2),`insert into ${T}(id,empresa_id,usuario_id,actor_id,version,enviado_en,foto) values(gen_random_uuid(),$1,$2,$3,'x',now(),'selfie')`,[emp,id(118),actor]);await expect(ins(id(1),id(100))).rejects.toThrow(/row-level security/);await expect(ins(id(2),id(100))).rejects.toThrow(/row-level security/);expect(await accesos(118)).toHaveLength(1)})
})
