# Uso: py armar_r5.py  (desde qa/apollo)
import json,copy,re
r=json.load(open('_trabajo/APO-120_HU-25_R4_datos.json',encoding='utf-8')); S='f882c5f'; F='29/12/2026'; E='../03_Evidencias/HU25/R5-f882c5f/'
d={k:copy.deepcopy(r[k]) for k in ('proyecto','alcance','tablero','clave','hu','titulo','nombre_ticket','subtarea_qa','modulo','nivel','rama','sello','responsable_qa','proyecto_nombre','sprint','observaciones')}
d.update(ronda=5,fecha=F,version='1.5',commit=S,ramas='dev @ f882c5f; arreglo en 976e373 (Ccasani, 28/12, PR 135)',integracion='Integrado en dev: PR 135 (976e373 y 358fe80)',ambiente=r['ambiente'],veredicto='NO APTO')
d['resumen']='<b>No aprueba.</b> Los dos defectos de la ronda anterior están cerrados (DEF-229 y DEF-242). El mismo arreglo trajo dos nuevos: al mover una pregunta dentro del mismo PDF, su origen cambia (DEF-257), y un trabajador puede obtener contenido que todavía tiene bloqueado (DEF-258). 38 de 41 casos aprobados.'
defs=[
 ('DEF-257','CP-1141','Mover una pregunta dentro del mismo PDF cambia su origen','Conservar la diapositiva y la cápsula de las que salió.','Una pregunta de las diapositivas 1–2 se mueve a otra cápsula del mismo PDF. El panel pasa a decir «diapositivas 3–5» y muestra la 3. Si la pregunta guarda su número de diapositiva, la imagen es correcta, pero nombra la cápsula nueva como origen.','Fallido','Severidad media; bloquea el cierre. El supervisor revisa la pregunta con un origen equivocado. Es una regresión: con el código de la ronda 4 pasa. Solución: usar el rango guardado en la pregunta, no el de la cápsula actual.','APO-121'),
 ('DEF-258','CP-1138, CP-1139','La ruta nueva de video entrega contenido bloqueado','Respetar el orden de las cápsulas y entregar solo videos.','El trabajador recibe el video de una cápsula bloqueada; la ruta anterior lo impide. También descarga el PDF original completo, con las diapositivas de cápsulas que aún no puede abrir. Se hizo por la API, no desde un botón.','Fallido','Severidad media; bloquea el cierre. Permite saltarse el orden del curso. No expone datos de otra empresa. Solución: quitar el rol trabajador de esa ruta y aceptar solo mp4 y mov.','APO-121'),
 ('DEF-229','CP-1080, CP-1082','Mover una pregunta sin origen le inventa uno','Seguir diciendo «sin fuente registrada».','ANTES: al moverla por segunda vez recibía un origen inventado.\n\nAHORA: sigue sin fuente y «Regenerar» no se habilita ni cobra.','Cerrado','Corregido en 976e373, incluido en dev. Verificado con los mismos pasos, en la API y en 4 pantallas.','APO-121'),
 ('DEF-242','CP-1081','El video de origen no carga si no tiene cápsulas','Ver el video en el minuto del que salió la pregunta.','ANTES: quedaba en «Cargando fragmento de video…».\n\nAHORA: carga y reproduce desde 0:10. Si no está disponible, lo dice.','Cerrado','Corregido en 976e373, incluido en dev. Verificado con los mismos pasos y con video en proceso, con error y eliminado.','APO-121, APO-122')]
new=lambda a:' (nuevo)' if a in('DEF-257','DEF-258') else ''
d['hallazgos_veredicto']=[dict(hallazgo=f'{a} · {t}{new(a)}',esperado=e,observado=o,veredicto=v,justificacion=j) for a,c,t,e,o,v,j,s in defs]
d['defectos_detalle']=[dict(id=a,subtarea=s,caso=c,titulo=t,esperado=e,observado=o,veredicto='Abierto' if v=='Fallido' else v,justificacion=j) for a,c,t,e,o,v,j,s in defs]
d['metricas']=dict(r['metricas'],defectos_num=2,defectos_texto='defectos abiertos<br>(DEF-229 y DEF-242 cerrados)',casos_disenados=41,casos_ejecutados=41,casos_aprobados=38,casos_fallidos=3,defectos_producto=4,defectos_abiertos=2,defectos_bloqueantes=2,automatizadas_aprobadas=92,automatizadas_fallidas=12,automatizadas_detalle='API 40 de 46 y pantalla 52 de 58. Fallan por DEF-257 (8) y DEF-258 (4)',rq_total=4,rq_cubiertos=4,rq_aprobados=2,obligatorios_fallidos=3)
d['subtareas']=[
 dict(clave='APO-121',tarea='Crear endpoints para editar, eliminar y regenerar',pasa='No pasa',estado='En curso',fundamento='Editar, eliminar y regenerar pasan. La API cambia el origen al mover dentro del mismo PDF (DEF-257) y la ruta nueva entrega contenido bloqueado (DEF-258).'),
 dict(clave='APO-122',tarea='Construir pantalla de revisión de preguntas con su fuente',pasa='Pasa',estado='Listo para validación',fundamento='DEF-242 cerrado: el video carga sin cápsulas y avisa si no está disponible. El origen equivocado de DEF-257 lo envía la API.'),
 dict(clave='APO-123',tarea='Pruebas QA de los criterios de aceptación',pasa='Pendiente',estado='En curso',fundamento='Ronda 5 ejecutada: 38 de 41. Falta repetir CP-1138, CP-1139 y CP-1141.'),
 dict(clave='APO-587',tarea='Revisar CA y criterio de terminado; registrar evidencias y defectos',pasa='Pendiente',estado='En curso',fundamento='CA-01 no cumple por DEF-257; CA-02 cumple. DEF-258 también bloquea el cierre.')]
c1,c2=r['criterios']
d['criterios']=[
 dict(criterio='CA-01',nombre=c1['nombre'],casos='CP-879 a CP-884, CP-894, CP-896, CP-899, CP-1034 a CP-1038, CP-1080 a CP-1083, CP-1137 a CP-1143',esperado=c1['esperado'],observado='ANTES: una pregunta sin origen recibía uno inventado, y el video no cargaba sin cápsulas.\n\nAHORA: ambos están corregidos. Al mover una pregunta a otra cápsula del mismo PDF, el panel muestra otras diapositivas u otra cápsula.',justificacion='DEF-229 y DEF-242 cerrados. DEF-257 abierto.',veredicto='Fallido'),
 dict(criterio='CA-02',nombre=c2['nombre'],casos=c2['casos'],esperado=c2['esperado'],observado='ANTES: pasaba.\n\nAHORA: sigue pasando. Editar, eliminar o regenerar cambia solo esa pregunta.',justificacion='Todos sus casos pasan en la API y en pantalla.',veredicto='Aprobado')]
d['ciclo']=[
 dict(tipo='Smoke',alcance='Compilación, 84 migraciones desde cero, web, inicio de sesión y banco de preguntas. Base cubierta por el CI: integrado en dev',comando='turbo build · preparar.cjs mig · smoke.cjs',resultado='Pasa',evidencia='EV-HU25-76 y 77'),
 dict(tipo='Sanity',alcance='Fuente de una pregunta de IA sin origen, fuente de video y edición inválida (400)',comando='smoke.cjs',resultado='Pasa',evidencia='EV-HU25-76'),
 dict(tipo='Re-testing',alcance='DEF-229 (CP-1080 y CP-1082) y DEF-242 (CP-1081): corregidos, con los mismos pasos y datos',comando='node --test · Playwright',resultado='Pasa',evidencia='EV-HU25-73, 74, 78, 80 a 84'),
 dict(tipo='Regresión',alcance='Los 31 casos aprobados de HU-25: pasan. Casos nuevos alrededor del arreglo: 4 de 7 pasan (fallan CP-1138, CP-1139 y CP-1141). HU-24, que usa el código cambiado: 59 de 61; las otras 2 son DEF-241 y OBS-171, ya registradas',comando='node --test · Playwright · jest',resultado='No pasa',evidencia='EV-HU25-69 a 72, 78 a 91')]
d['usabilidad']=[
 dict(pantalla='Panel Fuente',punto='U1 Mensaje claro',observado='El título dice «Diapositivas 1–2» y el aviso, «rango de diapositivas 3–5». Se contradicen.',esperado='El mismo rango en el título, el aviso y la imagen.',registro='DEF-257',nivel='Medio'),
 dict(r['usabilidad'][2])]
def ev(g,n,casos,sub,res,tit,**k): return dict(grupo=g,id=f'EV-HU25-{n}',casos=casos,subtareas=sub,resultado=res,titulo=tit,**{a:(E+b if a in('imagen','html','consola','jest_json') else b) for a,b in k.items()})
A,B,C='Evidencia de los defectos','Defectos cerrados','Reportes de las herramientas'; T='APO-121 y APO-122'; h=dict(ancho_px=1100,max_partes=1)
NV='CP-1081, CP-1141 a CP-1143'
d['evidencias']=[
 ev(A,69,'DEF-257 · CP-1141','APO-121','Pasa','<b>Pregunta 4, antes de moverla.</b> Viene de las diapositivas 1–2 y muestra la 1',imagen='ui/24a-antes-escritorio.png',alto_cm=6.4),
 ev(A,70,'DEF-257 · CP-1141','APO-121','No pasa','<b>La misma pregunta, movida a «Arnés parte 2».</b> Dice 3–5 y muestra la diapositiva 3',imagen='ui/24a-despues-escritorio.png',alto_cm=6.4),
 ev(A,71,'DEF-257 · CP-1141','APO-121','No pasa','<b>Pregunta de la diapositiva 2, movida a «Arnés parte 2».</b> La imagen es correcta, pero nombra una cápsula que no contiene esa diapositiva',imagen='ui/24b-despues-escritorio.png',alto_cm=6.4),
 ev(A,72,'DEF-257 y DEF-258 · CP-1137 a CP-1141','APO-121','No pasa','<b>node --test, casos nuevos por API.</b> 7 de 13. Fallan 4 por DEF-258 y 2 por DEF-257',consola='api-nuevas.log',comando='node --test nuevas.test.cjs',desde='409 {',lineas=30),
 ev(B,73,'DEF-229 · CP-1080','APO-121','Pasa','<b>Pregunta sin origen movida dos veces.</b> Sigue «sin fuente registrada»',imagen='ui/22-sin-fuente-movida-dos-veces-escritorio.png',alto_cm=6.4),
 ev(B,74,'DEF-242 · CP-1081',T,'Pasa','<b>Video de origen sin cápsulas.</b> Carga y ofrece «Ir al minuto 0:10»',imagen='ui/CP-1081b-sin-capsulas.png',alto_cm=6.4),
 ev(B,75,'CP-1143','APO-122','Pasa','<b>Video con error.</b> El panel dice el motivo y no ofrece «Ir al minuto»',imagen='ui/27b-error-escritorio.png',alto_cm=6.4),
 ev(C,76,'Smoke y sanity','Todas','Pasa','<b>Smoke y sanity.</b> Web, sesión, banco de preguntas y fuentes',consola='smoke.log',comando='node smoke.cjs',lineas=12),
 ev(C,77,'CP-896','APO-121','Pasa','<b>Migraciones desde cero y relleno.</b> 84 migraciones',consola='migracion_relleno.log',comando='node preparar.cjs mig',lineas=14),
 ev(C,78,'CP-879 a CP-888, CP-890 a CP-892, CP-900 a CP-902, CP-1033, CP-1034, CP-1036, CP-1080, CP-1082','APO-121','Pasa','<b>node --test, API.</b> 33 de 33',consola='api-historia.log',comando='node --test api.test.cjs',desde='CP-1033',lineas=39),
 ev(C,79,'CP-1141','APO-121','Pasa','<b>Los mismos casos con el código de la ronda 4.</b> 3 de 3: DEF-257 es una regresión del arreglo',consola='api-1141-con-codigo-r4.log',comando='node --test --test-name-pattern=CP-1141 nuevas.test.cjs',lineas=14),
 ev(C,80,'CP-1037, CP-1038, CP-1081, CP-1083',T,'Pasa','<b>Playwright, curso con dos videos.</b> 7 de 7',html='playwright-dos-videos/index.html',**h),
 ev(C,81,'CP-879 a CP-902, CP-1033 a CP-1036, CP-1080, CP-1082',T,'Pasa','<b>Playwright, escritorio.</b> 18 de 18',html='playwright-escritorio/index.html',**h),
 ev(C,82,'CP-884, CP-894, CP-898, CP-1035, CP-1080',T,'Pasa','<b>Playwright, laptop.</b> 4 de 4',html='playwright-laptop/index.html',**h),
 ev(C,83,'CP-884, CP-894, CP-898, CP-1035, CP-1080',T,'Pasa','<b>Playwright, Android emulado.</b> 4 de 4',html='playwright-android/index.html',**h),
 ev(C,84,'CP-879, CP-882, CP-884, CP-894, CP-898, CP-1080',T,'Pasa','<b>Playwright, iPhone 15 emulado (WebKit).</b> 4 de 4',html='playwright-iphone/index.html',**h),
 ev(C,85,'CP-897','APO-122','Pasa','<b>Playwright, IA sin configurar.</b> 1 de 1',html='playwright-sin-ia/index.html',**h),
 ev(C,86,NV,T,'No pasa','<b>Playwright, casos nuevos en escritorio.</b> 5 de 7. Fallan las 2 de DEF-257',html='playwright-escritorio-nuevas/index.html',**h),
 ev(C,87,NV,T,'No pasa','<b>Playwright, casos nuevos en Android emulado.</b> 5 de 7. Fallan las 2 de DEF-257',html='playwright-android-nuevas/index.html',**h),
 ev(C,88,'CP-1081, CP-1141, CP-1143',T,'No pasa','<b>Playwright, casos nuevos en iPhone emulado.</b> 4 de 6. Fallan las 2 de DEF-257',html='playwright-iphone-nuevas/index.html',**h),
 ev(C,89,'Pruebas del desarrollador','APO-121','Pasa','<b>Jest, preguntas, video y permisos.</b> 781 de 781',jest_json='jest-dev.json',max_filas=6),
 ev(C,90,'Pruebas del desarrollador','APO-121','Pasa','<b>Prueba de DEF-229 del desarrollador, con el código anterior al arreglo.</b> También pasa 21 de 21: no detecta el fallo',consola='jest-dev-sin-arreglo.log',comando='jest preguntas-hu25.spec.ts',lineas=14),
 ev(C,91,'Impacto en HU-24','APO-121','Pasa','<b>Jest, cápsulas con IA (HU-24).</b> 59 de 61. Las 2 que fallan ya estaban registradas: DEF-241 y OBS-171',jest_json='impacto-hu24.json',max_filas=8)]
M={55:[77],56:[78],57:[81],58:[82,83],59:[84],60:[85],61:[80],64:[73],65:[74]}
def nums(t):
    o=[]
    for a,b in re.findall(r'(\d+)(?: a (\d+))?',t): o+=range(int(a),int(b or a)+1)
    return o
def fmt(l):
    l=sorted(set(l)); g=[]
    for n in l:
        if g and n==g[-1][1]+1: g[-1][1]=n
        else: g.append([n,n])
    p=[]
    for a,b in g: p+= [f'{a} a {b}'] if b-a>1 else [str(x) for x in range(a,b+1)]
    return 'EV-HU25-'+(', '.join(p[:-1])+' y '+p[-1] if len(p)>1 else p[0])
AJ={'CP-1080':'Sigue «sin fuente registrada» en los 4 recorridos y en las 4 pantallas. «Regenerar» responde 400 y no cobra.','CP-1081':'El video carga y se reproduce desde 0:10, con video que nunca tuvo cápsulas y con cápsulas eliminadas.','CP-1082':'Dice «sin fuente registrada», también después de moverla dos veces.'}
CE={'CP-1080':'DEF-229 (cerrado)','CP-1082':'DEF-229 (cerrado)','CP-1081':'DEF-242 (cerrado)'}
casos=[]
for c in r['casos']:
    l=[m for n in nums(c['evidencia'].replace('EV-HU25-','')) for m in M.get(n,[])]
    if c['id']=='CP-1081': l+=[86,87,88]
    casos.append(dict(c,resultado='Aprobado',observado=AJ.get(c['id'],c['observado']),defecto=CE.get(c['id'],c['defecto']),evidencia=fmt(l)))
nuevos=[
 ('CP-1137','CA-01','Quién puede pedir el video de origen por la ruta nueva','Solo quien tiene acceso al curso','Supervisor y administrador lo obtienen. Otra empresa, otro supervisor o un trabajador sin el curso reciben 404; sin sesión, 401.','',[72],'Seguridad','Alta','RQ-264'),
 ('CP-1138','CA-01','El trabajador pide el video de una cápsula bloqueada por la ruta nueva','Se niega, igual que por la ruta de la cápsula','La ruta de la cápsula responde 409. La nueva responde 200 y el video se descarga. También entrega un video que no está en ninguna cápsula.','DEF-258',[72],'Seguridad','Alta','RQ-264'),
 ('CP-1139','CA-01','Pedir un PDF por la ruta de video','Se rechaza','Responde 200 y entrega el PDF original completo. El trabajador ve el identificador del PDF en las imágenes de la cápsula 1.','DEF-258',[72],'Seguridad','Alta','RQ-264'),
 ('CP-1140','CA-01','Ruta nueva con video en proceso, con error o sin terminar de subir','Devuelve el estado, sin enlace','Devuelve el estado y el motivo, sin enlace al video.','',[72],'Integración','Media','RQ-237'),
 ('CP-1141','CA-01','Mover una pregunta a otra cápsula del mismo material','Conserva su diapositiva o minuto y su cápsula de origen','En video se conserva. En PDF, el rango 1–2 pasa a 3–5 con otra imagen, o se nombra la cápsula nueva.','DEF-257',[69,70,71,72,79,86,87,88],'Funcional','Alta','RQ-237'),
 ('CP-1142','CA-01','Video convertido (HLS) sin cápsulas: «Ir al minuto»','Se reproduce desde 0:10','Se reproduce desde 0:10 en escritorio y Android.','',[86,87],'E2E','Media','RQ-237'),
 ('CP-1143','CA-01','Video de origen en proceso, con error o eliminado','Lo dice y no ofrece «Ir al minuto»','Muestra un aviso, conserva la frase y no ofrece «Ir al minuto».','',[75,86,87,88],'E2E','Media','RQ-237')]
d['casos']=casos+[dict(id=a,criterio=ca,caso=n,resultado='Fallido' if df else 'Aprobado',observado=o,defecto=df,evidencia=fmt(e)) for a,ca,n,es,o,df,e,t,p,rq in nuevos]
d['conclusion']={'texto':'<b>NO APTO:</b> DEF-229 y DEF-242 están cerrados y el CA-02 pasa completo. El CA-01 no se cumple: mover una pregunta dentro del mismo PDF cambia su origen (DEF-257). Además, la ruta nueva de video deja que el trabajador obtenga contenido bloqueado (DEF-258).','temas':[],'no_probado':copy.deepcopy(r['conclusion']['no_probado'])}
d['pendientes']=[dict(pendiente='Corregir DEF-257 y DEF-258, con sus pruebas.',responsable='Dev',bloquea='Sí'),dict(pendiente='Repetir CP-1138, CP-1139 y CP-1141 y la regresión de lo que toque el arreglo.',responsable='QA',bloquea='Sí')]+copy.deepcopy(r['pendientes'][2:])
d['_estado']=dict(ronda=5,fecha=F,commit=S,estado='NO APTO',falta='DEF-257 y DEF-258; OBS-172 (PO); IA real en AWS; documentos 01-06 al cierre del sprint. Siguientes: CP-1144, DEF-259, OBS-183, RG-351, RQ-265, EV-HU25-92.')
SP='apps/api/src/preguntas/preguntas-hu25.spec.ts'; VP='apps/api/src/capsulas/video.service.spec.ts'; PP='apps/client/src/features/preguntas/PreguntasPage.test.tsx'
d['_pruebas_dev']=[dict(zip(('def','ca','tipo','archivo','comprueba','datos'),x)) for x in [
 ('DEF-257','CA-01','Unitaria',SP,'Dada una fuente DIAPOSITIVA con materialId, rango 1–2 y sin capsulaId, cuando la pregunta está en la cápsula 3–5 del mismo PDF, entonces fuente() devuelve desde 1, hasta 2, la imagen 1 y no nombra la cápsula 3–5','Con y sin número de diapositiva; con y sin capsulaId; cápsula del mismo PDF, de otro PDF y sin cápsula'),
 ('DEF-258','Seguridad','Integración con base',VP,'Un trabajador con la cápsula bloqueada no recibe enlace por material (403 o 409) y el supervisor sí','Cápsula bloqueada, video sin cápsula y curso no asignado'),
 ('DEF-258','Seguridad','Unitaria',VP,'obtenerPorMaterial() con un PDF o PPTX responde 404 y no firma ningún enlace','pdf y pptx se rechazan; mp4 y mov pasan'),
 ('DEF-229 (cerrado)','CA-01','Unitaria',SP,'Dada una pregunta sin fuente que ya está en una cápsula, cuando actualizar() la mueve, entonces no guarda ninguna fuente','La pregunta de prueba debe tener capsulaId y capsula; hoy los tiene en null y la prueba pasa también sin el arreglo'),
 ('DEF-242 (cerrado)','CA-01','Componente',PP,'Con una fuente de video sin cápsula, el panel muestra el video o un aviso, y nunca queda cargando','Video listo, en proceso, con error y no disponible; hoy useVideoMaterial siempre devuelve null')]]
com=r['documentos']['libros']; cas=[]
for c,f0 in zip(d['casos'],com[0]['filas']):
    assert c['id']==f0['ID']; f=dict(f0); f.update({'Resultado obtenido':c['observado'],'Estado':'Aprobado','Defecto':c['defecto'] or f0['Defecto'],'Evidencia':c['evidencia'],'Fecha':F,'Test automatizado':'scripts/hu25-r5/','Commit probado':S}); cas.append(f)
for a,ca,n,es,o,df,e,t,p,rq in nuevos: cas.append({'ID':a,'Historia':'APO-120','Requisito':rq,'Tipo':t,'Prioridad':p,'Rol / usuario':'Supervisor, administrador y trabajador de QA' if rq=='RQ-264' else 'Supervisor de QA','Precondición':'Copia de la base original de QA (preparar.cjs)','Pasos':n,'Datos de prueba':'Curso «QA HU25 Trabajo en altura»'+(' y curso 207 de QA' if 72 in e else ''),'Resultado esperado':es,'Resultado obtenido':o,'Estado':'Fallido' if df else 'Aprobado','Defecto':df or 'Ninguno','Evidencia':fmt(e),'Ejecutado por':'Elliot_QA','Fecha':F,'Test automatizado':'scripts/hu25-r5/','Entorno':'Local','Commit probado':S})
regs=[dict(f,**{'Resultado regresión':'Aprobado','Fecha':F}) for f in com[1]['filas']]; tpl=com[1]['filas'][-1]
for a,c,rq,q,p in (('RG-346','CP-1080','RQ-237','Mover dos veces una pregunta de IA sin origen no le inventa uno.','DEF-229'),('RG-347','CP-1081','RQ-237','El video de origen carga aunque no tenga cápsulas.','DEF-242'),('RG-348','CP-1082','RQ-237','Una pregunta de video antigua sigue sin fuente al moverla.','DEF-229'),('RG-349','CP-1137','RQ-264','El video por material no se entrega a otra empresa, a otro supervisor ni sin sesión.','DEF-242'),('RG-350','CP-1143','RQ-237','Si el video de origen no está disponible, el panel lo dice.','DEF-242')):
    regs.append(dict(tpl,**{'ID':a,'Caso':c,'Requisito':rq,'Qué verifica':q,'Por qué está en la suite':f'Riesgo del arreglo de {p}','Defecto relacionado':p,'Resultado regresión':'Aprobado','Fecha':F}))
evs=[]
for e in sorted(d['evidencias'],key=lambda x:x['id']):
    ruta=e.get('imagen') or e.get('html') or e.get('consola') or e.get('jest_json'); ds=sorted(set(re.findall(r'DEF-25[78]',e['casos']+e['titulo'])))
    evs.append({'ID evidencia':e['id'],'Caso':e['casos'],'Historia':'APO-120','Tipo':'Captura' if 'imagen' in e else 'Reporte','Qué muestra':re.sub('<[^>]+>','',e['titulo']),'Nombre de archivo':ruta.split('R5-f882c5f/')[1],'Ubicación':'qa/apollo/03_Evidencias/HU25/R5-f882c5f','_archivo':ruta,'Capturado por':'Elliot_QA','Fecha y hora (Lima)':F,'Commit probado':S,'Estado':'Vigente','Resultado del caso':e['resultado'],**({'Por qué falló (si falló)':', '.join(ds)} if e['resultado']=='No pasa' else {})})
of={f['ID']:f for f in com[4]['filas']}; D={x[0]:x for x in defs}; fd=[]
for k,ev_ in (('DEF-229','EV-HU25-73, 78, 81 a 84'),('DEF-242','EV-HU25-74, 80, 86 a 88')):
    fd.append(dict(of[k],**{'Resultado obtenido':D[k][4],'Evidencia':ev_,'Estado':'Cerrado','Comentarios / resolución':D[k][6]+' Cerrado el '+F}))
PS={'DEF-257':'1. Curso con un PDF y dos cápsulas: diapositivas 1–2 y 3–5.\n2. Abrir una pregunta de IA de la primera > Editar > En una diapositiva o pantalla > la segunda > Guardar.\n3. Abrir Fuente.','DEF-258':'1. Curso publicado y asignado; el trabajador solo tiene abierta la cápsula 1.\n2. Con su sesión, GET /capacitaciones/{curso}/materiales/{material}/video con el identificador de un video bloqueado o del PDF de la cápsula 1.\n3. Abrir el enlace que devuelve.'}
for k,rq,ev_ in (('DEF-257','RQ-237','EV-HU25-69 a 72, 79, 86 a 88'),('DEF-258','RQ-264','EV-HU25-72')):
    x=D[k]; fd.append(dict(of['DEF-242'],**{'ID':k,'Título':x[2],'Requisito':rq,'Caso':x[1],'Severidad':'Media','Prioridad':'Media','Ambiente':'Local · dev @ f882c5f','Pasos para reproducir':PS[k],'Resultado esperado':x[3],'Resultado obtenido':x[4],'Evidencia':ev_,'Fecha reporte':F,'Estado':'Abierto','Comentarios / resolución':x[6]}))
rt=copy.deepcopy(com[6]['filas'])
rt[0].update({'Casos que lo cubren':'CP-879 a CP-884, CP-894, CP-896, CP-899, CP-1034 a CP-1038, CP-1080 a CP-1083, CP-1140 a CP-1143','Estado de ejecución':'Fallido','Defectos':'DEF-257 (DEF-171, DEF-228, DEF-229 y DEF-242 cerrados)','Casos de regresión':rt[0]['Casos de regresión']+', RG-346 a RG-348, RG-350'})
rt.append(dict(rt[0],**{'ID Requisito':'RQ-264','Requisito del cliente':'El video de origen solo se entrega a quien puede verlo, y respeta el orden de las cápsulas','Origen':'Seguridad (orden de cápsulas, HU-45)','Casos que lo cubren':'CP-1137 a CP-1139','Estado de ejecución':'Fallido','Defectos':'DEF-258','Casos de regresión':'RG-349'}))
L=lambda i,f:dict(com[i],filas=f)
hist=dict(com[3]['filas'][0],**{'Ronda':'Ronda 5','Fecha':F,'Commit probado':S,'Casos ejecutados':'41','Aprobados':'38','Fallidos':'3','Defectos nuevos':'2','Defectos cerrados':'2','Observaciones nuevas':'0','Evidencias':'EV-HU25-69 a 91','Comentario':'NO APTO: cerrados DEF-229 y DEF-242; nuevos DEF-257 y DEF-258.'})
d['documentos']=dict(sincronizar_rtm=True,libros=[L(0,cas),L(1,regs),L(2,evs),L(3,[hist]),L(4,fd),L(5,com[5]['filas']),L(6,rt),L(7,[dict(com[7]['filas'][0],**{'Requisitos':'RQ-237 a RQ-239 y RQ-264','Por qué no pasa':'DEF-257 y DEF-258 abiertos','Código en dev':'Sí (f882c5f)'})])])
json.dump(d,open('_trabajo/APO-120_HU-25_R5_datos.json','w',encoding='utf-8'),ensure_ascii=False,indent=1); print(len(cas),len(regs),len(evs),sum(c['resultado']=='Aprobado' for c in d['casos']),[c['evidencia'] for c in d['casos']][:6])
