// CP-563 a CP-569 y CP-571 a CP-576: bloqueo, contenido, firmantes y acceso
const {id,sql,fin,sesion,pedir,finalizar,esperarPdf,ok,s3,fs,resumen}=require('./qa_hu57_lib.cjs')
const req=require('module').createRequire('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json'),sharp=req('sharp')
const {execFileSync}=require('child_process'),crypto=require('crypto')
const texto=(n)=>execFileSync('pdftotext',['-enc','UTF-8','-layout',__dirname+`/../_local/hu57/pdf/${n}.pdf`,'-'],{encoding:'utf8'}).replace(/\s+/g,' ').normalize('NFC')
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const malo=async(q,p)=>{try{await sql('begin');await sql(q,p);await sql('rollback');return 'PERMITIDO'}catch(e){await sql('rollback');return e.message}}
const A='/configuracion-certificado'
;(async()=>{
 const ad=await sesion('admin.a'),adB=await sesion('admin.b','b'),adC=await sesion('admin.c','c')
 const firma=(t,ext='png')=>sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200"><rect width="600" height="200" fill="white"/><text x="60" y="130" font-family="Segoe Script" font-size="80" fill="#102a7a">${t}</text></svg>`)).toFormat(ext).toBuffer()
 const subir=async(k,b,tipo,n)=>{const f=new FormData();if(b)f.append('imagen',new Blob([b],{type:tipo}),n);return pedir(k,'POST',A+'/firmas',f)}
 // CP-574 negativas
 let r=await subir(ad,crypto.randomBytes(1024*1024+10),'image/png','g.png');ok(574,'firma de más de 1 MB rechazada',r.s===400||r.s===413,`${r.s} ${r.j.message}`)
 r=await subir(ad,crypto.randomBytes(3*1024*1024),'image/png','g.png');ok(574,'firma de 3 MB rechazada en español',[400,413].includes(r.s)&&/MB/.test(r.j.message),`${r.s} ${r.j.message}`)
 r=await subir(ad,Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),'image/png','f.png');ok(574,'SVG disfrazado de PNG rechazado',r.s===400,`${r.s} ${r.j.message}`)
 r=await subir(ad,Buffer.alloc(0),'image/png','v.png');ok(574,'archivo vacío rechazado',r.s===400,`${r.s} ${r.j.message}`)
 r=await subir(ad);ok(574,'sin archivo',r.s===400,`${r.s} ${r.j.message}`)
 const put=(k,f)=>pedir(k,'PUT',A+'/firmantes',{firmantes:f})
 for(const [n,f] of [['4 firmantes',Array(4).fill({nombre:'Ana Ruiz'})],['nombre vacío',[{nombre:'   '}]],['nombre de 121',[{nombre:'x'.repeat(121)}]],['cargo de 121',[{nombre:'Ana Ruiz',cargo:'x'.repeat(121)}]],['sin nombre',[{cargo:'Jefe'}]],['campo extra',[{nombre:'Ana Ruiz',rol:'x'}]],['hash inexistente',[{nombre:'Ana Ruiz',imagenSha256:'a'.repeat(64)}]],['cuerpo que no es lista','hola']]){r=await put(ad,f);ok(574,n+' rechazado con mensaje en español',r.s===400&&!/(Too|Invalid|expected|Unrecognized|Required|must)/i.test(JSON.stringify(r.j.message)),`${r.s} «${r.j.message}»`)}
 // firmas válidas
 const h=[];for(const [t,e] of [['C. Rojas','png'],['M. Quispe','jpeg'],['J. Ñahui','png']]){r=await subir(ad,await firma(t,e),'image/'+e,'f.'+e);h.push(r.j.sha256);ok(573,`sube firma ${e}`,r.s===201,`${r.j.ancho}x${r.j.alto}`)}
 r=await put(adB,[{nombre:'Intruso B',imagenSha256:h[0]}]);ok(575,'empresa B no puede usar la firma de A',r.s===400,`${r.s} ${r.j.message}`)
 r=await pedir(adB,'GET',`${A}/firmas/${h[0]}`);ok(575,'empresa B no ve la imagen de firma de A',r.s===404,r.s)
 const tres=[{nombre:'Ing. Carlos Rojas Díaz',cargo:'Gerente de Seguridad',imagenSha256:h[0]},{nombre:'Dra. María Quispe Ñaupari',cargo:'Salud Ocupacional',imagenSha256:h[1]},{nombre:'José Ñahui',cargo:null,imagenSha256:h[2]}]
 r=await put(ad,tres);ok(573,'guarda 3 firmantes en orden',r.s===200&&r.j.firmantes.map(x=>x.nombre).join()===tres.map(x=>x.nombre).join())
 r=await put(adC,[{nombre:'Sin Imagen Pérez',cargo:'Jefa de SSOMA'}]);ok(573,'firmante sin imagen',r.s===200)
 r=await pedir(ad,'GET',A+'/vista-previa');fs.writeFileSync(__dirname+'/../_local/hu57/pdf/previa.pdf',r.b);ok(573,'vista previa',r.s===200,r.h.get('content-type'))
 // CP-568/571/572: emitir y leer PDF
 const emitir=async(n,curso,b,nom,e='a')=>{const k=await sesion('trab'+n,e);const x=await finalizar(k,curso,b);if(!x.j.codigo)throw Error(n+JSON.stringify(x.j));const c=await esperarPdf(x.j.codigo);const d=await pedir(k,'GET',`/certificados/${x.j.codigo}/pdf`);fs.writeFileSync(`${__dirname}/../_local/hu57/pdf/${nom}.pdf`,d.b);return{k,c,d,codigo:x.j.codigo,t:texto(nom)}}
 const hoy=new Intl.DateTimeFormat('es-PE',{day:'numeric',month:'long',year:'numeric',timeZone:'America/Lima'}).format(new Date())
 const m=await emitir(15,1,9,'cp568')
 for(const [q,v] of [['nombre','Reactivada Conserva'],['DNI','DNI 70000015'],['capacitación','Bloqueo y etiquetado de energía (LOTO)'],['nota','Nota final: 18 / 20'],['fecha','Fecha de aprobación: '+hoy],['firma 1','Ing. Carlos Rojas Díaz'],['cargo 1','Gerente de Seguridad'],['firma 2','Dra. María Quispe Ñaupari'],['firma 3','José Ñahui'],['código único',m.codigo],['URL de verificación','/certificados/'+m.codigo]])ok(568,`el PDF muestra ${q}`,m.t.includes(v),v)
 let x=await emitir(16,3,2,'cp571_nota');ok(571,'nota con decimales',/Nota final: 13[.,]3\d \/ 20/.test(x.t),x.t.match(/Nota final: \S+ \/ 20/)?.[0])
 x=await emitir(9,1,10,'cp571_ce');ok(571,'carné de extranjería',x.t.includes('Carné de extranjería 001234567'));ok(571,'nombre con letras fuera del español se imprime legible',!x.t.includes('?'),x.t.match(/certificado a (.*?) Carn/)?.[1])
 x=await emitir(10,1,10,'cp571_sindoc');ok(571,'sin documento imprime «Documento: —»',x.t.includes('Documento: —'))
 const no=await sql("select u.usuario,n.titulo,n.mensaje from notificaciones n join usuarios u on u.id=n.usuario_id where n.tipo='CERTIFICADO_SIN_DOCUMENTO'");ok(571,'avisa al administrador de A y solo a él',no.length===1&&no[0].usuario==='admin.a',no[0]?.mensaje)
 x=await emitir(11,2,1,'cp571_largo');console.log('   texto largo:',x.t.slice(0,700))
 x=await emitir(12,4,1,'cp572_svg','b');ok(572,'logo SVG y 0 firmantes: firma institucional',x.t.includes('Firma institucional')&&x.t.includes('Bórax Ñandú QA S.A.'))
 x=await emitir(13,5,1,'cp572_sinlogo','c');ok(572,'sin logo: razón social en el encabezado',x.t.includes('SERVICIOS SIN LOGO QA E.I.R.L.'));ok(573,'firmante sin imagen en el PDF',x.t.includes('Sin Imagen Pérez'))
 // CP-563 base (superusuario)
 const cod=m.codigo;for(const [col,v] of [['nombre_completo','X'],['numero_documento','1'],['tipo_documento','CE'],['capacitacion_titulo','X'],['nota',20],['aprobado_en','2020-01-01'],['empresa_razon_social','X'],['firmas','[]'],['codigo',crypto.randomUUID()],['pdf_sha256','0'.repeat(64)],['pdf_clave','x'],['estado_pdf','PENDIENTE']]){const e=await malo(`update certificados set ${col}=$1 where codigo=$2`,[v,cod]);ok(563,`UPDATE ${col} rechazado`,/no se puede modificar/.test(e),e)}
 let e=await malo('delete from certificados where codigo=$1',[cod]);ok(563,'DELETE rechazado',/no se puede eliminar/.test(e),e)
 e=await malo('truncate certificados cascade');ok(563,'TRUNCATE CASCADE rechazado',/no se puede/.test(e),e)
 e=await malo('update avances_capacitacion set certificado_codigo=null where certificado_codigo=$1',[cod]);ok(563,'el avance no puede soltar el certificado',/no se puede modificar/.test(e),e)
 e=await malo('delete from imagenes_firma');ok(563,'imagen de firma no se borra',/no se puede/.test(e),e)
 // CP-564
 for(const met of ['PUT','PATCH','DELETE','POST'])for(const ruta of [`/certificados/${cod}`,`/certificados/${cod}/documento`,`/certificados/${cod}/pdf`]){r=await pedir(ad,met,ruta,{nombre:'X',nota:20});ok(564,`${met} ${ruta.replace(cod,':codigo')}`,r.s===404||r.s===405,r.s)}
 // CP-566 cambios de origen
 const doc0=(await pedir(m.k,'GET',`/certificados/${cod}/documento`)).b.toString(),pub0=(await pedir(null,'GET',`/certificados/${cod}`)).b.toString(),h0=sha(m.d.b)
 ok(565,'hash del PDF descargado = hash registrado',h0===m.c.pdf_sha256)
 await sql("update usuarios set nombres='Cambiada',numero_documento='79999999' where id=$1",[id(3,15)]);await sql("update capacitaciones set titulo='Título cambiado' where id=$1",[id(4,1)]);await sql("update empresas set razon_social='Otra razón',logo_url=null,color_primario='#ff0000' where id=$1",[id(1,1)]);await put(ad,[{nombre:'Firmante Nuevo'}])
 const d1=await pedir(m.k,'GET',`/certificados/${cod}/pdf`);ok(566,'PDF idéntico tras cambiar nombre, DNI, curso, empresa y firmantes',sha(d1.b)===h0)
 ok(566,'documento y verificación pública idénticos',(await pedir(m.k,'GET',`/certificados/${cod}/documento`)).b.toString()===doc0&&(await pedir(null,'GET',`/certificados/${cod}`)).b.toString()===pub0)
 // CP-567 reactivación
 r=await pedir(ad,'POST',`/capacitaciones/${id(4,1)}/intentos/${id(3,15)}/reactivar`);ok(567,'el administrador reactiva',r.s===201,r.s)
 ok(567,'el certificado sigue disponible',(await pedir(m.k,'GET',`/certificados/${cod}/pdf`)).s===200)
 await sql("update empresas set razon_social='Minera Andina QA S.A.C.',logo_url='/api/uploads/logos/logo-a.png',color_primario='#0f766e' where id=$1",[id(1,1)]);await sql("update capacitaciones set titulo='Bloqueo y etiquetado de energía (LOTO)' where id=$1",[id(4,1)]);await put(ad,tres)
 // CP-575/576
 const otro=await sesion('trab16'),b=await sesion('trab12','b'),sup=await sesion('sup.a'),su=await sesion('super.qa',null)
 for(const s of ['pdf','documento'])for(const [q,k,esp] of [['sin sesión',null,401],['otro trabajador de A',otro,404],['trabajador de B',b,404],['administrador de B',adB,404],['supervisor de A',sup,403],['administrador de A',ad,200],['superadmin',su,200]]){r=await pedir(k,'GET',`/certificados/${cod}/${s}`);ok(575,`${s} · ${q}`,r.s===esp,r.s)}
 for(const [q,k,esp] of [['sin sesión',null,401],['trabajador',otro,403],['supervisor',sup,403]]){r=await pedir(k,'GET',A+'/firmantes');ok(575,`configuración · ${q}`,r.s===esp,r.s)}
 r=await pedir(adB,'GET',A+'/firmantes');ok(575,'admin B solo ve sus firmantes',r.j.firmantes.length===0)
 r=await pedir(null,'GET',`/certificados/${cod}`);ok(576,'verificación pública sin DNI, nota ni empresa interna',r.s===200&&Object.keys(r.j).sort().join()==='curso,estado,fecha,nombre',JSON.stringify(r.j))
 for(const v of [crypto.randomUUID(),'abc',"1' or 1=1"]){r=await pedir(null,'GET','/certificados/'+encodeURIComponent(v));ok(576,`código inexistente o inválido «${v.slice(0,8)}»`,r.s===404,r.j.message)}
 // CP-565 manipular S3
 const clave=`empresas/${id(1,1)}/certificados/${cod}.pdf`;const w=await s3.put(clave,Buffer.from('%PDF-falso'),{IfNoneMatch:'*'}).then(()=>'SOBRESCRITO',z=>z.name);ok(565,'S3 rechaza sobrescribir (escritura condicional)',w==='PreconditionFailed',w)
 await s3.put(clave,Buffer.from('%PDF-falso'));r=await pedir(m.k,'GET',`/certificados/${cod}/pdf`);ok(565,'PDF alterado en S3 por fuera: la API no lo entrega',r.s===500&&!r.b.toString().startsWith('%PDF'),`${r.s} ${r.j.message}`);await s3.put(clave,m.d.b)
 ok(565,'restaurado: vuelve a entregarse',(await pedir(m.k,'GET',`/certificados/${cod}/pdf`)).s===200)
 fs.writeFileSync(__dirname+'/../_local/hu57/codigo.json',JSON.stringify({cod}))
 resumen();await fin()
})().catch(e=>{console.error(e);process.exit(1)})
