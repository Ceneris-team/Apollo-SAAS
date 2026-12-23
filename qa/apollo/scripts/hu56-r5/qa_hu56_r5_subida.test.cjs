// QA APO-638 (DEF-181, HU-56): errores de subida de firmas en español, contra la API real compilada.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),L=require('./qa_hu56_lib.cjs')
const A='admin.a',MB=1024*1024,LOG=process.env.QA_LOG
const INGLES=/too many|unexpected|field|malformed|multipart|boundary|missing|invalid|request|internal server|payload|end of/i
let firma,img
const contar=async()=>Number((await L.sql('select count(*) n from firmas_certificado'))[0].n)
const anotar=(cp,pet,r)=>{const t=`${cp} | ${pet} | HTTP ${r.status} | ${JSON.stringify(r.cuerpo).slice(0,230)}`; console.log(t); if(LOG) fs.appendFileSync(LOG,t+'\n')}
/** Formulario con campos y archivos repetibles. */
const f=(campos,archivos=[['imagen',img]])=>{const x=new FormData(); for(const [k,v] of campos) x.append(k,v); for(const [k,b] of archivos) x.append(k,new Blob([b],{type:'image/png'}),'firma.png'); return x}
const BASE=[['nombre','Ana Pérez'],['cargo','Gerente SSOMA']]
/** Petición cruda: permite cuerpos cortados o mal formados. */
const cruda=async(metodo,ruta,tipo,cuerpo)=>{const u=new URL(L.API+ruta),cookie=await L.ses(A); return new Promise((ok,mal)=>{const r=http.request(u,{method:metodo,headers:{cookie,'content-type':tipo,'content-length':Buffer.byteLength(cuerpo)}},s=>{let t='';s.on('data',d=>t+=d).on('end',()=>{let c;try{c=JSON.parse(t)}catch{c=t}ok({status:s.statusCode,cuerpo:c})})}); r.on('error',mal); r.end(cuerpo)})}
/** Rechazo con el código esperado, texto en español y sin guardar nada. */
async function rechazo(cp,pet,codigo,enviar,mensaje){const antes=await contar(); const r=await enviar(); anotar(cp,pet,r); expect(await contar()).toBe(antes); expect(r.status).toBe(codigo); expect(typeof r.cuerpo.message).toBe('string'); expect(r.cuerpo.message).not.toMatch(INGLES); if(mensaje) expect(r.cuerpo.message).toBe(mensaje)}

beforeAll(async()=>{img=await L.trazo('Ana'); const r=await L.crear(A,'Firma base QA','Jefa SSOMA'); expect(r.status).toBe(201); firma=r.cuerpo.id})

const RUTAS=[['POST','/firmas',()=>'/firmas'],['PATCH','/firmas/:id',()=>'/firmas/'+firma]]
describe('Re-testing DEF-181 · CP-574: campo adicional',()=>{
  for(const [m,n,ruta] of RUTAS) test(`${m} ${n} con «rol» de más: 400 en español y no guarda`,()=>rechazo('CP-574',`${m} ${n} + rol`,400,()=>L.pedir(A,m,ruta(),f([...BASE,['rol','ADMIN']])),'Se enviaron demasiados campos en la solicitud.'))
  test('PATCH rechazado no cambia el nombre ni el cargo',async()=>{const [x]=await L.sql('select nombre,cargo from firmas_certificado where id=$1',[firma]); expect(x).toEqual({nombre:'Firma base QA',cargo:'Jefa SSOMA'})})
  test('Como Superadministrador también responde en español',()=>rechazo('CP-574','POST /firmas?empresaId + rol (superadmin)',400,()=>L.pedir('super.qa','POST','/firmas?empresaId='+L.id(1),f([...BASE,['rol','x']]))))
})
describe('CP-945: demás errores de subida en español',()=>{
  for(const [m,n,ruta] of RUTAS){
    test(`${m} ${n} con dos archivos`,()=>rechazo('CP-945',`${m} ${n}, dos archivos`,400,()=>L.pedir(A,m,ruta(),f(BASE,[['imagen',img],['imagen',img]]))))
    test(`${m} ${n} con el archivo en otro campo`,()=>rechazo('CP-945',`${m} ${n}, archivo en «otra»`,400,()=>L.pedir(A,m,ruta(),f(BASE,[['otra',img]]))))
    test(`${m} ${n} con imagen de más de 2 MB`,()=>rechazo('CP-945',`${m} ${n}, imagen 2 MB + 1`,413,()=>L.pedir(A,m,ruta(),f(BASE,[['imagen',Buffer.alloc(2*MB+1)]])),'La imagen de la firma no puede superar los 2 MB.'))
  }
  const parte='--x\r\nContent-Disposition: form-data; name="nombre"\r\n\r\nAna'
  test('formulario cortado',()=>rechazo('CP-945','POST /firmas, formulario cortado',400,()=>cruda('POST','/firmas','multipart/form-data; boundary=x',parte)))
  test('sin separador (boundary)',()=>rechazo('CP-945','POST /firmas, sin boundary',400,()=>cruda('POST','/firmas','multipart/form-data',parte)))
  test('cabecera de parte mal formada',()=>rechazo('CP-945','POST /firmas, cabecera mal formada',400,()=>cruda('POST','/firmas','multipart/form-data; boundary=x','--x\r\nmal\u0001 formada\r\n\r\nAna\r\n--x--\r\n')))
  test('campo sin nombre',()=>rechazo('CP-945','POST /firmas, campo sin nombre',400,()=>cruda('POST','/firmas','multipart/form-data; boundary=x','--x\r\nContent-Disposition: form-data\r\n\r\nAna\r\n--x--\r\n')))
})
describe('CP-946: valor de más de 1 MB en español',()=>{
  for(const [m,n,ruta] of RUTAS) for(const k of ['nombre','cargo']) test(`${m} ${n} con «${k}» de más de 1 MB`,()=>rechazo('CP-946',`${m} ${n}, ${k} > 1 MB`,400,()=>L.pedir(A,m,ruta(),f(BASE.map(([c,v])=>[c,c===k?'a'.repeat(MB+10):v])))))
})
describe('CP-947: la otra subida de firmas y los mensajes propios no cambian',()=>{
  const R='/configuracion-certificado/firmas'
  test('otra subida: imagen válida',async()=>{const r=await L.pedir(A,'POST',R,f([]));anotar('CP-947','POST '+R+' válida',r);expect(r.status).toBe(201)})
  test('otra subida: dos archivos',()=>rechazo('CP-947','POST '+R+', dos archivos',400,()=>L.pedir(A,'POST',R,f([],[['imagen',img],['imagen',img]]))))
  test('otra subida: sin archivo',()=>rechazo('CP-947','POST '+R+', sin archivo',400,()=>L.pedir(A,'POST',R,f([],[]))))
  test('sin cargo',()=>rechazo('CP-947','POST /firmas, cargo vacío',400,()=>L.pedir(A,'POST','/firmas',f([['nombre','Ana'],['cargo','  ']])),'Revisa el nombre y el cargo de la firma.'))
  test('sin imagen',()=>rechazo('CP-947','POST /firmas, sin imagen',400,()=>L.pedir(A,'POST','/firmas',f(BASE,[]))))
  test('archivo que no es imagen',()=>rechazo('CP-947','POST /firmas, texto como imagen',400,()=>L.pedir(A,'POST','/firmas',f(BASE,[['imagen',Buffer.from('no soy una imagen')]]))))
  test('tras los rechazos se puede registrar y editar',async()=>{const c=await L.crear(A,'Alta posterior','Gerente');anotar('CP-947','POST /firmas válida',c);expect(c.status).toBe(201);const e=await L.pedir(A,'PATCH','/firmas/'+c.cuerpo.id,f([['nombre','Alta editada']],[]));anotar('CP-947','PATCH /firmas/:id válida',e);expect(e.status).toBe(200)})
})
describe('CP-948: permisos con un campo adicional',()=>{
  const extra=()=>f([...BASE,['rol','x']])
  for(const [u,cod] of [[null,401],['sup.lima',403],['t001',403]]) for(const [m,n,ruta] of RUTAS) test(`${m} ${n} · ${u??'sin sesión'}: ${cod}`,async()=>{const antes=await contar(),r=await L.pedir(u,m,ruta(),extra());anotar('CP-948',`${m} ${n} (${u??'sin sesión'})`,r);expect(r.status).toBe(cod);expect(await contar()).toBe(antes)})
  test('admin de otra empresa no edita la firma',async()=>{const r=await L.pedir('admin.b','PATCH','/firmas/'+firma,f([['nombre','Robo']],[]));anotar('CP-948','PATCH /firmas/:id (empresa B)',r);expect(r.status).toBe(404)})
})
