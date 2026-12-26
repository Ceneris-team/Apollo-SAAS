// QA APO-515 · API de sesión contra la API compilada de dev 1dd323ef y PostgreSQL real.
const {sec,sql,cred}=require('./lib.cjs'),API='http://127.0.0.1:3134/api'
const galletas=r=>Object.fromEntries(r.headers.getSetCookie().map(c=>c.split(';')[0].split(/=(.*)/s).slice(0,2)))
const pide=(m,u,k,b)=>fetch(API+u,{method:m,headers:{...(k?{cookie:Object.entries(k).map(([a,v])=>`${a}=${v}`).join('; ')}:{}),...(b?{'content-type':'application/json'}:{})},body:b&&JSON.stringify(b)})
const login=async u=>{const r=await pide('POST','/auth/login',null,cred(u));expect(r.status).toBe(200);return galletas(r)}
const solo=(k,n)=>({[n]:k[n]}),sid=k=>JSON.parse(Buffer.from(k.apollo_access.split('.')[1],'base64url')).sid
const vivas=async s=>(await sql('select count(*)::int n from sesiones where familia_id=$1 and revocada_en is null and reemplazada_por_id is null',[s]))[0].n
describe('CP-1055 · /auth/me y renovación',()=>{
  test.each([['admin','ADMINISTRADOR_EMPRESA'],['sup','SUPERVISOR'],['trab','TRABAJADOR']])('GET /auth/me de %s devuelve su rol y empresa, sin contraseña ni tokens',async(u,rol)=>{const r=await pide('GET','/auth/me',await login(u)),j=await r.json();expect(r.status).toBe(200);expect(j).toMatchObject({id:sec.U[u],usuario:u,rol,empresaId:sec.A,debeCambiarPassword:false});expect(JSON.stringify(j)).not.toMatch(/password_?hash|token|\$2[aby]\$/i)})
  test('las cookies son HttpOnly y SameSite=Lax; acceso 5 min y renovación 30 min',async()=>{const c=(await pide('POST','/auth/login',null,cred('admin'))).headers.getSetCookie();expect(c.find(x=>x.startsWith('apollo_access='))).toMatch(/HttpOnly; Path=\/; SameSite=Lax; Max-Age=300/);expect(c.find(x=>x.startsWith('apollo_refresh='))).toMatch(/HttpOnly; Path=\/api\/auth; SameSite=Lax; Max-Age=1800/)})
  test('sin cookie de acceso: 401 y X-Auth-Refresh; el refresh la renueva y /auth/me vuelve a 200',async()=>{const k=await login('admin'),r=await pide('GET','/auth/me',solo(k,'apollo_refresh'));expect([r.status,r.headers.get('x-auth-refresh')]).toEqual([401,'required']);const f=await pide('POST','/auth/refresh',solo(k,'apollo_refresh'));expect(f.status).toBe(200);expect((await pide('GET','/auth/me',galletas(f))).status).toBe(200)})
})
describe('CP-1057 · sin sesión válida',()=>{
  test.each([['sin cookies',null],['cookie alterada',{apollo_access:'x.y.z'}]])('%s: /auth/me responde 401 sin datos',async(_,k)=>{const r=await pide('GET','/auth/me',k);expect(r.status).toBe(401);expect(await r.text()).not.toMatch(/stack|prisma|select /i)})
  test('refresh sin cookie: 401 y limpia las cookies',async()=>{const r=await pide('POST','/auth/refresh');expect(r.status).toBe(401);expect(r.headers.getSetCookie().filter(c=>/Max-Age=0/.test(c)).length).toBe(3)})
})
describe('CP-1058 · cierre de sesión',()=>{
  test('tras logout, ni el acceso ni la renovación sirven',async()=>{const k=await login('admin');expect((await pide('POST','/auth/logout',k)).status).toBe(200);expect((await pide('GET','/auth/me',k)).status).toBe(401);expect((await pide('POST','/auth/refresh',k)).status).toBe(401);expect(await vivas(sid(k))).toBe(0)})
})
describe('CP-1056 · causa: dos renovaciones a la vez con la misma cookie',()=>{
  test('una responde 200, la otra 401, y el servidor revoca toda la sesión',async()=>{const k=await login('admin'),r=await Promise.all([1,2].map(()=>pide('POST','/auth/refresh',solo(k,'apollo_refresh')))),e=r.map(x=>x.status).sort(),ok=r.find(x=>x.status===200);const mensaje=(await r.find(x=>x.status===401).json()).message;console.log('refresh simultáneos →',e.join(' y '),'·',mensaje);expect(e).toEqual([200,401]);expect(await vivas(sid(k))).toBe(0);expect((await pide('GET','/auth/me',galletas(ok))).status).toBe(401)})
})
describe('CP-1059 y CP-1060 · permisos y aislamiento',()=>{
  test.each(['capsulas','materiales','preguntas'])('trabajador: GET %s → 403',async s=>expect((await pide('GET',`/capacitaciones/${sec.curso}/${s}`,await login('trab'))).status).toBe(403))
  test.each(['capsulas','materiales','preguntas'])('empresa B: GET %s del curso de A → 404 sin datos',async s=>{const r=await pide('GET',`/capacitaciones/${sec.curso}/${s}`,await login('admin.b'));expect(r.status).toBe(404);expect(await r.text()).not.toMatch(/altura|barbiquejo/i)})
})
