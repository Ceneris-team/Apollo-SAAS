// QA HU-73: datos ficticios propios sobre la copia hu73_<QA_K>: segundo administrador con tildes y envíos de identidad con fotos JPEG en la base.
const L=require('./lib.cjs'),{sql,id}=L,sharp=L.req('sharp')
;(async()=>{const x=L.b(),A=x.ids.empresaA,B=x.ids.empresaB
 const [adm]=await sql("select password_hash h from usuarios where usuario='admin.demo'")
 await sql(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password) values($1,$2,'José Ángel','Muñoz Ñahui','jose.munoz',$3,'ADMINISTRADOR_EMPRESA',false)`,[id(1),A,adm.h])
 const [cat]=await sql("select sede_id s,area_id a,puesto_id p from usuarios where usuario='operario.demo'")
 await sql(`insert into puestos(id,empresa_id,area_id,nombre) values($1,$2,$3,'Puesto QA 73')`,[id(2),A,cat.a])
 const {versionConsentimiento:v,textoConsentimiento:tx}=require(L.R+'/apps/api/dist/auth/consentimiento-biometrico.js')
 const jpg=t=>sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#dbe7f5"/><text x="320" y="210" font-size="40" text-anchor="middle" font-family="Arial">${t} FICTICIO</text></svg>`)).jpeg().toBuffer()
 const f=[await jpg('ANVERSO'),await jpg('REVERSO'),await jpg('SELFIE')]
 for(const[n,emp,ape,usu,est]of[[11,A,'Quispe Huamán','rosa.id1','PENDIENTE'],[12,A,'Rojas Peña','luis.id2','PENDIENTE'],[13,A,'Salas Ñique','ana.id3','PENDIENTE'],[21,B,'Torres Beta','pedro.idb.b','PENDIENTE']]){
  const [c]=emp===A?[cat]:await sql("select sede_id s,area_id a,puesto_id p from usuarios where usuario='trabajador.b'")
  await sql(`insert into usuarios(id,empresa_id,sede_id,area_id,puesto_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password,tipo_documento,numero_documento) values($1,$2,$3,$4,$5,$6,$7,$8,$9,'TRABAJADOR',false,'DNI',$10)`,[id(n),emp,c.s,c.a,c.p,{11:'Rosa',12:'Luis',13:'Ana',21:'Pedro'}[n],ape,usu,adm.h,'7373000'+n%10+(emp===A?'1':'2')])
  await sql('insert into consentimientos_biometricos(usuario_id,empresa_id,version,texto) values($1,$2,$3,$4)',[id(n),emp,v,tx])
  await sql('insert into envios_identidad(empresa_id,usuario_id,version,anverso,reverso,selfie,estado,enviado_en) values($1,$2,$3,$4,$5,$6,$7,date_trunc($$milliseconds$$,now()))',[emp,id(n),v,...f,est])}
 await sql('update envios_identidad e set version_datos=u.version_datos_identidad from usuarios u where u.id=e.usuario_id')
 console.log(L.K,'· datos listos · eventos previos',(await sql('select (select count(*) from auditoria_empresas)::int a,(select count(*) from cambios_limites_empresa)::int l,(select count(*) from accesos_fotos_identidad)::int f,(select count(*) from verificaciones_identidad)::int v,(select count(*) from historial_puestos)::int p,(select count(*) from eventos_bitacora)::int e'))[0]);await L.cerrar()
})().catch(e=>{console.error(L.K,e.message);process.exit(1)})
