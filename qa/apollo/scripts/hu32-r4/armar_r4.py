import json
T='C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_trabajo/'
d=json.load(open(T+'APO-152_HU-32_R3_datos.json',encoding='utf8'))
F='30/12/2026';C='724611c';P='../03_Evidencias/HU32/R4-724611c/';S='qa/apollo/scripts/hu32-r4'
d.update(ronda=4,fecha=F,version='1.3',ramas='dev @ 724611c; arreglo de090a3 (PR 158, 30/12)',commit=C,integracion='Integrado en dev: PR 158 (0294893).',veredicto='NO APTO')
d['resumen']='<b>No aprueba.</b> DEF-260 está corregido solo en parte: «puesto de vigilancia», «puestos», «pasos» y «el paso» ya encuentran su foto, pero «foto de un puesto», «imagen de un paso» y «objeto» siguen sin encontrarla. Además hay 1 defecto nuevo (DEF-282): si el banco tiene 6 o más fotos nuevas con una palabra en común, la foto con el nombre exacto no sale.'
E260='Si la foto está en el banco, buscarla por la palabra que la nombra la muestra, también en singular, en plural o dentro de una frase.'
O260='ANTES: «puesto de vigilancia», «puestos», «pasos» y «el paso» decían que no hay fotos parecidas.\n\nAHORA: Esas cuatro ya funcionan. Siguen fallando «foto de un puesto», «imagen de un paso» y «objeto» (foto «Caída de objetos»). También fallan «foto de un nivel», «foto de la cápsula» y «foto de una pantalla»; esta última funcionaba en la ronda 3.'
J260='Severidad media; bloquea el cierre. Quien arma el curso cree que la foto no existe y la vuelve a subir.'
S260='No contar «foto» e «imagen» al decidir si la búsqueda es solo de objetos, y tratar «objeto» igual que «puesto» o «paso», en singular y plural.'
C260='Causa (apps/api/src/juegos/etiquetas-banco.ts): tokensAlternativosDeObjeto devuelve vacío si la frase trae otra palabra, como «foto», y «objeto» no está en PALABRAS_OBJETO_BUSCABLES. «foto de una pantalla» falla desde b139ecf5 (HT-21).'
T282='Con 6 o más fotos nuevas que comparten una palabra, la foto con el nombre exacto no sale'
E282='La foto que se llama igual que lo pedido sale primera entre las 6 más parecidas.'
O282='El espacio pide «Nivel de aceite» y esa foto está en el banco, junto a 7 más nuevas: «Bomba de aceite», «Mancha de aceite»… Salen 6 de las otras y «Nivel de aceite» no aparece. Pasa igual con «Puesto de control» y «Módulo de baterías». Con «Válvula de aceite» sí sale primera.'
J282='Severidad media; bloquea el cierre. Incumple CA-01: no son las 6 más parecidas, y se vuelve a subir una foto que ya existe.'
S282='Sumar también «nivel», «puesto», «módulo», etc. al ordenar cuando la foto ya coincide por otra palabra. Los textos de la IA deben seguir sin sumar por «usa» o «paso» (DEF-222).'
C282='Causa (apps/api/src/juegos/etiquetas-banco.ts): en una frase, normalizarTextoEtiquetas quita «nivel», «puesto», «módulo»… y solo compara «aceite». Todas empatan y ganan las más nuevas. «Nivel de aceite» salía primera en la ronda 3 y falla desde b139ecf5 (HT-21); «Puesto de control» ya fallaba con el código de la ronda 3.'
h=d['hallazgos_veredicto']
d['hallazgos_veredicto']=[dict(hallazgo='DEF-260 · «foto de un puesto» u «objeto» dicen que no hay fotos, aunque la foto existe',esperado=E260,observado=O260,veredicto='Fallido',justificacion=J260+' Solución (Dev): '+S260),
 dict(hallazgo='DEF-282 · '+T282,esperado=E282,observado=O282,veredicto='Fallido',justificacion=J282+' Solución (Dev): '+S282),
 dict(hallazgo='OBS-176 · Etiquetas de fotos antiguas y de otros equipos',esperado='Mejora sugerida.',observado='Sin cambios desde la ronda 3.',veredicto='Observación',justificacion='Se revisó CA-01: esas fotos se encuentran. No bloquea.')]
d['defectos_detalle']=[dict(id='DEF-260',subtarea='APO-153',caso='CP-1150, CP-1241',titulo='«foto de un puesto» u «objeto» dicen que no hay fotos, aunque la foto existe',severidad='Media',esperado=E260,observado=O260,veredicto='Abierto',justificacion=J260+' '+C260,solucion=S260),
 dict(id='DEF-282',subtarea='APO-153',caso='CP-1240',titulo=T282,severidad='Media',esperado=E282,observado=O282,veredicto='Abierto',justificacion=J282+' '+C282,solucion=S282)]
d['metricas'].update(casos_disenados=23,casos_ejecutados=23,casos_aprobados=20,casos_fallidos=3,defectos_producto=8,defectos_abiertos=2,defectos_bloqueantes=2,automatizadas_aprobadas=157,automatizadas_fallidas=16,automatizadas_detalle='API 120/129; pantalla 37/44 (laptop, Pixel 7, iPhone 15 y 375 px). De las 16 fallas, 9 son DEF-260 y 7 son DEF-282.',obligatorios_fallidos=3,defectos_num=2,defectos_texto='defectos abiertos (DEF-260 y DEF-282)')
d['subtareas']=[dict(clave='APO-153',tarea='Búsqueda por etiquetas',pasa='No pasa',estado='En curso',estado_actual='Por hacer',fundamento='CP-1150 y CP-1241 fallan: DEF-260. CP-1240 falla: DEF-282.'),
 dict(clave='APO-154',tarea='Selector de imágenes del banco',pasa='Pasa',estado='Listo para validación',estado_actual='Por hacer',fundamento='Elegir, asignar, avisos y celular siguen pasando.'),
 dict(clave='APO-155',tarea='Pruebas QA',pasa='No pasa',estado='En pruebas QA',estado_actual='Por hacer',fundamento='Ronda 4 terminada; falta el retest de DEF-260 y DEF-282.')]
ca,ob,de=d['criterios']
ca.update(casos='CP-1019 a CP-1023, CP-1026, CP-1030, CP-1101 a CP-1105, CP-1150 a CP-1152, CP-1240, CP-1241',observado='ANTES: «puesto de vigilancia», «puestos», «pasos» y «el paso» no encontraban su foto.\n\nAHORA: Esas cuatro funcionan. Fallan «foto de un puesto» y «objeto», y una foto con el nombre exacto queda fuera si hay 6 o más nuevas con una palabra en común.',justificacion='DEF-260 y DEF-282 abiertos.',veredicto='Fallido')
ob.update(justificacion='Se cumple cuando la foto aparece entre las 6 (ver DEF-260 y DEF-282).')
d['ciclo']=[dict(tipo='Smoke',alcance='Compilación, migración nueva, copia de la base de QA, web, API, sesión y banco. No se reinstaló: las dependencias no cambiaron. El CI está en verde en este commit.',comando='turbo build · smoke.cjs',evidencia='EV-HU32-55, 56',resultado='Pasa'),
 dict(tipo='Sanity',alcance='«puesto de vigilancia» encuentra su foto. Un trabajador no puede ver el banco (403).',comando='jest',evidencia='EV-HU32-57',resultado='Pasa'),
 dict(tipo='Re-testing',alcance='DEF-260 con los mismos pasos y datos (CP-1150): corregido en parte. Siguen fallando «foto de un puesto» y «objeto».',comando='jest · Playwright',evidencia='EV-HU32-57, 58, 60, 62 a 64',resultado='No pasa'),
 dict(tipo='Regresión',alcance='Los 20 casos aprobados de HU-32 siguen pasando y la búsqueda de HT-21 (CP-1132) también, 10/10. Fallan casos nuevos sobre búsquedas que en la ronda 3 funcionaban: «foto de una pantalla» (DEF-260) y «Nivel de aceite» (DEF-282). HU-31 no se repitió: el código de juegos no cambió desde su ronda 7 (4a63b58). Suites, aislamiento y lint citados del CI.',comando='jest · Playwright',evidencia='EV-HU32-57 a 59, 61, 65, 66',resultado='No pasa')]
d['usabilidad']=[dict(pantalla='Elegir del banco',punto='U1 · Mensajes',observado='Dice que no hay fotos parecidas a «foto de un puesto», aunque existe «Puesto de control».',esperado='Mostrar la foto.',registro='DEF-260',nivel='Medio'),d['usabilidad'][1]]
rep,cap='Reportes de las herramientas','Capturas de la app';A='APO-153';AB='APO-153, APO-154'
def ev(n,g,t,casos,sub,res,**k): return dict(grupo=g,id=f'EV-HU32-{n}',titulo=t,casos=casos,subtareas=sub,resultado=res,**k)
E=[ev(55,rep,'Smoke: compilación de paquetes, API y cliente (6/6)','Smoke',AB,'Pasa',consola=P+'smoke-build.log',comando='turbo run build --filter=api --filter=client',desde='Tasks:',lineas=3),
 ev(56,rep,'Smoke: web, API, sesión, banco y asignación','Smoke',AB,'Pasa',consola=P+'smoke.log',comando='node smoke.cjs',lineas=8),
 ev(57,rep,'API: 120 pasan y 9 fallan (6 de DEF-260 y 3 de DEF-282)','CP-1019 a 1024, 1026 a 1030, 1101 a 1103, 1132, 1150 a 1152, 1240, 1241',AB,'Fallido',html=P+'jest-stare/index.html',ancho_px=1280,max_partes=2),
 ev(58,rep,'Pantalla en laptop y Pixel 7: 31 pasan y 5 fallan','CP-1019, 1020, 1022 a 1027, 1030, 1031, 1101, 1103 a 1105, 1150, 1240',AB,'Fallido',html=P+'playwright-edge/index.html',ancho_px=1280,max_partes=1),
 ev(59,rep,'iPhone 15 y celular de 375 px (WebKit): 6 pasan y 2 fallan (DEF-282)','CP-1031, CP-1101, CP-1104, CP-1240',AB,'Fallido',html=P+'playwright-webkit/index.html',ancho_px=1280,max_partes=1),
 ev(60,rep,'API: una de las fallas de DEF-260','CP-1150',A,'Fallido',consola=P+'jest.log',comando='jest qa_hu32_r3',desde='● CP-1150',lineas=14),
 ev(61,rep,'API: una de las fallas de DEF-282','CP-1240',A,'Fallido',consola=P+'jest.log',comando='jest qa_hu32_r4',desde='● CP-1240',lineas=8)]
for k,t,c,r,f in [(62,'DEF-260, corregido en parte: «puesto de vigilancia» ya muestra «Puesto de control»','CP-1150','Pasa','cp1150-puesto-de-vigilancia'),(63,'DEF-260: con «foto de un puesto», dice que no hay fotos parecidas','CP-1150','Fallido','cp1150-foto-de-un-puesto'),(64,'DEF-260: con «objeto», no sale «Caída de objetos»','CP-1150','Fallido','cp1150-objeto'),(65,'DEF-282: el espacio pide «Nivel de aceite» y esa foto no sale','CP-1240','Fallido','cp1240-al-abrir-laptop'),(66,'DEF-282 en iPhone 15 emulado','CP-1240','Fallido','cp1240-al-abrir-iphone15')]:E.append(ev(k,cap,t,c,A,r,imagen=P+f+'.png'))
d['evidencias']=E
UI={'CP-1021':'57','CP-1028':'57','CP-1029':'57','CP-1102':'57','CP-1151':'57','CP-1152':'57','CP-1025':'58','CP-1105':'58','CP-1031':'58, 59','CP-1104':'58, 59','CP-1101':'57 a 59'}
for c in d['casos']:c['evidencia']='EV-HU32-'+UI.get(c['id'],'57, 58')
next(c for c in d['casos'] if c['id']=='CP-1152').update(observado='La foto pedida sale primera en los 5.')
O1150='Ya funcionan «pasos», «puestos», «el paso» y «puesto de vigilancia». Fallan «objeto», «foto de un puesto» y «foto de una pantalla»: dice que no hay fotos parecidas.'
next(c for c in d['casos'] if c['id']=='CP-1150').update(observado=O1150,defecto='DEF-260',resultado='Fallido',evidencia='EV-HU32-57, 58, 60, 62 a 64')
NUE=[('CP-1240','Foto con el nombre exacto («Nivel de aceite», «Puesto de control», «Módulo de baterías») y 7 más nuevas que comparten una palabra','No sale entre las 6 en ninguno de los 3, ni al buscar ni al abrir el espacio, en laptop y 3 celulares emulados. Con «Válvula de aceite» sí sale primera.','DEF-282','57 a 59, 61, 65, 66','La foto con el nombre exacto sale primera.'),
('CP-1241','Frases que empiezan por «foto de» o «imagen de»','«foto de un casco» funciona. Fallan «foto de un nivel», «imagen de un paso» y «foto de la cápsula».','DEF-260','57','La foto nombrada sale entre las 6.')]
for i,t,o,df,e,_ in NUE:d['casos'].append(dict(id=i,criterio='CA-01',caso=t,observado=o,defecto=df,resultado='Fallido',evidencia='EV-HU32-'+e))
d['pendientes']=[dict(pendiente='Corregir DEF-260 y DEF-282 e integrarlos en dev con sus pruebas; después, retest.',responsable='Dev',bloquea='Sí'),dict(pendiente='Mejora sugerida: OBS-176.',responsable='Dev',bloquea='No')]
d['conclusion']=dict(texto='<b>NO APTO.</b> 20 de 23 casos pasan. Falta terminar DEF-260 («foto de un puesto», «objeto») y corregir DEF-282: la foto con el nombre exacto debe salir aunque haya muchas parecidas.')
PR=[('DEF-260 · CA-01','Unitaria','etiquetas-banco.spec.ts','Buscar «foto de un puesto» devuelve primera la foto «Puesto de control», con coincidencia verdadera','«imagen de un paso», «foto de un nivel», «foto de la cápsula», «foto de una pantalla» y «objeto» con «Caída de objetos». Negativo: «volcán» y «foto» siguen sin coincidencias. La prueba actual exige que «paso con foto» no encuentre nada: hay que cambiarla'),
('DEF-282 · CA-01','Unitaria','etiquetas-banco.spec.ts','Con «Nivel de aceite» y 7 fotos más nuevas de aceite, buscar «nivel de aceite» la devuelve primera','«Puesto de control» y «Módulo de baterías», con 7 más nuevas cada una. DEF-222 en verde. La prueba «DEF-5023» exige que «nivel láser» se reduzca a «laser»: hay que cambiarla, porque da por buena la causa'),
('DEF-226 (cerrado; pedida desde la ronda 1 y aún falta)','Componente','SelectorBancoImagenes.test.tsx','Las etiquetas se muestran con tildes y ñ','«químico», «protección», «señal»')]
d['_pruebas_dev']=[{'def':a.split(' · ')[0],'ca':'CA-01','tipo':b,'archivo':c,'comprueba':e,'datos':f} for a,b,c,e,f in PR]
d['_estado']=dict(ronda=4,fecha=F,commit=C,estado='NO APTO',falta='Retest de DEF-260 (CP-1150, CP-1241) y DEF-282 (CP-1240). Documentos 01-06 al cierre del sprint. Siguientes: CP-1242, DEF-283, OBS-198, RG-390, RQ-283, EV-HU32-67.')
L={l['hoja']:l for l in d['documentos']['libros']};by={c['id']:c for c in d['casos']}
cp=L['Casos de Prueba']
for f in cp['filas']:
    c=by[f['ID']];f.update({'Resultado obtenido':c['observado'],'Estado':c['resultado'],'Defecto':c['defecto'],'Evidencia':c['evidencia'],'Fecha':F,'Commit probado':C,'Test automatizado':S,'Datos de prueba':S})
for i,t,o,df,e,es in NUE:
    f=dict(cp['filas'][0]);f.update({'ID':i,'Requisito':'CA-01','Prioridad':'Alta','Pasos':t,'Resultado esperado':es,'Resultado obtenido':o,'Estado':'Fallido','Defecto':df,'Evidencia':'EV-HU32-'+e});cp['filas'].append(f)
for f in L['Regresión']['filas']:f.update({'Resultado regresión':by[f['Caso']]['resultado'],'Fecha':F})
ruta=lambda e:e.get('imagen')or e.get('html')or e['consola']
L['Registro']['filas']=[{'ID evidencia':e['id'],'Caso':e['casos'],'Historia':'APO-152','Tipo':'Captura' if 'imagen' in e else 'Reporte','Qué muestra':e['titulo'],'Nombre de archivo':ruta(e).split('/')[-1],'Ubicación':ruta(e)[3:],'Capturado por':'Elliot_QA','Fecha y hora (Lima)':F,'Commit probado':C,'Estado':'Vigente','Resultado del caso':e['resultado']} for e in E]
v=next(f for f in L['Defectos']['filas'] if f['ID']=='DEF-260');n=dict(v)
v.update({'Título':d['defectos_detalle'][0]['titulo'],'Caso':'CP-1150, CP-1241','Ambiente':'Local QA · dev @ 724611c','Resultado esperado':E260,'Resultado obtenido':O260,'Evidencia':v['Evidencia']+'; EV-HU32-57, 58, 60, 62 a 64','Comentarios / resolución':'Corregido en parte por de090a3. '+C260+' Solución sugerida: '+S260})
n.update({'ID':'DEF-282','Título':T282,'Caso':'CP-1240','Ambiente':'Local QA · dev @ 724611c','Resultado esperado':E282,'Resultado obtenido':O282,'Evidencia':'EV-HU32-57 a 59, 61, 65, 66','Estado':'Abierto','Fecha cierre':'','Comentarios / resolución':C282+' Solución sugerida: '+S282});L['Defectos']['filas']=[v,n]
L['Historial de rondas']['filas']=[{'Ronda':4,'Historia':'APO-152','Fecha':F,'Commit probado':C,'Casos ejecutados':23,'Aprobados':20,'Fallidos':3,'Bloqueados':0,'Defectos nuevos':'DEF-282','Defectos cerrados':'—','Observaciones nuevas':'—','Evidencias':'EV-HU32-55 a 66','Comentario':'NO APTO; 2 defectos abiertos.'}]
L['RTM']['filas'][0].update({'Casos que lo cubren':ca['casos'],'Defectos':'DEF-260, DEF-282 (DEF-222 a DEF-226 y DEF-251 cerrados)'})
L['Historias']['filas'][0].update({'Por qué no pasa':'DEF-260 y DEF-282 abiertos','Código en dev':'Sí (724611c)'})
assert len(d['casos'])==23 and sum(c['resultado']=='Aprobado' for c in d['casos'])==20
json.dump(d,open(T+'APO-152_HU-32_R4_datos.json','w',encoding='utf8'),ensure_ascii=False,indent=1)
l1=lambda s:s.replace('\n\n',' ')
R=lambda *c:'| '+' | '.join(c)+' |'
H=lambda *c:R(*c)+'\n|'+'---|'*len(c)
M=['❌ QA APO-152 · Ronda 4 (retest) · NO APTO','','Commit probado: dev 724611c · Fecha: 30/12/2026 · Evidencia: APO-155','','1. Por qué no pasa','',H('Hallazgo','Esperado','Observado','Veredicto','Justificación'),
R('DEF-260 · «foto de un puesto» u «objeto» dicen que no hay fotos, aunque la foto existe',E260,l1(O260),'❌ Abierto (corregido en parte)',J260),
R('DEF-282 · '+T282,E282,O282,'❌ Abierto (nuevo)',J282),
R('OBS-176 · Etiquetas de fotos antiguas y de otros equipos','Mejora sugerida','Sin cambios desde la ronda 3','⚠️ Observación','Se revisó CA-01: esas fotos se encuentran. No bloquea'),
'','2. Qué corregir','',H('Defecto','Cómo reproducirlo','Causa y dónde','Qué debe lograr el arreglo'),
R('DEF-260 · APO-153','1) Tener en el banco la foto «Puesto de control» y otras 6 distintas. 2) En Imágenes, tocar «Elegir del banco». 3) Buscar «foto de un puesto»: dice que no hay parecidas. Igual con «objeto» y la foto «Caída de objetos». (Siempre)',C260,'La foto sale primera y sin el aviso. Sugerencia: '+S260),
R('DEF-282 · APO-153','1) Subir la foto «Nivel de aceite» y después 7 más: bomba, mancha, tambor, filtro, derrame, bidón y motor, todas «… de aceite» o «con aceite». 2) Abrir un espacio que pida «Nivel de aceite». 3) «Elegir del banco»: no sale. (Siempre)',C282,'La foto con el nombre exacto sale primera. Sugerencia: '+S282),
'','3. Criterios de aceptación','',H('Criterio','¿Cumple?','Qué falta para cumplirlo'),
R('CA-01 · Se sugieren las 6 imágenes más parecidas según sus etiquetas','❌ No (DEF-260, DEF-282)','Que la foto salga al buscarla por la palabra que la nombra, también con «foto de…» o «imagen de…», y que la del nombre exacto salga primera aunque haya muchas parecidas. En el buscador y al abrir el espacio. Sin perder DEF-222 a DEF-226 y DEF-251'),
R('Objetivo · No volver a subir una imagen que ya existe','✅ Sí, cuando la foto sale entre las 6','Lo de CA-01. No romper: CP-1024 y CP-1025'),
R('Detalle · El banco es exclusivo de cada empresa','✅ Sí','Nada. No romperlo: CP-1028 y CP-1029'),
'','4. Pruebas que debe traer el arreglo','',H('#','Cubre','Tipo','Archivo','Qué debe comprobar','Datos y variantes')]+[R(str(i+1),*x) for i,x in enumerate(PR)]+['','La prueba que trajo el arreglo no incluyó «foto de un puesto» ni «objeto», que se pidieron en la ronda 3.','','Antes de pasarlo a «Listo para QA»','',H('Paso','Listo cuando'),
R('Pruebas nuevas','La 1 y la 2 fallan sin el arreglo y pasan con él; la 3 pasa'),R('Suites del módulo','Las de juegos en API y cliente, en verde'),R('Prueba a mano','Los pasos de la tabla 2 ya no reproducen el fallo'),R('Pre-QA','/pre-qa APO-152 termina en «LISTO PARA QA» y su comentario está en el ticket'),R('Integración','El arreglo y sus pruebas están en dev, con la CI en verde'),
'','5. Pruebas de QA en esta ronda','',H('Pruebas','Resultado'),R('CI de dev (citado)','✅ Verde en 724611c · suites, aislamiento, lint y compilación'),R('Pre-QA del dev','No hay'),R('Smoke','✅ Pasa'),R('Sanity','✅ Pasa'),R('Re-testing','DEF-260: ❌ sigue, corregido en parte'),R('Casos funcionales','20/23 · 3 fallidos (CP-1150, CP-1240, CP-1241)'),R('API (Jest)','120 ✅ · 9 fallidas (6 de DEF-260, 3 de DEF-282)'),R('Pantalla (laptop, Pixel 7, iPhone 15 y 375 px emulados)','37/44 · 7 fallidas (3 de DEF-260, 4 de DEF-282)'),R('Regresión corta','Los 20 casos ya aprobados de HU-32 siguen pasando · búsqueda de HT-21: 10/10'),
'','6. Subtareas','',H('Subtarea','¿Pasa?','Estado propuesto'),R('APO-153 · Búsqueda por etiquetas','❌ No pasa (DEF-260, DEF-282)','En curso'),R('APO-154 · Selector de imágenes del banco','✅ Pasa','Listo para validación'),R('APO-155 · Pruebas QA','❌ No pasa (falta el retest)','En pruebas QA'),
'','En la próxima ronda QA repite CP-1150, CP-1240 y CP-1241, y la regresión de lo que toque el arreglo.','Informe: INFORME_QA_Elegir_una_imagen_del_banco_v1.3_NO_APTO.pdf','Creado por Elliot_QA | Aseguramiento de Calidad']
open(T+'APO-152_HU-32_R4_consolidado.md','w',encoding='utf8').write('\n'.join(M)+'\n');print('ok')
