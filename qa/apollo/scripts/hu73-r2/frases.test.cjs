// QA HU-73 R2 · variantes de los arreglos que no trae la prueba del dev. Base propia: hu73r2_var.
const L=require('./lib.cjs'),{pedir,sql,bit,ev,comoApi,id}=L,x=L.b(),A=x.ids.empresaA,B=x.ids.empresaB
const S='super.qa',AD='admin.demo',BB='admin.b';let cat,u,ub,sup
const n=async(q,v)=>(await sql(q,v))[0].n,evs=()=>n('select count(*)::int n from eventos_bitacora')
beforeAll(async()=>{[cat]=await sql("select u.sede_id s,u.area_id a,u.puesto_id p,s.nombre sn,a.nombre an,p.nombre pn from usuarios u join sedes s on s.id=u.sede_id join areas a on a.id=u.area_id join puestos p on p.id=u.puesto_id where usuario='operario.demo'");[u]=await sql("select id,usuario from usuarios where usuario='tecnico.demo'");[ub]=await sql("select id,usuario from usuarios where usuario='trabajador.b'");[sup]=await sql("select id from usuarios where usuario='super.qa'")})
afterAll(()=>L.cerrar())
describe('CP-1194 · DEF-272 · Contraseñas escritas en el motivo',()=>{
 const ver=async motivo=>{expect((await pedir(S,'PATCH',`/empresas/${B}/suspender`,{motivo})).status).toBe(200);expect((await pedir(S,'PATCH',`/empresas/${B}/reactivar`,{})).status).toBe(200);const e=(await ev(BB,{accion:'EMPRESA_SUSPENDIDA'}))[0];console.log('«'+motivo+'» → «'+e.detalle.split('Motivo: ')[1]+'»');return e.detalle}
 test.each(['La contraseña es Secreta99','clave: Secreta99','clave Secreta99','token Secreta99','CLAVE=Secreta99','contraseña "Secreta99"','contraseña temporal: Secreta99','contraseña temporal Secreta99','clave de acceso Secreta99','La contraseña del usuario es Secreta99','La clave del administrador es Secreta99','contraseñas: Secreta99','contraseña (Secreta99)','contraseña - Secreta99','pwd: Secreta99'])('Se oculta: %s',async m=>expect(await ver(m)).not.toContain('Secreta99'))
 test.each(['Clave de sol S.A.C.','Cambio de contraseña pendiente','Olvidó la contraseña y no responde','Cliente clave para el negocio','No recuerda la clave porque cambió de equipo','Token vencido'])('No se borra de más: %s',async m=>expect(await ver(m)).toContain(m))
})
