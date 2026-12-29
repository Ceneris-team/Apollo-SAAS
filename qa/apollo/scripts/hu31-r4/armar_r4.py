import json
T='C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_trabajo/'
d=json.load(open(T+'APO-147_HU-31_R3_datos.json',encoding='utf8'))
F='29/12/2026';C='00fa738';P='../03_Evidencias/HU31/R4-00fa738/';SC='qa/apollo/scripts/hu31-r4'
A=[('DEF-227','CP-1123','Los juegos de una base ya actualizada siguen con la foto rota','Media','60, 73','CA-01','RQ-245',
 'Los juegos conservan la foto que tenían asignada.',
 'ANTES: Al actualizar la base, un juego publicado quedaba con la foto rota.\n\nAHORA: Una base que se actualiza por primera vez conserva todas sus fotos (7 de 7 juegos). Una base que ya recibió la versión del 24/12 sigue con las fotos rotas (6 de 7 juegos).',
 'Severidad media; bloquea el cierre. El trabajador ve una foto rota y nadie recibe un aviso. Se corrigió el archivo de la migración, pero la base no vuelve a ejecutar una migración ya aplicada. Solución: una migración nueva que repare esos juegos, o confirmar que ninguna base con datos recibió la versión del 24/12.',
 'Severidad media; bloquea el cierre. El trabajador ve una foto rota. Solución: una migración nueva que repare esos juegos, o confirmar que ninguna base con datos recibió la versión del 24/12.'),
 ('DEF-243','CP-1124','Una foto de 20 MP o más con recorte manual, guardada antes de HT-21, se repite en el banco','Baja','62, 72','CA-03','RQ-247',
 'El banco guarda una sola vez la misma imagen.',
 'ANTES: Toda foto guardada antes de HT-21 se repetía al subirla otra vez.\n\nAHORA: Ya se reconoce en 18 de 20 variantes. Se sigue repitiendo si mide 24 o 48 MP y se ajustó el recorte a mano.',
 'Severidad baja; bloquea el cierre. El creador ve la misma foto dos veces en el banco de su empresa. El arreglo excluye las fotos de 20 MP o más, que son comunes en celulares actuales. Solución: reconocerlas también, sin subir la memoria de la API.',
 'Severidad baja; bloquea el cierre. El creador ve la misma foto dos veces en el banco. El arreglo excluye las fotos de 20 MP o más. Solución: reconocerlas también.')]
OBS=('OBS-179','Un PNG con transparencia muy irregular hace esperar a los demás','Una foto que no se puede optimizar se rechaza pronto.','Un PNG de prueba de 5,2 MB tardó 70 s en rechazarse, con mensaje claro. Las fotos se procesan de una en una y las demás esperan.','No afecta a los criterios: es una imagen artificial, no una foto. Un producto recortado con sombra se procesa en unos 8 s. Viene de HT-21, no de este arreglo. No bloquea.')
d.update(ronda=4,version='1.3',fecha=F,commit=C,veredicto='NO APTO',integracion='Integrado en dev: PR 138 (0f53a6e) y PR 136 (7b0e3f7).',
 resumen='<b>No aprueba.</b> Los dos defectos mejoraron, pero ninguno queda cerrado. DEF-227 (media): una base que ya se actualizó conserva los juegos con la foto rota. DEF-243 (baja): las fotos de 20 MP o más con recorte manual se siguen repitiendo. Subir, recortar y ver una foto nueva funciona.')
d['hallazgos_veredicto']=[dict(hallazgo=f'{x[0]} · {x[2]}',esperado=x[7],observado=x[8],veredicto='Fallido',justificacion=x[10]) for x in A]+[dict(hallazgo=f'{OBS[0]} · {OBS[1]}',esperado=OBS[2],observado=OBS[3],veredicto='Observación',justificacion=OBS[4])]
d['defectos_detalle']=[dict(id=x[0],subtarea='APO-148',caso=x[1],titulo=x[2],severidad=x[3],esperado=x[7],observado=x[8],veredicto='Abierto',justificacion=x[9]) for x in A]
EV={'CP-962':'61, 65','CP-963':'61','CP-964':'61, 65','CP-965':'61, 65','CP-966':'61, 65 a 68','CP-967':'61, 65','CP-968':'61','CP-969':'61, 65 a 67','CP-970':'61, 66, 67','CP-971':'61','CP-972':'61','CP-973':'61','CP-974':'61','CP-975':'61, 65','CP-976':'65 a 68','CP-1009':'61, 65','CP-1010':'61','CP-1011':'61, 69','CP-1012':'61, 66 a 68','CP-1032':'59','CP-1084':'61','CP-1085':'61','CP-1086':'61, 65 a 68','CP-1087':'65'}
OB={'CP-1032':'Los tres juegos conservan su foto después de actualizar.','CP-1084':'Se reutiliza la foto del banco: 0 repetidas de 5 intentos.'}
assert set(EV)=={c['id'] for c in d['casos']}
for c in d['casos']: c.update(evidencia='EV-HU31-'+EV[c['id']],observado=OB.get(c['id'],c['observado']),resultado='Aprobado',defecto='')
N=[('CP-1122','CA-01','Actualizar por primera vez una base con fotos repetidas: publicado, borrador, en revisión, dos espacios, versión de celular y dos empresas','Los 7 juegos conservan su foto y el resto de su contenido no cambia.','Se cumple en los 7 juegos.','59','','Migración','Media','RQ-245','migracion_variantes.cjs'),
 ('CP-1123','CA-01','Actualizar una base que ya recibió la versión del 24/12 de la migración','Los juegos afectados recuperan su foto o vuelven a «Pendiente».','6 de 7 juegos siguen con la foto rota.','60, 73','DEF-227','Migración','Media','RQ-245','migracion_variantes.cjs'),
 ('CP-1124','CA-03','Subir de nuevo una foto anterior a HT-21: 10 fotos (JPG, PNG y WebP, de 2 a 48 MP), con y sin recorte manual; otra empresa y subidas a la vez','Siempre se reutiliza la foto del banco; otra empresa no la ve.','18 de 20 variantes se reutilizan. Se repiten las de 24 y 48 MP con recorte manual. La separación entre empresas y las subidas a la vez se cumplen.','62 a 64, 72','DEF-243','API/E2E','Media','RQ-247','qa_hu31_api7.test.cjs')]
for n in N: d['casos'].append(dict(id=n[0],criterio=n[1],caso=n[2],observado=n[4],evidencia='EV-HU31-'+n[5],defecto=n[6],resultado='Fallido' if n[6] else 'Aprobado'))
d['metricas'].update(casos_disenados=27,casos_ejecutados=27,casos_aprobados=25,casos_fallidos=2,defectos_producto=10,defectos_abiertos=2,defectos_bloqueantes=2,defectos_num=2,defectos_texto='defectos abiertos (8 cerrados)',automatizadas_aprobadas=135,automatizadas_fallidas=4,automatizadas_detalle='API de HU-31 100/102; pantalla 35/35, más 2 pruebas que reproducen los defectos en pantalla y fallan. La actualización de la base se probó con scripts aparte.',rq_aprobados=2,obligatorios_fallidos=2,observaciones=1,observaciones_abiertas=1)
M={'APO-148':('No pasa','En curso','DEF-227: fotos rotas en una base ya actualizada (CP-1123). DEF-243: foto repetida en el banco (CP-1124).'),'APO-149':('Pasa','Listo para validación','CP-968 a CP-971 aprobados en dev.'),'APO-150':('Pasa','Listo para validación','CP-962, CP-976 y CP-1087 aprobados.'),'APO-151':('No pasa','En curso','Ronda 4 terminada; falta el retest de 2 defectos.')}
for s in d['subtareas']: s['pasa'],s['estado'],s['fundamento']=M[s['clave']]
c=d['criterios']
c[0].update(casos='CP-962 a CP-967, CP-975, CP-1009, CP-1011, CP-1012, CP-1032, CP-1085, CP-1087, CP-1122, CP-1123',observado='ANTES: Al actualizar la base, un juego perdía su foto.\n\nAHORA: Ya no ocurre en una base que se actualiza por primera vez. En una que ya recibió la versión del 24/12, las fotos siguen rotas.',justificacion='DEF-227 abierto.')
c[1].update(observado='Se cumple en laptop, Pixel 7 e iPhone 15 emulados, también con fotos giradas.')
c[2].update(casos='CP-972 a CP-974, CP-1010, CP-1084, CP-1086, CP-1124',observado='ANTES: Una foto guardada antes de HT-21 siempre se repetía.\n\nAHORA: Se repite solo si mide 20 MP o más y se ajustó el recorte a mano.',justificacion='DEF-243 abierto.')
d['ciclo']=[dict(tipo='Smoke',alcance='Compilación, base nueva migrada, web, API, inicio de sesión y pantalla. No se reinstaló: las dependencias no cambiaron.',comando='turbo build · prisma migrate deploy · smoke.cjs',evidencia='EV-HU31-58',resultado='Pasa'),
 dict(tipo='Sanity',alcance='Subir una foto y que llegue a la vista previa; un GIF se rechaza.',comando='smoke.cjs',evidencia='EV-HU31-58',resultado='Pasa'),
 dict(tipo='Re-testing',alcance='Con los pasos originales pasan los dos (CP-1032 y CP-1084). Con las variantes pedidas en la ronda 3, DEF-227 y DEF-243 siguen.',comando='migracion.cjs · migracion_variantes.cjs · Jest · Playwright',evidencia='EV-HU31-59 a 64, 72, 73',resultado='No pasa'),
 dict(tipo='Regresión',alcance='Los 22 casos ya aprobados de la historia pasan. Memoria con tres fotos de 108 MP: 643 MB (antes 651). Vecinas: HU-30, 29/29 en API y 8/8 en pantalla; HU-34, 39/39 y 23/23; HU-32, 79/83 y 20/21: solo falla DEF-251, ya abierto ahí. Base cubierta por el CI: integrado en dev.',comando='Jest · Playwright · memoria.cjs',evidencia='EV-HU31-61, 65 a 71, 74',resultado='Pasa')]
d['usabilidad']=[dict(pantalla='Juego (trabajador)',punto='U7 · Consistencia',observado='En una base ya actualizada, el juego muestra una foto rota.',esperado='El juego muestra su foto.',registro='DEF-227',nivel='Medio'),
 dict(pantalla='Elegir del banco',punto='U7 · Consistencia',observado='La misma foto puede aparecer dos veces.',esperado='Cada foto aparece una vez.',registro='DEF-243',nivel='Bajo')]
h='Reportes de las herramientas';k='Capturas de la app';S='APO-148, APO-149, APO-150';X='Fallido'
def e(n,g,t,cs,r='Pasa',s=S,**x): return dict(grupo=g,id=f'EV-HU31-{n}',titulo=t,casos=cs,subtareas=s,resultado=r,**x)
pw=lambda n:dict(html=P+f'playwright-{n}-html/index.html',ancho_px=1280,max_partes=1);js=lambda n,m=1:dict(html=P+n+'/index.html',ancho_px=1300,max_partes=m)
con=lambda f,c,l:dict(consola=P+f,comando=c,lineas=l)
d['evidencias']=[e(58,h,'Smoke y sanity: web, API, sesión, foto en la vista previa y rechazo de un GIF','Smoke, Sanity',**con('smoke-sanity.log','node smoke.cjs',7)),
 e(59,h,'Base que se actualiza por primera vez: los 7 juegos conservan su foto','CP-1032, CP-1122',s='APO-148',**con('migracion-CP-1122.log','node migracion_variantes.cjs CP-1122',13)),
 e(60,h,'DEF-227: base que ya recibió la versión del 24/12; 6 de 7 juegos siguen con la foto rota','CP-1123',X,'APO-148',**con('migracion-CP-1123.log','node migracion_variantes.cjs CP-1123',24)),
 e(62,h,'DEF-243, con recorte manual: fallan las fotos de 24 y 48 MP','CP-1124',X,'APO-148',**js('jest-stare-7b')),
 e(63,h,'DEF-243, sin recorte manual: 10/10','CP-1124',s='APO-148',**js('jest-stare-7a')),
 e(64,h,'DEF-243: otra empresa, versión de celular, subidas a la vez y control: 4/4','CP-1124',s='APO-148',**js('jest-stare-7c')),
 e(61,h,'API, casos ya aprobados de la historia y CP-1084: 78/78 en tres reportes; se muestra el primero','CP-962 a CP-975, CP-1009 a CP-1012, CP-1084 a CP-1086',**js('jest-stare-1')),
 e(65,h,'Pantalla en laptop: 18/18','CP-962 a CP-976, CP-1009, CP-1086, CP-1087',**pw('laptop')),
 e(66,h,'Pixel 7 emulado: 6/6','CP-966, CP-969, CP-970, CP-976, CP-1012, CP-1086',**pw('pixel7')),
 e(67,h,'iPhone 15 emulado: 6/6','CP-966, CP-969, CP-970, CP-976, CP-1012, CP-1086',**pw('iphone15')),
 e(68,h,'Celular de 375 px: 5/5','CP-966, CP-976, CP-1012, CP-1086',**pw('celular375')),
 e(69,h,'Memoria de la API con fotos grandes: 643 MB con tres a la vez','CP-1011',s='APO-148',**con('memoria-fotos-grandes.log','node memoria.cjs',8)),
 e(74,h,'OBS-179: PNG con transparencia muy irregular','Exploratoria','Observación','APO-148',**con('espera-caso-extremo.log','node espera.cjs',3)),
 e(70,h,'Vecinas HU-30 (29/29) y HU-34 (39/39), API; se muestra HU-34','Regresión',s='HU-30, HU-34',**js('reg34/jest-stare')),
 e(71,h,'Vecina HU-32, API: 79/83; falla solo DEF-251, ya abierto en HU-32','Regresión',X,'HU-32',**js('reg32/jest-stare')),
 e(72,k,'DEF-243: la foto de la bomba 7 aparece dos veces en el banco','CP-1124',X,'APO-148',imagen=P+'def243-foto-repetida.png'),
 e(73,k,'DEF-227: así ve el trabajador el juego (se dejó el dato igual que en EV-HU31-60)','CP-1123',X,'APO-148',imagen=P+'def227-foto-rota.png')]
d['observaciones']=[dict(id=OBS[0],texto=OBS[3]+' Mejora: poner un tiempo máximo por foto. '+OBS[4],decide='Dev')]
d['pendientes']=[dict(pendiente='Corregir DEF-227 y DEF-243, integrar en dev y confirmar si alguna base con datos recibió la versión del 24/12 de la migración 20261224103000; después, retest.',responsable='Dev',bloquea='Sí')]
d['conclusion']={'texto':'<b>NO APTO.</b> 25 de 27 casos pasan. Subir, recortar y ver la foto funciona en los 5 tipos de juego, y los permisos y la separación entre empresas se cumplen. Falta reparar los juegos de las bases ya actualizadas (DEF-227) y reconocer las fotos de 20 MP o más con recorte manual (DEF-243).'}
d['_estado']={'ronda':4,'fecha':F,'commit':C,'estado':'NO APTO','falta':'Retest de DEF-227 (CP-1123) y DEF-243 (CP-1124). Documentos 01-06 al cierre del sprint. Siguientes: CP-1125, DEF-255, OBS-180, RG-341, RQ-261, EV-HU31-75.'}
PR=[('DEF-227','CA-01','Integración con base','Prueba nueva de la migración de reparación','Dada una base que ya aplicó la versión 52a7e7c de 20261224103000, cuando se aplica la migración nueva, entonces ningún juego apunta a una foto que no existe','Publicado, borrador y en revisión; un juego con dos espacios y solo uno roto; dirección con ?tamano=movil; dos empresas; un juego sano que no cambia; aplicarla dos veces da lo mismo'),
 ('DEF-227','CA-01','Integración con base','La misma prueba nueva','Dada una base con una foto repetida en dos juegos, cuando se aplican todas las migraciones, entonces el banco tiene 1 copia y los dos juegos muestran una foto que existe','Las variantes de la fila 1. Hoy pasa en la prueba de QA (CP-1122); falta dejarla en el repositorio'),
 ('DEF-243','CA-03','Unitaria','imagenes-banco.spec.ts','Dada una foto de 20 MP o más con recorte manual, cuando se procesa, entonces sha256Anteriores contiene la huella del código anterior a HT-21','JPG y WebP de 20, 24 y 48 MP; justo por debajo de 20 MP; la prueba actual solo usa una foto de 1200×800'),
 ('DEF-243','CA-03','Integración con base','imagenes-banco.rls.integration.test.ts','Dada esa foto ya guardada, cuando se sube de nuevo con el mismo recorte, entonces responde 201 con la misma foto y el banco tiene 1 registro','Con y sin recorte; otra empresa conserva su propia copia. La prueba actual usa un solo JPG sin recorte')]
d['_pruebas_dev']=[dict(zip(('def','ca','tipo','archivo','comprueba','datos'),x)) for x in PR]
L=d['documentos']['libros'];b=lambda x:next(l for l in L if l['hoja']==x);por={x['id']:x for x in d['casos']}
cp=b('Casos de Prueba')['filas'];base=dict(cp[0])
for f in cp:
    x=por[f['ID']];f.update({'Resultado obtenido':x['observado'],'Estado':x['resultado'],'Defecto':x['defecto'],'Evidencia':x['evidencia'],'Fecha':F,'Commit probado':C,'Datos de prueba':SC})
for n in N:
    f=dict(base);f.update({'ID':n[0],'Requisito':n[9],'Tipo':n[7],'Prioridad':n[8],'Pasos':n[2],'Datos de prueba':SC,'Resultado esperado':n[3],'Resultado obtenido':n[4],'Estado':'Fallido' if n[6] else 'Aprobado','Defecto':n[6],'Evidencia':'EV-HU31-'+n[5],'Fecha':F,'Test automatizado':n[10],'Commit probado':C});cp.append(f)
rg=b('Regresión')['filas']
for f in rg: f.update({'Resultado regresión':'Aprobado','Fecha':F})
for i,cn,rq,q,w,df in [('RG-339','CP-1122','RQ-245','Actualizar por primera vez una base con fotos repetidas no deja juegos sin foto.','Evita regresión de DEF-227.','DEF-227'),('RG-340','CP-1084','RQ-247','Una foto guardada antes de HT-21 y subida de nuevo no se repite.','Evita regresión de DEF-243.','DEF-243')]:
    f=dict(rg[0]);f.update({'ID':i,'Caso':cn,'Requisito':rq,'Prioridad':'Media','Qué verifica':q,'Por qué está en la suite':w,'Defecto relacionado':df,'Resultado regresión':'Aprobado'});rg.append(f)
r=b('Registro');R0=dict(r['filas'][0]);r['filas']=[]
for x in sorted(d['evidencias'],key=lambda x:x['id']):
    u=x.get('imagen') or x.get('html') or x['consola'];f=dict(R0);f.update({'ID evidencia':x['id'],'Caso':x['casos'],'Tipo':'Captura' if 'imagen' in x else 'Reporte','Qué muestra':x['titulo'],'Nombre de archivo':u.split('/')[-1],'Ubicación':u.replace('../',''),'Fecha y hora (Lima)':F,'Commit probado':C,'Resultado del caso':x['resultado']});r['filas'].append(f)
PAS={'DEF-227':'1. En una base con la misma foto dos veces, cada copia en un juego, aplicar la versión 52a7e7c de la migración 20261224103000. 2. Actualizar a dev 00fa738. 3. Abrir el juego que usaba la segunda copia.','DEF-243':'1. Tener una foto de 24 o 48 MP guardada con recorte manual antes de HT-21. 2. Subir la misma foto con el mismo recorte en otro curso. 3. Abrir «Elegir del banco»: sale dos veces.'}
for f in b('Defectos')['filas']:
    for x in A:
        if f['ID']==x[0]: f.update({'Título':x[2],'Caso':x[1],'Ambiente':f'Local · dev @ {C}','Pasos para reproducir':PAS[x[0]],'Resultado obtenido':x[8],'Evidencia':'EV-HU31-'+x[4],'Estado':'Abierto','Comentarios / resolución':x[9]})
o=b('Observaciones')['filas'];f=dict(o[0]);f.update({'ID':'OBS-179','Caso':'Exploratoria','Observación':OBS[3],'Sugerencia':'Poner un tiempo máximo de proceso por foto.','Fecha':F,'Estado':'Abierta','Tipo':'Mejora','Severidad':'Baja','Responsable':'Dev'});o.append(f)
b('Historial de rondas')['filas']=[{'Ronda':'Ronda 4','Historia':'HU-31','Fecha':F,'Commit probado':C,'Casos ejecutados':'27','Aprobados':'25','Fallidos':'2','Bloqueados':'0','Defectos nuevos':'0','Defectos cerrados':'0','Observaciones nuevas':'1','Evidencias':'EV-HU31-58 a 74','Comentario':'NO APTO; DEF-227 y DEF-243 corregidos en parte, siguen abiertos; OBS-179 nueva.'}]
m=b('RTM')['filas'];m[0].update({'Casos que lo cubren':c[0]['casos'],'Observación':'OBS-151, OBS-158 (cerradas); OBS-179 (abierta)'});m[2].update({'Casos que lo cubren':c[2]['casos']})
b('Historias')['filas'][0].update({'Estado en tablero':'Listo para QA','Código en dev':f'Sí ({C})'})
json.dump(d,open(T+'APO-147_HU-31_R4_datos.json','w',encoding='utf8'),ensure_ascii=False,indent=1)
t=lambda H,R:'| '+' | '.join(H)+' |\n|'+'---|'*len(H)+'\n'+'\n'.join('| '+' | '.join(x)+' |' for x in R)
u=lambda s:s.replace('\n\n',' ')
txt=f'''❌ QA APO-147 · Ronda 4 (retest) · NO APTO

Commit probado: dev {C} · Fecha: {F} · Evidencia: APO-151

1. Por qué no pasa

{t(['Hallazgo','Esperado','Observado','Veredicto','Justificación'],[[f'{x[0]} · {x[2]}',x[7],u(x[8]),'❌ Abierto',x[9].split(' Solución')[0].replace('; bloquea el cierre.','.')+' Bloquea el cierre'] for x in A]+[[f'{OBS[0]} · {OBS[1]}',OBS[2],OBS[3],'⚠️ Observación',OBS[4]]])}

2. Qué corregir

{t(['Defecto','Cómo reproducirlo','Causa y dónde','Qué debe lograr el arreglo'],[
['DEF-227 · APO-148','1) En una base con la misma foto dos veces, cada copia usada en un juego, aplicar la migración 20261224103000 en su versión del 24/12 (52a7e7c). 2) Actualizar a dev 00fa738. 3) Abrir el juego que usaba la segunda copia: la foto está rota. (Siempre)','20261224103000_hu31_unique_imagen_banco_sha256/migration.sql · El arreglo editó una migración que ya estaba en dev. Prisma no vuelve a ejecutar una migración aplicada, así que esas bases no cambian','Ningún juego apunta a una foto que no existe. Sugerencia: una migración nueva que deje esos espacios en «Pendiente». Si no se crea, confirmar por escrito en este ticket, entorno por entorno, que ninguna base con datos recibió la versión del 24/12'],
['DEF-243 · APO-148','1) Tener una foto de 24 o 48 MP guardada con recorte manual antes de HT-21 (por ejemplo, con b5fa7fe). 2) Subir la misma foto con el mismo recorte en otro curso. 3) Abrir «Elegir del banco»: sale dos veces. (4 de 4 veces)','imagenes-banco.ts · La huella anterior del recorte manual solo se calcula si la foto mide menos de 20 MP (UMBRAL_FOTO_GRANDE_PIXELES)','La foto se reconoce sin importar su tamaño, hasta el máximo de 120 MP. Sugerencia: calcular esa huella también en las fotos grandes y medir la memoria: con tres fotos de 108 MP a la vez hoy llega a 643 MB, y el servidor tiene 1024 MB']])}

3. Criterios de aceptación

{t(['Criterio','¿Cumple?','Qué falta para cumplirlo'],[
['CA-01 · Subir JPG, PNG o WebP de hasta 10 MB y asignarla','❌ No (DEF-227)','Que los juegos de una base ya actualizada tampoco queden con la foto rota, estén en borrador, en revisión o publicados'],
['CA-02 · Recorte automático y ajuste','✅ Sí','Nada. No romperlo: recorteImagen.test.ts'],
['CA-03 · WebP y banco de la empresa','❌ No (DEF-243)','Que la misma foto quede una sola vez por empresa, también si mide 20 MP o más y se ajustó el recorte a mano'],
['Detalle 1 · Recomendación sobre rostros','✅ Sí','Nada. El aviso debe seguir visible en cada espacio']])}

4. Pruebas que debe traer el arreglo

{t(['#','Cubre','Tipo','Archivo','Qué debe comprobar','Datos y variantes'],[[str(i+1),f'{x[0]} · {x[1]}',*x[2:]] for i,x in enumerate(PR)])}

De las 3 pruebas pedidas en la ronda 3 llegó una, y parcial. Las dos de la migración se piden desde la ronda 2 y la 3, y siguen sin estar en el repositorio.

Antes de pasarlo a «Listo para QA»

{t(['Paso','Listo cuando'],[['Pruebas nuevas','Fallan sin el arreglo y pasan con él'],['Suites del módulo','`pnpm --filter api test` y `pnpm --filter api test:rls` en verde'],['Prueba a mano','Los pasos de la tabla 2 ya no reproducen el fallo'],['Servidor de pruebas','`node apps/api/scripts/checksums-migraciones.cjs` dice qué versión de 20261224103000 se aplicó, y el resultado está en este ticket'],['Pre-QA','`/pre-qa APO-147` termina en «LISTO PARA QA» y su comentario está en el ticket'],['Integración','El arreglo y sus pruebas están en dev, con la CI en verde']])}

5. Pruebas de QA en esta ronda

{t(['Pruebas','Resultado'],[['CI del PR (citado)','Base cubierta por el CI: integrado en dev'],['Pre-QA del dev','No hay'],['Smoke','✅ Pasa'],['Sanity','✅ Pasa'],['Re-testing, pasos originales','CP-1032 ✅ · CP-1084 ✅'],['Re-testing, variantes','DEF-227: ❌ sigue (CP-1123) · DEF-243: ❌ sigue (CP-1124)'],['Casos funcionales','25/27 · 2 fallidos'],['API (Jest)','100/102 · falla CP-1124 con fotos de 24 y 48 MP'],['Actualización de la base','Por primera vez: ✅ 7/7 juegos · Ya actualizada: ❌ 1/7'],['Pantalla en laptop','18/18 ✅'],['Celulares emulados','Pixel 7 6/6 ✅ · iPhone 15 6/6 ✅ · 375 px 5/5 ✅'],['Memoria, tres fotos de 108 MP','643 MB ✅'],['Regresión, HU-30','API 29/29 ✅ · pantalla 8/8 ✅'],['Regresión, HU-34','API 39/39 ✅ · pantalla 23/23 ✅'],['Regresión, HU-32','API 79/83 · pantalla 20/21 · solo falla DEF-251, ya abierto en su ticket']])}

6. Subtareas

{t(['Subtarea','¿Pasa?','Estado propuesto'],[['APO-148 · Subir imagen y banco','❌ No pasa (DEF-227, DEF-243)','En curso'],['APO-149 · Recorte','✅ Pasa','Listo para validación'],['APO-150 · Componente de carga','✅ Pasa','Listo para validación'],['APO-151 · Pruebas QA','❌ No pasa (falta el retest)','En curso']])}

En la próxima ronda QA repite CP-1123 y CP-1124, y la regresión de lo que toque el arreglo.
Informe: INFORME_QA_Subir_una_foto_a_un_espacio_de_imagen_v1.3_NO_APTO.pdf
Elliot_QA | Aseguramiento de Calidad
'''
open(T+'APO-147_HU-31_R4_consolidado.md','w',encoding='utf8',newline='\n').write(txt)
