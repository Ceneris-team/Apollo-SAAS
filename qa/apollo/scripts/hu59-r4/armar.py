# QA HU-59 R4 · arma el JSON del informe y el consolidado de Jira desde una sola fuente.
import json
F,C,EVD='29/12/2026','6d13976','03_Evidencias/HU59/R4-6d13976/'
P='../'+EVD
CASOS=[
('CP-5032','CA-01','E2E','Alta','Constancias: «Descargar certificado» baja el PDF en un clic','Un clic descarga el PDF sin salir de la lista.','Baja el PDF del servidor en un clic, sin cambiar de página ni abrir otra pestaña (laptop, Pixel 7 e iPhone 15).','Aprobado','DEF-5006 (cerrado)','EV-HU59-R4-01, 02, 05'),
('CP-5033','CA-01','E2E','Alta','Mis capacitaciones › Aprobadas: «Descargar certificado» baja el PDF en un clic','Un clic descarga el PDF sin salir de la lista.','Baja el PDF del servidor en un clic, en los tres dispositivos.','Aprobado','DEF-5006 (cerrado)','EV-HU59-R4-01, 02, 06'),
('CP-5034','CA-01','E2E','Media','La página del certificado también descarga el PDF','Se descarga el mismo PDF.','Se descarga el mismo PDF en los tres dispositivos.','Aprobado','','EV-HU59-R4-01, 02'),
('CP-1158','CA-01','API','Alta','El PDF descargado es el correcto con el diseño actual','Una página con titular, documento, curso, fecha, firmantes y QR de ese certificado.','Todo correcto: datos, logo, dos firmas y QR. La verificación pública lo reconoce.','Aprobado','','EV-HU59-R4-03, 07'),
('CP-1159','Detalle 1','API','Crítica','Solo se descargan los certificados propios','Otro trabajador, otra empresa, supervisor y sin sesión: rechazados.','Otro trabajador y otra empresa: 404. Supervisor: 403. Sin sesión: 401.','Aprobado','','EV-HU59-R4-03'),
('CP-1160','CA-01','E2E','Media','Avisos cuando la descarga no se puede completar','Aviso en español y el reintento descarga.','PDF en preparación, PDF con error y error 500: bien. Sin conexión: aviso técnico en inglés; en iPhone, el reintento no descarga.','Fallido','DEF-264','EV-HU59-R4-01, 02, 04, 09'),
('CP-1161','CA-01','E2E','Media','Certificado retenido: no ofrece la descarga','Sin botón y con el motivo visible.','Dice «Certificado retenido» y no muestra el botón.','Aprobado','','EV-HU59-R4-01, 02, 03'),
('CP-1162','CA-01','E2E','Media','En celular, el botón se ve completo en Constancias','El botón se lee completo sin deslizar la tabla.','Sale cortado: «Descargar Ce…». Quedan ocultos 82 px en iPhone 15 y 74 px en Pixel 7.','Fallido','DEF-263','EV-HU59-R4-04, 08'),
]
DEF=[
dict(id='DEF-264',sev='Media',caso='CP-1160',tit='Sin conexión, el aviso sale en inglés y en iPhone el reintento no descarga',
 esp='Un aviso en español, como «No se pudo descargar el certificado. Inténtalo de nuevo.», y que el reintento descargue al volver la conexión.',
 obs='Aparece «Failed to fetch dynamically imported module: http://…» (laptop y Pixel) o «Importing a module script failed.» (iPhone). En iPhone, al volver la conexión, el botón repite el error hasta recargar la página.',
 aq='Afecta al trabajador con mala señal: no entiende el aviso y, en iPhone, no puede descargar sin recargar.',
 pasos='1) Entrar como trabajador con certificado y abrir «Mi progreso y constancias». 2) Cortar la conexión. 3) Pulsar «Descargar Certificado»: sale el aviso en inglés. 4) Volver a conectar y pulsar otra vez: en iPhone sigue el error. (Aviso: en todas las corridas de los 3 dispositivos; reintento fallido: en todas las de iPhone)',
 causa='MisCapacitacionesPage.tsx · descargar(): el código de la descarga se carga recién al pulsar, y solo se traduce el texto exacto «Failed to fetch». Hipótesis: Safari recuerda la carga fallida y no la vuelve a pedir.',
 sol='Sin conexión siempre sale el aviso en español y el reintento descarga sin recargar. Sugerencia: cargar ese código junto con la página y no mostrar el texto técnico de ningún error de red.'),
dict(id='DEF-263',sev='Baja',caso='CP-1162',tit='En celular, el botón «Descargar certificado» sale cortado en Constancias',
 esp='El botón se lee completo en el celular, sin deslizar la tabla.',
 obs='Se lee «Descargar Ce…» y «Ver certificac…». Al deslizar la tabla para verlo, se corta el nombre del curso.',
 aq='Afecta a quien usa celular. El botón funciona si se pulsa, y en «Mis capacitaciones» se ve bien.',
 pasos='1) Entrar en un celular (393 o 412 px de ancho) como trabajador con certificado. 2) Abrir «Mi progreso y constancias». 3) Bajar a «Constancias»: los dos botones salen cortados. (2/2 celulares)',
 causa='MisCapacitacionesPage.tsx · la columna de los botones ocupa el 42 % de una tabla de ancho fijo y los botones no caben en ella.',
 sol='En celular los dos botones se ven completos junto con el curso, sin deslizar. Sugerencia: poner los botones debajo del nombre del curso.'),
]
PR=[
('DEF-264','CA-01','Componente','MisCapacitacionesPage.test.tsx (existente)','Dado un fallo de red, cuando se pulsa el botón, entonces se lee «No se pudo descargar el certificado. Inténtalo de nuevo.»','«Failed to fetch», «Load failed», «Importing a module script failed.» y «Failed to fetch dynamically imported module…»; un error propio en español se conserva'),
('DEF-264','CA-01','E2E','Nuevo','Dado un corte de red al primer clic, cuando vuelve la conexión y se pulsa otra vez, entonces se descarga el PDF sin recargar','iPhone (WebKit) y Android (Chromium)'),
('DEF-263','CA-01','E2E','Nuevo','Dado un celular, cuando se abre Constancias, entonces los dos botones quedan completos dentro de la tabla, sin deslizar','360, 393 y 412 px; nombre de curso largo; laptop sin cambios'),
]
OBS=[('OBS-5005','El administrador de la empresa puede descargar el certificado de sus trabajadores (responde 200). El ticket solo dice «los certificados propios».','PO','No es necesario para aprobar esta historia. QA asume que está bien: la historia habla del trabajador y el administrador ve los certificados de su empresa. Conviene confirmarlo antes de producción.')]
SUB=[('APO-635','Bug DEF-5006: falta «Descargar certificado» en la lista','Pasa','Hecho','Listo para QA','CP-5032 y CP-5033 pasan en los 3 dispositivos.'),
('APO-270','Agregar descarga de certificados en capacitaciones aprobadas','No pasa','En curso','Listo para validación','La descarga funciona; falta corregir DEF-263 y DEF-264.'),
('APO-271','Pruebas QA de los criterios de aceptación de HU-59','No pasa','En curso','Listo para validación','Faltan las pruebas que detecten DEF-263 y DEF-264.'),
('APO-576','Revisar criterios y registrar evidencias y defectos','No pasa','En pruebas QA','Listo para validación','Queda abierta para el retest de DEF-263 y DEF-264.')]
fil=dict(hallazgo='DEF-5006 / APO-635 · La lista de aprobadas no tenía «Descargar certificado»',esperado='CA-01: «Descargar certificado» en la lista de aprobadas descarga el PDF.',observado='ANTES: solo «Ver certificado», que abría otra página.\n\nAHORA: el botón está en las dos listas y baja el PDF en un clic, sin cambiar de página.',veredicto='Cerrado',justificacion='Commit aee8650. CP-5032 y CP-5033 pasan en laptop, Pixel 7 e iPhone 15 (emulados).')
E=lambda n,c,r,t,g,**k:dict(grupo=g,id=f'EV-HU59-R4-{n:02d}',casos=c,subtareas='APO-635',resultado=r,titulo=t,**k)
H,A='Reportes de las herramientas','Capturas de la app'
EV=[
E(1,'CP-5032 a CP-5034, CP-1160, CP-1161','No pasa','Playwright en laptop y Pixel 7: 16 de 18 pasan; las 2 fallas son de DEF-264',H,html=P+'playwright-laptop-android/index.html',max_partes=1),
E(2,'CP-5032 a CP-5034, CP-1160, CP-1161','No pasa','Playwright en iPhone 15: 7 de 9 pasan; las 2 fallas son de DEF-264',H,html=P+'playwright-iphone/index.html',max_partes=1),
E(3,'CP-1158, CP-1159, CP-1161','Pasa','API real: contenido del PDF y permisos, 29 de 29',H,consola=P+'api.log',comando='node api.cjs',lineas=34),
E(4,'CP-1160, CP-1162','No pasa','Confirmación: botón cortado y reintento tras perder la conexión',H,consola=P+'confirmar-resumen.log',comando='node confirmar.cjs · node iphone_reintento.cjs',lineas=12),
E(5,'CP-5032','Pasa','Constancias en laptop, con el botón en la lista',A,imagen=P+'cp-5032-laptop.png'),
E(6,'CP-5033','Pasa','Mis capacitaciones › Aprobadas en iPhone 15',A,imagen=P+'cp-5033-iphone.png'),
E(7,'CP-1158','Pasa','PDF descargado (datos ficticios)',A,imagen=P+'cp-1158-pdf-t001.png'),
E(8,'CP-1162','No pasa','DEF-263: botones cortados en Constancias, iPhone 15',A,imagen=P+'constancias-sin-deslizar-iphone.png'),
E(9,'CP-1160','No pasa','DEF-264: aviso en inglés sin conexión, iPhone 15',A,imagen=P+'cp-1160-sin-conexion-iphone.png'),
E(10,'Regresión','Pasa','Regresión de certificados (HU-57): 28 de 28',H,consola=P+'regresion-hu57.log',comando='node regresion.cjs',lineas=32),
]
EV.sort(key=lambda e:e['grupo']!=H)
hz=[fil]+[dict(hallazgo=f"{d['id']} · {d['tit']}",esperado=d['esp'],observado=d['obs'],veredicto='Fallido',justificacion=f"Severidad {d['sev'].lower()}; bloquea el cierre de HU-59. {d['aq']}") for d in DEF]
hz+=[dict(hallazgo='OBS-5005 · El administrador descarga el PDF del trabajador',esperado='Confirmar el alcance de «solo propios».',observado='Administrador de la misma empresa: sí. De otra empresa: no.',veredicto='Decisión del PO',justificacion='No bloquea.',criterio_qa=OBS[0][3])]
d=dict(proyecto='APOLLO',proyecto_nombre='Apollo SaaS',alcance='qa',tablero='APO',clave='APO-635',hu='HU-59',titulo='Descargar el certificado desde la lista de aprobadas (DEF-5006)',nombre_ticket='APO-635_DEF-5006_Descargar_certificado_desde_la_lista',subtarea_qa='APO-576',modulo='certificados',ronda=4,sprint='APO Sprint 2',nivel='Ligero',fecha=F,version='1.3',rama='dev',commit=C,integracion='Integrado en dev (aee8650).',
ambiente='Local: base, API, almacenamiento y pantalla reales, con datos ficticios. Laptop 1366, Pixel 7 e iPhone 15 emulados.',veredicto='NO APTO',sello='Creado por Elliot_QA | Aseguramiento de Calidad',responsable_qa='Elliot_QA',
resumen='<b>APO-635 pasa: DEF-5006 queda cerrado.</b> El botón está en las dos listas y descarga el PDF correcto en un clic. <b>La historia HU-59 no aprueba:</b> esta ronda encontró 2 defectos nuevos en ese mismo botón, DEF-263 y DEF-264.',
hallazgos_veredicto=hz,
metricas=dict(casos_disenados=8,casos_ejecutados=8,casos_aprobados=6,casos_fallidos=2,casos_bloqueados=0,casos_pendientes=0,casos_inestables=0,casos_parciales=0,defectos_producto=3,defectos_abiertos=2,defectos_bloqueantes=2,defectos_sin_integrar=0,automatizadas_aprobadas=80,automatizadas_fallidas=4,automatizadas_detalle='API 29/29; pantalla 23/27; regresión de certificados 28/28. Las 4 fallidas son de DEF-264.',rq_total=2,rq_cubiertos=2,rq_aprobados=1,obligatorios_fallidos=2,obligatorios_sin_aprobar=0,observaciones=1,observaciones_abiertas=1,observaciones_po=1,defectos_num=2,defectos_texto='defectos nuevos abiertos (DEF-5006 cerrado)'),
subtareas=[dict(clave=a,tarea=b,pasa=c,estado=e,estado_actual=x,fundamento=f) for a,b,c,e,x,f in SUB],
criterios=[dict(criterio='CA-01',nombre='«Descargar certificado» en la lista de aprobadas descarga el PDF',casos='CP-5032 a CP-5034, CP-1158, CP-1160 a CP-1162',esperado='Al seleccionar «Descargar certificado» en la lista de aprobadas se descarga el PDF.',observado='ANTES: solo «Ver certificado», que abría otra página.\n\nAHORA: un clic descarga el PDF correcto. En celular el botón sale cortado en Constancias, y sin conexión el aviso y el reintento fallan.',justificacion='DEF-5006 cerrado. Abiertos: DEF-263 y DEF-264.',veredicto='Fallido',tono='no'),
 dict(criterio='Detalle 1',nombre='Solo se descargan los certificados propios',casos='CP-1159',esperado='Nadie descarga el certificado de otro trabajador.',observado='Otro trabajador, otra empresa, supervisor y sin sesión: rechazados.',justificacion='Todas las peticiones ajenas se rechazaron.',veredicto='Aprobado',tono='ok')],
ciclo=[dict(tipo='Smoke',alcance='El CI está en verde en este commit y ya cubre compilación, arranque e inicio de sesión. QA levantó la app (compilada hoy de este commit), entró y abrió la lista.',comando='CI citado · Playwright',evidencia='EV-HU59-R4-01',resultado='Pasa'),
 dict(tipo='Sanity',alcance='El titular descarga su PDF; un código inexistente se rechaza (404).',comando='node api.cjs',evidencia='EV-HU59-R4-03',resultado='Pasa'),
 dict(tipo='Re-testing',alcance='DEF-5006 con los mismos pasos: CP-5032 y CP-5033, 6 de 6 en laptop, Pixel 7 e iPhone 15.',comando='Playwright',evidencia='EV-HU59-R4-01, 02, 05, 06',resultado='Pasa'),
 dict(tipo='Regresión',alcance='Corta: certificados de HU-57 (vista previa, emisión, firmas y QR), 28 de 28; CP-5034 pasa. Suites del repo y aislamiento: citadas del CI. CP-5035 a CP-5041: aprobados en rondas anteriores, no repetidos.',comando='node regresion.cjs · Playwright',evidencia='EV-HU59-R4-01, 02, 10',resultado='Pasa')],
usabilidad=[dict(pantalla='Mi progreso y constancias (celular)',punto='Diseño en celular',observado='Los botones del certificado salen cortados.',esperado='Botones completos sin deslizar.',registro='DEF-263',nivel='Bajo'),dict(pantalla='Las dos listas',punto='Mensajes de error',observado='Sin conexión, aviso técnico en inglés.',esperado='Aviso en español que diga qué hacer.',registro='DEF-264',nivel='Medio')],
casos=[dict(id=a,criterio=b,caso=e,observado=g,evidencia=j,defecto=i,resultado=h) for a,b,c,x,e,f,g,h,i,j in CASOS],
defectos_detalle=[dict(id=x['id'],subtarea='APO-270',caso=x['caso'],titulo=x['tit'],severidad=x['sev'],esperado=x['esp'],observado=x['obs'],veredicto='Abierto',justificacion=f"Severidad {x['sev'].lower()}. {x['aq']} Causa: {x['causa']}",solucion=x['sol'],tono='no') for x in DEF],
evidencias=EV,observaciones=[dict(id=a,texto=b,decide=c,criterio_qa=e) for a,b,c,e in OBS],
pendientes=[dict(pendiente='Corregir DEF-263 y DEF-264 en dev con sus pruebas; después, retest.',responsable='Dev',bloquea='Sí'),dict(pendiente='Confirmar DEF-264 en un iPhone real durante el retest: aquí se probó emulado.',responsable='QA',bloquea='No'),dict(pendiente='Confirmar si el administrador puede descargar los certificados (OBS-5005).',responsable='PO',bloquea='No')],
conclusion=dict(texto='<b>APO-635 puede pasar a «Hecho»:</b> DEF-5006 está corregido. <b>HU-59 queda NO APTO</b> hasta corregir DEF-263 y DEF-264. Los dos vienen del mismo botón y no se habían detectado en las rondas anteriores.'),
_estado=dict(ronda=4,fecha=F,commit=C,estado='NO APTO',falta='Retest de DEF-263 (CP-1162) y DEF-264 (CP-1160). Rondas 1 a 3: Gean_QA, solo en Jira. Documentos 01-06 al cierre del sprint. Siguientes: CP-1163, DEF-265, OBS-185, RG-364, RQ-267, EV-HU59-R5-01.'),
_pruebas_dev=[dict(zip(('def','ca','tipo','archivo','comprueba','datos'),x)) for x in PR])
b=dict(Historia='APO-269')
d['documentos']=dict(sincronizar_rtm=True,libros=[
dict(archivo='02_Casos_de_Prueba/Casos_de_Prueba.xlsx',hoja='Casos de Prueba',clave='ID',filas=[{'ID':a,**b,'Requisito':'RQ-266' if a=='CP-1159' else 'RQ-265','Tipo':t,'Prioridad':p,'Rol / usuario':'Trabajador','Precondición':'Curso aprobado y certificado emitido','Pasos':e,'Datos de prueba':'qa/apollo/scripts/hu59-r4','Resultado esperado':f,'Resultado obtenido':g,'Estado':h,'Defecto':i,'Evidencia':j,'Ejecutado por':'Elliot_QA','Fecha':F,'Test automatizado':'hu59-r4/'+('api.cjs' if t=='API' else 'confirmar.cjs' if a=='CP-1162' else 'ui.spec.cjs'),'Entorno':'Local QA','Commit probado':C} for a,c,t,p,e,f,g,h,i,j in CASOS]),
dict(archivo='02_Casos_de_Prueba/Casos_de_Prueba.xlsx',hoja='Regresión',clave='ID',filas=[{'ID':r,'Nivel':n,'Caso':c,**b,'Requisito':q,'Prioridad':p,'Qué verifica':v,'Por qué está en la suite':w,'Cuándo se ejecuta':'Cambios en certificados o Mis capacitaciones y regresión de sprint','Defecto relacionado':x,'Resultado regresión':'Aprobado','Fecha':F,'Ejecutado por':'Elliot_QA','Sprint':'APO Sprint 2'} for r,n,c,q,p,v,w,x in [('RG-361','E2E','CP-5032','RQ-265','Alta','Constancias: descargar el PDF en un clic.','Cubre DEF-5006.','DEF-5006'),('RG-362','E2E','CP-5033','RQ-265','Alta','Aprobadas: descargar el PDF en un clic.','Cubre DEF-5006.','DEF-5006'),('RG-363','API','CP-1159','RQ-266','Crítica','Nadie descarga el certificado de otro.','Permisos y aislamiento.','')]]),
dict(archivo='03_Evidencias/Registro_de_Evidencias.xlsx',hoja='Registro',clave='ID evidencia',filas=[{'ID evidencia':e['id'],'Caso':e['casos'],**b,'Tipo':'Captura' if 'imagen' in e else 'Reporte','Qué muestra':e['titulo'],'Nombre de archivo':(e.get('html') or e.get('consola') or e.get('imagen')).split('R4-6d13976/')[1],'Ubicación':EVD,'Capturado por':'Elliot_QA','Fecha y hora (Lima)':F,'Commit probado':C,'Estado':'Vigente','Resultado del caso':e['resultado']} for e in sorted(EV,key=lambda e:e['id'])]),
dict(archivo='04_Defectos/Registro_de_Defectos.xlsx',hoja='Defectos',clave='ID',filas=[{'ID':'DEF-5006','Título':'La lista de aprobadas no tiene «Descargar certificado»',**b,'Requisito':'RQ-265','Caso':'CP-5032, CP-5033','Severidad':'Media','Prioridad':'Media','Ambiente':'Local · dev @ cb666a4','Pasos para reproducir':'Ver APO-635','Resultado esperado':fil['esperado'],'Resultado obtenido':'Solo «Ver certificado», que abre otra página.','Evidencia':'EV-HU59-R4-01, 02, 05, 06','Reportado por':'Gean_QA','Fecha reporte':'16/12/2026','Asignado a':'Leonardo Buitron','Estado':'Cerrado','Comentarios / resolución':'APO-635. '+fil['justificacion'],'Fecha cierre':F}]+[{'ID':x['id'],'Título':x['tit'],**b,'Requisito':'RQ-265','Caso':x['caso'],'Severidad':x['sev'],'Prioridad':x['sev'],'Ambiente':'Local · dev @ '+C,'Pasos para reproducir':x['pasos'],'Resultado esperado':x['esp'],'Resultado obtenido':x['obs'],'Evidencia':'EV-HU59-R4-04, '+('08' if x['id']=='DEF-263' else '09'),'Reportado por':'Elliot_QA','Fecha reporte':F,'Asignado a':'Por asignar','Estado':'Abierto','Comentarios / resolución':x['causa']+' '+x['sol'],'Fecha cierre':''} for x in DEF]),
dict(archivo='04_Defectos/Registro_de_Defectos.xlsx',hoja='Observaciones',clave='ID',filas=[{'ID':'OBS-5005','Caso':'CP-1159',**b,'Observación':OBS[0][1],'Sugerencia':OBS[0][3],'Reportado por':'Gean_QA','Fecha':'16/12/2026','Estado':'Abierta','Tipo':'Decisión del PO','Severidad':'Baja','Responsable':'PO'}]),
dict(archivo='04_Defectos/Registro_de_Defectos.xlsx',hoja='Historial de rondas',clave=None,filas=[{'Ronda':'Ronda 4 · APO-635','Historia':'HU-59','Fecha':F,'Commit probado':C,'Casos ejecutados':'8','Aprobados':'6','Fallidos':'2','Bloqueados':'0','Defectos nuevos':'2','Defectos cerrados':'1','Observaciones nuevas':'0','Evidencias':'EV-HU59-R4-01 a 10','Comentario':'DEF-5006 cerrado (APO-635 pasa). HU-59 NO APTO por DEF-263 y DEF-264.'}]),
dict(archivo='05_Matriz_Trazabilidad_RTM/Matriz_de_Trazabilidad_RTM.xlsx',hoja='RTM',clave='ID Requisito',filas=[{'ID Requisito':q,'Requisito del cliente':t,'Origen':'APO-269 · '+o,**b,'ID en backlog':'APO-269','Prioridad':'Alta','Casos que lo cubren':c,'Estado de ejecución':s,'Defectos':z,'Observación':ob} for q,t,o,c,s,z,ob in [('RQ-265','«Descargar certificado» en la lista de aprobadas descarga el PDF.','CA-01','CP-5032 a CP-5034, CP-1158, CP-1160 a CP-1162','Fallido','DEF-263 y DEF-264 (abiertos); DEF-5006 (cerrado)',''),('RQ-266','Solo se descargan los certificados propios.','Detalle 1','CP-1159','Aprobado','','OBS-5005')]]),
dict(archivo='05_Matriz_Trazabilidad_RTM/Matriz_de_Trazabilidad_RTM.xlsx',hoja='Historias',clave='Historia',filas=[{'Historia':'APO-269','HU':'HU-59','Título':'Descargar mis certificados','Épica':'EP-11','Estado en tablero':'Listo para validación','Subtarea: ejecución':'APO-576: Listo para validación','Requisitos':'RQ-265, RQ-266','Por qué no pasa':'DEF-263 y DEF-264 abiertos','Código en dev':f'Sí ({C})'}])])
T='qa/apollo/_trabajo/APO-635_HU-59_DEF-5006_R4_'
json.dump(d,open(T+'datos.json','w',encoding='utf8'),ensure_ascii=False,indent=1)
tb=lambda h,r:'| '+' | '.join(h)+' |\n|'+'---|'*len(h)+'\n'+'\n'.join('| '+' | '.join(str(c).replace('\n\n',' ') for c in x)+' |' for x in r)
ic={'Cerrado':'✅ Cerrado','Fallido':'❌ Abierto','Decisión del PO':'⚠️ Decisión del PO'}
txt=f'''❌ QA APO-269 · HU-59 · Ronda 4 (retest de APO-635) · NO APTO

APO-635 / DEF-5006: ✅ corregido, puede pasar a «Hecho». La historia no aprueba por 2 defectos nuevos en el mismo botón.
Commit probado: dev {C} · Fecha: {F} · Evidencia: APO-576

1. Por qué no pasa

{tb(['Hallazgo','Esperado','Observado','Veredicto','Justificación'],[(h['hallazgo'],h['esperado'],h['observado'],ic[h['veredicto']],h['justificacion']+(' '+h['criterio_qa'] if 'criterio_qa' in h else '')) for h in hz])}

2. Qué corregir

{tb(['Defecto','Cómo reproducirlo','Causa y dónde','Qué debe lograr el arreglo'],[(x['id']+' · APO-270',x['pasos'],x['causa'],x['sol']) for x in DEF])}

3. Criterios de aceptación

{tb(['Criterio','¿Cumple?','Qué falta para cumplirlo'],[('CA-01 · «Descargar certificado» en la lista descarga el PDF','❌ No (DEF-263, DEF-264)','Con conexión ya descarga en las dos listas. Falta que el botón se lea completo en celular y que, tras perder la conexión, haya un aviso en español y el reintento descargue'),('Detalle 1 · Solo los certificados propios','✅ Sí','Nada. No romperlo: CP-1159')])}

4. Pruebas que debe traer el arreglo

{tb(['#','Cubre','Tipo','Archivo','Qué debe comprobar','Datos y variantes'],[(i+1,f'{a} · {b_}',c,e,f,g) for i,(a,b_,c,e,f,g) in enumerate(PR)])}

Antes de pasarlo a «Listo para QA»
{tb(['Paso','Listo cuando'],[('Pruebas nuevas','Fallan sin el arreglo y pasan con él'),('Suites del módulo','`pnpm --filter client test -- MisCapacitacionesPage descargarDesdeLista` en verde'),('Prueba a mano','Los pasos de la tabla 2 ya no reproducen el fallo'),('Pre-QA','`/pre-qa APO-269` termina en «LISTO PARA QA» y su comentario está en el ticket'),('Integración','El arreglo y sus pruebas están en dev, con la CI en verde')])}

5. Pruebas de QA en esta ronda

{tb(['Pruebas','Resultado'],[('CI de dev (citado)',f'✅ Verde en {C}: suites, aislamiento, compilación e inicio de sesión'),('Pre-QA del dev','No hay'),('Smoke','✅ Pasa'),('Sanity','✅ Pasa'),('Re-testing','DEF-5006: ✅ corregido (6/6)'),('Casos funcionales','6/8 · 2 fallidos (CP-1160, CP-1162)'),('API real (PDF y permisos)','29 ✅ · 0 fallidas'),('E2E app real (emulados)','Laptop 8/9 · Pixel 7 8/9 · iPhone 15 7/9; las 4 fallas son de DEF-264'),('Regresión corta (certificados)','28 ✅ · 0 fallidas')])}

6. Subtareas

{tb(['Subtarea','¿Pasa?','Estado propuesto'],[(f'{a} · {b_}','✅ Pasa' if c=='Pasa' else '❌ No pasa (DEF-263, DEF-264)',e) for a,b_,c,e,x,f in SUB])}

En la próxima ronda QA repite CP-1160, CP-1162, CP-5032 y CP-5033, y la regresión de lo que toque el arreglo.
Informe: INFORME_QA_APO-635_DEF-5006_Descargar_certificado_desde_la_lista_v1.3_NO_APTO.pdf
Creado por Elliot_QA | Aseguramiento de Calidad
'''
open(T+'consolidado.md','w',encoding='utf8').write(txt)
