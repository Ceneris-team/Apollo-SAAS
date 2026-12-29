import json
T='C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_trabajo/'
d=json.load(open(T+'APO-152_HU-32_R2_datos.json',encoding='utf8'))
F='29/12/2026';C='8f06acb';P='../03_Evidencias/HU32/R3-8f06acb/';S='qa/apollo/scripts/hu32-r3'
d.update(ronda=3,fecha=F,version='1.2',ramas='dev @ 8f06acb; arreglo 295c77c (PR 143, 29/12)',commit=C,integracion='Integrado en dev: PR 143 (8f06acb).',veredicto='NO APTO')
d['resumen']='<b>No aprueba.</b> DEF-251 está corregido: «nivel», «módulo», «cápsula» y «pantalla» ya muestran su foto. Queda 1 defecto: con otras palabras que la búsqueda ignora, como «puesto» o «paso», la foto solo sale si se escribe esa palabra sola y exacta. Con «pasos», «el paso» o «puesto de vigilancia», la pantalla dice que no hay fotos parecidas.'
ESP='Si la foto está en el banco, buscarla por la palabra que la nombra la muestra, también en plural o dentro de una frase.'
OBS='El banco tiene la foto «Puesto de control». Al buscar «puesto de vigilancia» o «puestos», la pantalla dice «No encontramos fotos parecidas» y la foto no sale entre las 6. Pasa igual al abrir un espacio que pide «Puesto de vigilancia», y con «pasos» o «el paso» y la foto «Señal de paso». Con «puesto» o «paso» solos, sí sale.'
JUS='Severidad media; bloquea el cierre. Quien arma el curso cree que la foto no existe y la vuelve a subir. En la ronda 1 estas búsquedas sí la encontraban.'
CAUSA='Causa: el arreglo de DEF-251 solo acepta una palabra ignorada cuando el texto buscado es exactamente esa palabra (palabraExplicita en apps/api/src/juegos/etiquetas-banco.ts). En plural o en una frase se sigue descartando.'
SOL='Si al quitar las palabras ignoradas ninguna foto coincide, volver a buscar con ellas y aceptar singular y plural. La frase larga de la IA debe seguir sin sumar puntos por «usa» o «paso» (DEF-222).'
O176=d['observaciones'][0]['texto']
d['hallazgos_veredicto']=[dict(hallazgo='DEF-260 · «puesto de vigilancia» o «pasos» dicen que no hay fotos, aunque la foto existe',esperado=ESP,observado=OBS,veredicto='Fallido',justificacion=JUS+' Solución (Dev): '+SOL),
 dict(hallazgo='DEF-251 · Buscar «nivel» decía que no hay fotos, aunque la foto existe',esperado='Si la foto está en el banco, buscarla por su nombre la muestra.',observado='ANTES: «nivel», «módulo», «cápsula» y «pantalla» daban el aviso de que no hay fotos parecidas.\n\nAHORA: Las cuatro muestran su foto primera, sin el aviso, en laptop y en 3 celulares emulados. También en plural, en frase y con fotos guardadas antes del arreglo.',veredicto='Cerrado',justificacion='Commit 295c77c, en dev. Se repitió con los mismos pasos (CP-1101).'),
 dict(hallazgo='OBS-176 · Etiquetas de fotos antiguas y de otros equipos',esperado='Mejora sugerida.',observado='Sigue igual. Las fotos guardadas antes conservan «quimico» o «pxl», y otros nombres de archivo dejan «dji», «received», «signal» o «unnamed».',veredicto='Observación',justificacion='Se revisó CA-01: esas fotos se encuentran y las 6 sugeridas salen bien. No bloquea.')]
d['defectos_detalle']=[dict(id='DEF-260',subtarea='APO-153',caso='CP-1150',titulo='«puesto de vigilancia» o «pasos» dicen que no hay fotos, aunque la foto existe',severidad='Media',esperado=ESP,observado=OBS,veredicto='Abierto',justificacion=JUS+' '+CAUSA,solucion=SOL)]
d['metricas'].update(casos_disenados=21,casos_ejecutados=21,casos_aprobados=20,casos_fallidos=1,defectos_producto=7,defectos_abiertos=1,defectos_bloqueantes=1,automatizadas_aprobadas=147,automatizadas_fallidas=11,automatizadas_detalle='API 115/121; pantalla 32/37 (laptop, Pixel 7, iPhone 15 y 375 px). Las 11 fallas son DEF-260. Zona vecina aparte: API de HU-31, 114/114.',rq_total=3,rq_cubiertos=3,rq_aprobados=2,obligatorios_fallidos=1,observaciones=1,observaciones_abiertas=1,defectos_num=1,defectos_texto='defecto abierto (DEF-251 cerrado)')
d['subtareas']=[dict(clave='APO-153',tarea='Búsqueda por etiquetas',pasa='No pasa',estado='En curso',estado_actual='Por hacer',fundamento='CP-1150 falla: DEF-260. DEF-251 corregido.'),
 dict(clave='APO-154',tarea='Selector de imágenes del banco',pasa='Pasa',estado='Listo para validación',estado_actual='Por hacer',fundamento='Elegir, asignar, avisos y celular siguen pasando.'),
 dict(clave='APO-155',tarea='Pruebas QA',pasa='No pasa',estado='En pruebas QA',estado_actual='Por hacer',fundamento='Ronda 3 terminada; falta el retest de DEF-260.')]
ca,ob,de=d['criterios']
ca.update(casos='CP-1019 a CP-1023, CP-1026, CP-1030, CP-1101 a CP-1105, CP-1150 a CP-1152',observado='ANTES: Buscar «nivel», «módulo», «cápsula» o «pantalla» decía que no hay fotos aunque existían.\n\nAHORA: Esas cuatro funcionan. Falla con otras palabras ignoradas, como «puesto» o «paso», en plural o dentro de una frase.',justificacion='DEF-260 abierto.',veredicto='Fallido')
ob.update(justificacion='Se cumple cuando la foto aparece entre las 6 (ver DEF-260).')
d['ciclo']=[dict(tipo='Smoke',alcance='Compilación, copia de la base de QA con sus migraciones, web, API, sesión y banco. No se reinstaló: las dependencias no cambiaron. El CI está en verde en este commit.',comando='turbo build · smoke.cjs',evidencia='EV-HU32-43, 44',resultado='Pasa'),
 dict(tipo='Sanity',alcance='«nivel» muestra su foto y se asigna. Un trabajador no puede ver el banco (403).',comando='jest · Playwright',evidencia='EV-HU32-45, 46',resultado='Pasa'),
 dict(tipo='Re-testing',alcance='DEF-251 corregido, con los mismos pasos y datos (CP-1101).',comando='jest · Playwright',evidencia='EV-HU32-45 a 47, 50, 51',resultado='Pasa'),
 dict(tipo='Regresión',alcance='Los 17 casos aprobados de HU-32 siguen pasando. De los 3 nuevos, 1 falla: DEF-260. Vecinas: API de HU-31, 114/114; búsqueda de HT-21 (CP-1132), 10/10. CP-1032, aprobado en la ronda 2, no se repitió: es la migración de HU-31. Tampoco HU-30 y HU-34: el arreglo no toca su código. Suites, aislamiento y lint citados del CI.',comando='jest · Playwright',evidencia='EV-HU32-45 a 49',resultado='No pasa')]
d['usabilidad']=[dict(pantalla='Elegir del banco',punto='U1 · Mensajes',observado='Dice que no hay fotos parecidas a «puesto de vigilancia», aunque existe «Puesto de control».',esperado='Mostrar la foto.',registro='DEF-260',nivel='Medio'),d['usabilidad'][1]]
rep,cap='Reportes de las herramientas','Capturas de la app';A,B='APO-153','APO-154';AB=A+', '+B
def ev(n,g,t,casos,sub,res,**k): return dict(grupo=g,id=f'EV-HU32-{n}',titulo=t,casos=casos,subtareas=sub,resultado=res,**k)
E=[ev(43,rep,'Smoke: compilación de paquetes, API y cliente (6/6)','Smoke',AB,'Pasa',consola=P+'smoke-build.log',comando='turbo run build --filter=api --filter=client',desde='Tasks:',lineas=3),
 ev(44,rep,'Smoke: web, API, sesión, banco y asignación','Smoke',AB,'Pasa',consola=P+'smoke.log',comando='node smoke.cjs',lineas=8),
 ev(45,rep,'API: 115 pasan y 6 fallan (DEF-260)','CP-1019 a 1024, 1026 a 1030, 1101 a 1103, 1132, 1150 a 1152',AB,'Fallido',html=P+'jest-stare/index.html',ancho_px=1280,max_partes=2),
 ev(46,rep,'Pantalla en laptop y Pixel 7: 26 pasan y 5 fallan (DEF-260)','CP-1019, 1020, 1022 a 1027, 1030, 1031, 1101, 1103 a 1105, 1150',AB,'Fallido',html=P+'playwright-edge/index.html',ancho_px=1280,max_partes=1),
 ev(47,rep,'iPhone 15 y celular de 375 px (WebKit): 6/6','CP-1031, CP-1101, CP-1104',AB,'Pasa',html=P+'playwright-webkit/index.html',ancho_px=1280,max_partes=1),
 ev(48,rep,'API: una de las 6 fallas de DEF-260','CP-1150',A,'Fallido',consola=P+'jest.log',comando='jest qa_hu32_r3',desde='● CP-1150',lineas=14),
 ev(49,rep,'Regresión HU-31, API: 114/114','Regresión',A,'Pasa',consola=P+'reg31/jest.log',comando='jest qa_hu31',desde='Test Suites:',lineas=6)]
for k,t,c,r,f in [(50,'DEF-251: «nivel» muestra su foto primera','CP-1101','Pasa','cp1101-nivel-laptop'),(51,'DEF-251: «nivel» en iPhone 15 emulado','CP-1101','Pasa','cp1101-nivel-iphone15'),(52,'DEF-260: con «paso», la foto sale','CP-1150','Informativo','cp1150-paso'),(53,'DEF-260: con «pasos», dice que no hay fotos parecidas','CP-1150','Fallido','cp1150-pasos'),(54,'DEF-260: con «puesto de vigilancia», no sale «Puesto de control»','CP-1150','Fallido','cp1150-puesto-de-vigilancia')]:E.append(ev(k,cap,t,c,A,r,imagen=P+f+'.png'))
d['evidencias']=E
d['casos']=[c for c in d['casos'] if c['id']!='CP-1032']
UI={'CP-1021':'45','CP-1028':'45','CP-1029':'45','CP-1102':'45','CP-1025':'46','CP-1105':'46','CP-1031':'46, 47','CP-1104':'46, 47'}
for c in d['casos']:c['evidencia']='EV-HU32-'+UI.get(c['id'],'45, 46')
next(c for c in d['casos'] if c['id']=='CP-1101').update(observado='Las cuatro muestran su foto primera, sin el aviso, en laptop y 3 celulares emulados.',defecto='',resultado='Aprobado',evidencia='EV-HU32-45 a 47, 50, 51')
NUE=[('CP-1150','Buscar palabras que la búsqueda ignora («paso», «puesto», «objetos»): solas, en singular o plural y en frase','Solas funcionan. Fallan «pasos», «puestos», «objeto», «el paso», «puesto de vigilancia» y «foto de un puesto»: dice que no hay fotos parecidas.','DEF-260','Fallido','45, 46, 48, 52 a 54','Alta','La foto sale primera y sin el aviso.'),
('CP-1151','Foto nueva y foto guardada antes del arreglo, sin la etiqueta «nivel»','La nueva guarda «nivel», «módulo», «cápsula» y «pantalla». La antigua se encuentra por su descripción.','','Aprobado','45','Alta','Ambas se encuentran con «nivel».'),
('CP-1152','Cinco pedidos como los de la IA que incluyen «nivel», «módulo», «cápsula» o «pantalla», con 7 fotos que comparten esas palabras','La foto pedida sale primera en 4 y segunda en 1.','','Aprobado','45','Alta','La foto pedida sale entre las 6.')]
for i,ca_,o,df,r,e,_,_2 in NUE:d['casos'].append(dict(id=i,criterio='CA-01',caso=ca_,observado=o,defecto=df,resultado=r,evidencia='EV-HU32-'+e))
d['pendientes']=[dict(pendiente='Corregir DEF-260 e integrarlo en dev con sus pruebas; después, retest.',responsable='Dev',bloquea='Sí'),dict(pendiente='Mejora sugerida: OBS-176.',responsable='Dev',bloquea='No')]
d['conclusion']=dict(texto='<b>NO APTO.</b> 20 de 21 casos pasan y DEF-251 queda cerrado. Falta corregir DEF-260: con palabras como «puesto» o «paso» en plural o dentro de una frase, la pantalla dice que no hay fotos cuando sí existen.')
pr=lambda a,b,c,e,f,g:{'def':a,'ca':b,'tipo':c,'archivo':e,'comprueba':f,'datos':g}
d['_pruebas_dev']=[pr('DEF-260','CA-01','Unitaria','etiquetas-banco.spec.ts','Buscar «puesto de vigilancia» devuelve primera la foto «Puesto de control», con coincidencia verdadera','«puestos», «foto de un puesto», «pasos», «el paso», «objeto»; «volcán» y «foto» siguen sin coincidencias; DEF-222 y DEF-251 en verde. La prueba actual espera que «paso con foto» no encuentre «Paso de acceso»: hay que cambiarla'),
 pr('DEF-251 (cerrado; pedida en la ronda 2)','CA-01','Integración con base','imagenes-banco.rls.integration.test.ts','Una foto subida como «Nivel de burbuja» guarda la etiqueta «nivel» y sale primera al buscarla','Foto nueva y foto guardada antes, sin esa etiqueta')]+d['_pruebas_dev'][2:]
d['_estado']=dict(ronda=3,fecha=F,commit=C,estado='NO APTO',falta='Retest de DEF-260 (CP-1150). Documentos 01-06 al cierre del sprint. Siguientes: CP-1153, DEF-261, OBS-184, RG-357, RQ-265, EV-HU32-55.')
L={l['hoja']:l for l in d['documentos']['libros']};by={c['id']:c for c in d['casos']}
cp=L['Casos de Prueba'];cp['filas']=[f for f in cp['filas'] if f['ID'] in by]
for f in cp['filas']:
    c=by[f['ID']];f.update({'Resultado obtenido':c['observado'],'Estado':c['resultado'],'Defecto':c['defecto'],'Evidencia':c['evidencia'],'Fecha':F,'Commit probado':C,'Test automatizado':S,'Datos de prueba':S})
for i,ca_,o,df,r,e,p,es in NUE:
    f=dict(cp['filas'][0]);f.update({'ID':i,'Requisito':'CA-01','Prioridad':p,'Pasos':ca_,'Resultado esperado':es,'Resultado obtenido':o,'Estado':r,'Defecto':df,'Evidencia':'EV-HU32-'+e});cp['filas'].append(f)
rg=L['Regresión'];rg['filas']=[f for f in rg['filas'] if f['Caso'] in by]
for f in rg['filas']:f.update({'Resultado regresión':by[f['Caso']]['resultado'],'Fecha':F})
for k,cas,que in [(355,'CP-1151','Fotos nuevas y antiguas se encuentran por la palabra que las nombra.'),(356,'CP-1152','Los pedidos de la IA sugieren la foto pedida entre las 6.')]:
    f=dict(rg['filas'][0]);f.update({'ID':f'RG-{k}','Caso':cas,'Requisito':'CA-01','Qué verifica':que,'Por qué está en la suite':'Evita regresión de DEF-251.','Defecto relacionado':'DEF-251','Resultado regresión':'Aprobado'});rg['filas'].append(f)
ruta=lambda e:e.get('imagen')or e.get('html')or e['consola']
L['Registro']['filas']=[{'ID evidencia':e['id'],'Caso':e['casos'],'Historia':'APO-152','Tipo':'Captura' if 'imagen' in e else 'Reporte','Qué muestra':e['titulo'],'Nombre de archivo':ruta(e).split('/')[-1],'Ubicación':ruta(e)[3:],'Capturado por':'Elliot_QA','Fecha y hora (Lima)':F,'Commit probado':C,'Estado':'Vigente','Resultado del caso':e['resultado']} for e in E]
df=L['Defectos'];v=next(f for f in df['filas'] if f['ID']=='DEF-251');n=dict(v)
v.update({'Estado':'Cerrado','Fecha cierre':F,'Evidencia':v['Evidencia']+'; EV-HU32-45 a 47, 50, 51','Comentarios / resolución':'Corregido en 295c77c; verificado en dev 8f06acb, ronda 3.'})
n.update({'ID':'DEF-260','Título':d['defectos_detalle'][0]['titulo'],'Caso':'CP-1150','Ambiente':'Local QA · dev @ 8f06acb','Resultado esperado':ESP,'Resultado obtenido':OBS,'Evidencia':'EV-HU32-45, 46, 48, 53, 54','Estado':'Abierto','Fecha cierre':'','Comentarios / resolución':'Defecto de regresión del commit 7b0e3f7 que 295c77c no cubrió. Solución sugerida: '+SOL});df['filas']=[v,n]
L['Observaciones']['filas']=[f for f in L['Observaciones']['filas'] if f['ID']=='OBS-176']
L['Historial de rondas']['filas']=[{'Ronda':3,'Historia':'APO-152','Fecha':F,'Commit probado':C,'Casos ejecutados':21,'Aprobados':20,'Fallidos':1,'Bloqueados':0,'Defectos nuevos':'DEF-260','Defectos cerrados':'DEF-251','Observaciones nuevas':'—','Evidencias':'EV-HU32-43 a 54','Comentario':'NO APTO; 1 defecto abierto.'}]
L['RTM']['filas'][0].update({'Casos que lo cubren':ca['casos'],'Defectos':'DEF-260 (DEF-222 a DEF-226 y DEF-251 cerrados)','Observación':'OBS-176'})
L['Historias']['filas'][0].update({'Por qué no pasa':'DEF-260 abierto','Código en dev':'Sí (8f06acb)'})
assert len(d['casos'])==21
json.dump(d,open(T+'APO-152_HU-32_R3_datos.json','w',encoding='utf8'),ensure_ascii=False,indent=1);print('ok')
