import json
T='C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_trabajo/'
d=json.load(open(T+'APO-147_HU-31_R4_datos.json',encoding='utf8'))
F='29/12/2026';C='e620853';P='../03_Evidencias/HU31/R5-e620853/';SC='qa/apollo/scripts/hu31-r5'
A=[('DEF-259','CP-1149','Una foto de 108 MP tumba la API','Alta','CA-01',
 'Una foto de hasta 10 MB se asigna y la API sigue disponible.',
 'Una foto vertical de 108 MP y 8,9 MB, sin tocar el recorte, agota los 1024 MB de la API. La API se detiene y la pantalla dice «No se pudo subir la imagen.»',
 'Severidad alta. La foto no se asigna y todas las empresas pierden el servicio hasta que la API reinicia. Lo introdujo el arreglo de DEF-243 (c4c3864f): con el código anterior, la misma foto pasa con 783 MB. Hasta 64 MP funciona.'),
 ('DEF-227','CP-1123','Los juegos de una base ya actualizada siguen con la foto rota','Media','CA-01',
 'Los juegos conservan la foto que tenían asignada.',
 'ANTES: Al actualizar la base, 6 de 7 juegos seguían con la foto rota.\n\nAHORA: Al actualizar sigue igual (6 de 7). Llegó un script manual que sí repara esos 6 juegos, pero necesita un respaldo anterior a la migración.',
 'Severidad media. El script funciona; falta confirmar en el ticket qué bases recibieron la versión del 24/12 y, si alguna la recibió, ejecutarlo ahí. El propio PR 141 lo deja pendiente.')]
Z=('DEF-243','Una foto de 20 MP o más con recorte, guardada antes de HT-21, se repetía en el banco','El banco guarda una sola vez la misma imagen.','ANTES: Se repetían las fotos de 24 y 48 MP.\n\nAHORA: Se reconocen las 20 variantes de la ronda 4 y 8 más, de 20 a 108 MP.','Commit c4c3864f, en dev. CP-1124 repetido por API y en pantalla. El arreglo trajo DEF-259.')
SOL={'DEF-259':' Solución: calcular la huella anterior solo si la empresa tiene fotos de antes de HT-21, o con un tope de tamaño medido.','DEF-227':' Solución: pegar en el ticket el checksum de la migración de cada base y, si empieza por e36c4dd5, correr el script.'}
O=('OBS-183','El script de reparación no avisa si la cuenta no ve los datos','El script avisa cuando no puede revisar todas las empresas.','Con una cuenta sin acceso a todas las empresas termina bien e informa 0 reparadas y 0 sin imagen, aunque haya fotos rotas.','El documento ya pide una cuenta con acceso a todas las empresas; no afecta a los criterios si se sigue. No bloquea.')
J=lambda x:x[7]+' Bloquea el cierre.'
d.update(ronda=5,version='1.4',fecha=F,commit=C,veredicto='NO APTO',integracion='Integrado en dev: PR 141 (c4c3864f).',ambiente='Local: base, API y pantalla reales. Laptop 1366, celular 375, Pixel 7 e iPhone 15 emulados. Memoria: imagen Docker de la API con 1024 MB. Fotos generadas, sin personas.',
 resumen='<b>No aprueba.</b> DEF-243 queda cerrado. El arreglo trajo un defecto nuevo, DEF-259 (alta): una foto de 108 MP tumba la API. DEF-227 (media) sigue abierto: el script que repara las fotos rotas funciona, pero falta confirmar en qué bases hay que ejecutarlo.')
d['hallazgos_veredicto']=[dict(hallazgo=f'{x[0]} · {x[2]}',esperado=x[5],observado=x[6],veredicto='Fallido',justificacion=J(x)+SOL[x[0]]) for x in A]+[dict(hallazgo=f'{Z[0]} · {Z[1]}',esperado=Z[2],observado=Z[3],veredicto='Cerrado',justificacion=Z[4]),dict(hallazgo=f'{O[0]} · {O[1]}',esperado=O[2],observado=O[3],veredicto='Observación',justificacion=O[4])]
d['defectos_detalle']=[dict(id=x[0],subtarea='APO-148',caso=x[1],titulo=x[2],severidad=x[3],esperado=x[5],observado=x[6],veredicto='Abierto',justificacion=J(x)+SOL[x[0]]) for x in A]+[dict(id=Z[0],subtarea='APO-148',caso='CP-1124',titulo=Z[1],severidad='Baja',esperado=Z[2],observado=Z[3],veredicto='Cerrado',justificacion=Z[4])]
E=lambda s:'EV-HU31-'+s
g='79, 82 a 85';EV={'CP-963':'79','CP-968':'79','CP-971':'79','CP-972':'79','CP-973':'79','CP-974':'79','CP-1010':'79','CP-1011':'79','CP-1084':'79','CP-1085':'79','CP-1032':'76','CP-1122':'76','CP-1123':'77, 92','CP-1124':'80, 91'}
for c in d['casos']:
    c['evidencia']=E(EV.get(c['id'],g))
    if c['id']=='CP-1123': c['observado']='6 de 7 juegos siguen con la foto rota después de actualizar.'
    if c['id']=='CP-1124': c.update(observado='Las 20 variantes, otra empresa, versión de celular y subidas a la vez: 24/24. En pantalla queda una sola foto.',resultado='Aprobado',defecto='')
    if c['id']=='CP-1011': c['observado']='64 y 108 MP se asignan y 122 MP se rechaza con mensaje, en la laptop sin límite de memoria. Con 1024 MB: ver CP-1149.'
N=[('CP-1147','CA-01','Script de reparación de DEF-227: sin respaldo, sin aplicar, aplicado, segunda pasada, dos empresas y foto fuera del respaldo','Repara solo los juegos con respaldo y no toca los demás.','Repara los 6 juegos; los casos de control no cambian; sin aplicar no modifica nada y la segunda pasada tampoco.','78','','Integración con base','Media','RQ-245','reparacion.cjs'),
 ('CP-1148','CA-03','Fotos anteriores a HT-21 que no trae la prueba del dev: 20 MP justos, WebP de 20 y 24 MP, giradas, recorte al borde y 108 MP; foto cortada','Se reutiliza la foto del banco y no quedan archivos temporales.','12/12. Otro recorte u otra empresa crean su propia foto.','81','','API','Media','RQ-247','qa_hu31_api8.test.cjs'),
 ('CP-1149','CA-01','Subir fotos grandes con la API en Linux y 1024 MB: 48, 64 y 108 MP, y tres de 48 MP a la vez','La foto se asigna y la API sigue en pie.','48 y 64 MP pasan (hasta 899 MB). Con 108 MP la API se detiene por falta de memoria: 1 de 1 en pantalla y 1 de 1 por API.','86 a 90','DEF-259','Rendimiento/E2E','Alta','RQ-245','qa_hu31_def259_ui.spec.cjs')]
for n in N: d['casos'].append(dict(id=n[0],criterio=n[1],caso=n[2],observado=n[4],evidencia=E(n[5]),defecto=n[6],resultado='Fallido' if n[6] else 'Aprobado'))
ap=sum(c['resultado']=='Aprobado' for c in d['casos']);assert (len(d['casos']),ap)==(30,28)
d['metricas'].update(casos_disenados=30,casos_ejecutados=30,casos_aprobados=28,casos_fallidos=2,defectos_producto=11,defectos_abiertos=2,defectos_bloqueantes=2,defectos_num=2,defectos_texto='defectos abiertos (9 cerrados)',automatizadas_aprobadas=151,automatizadas_fallidas=2,automatizadas_detalle='API de HU-31 114/114; pantalla 35/35, más 4 pruebas de los defectos: 2 pasan y 2 fallan (DEF-227 y DEF-259). La base y la memoria se probaron con scripts aparte.',rq_aprobados=3,obligatorios_fallidos=1,observaciones=1,observaciones_abiertas=1)
M={'APO-148':('No pasa','En curso','DEF-259: una foto de 108 MP tumba la API (CP-1149). DEF-227: fotos rotas en una base ya actualizada (CP-1123).'),'APO-149':('Pasa','Listo para validación','CP-968 a CP-971 aprobados en dev.'),'APO-150':('Pasa','Listo para validación','CP-962, CP-976 y CP-1087 aprobados.'),'APO-151':('No pasa','En curso','Ronda 5 terminada; falta el retest de 2 defectos.')}
for s in d['subtareas']: s['pasa'],s['estado'],s['fundamento']=M[s['clave']]
c=d['criterios']
c[0].update(casos=c[0]['casos']+', CP-1147, CP-1149',observado='ANTES: Una foto de 108 MP se asignaba; los juegos de una base ya actualizada tenían la foto rota.\n\nAHORA: Una foto de 108 MP detiene la API. Las fotos rotas siguen, y hay un script manual que las repara.',justificacion='DEF-259 y DEF-227 abiertos.')
c[2].update(casos=c[2]['casos']+', CP-1148',observado='ANTES: Se repetían las fotos de 20 MP o más guardadas antes de HT-21.\n\nAHORA: La misma foto queda una sola vez por empresa.',justificacion='DEF-243 cerrado.',veredicto='Aprobado')
d['ciclo']=[dict(tipo='Smoke',alcance='Compilación, base nueva migrada, web, API, inicio de sesión y pantalla. Base citada del CI, en verde en e6208538. No se reinstaló: las dependencias no cambiaron.',comando='turbo build · prisma migrate deploy · smoke.cjs',evidencia=E('75'),resultado='Pasa'),
 dict(tipo='Sanity',alcance='Subir una foto y que llegue a la vista previa; un GIF se rechaza; el script sin aplicar no cambia nada.',comando='smoke.cjs · reparacion.cjs',evidencia=E('75, 78'),resultado='Pasa'),
 dict(tipo='Re-testing',alcance='DEF-243 corregido (CP-1124 y CP-1148). DEF-227 sigue: CP-1123 falla y el script lo repara solo si hay respaldo (CP-1147).',comando='migracion_variantes.cjs · reparacion.cjs · Jest · Playwright',evidencia=E('76 a 78, 80, 81, 91, 92'),resultado='No pasa'),
 dict(tipo='Regresión',alcance='DEF-259 nuevo: una foto de 108 MP tumba la API (CP-1149). Lo demás ya aprobado pasa: API 78/78 y pantalla 35/35. Vecinas: HU-30, 29/29 en API y 8/8 en pantalla; HU-34, 39/39 y 23/23 (4 esperas agotadas por carga del equipo pasaron al repetir); HU-32, 79/83 y 20/21: solo falla DEF-251, ya abierto ahí.',comando='Jest · Playwright · api-linux.sh · subir_linux.cjs',evidencia=E('79, 82 a 90, 93 a 95'),resultado='No pasa')]
d['usabilidad']=[dict(pantalla='Imágenes de los juegos',punto='U5 · Errores',observado='Al caerse la API, dice «No se pudo subir la imagen.» y el usuario reintenta con la misma foto.',esperado='La foto se asigna.',registro='DEF-259',nivel='Alto'),
 dict(pantalla='Juego (trabajador)',punto='U7 · Consistencia',observado='En una base ya actualizada, el juego muestra una foto rota.',esperado='El juego muestra su foto.',registro='DEF-227',nivel='Medio')]
h='Reportes de las herramientas';k='Capturas de la app';S='APO-148, APO-149, APO-150';X='Fallido'
def e(n,g,t,cs,r='Pasa',s=S,**x): return dict(grupo=g,id=E(str(n)),titulo=t,casos=cs,subtareas=s,resultado=r,**x)
pw=lambda n:dict(html=P+f'playwright-{n}-html/index.html',ancho_px=1280,max_partes=1);js=lambda n:dict(html=P+n+'/index.html',ancho_px=1300,max_partes=1)
con=lambda f,c,l:dict(consola=P+f,comando=c,lineas=l)
w='APO-148'
d['evidencias']=[e(75,h,'Smoke y sanity: web, API, sesión, foto en la vista previa y rechazo de un GIF','Smoke, Sanity',**con('smoke-sanity.log','node smoke.cjs',8)),
 e(86,h,'DEF-259: con dev, la foto de 108 MP detiene la API; con el código anterior pasa','CP-1149',X,w,**con('api-linux-1024.log','node subir_linux.cjs',6)),
 e(87,h,'DEF-259 en pantalla: la foto de 12 MP pasa; la de 108 MP detiene la API','CP-1149',X,w,**pw('def259')),
 e(89,h,'Memoria por tamaño de foto, código anterior y dev, límite de 1024 MB','CP-1149',X,w,**con('memoria-linux.log','bash linux.sh',12)),
 e(90,h,'Memoria con la foto vertical de 108 MP','CP-1149',X,w,**con('memoria-linux-vertical108.log','bash linux_vertical108.sh',4)),
 e(77,h,'DEF-227: base que ya recibió la versión del 24/12; 6 de 7 juegos siguen con la foto rota','CP-1123',X,w,**con('migracion-CP-1123.log','node migracion_variantes.cjs CP-1123',24)),
 e(78,h,'Script de reparación: recupera los 6 juegos y no toca los controles','CP-1147',s=w,**con('reparacion-52a7e7c.log','node reparacion.cjs CP-1147 52a7e7cd',34)),
 e(76,h,'Base que se actualiza por primera vez: los 7 juegos conservan su foto','CP-1032, CP-1122',s=w,**con('migracion-CP-1122.log','node migracion_variantes.cjs CP-1122',13)),
 e(80,h,'DEF-243: 24/24 con fotos anteriores a HT-21','CP-1124',s=w,**js('jest-stare-7')),
 e(81,h,'DEF-243: 12/12 con variantes nuevas','CP-1148',s=w,**js('jest-stare-8')),
 e(79,h,'API, casos ya aprobados: 78/78 en tres reportes; se muestra el primero','CP-962 a CP-975, CP-1009 a CP-1012, CP-1084 a CP-1086',**js('jest-stare-1')),
 e(82,h,'Pantalla en laptop: 18/18','CP-962 a CP-976, CP-1009, CP-1086, CP-1087',**pw('laptop')),
 e(83,h,'Pixel 7 emulado: 6/6','CP-966, CP-969, CP-970, CP-976, CP-1012, CP-1086',**pw('pixel7')),
 e(84,h,'iPhone 15 emulado: 6/6','CP-966, CP-969, CP-970, CP-976, CP-1012, CP-1086',**pw('iphone15')),
 e(85,h,'Celular de 375 px: 5/5','CP-966, CP-976, CP-1012, CP-1086',**pw('celular375')),
 e(93,h,'Vecina HU-30, API: 29/29','Regresión',s='HU-30',**js('reg30/jest-stare')),
 e(94,h,'Vecina HU-34, API: 39/39','Regresión',s='HU-34',**js('reg34/jest-stare')),
 e(95,h,'Vecina HU-32, API: 79/83; falla solo DEF-251, ya abierto en HU-32','Regresión',X,'HU-32',**js('reg32/jest-stare')),
 e(88,k,'DEF-259: la foto de 108 MP no se guarda porque la API se detuvo','CP-1149',X,w,imagen=P+'def259-api-caida.png'),
 e(91,k,'DEF-243 corregido: la foto de la bomba 7 aparece una sola vez en el banco','CP-1124',s=w,imagen=P+'def243-una-sola-foto.png'),
 e(92,k,'DEF-227: así ve el trabajador el juego (se dejó el dato igual que en EV-HU31-77)','CP-1123',X,w,imagen=P+'def227-foto-rota.png')]
d['observaciones']=[dict(id=O[0],texto=O[3]+' Mejora: detenerse con un aviso si la cuenta no ve todas las empresas. '+O[4],decide='Dev')]
d['pendientes']=[dict(pendiente='Corregir DEF-259 e integrarlo en dev; después, retest.',responsable='Dev',bloquea='Sí'),dict(pendiente='Confirmar, base por base, si se aplicó la versión del 24/12 (52a7e7c, checksum e36c4dd5…) de la migración 20261224103000 y, si hay fotos rotas, ejecutar el script.',responsable='Dev y responsable del servidor',bloquea='Sí')]
d['conclusion']={'texto':'<b>NO APTO.</b> 28 de 30 casos pasan. DEF-243 queda cerrado; subir, recortar y ver la foto funciona en los 5 tipos de juego. Falta que una foto de 108 MP no detenga la API (DEF-259) y confirmar las bases con fotos rotas (DEF-227).'}
d['_estado']={'ronda':5,'fecha':F,'commit':C,'estado':'NO APTO','falta':'Retest de DEF-259 (CP-1149) y DEF-227 (CP-1123 y consulta del checksum en apollo-dev). OBS-179 pasó a HT-21 como DEF-255. Documentos 01-06 al cierre del sprint. Siguientes: CP-1150, DEF-260, OBS-184, RG-355, RQ-265, EV-HU31-96.'}
PR=[('DEF-259','CA-01','Integración, con la imagen de la API','Nueva; guardar el resultado en el ticket','Dada la imagen Docker de la API con 1024 MB, cuando se sube una foto de 108 MP con recorte, entonces responde 201 y la API sigue en pie','JPG vertical (EXIF 6) de casi 10 MB; JPG progresivo; tres a la vez; WebP de 48 MP. La prueba actual llega a 48 MP y no mide memoria'),
 ('DEF-259','CA-03','Unitaria','imagenes-banco.spec.ts','Dada una foto de 20, 24 y 48 MP con recorte, cuando se procesa con el código nuevo, entonces sha256Anteriores sigue trayendo la huella anterior a HT-21','JPG y WebP, giradas. Evita que el arreglo de memoria reabra DEF-243'),
 ('DEF-227','CA-01','Integración con base','Prueba nueva de reparar-referencias-hu31.sql','Dada una base que aplicó la versión 52a7e7c, cuando se corre el script con el respaldo, entonces los juegos afectados muestran una foto que existe y los demás no cambian','Publicado, borrador y en revisión; dos espacios; ?tamano=movil; dos empresas; segunda pasada; sin aplicar. Hoy pasa en la prueba de QA (CP-1147); falta en el repositorio')]
d['_pruebas_dev']=[dict(zip(('def','ca','tipo','archivo','comprueba','datos'),x)) for x in PR]
L=d['documentos']['libros'];b=lambda x:next(l for l in L if l['hoja']==x);por={x['id']:x for x in d['casos']}
cp=b('Casos de Prueba')['filas'];base=dict(cp[0])
for f in cp:
    x=por[f['ID']];f.update({'Resultado obtenido':x['observado'],'Estado':x['resultado'],'Defecto':x['defecto'],'Evidencia':x['evidencia'],'Fecha':F,'Commit probado':C,'Datos de prueba':SC})
for n in N:
    f=dict(base);f.update({'ID':n[0],'Requisito':n[9],'Tipo':n[7],'Prioridad':n[8],'Pasos':n[2],'Datos de prueba':SC,'Resultado esperado':n[3],'Resultado obtenido':n[4],'Estado':'Fallido' if n[6] else 'Aprobado','Defecto':n[6],'Evidencia':E(n[5]),'Fecha':F,'Test automatizado':n[10],'Commit probado':C});cp.append(f)
rg=b('Regresión')['filas']
for f in rg: f.update({'Resultado regresión':'Aprobado','Fecha':F})
for i,cn,q in [('RG-353','CP-1124','Una foto de 24 o 48 MP con recorte, guardada antes de HT-21, no se repite.'),('RG-354','CP-1148','Fotos de 20 a 108 MP, giradas y en WebP, no se repiten ni dejan archivos temporales.')]:
    f=dict(rg[0]);f.update({'ID':i,'Caso':cn,'Requisito':'RQ-247','Prioridad':'Media','Qué verifica':q,'Por qué está en la suite':'Evita regresión de DEF-243.','Defecto relacionado':'DEF-243','Resultado regresión':'Aprobado'});rg.append(f)
r=b('Registro');R0=dict(r['filas'][0]);r['filas']=[]
for x in sorted(d['evidencias'],key=lambda x:x['id']):
    u=x.get('imagen') or x.get('html') or x['consola'];f=dict(R0);f.update({'ID evidencia':x['id'],'Caso':x['casos'],'Tipo':'Captura' if 'imagen' in x else 'Reporte','Qué muestra':x['titulo'],'Nombre de archivo':u.split('/')[-1],'Ubicación':u.replace('../',''),'Fecha y hora (Lima)':F,'Commit probado':C,'Resultado del caso':x['resultado']});r['filas'].append(f)
df=b('Defectos')['filas'];D0=dict(df[-1])
for f in df:
    if f['ID']=='DEF-243': f.update({'Estado':'Cerrado','Fecha cierre':F,'Resultado obtenido':Z[3],'Evidencia':E('80, 81, 91'),'Comentarios / resolución':Z[4]})
    if f['ID']=='DEF-227': f.update({'Ambiente':f'Local · dev @ {C}','Pasos para reproducir':f['Pasos para reproducir'].replace('00fa738',C),'Resultado obtenido':A[1][6],'Evidencia':E('77, 78, 92'),'Comentarios / resolución':J(A[1])})
D0.update({'ID':'DEF-259','Título':A[0][2],'Requisito':'RQ-245','Caso':'CP-1149','Severidad':'Alta','Prioridad':'Alta','Ambiente':f'Local · imagen Docker de la API, 1024 MB · dev @ {C}','Pasos para reproducir':'1. Levantar la imagen de la API con 1024 MB. 2. En «Imágenes de los juegos», elegir una foto JPG vertical de 108 MP y 8,9 MB. 3. Pulsar «Guardar imagen» sin tocar el recorte.','Resultado esperado':A[0][5],'Resultado obtenido':A[0][6],'Evidencia':E('86 a 90'),'Fecha reporte':F,'Estado':'Abierto','Comentarios / resolución':J(A[0]),'Fecha cierre':''});df.append(D0)
o=b('Observaciones')['filas']
for f in o:
    if f['ID']=='OBS-179': f.update({'Estado':'Cerrada','Sugerencia':'Se sigue como DEF-255 en HT-21 (APO-413).'})
f=dict(o[-1]);f.update({'ID':O[0],'Caso':'CP-1147','Observación':O[3],'Sugerencia':'Detener el script con un aviso si la cuenta no ve todas las empresas.','Fecha':F,'Estado':'Abierta','Tipo':'Mejora','Severidad':'Baja','Responsable':'Dev'});o.append(f)
b('Historial de rondas')['filas']=[{'Ronda':'Ronda 5','Historia':'HU-31','Fecha':F,'Commit probado':C,'Casos ejecutados':'30','Aprobados':'28','Fallidos':'2','Bloqueados':'0','Defectos nuevos':'1','Defectos cerrados':'1','Observaciones nuevas':'1','Evidencias':E('75 a 95'),'Comentario':'NO APTO; DEF-243 cerrado, DEF-227 sigue abierto, DEF-259 y OBS-183 nuevos.'}]
m=b('RTM')['filas'];m[0].update({'Casos que lo cubren':c[0]['casos'],'Estado de ejecución':'Fallido','Defectos':'DEF-227, DEF-259','Observación':'OBS-183 (abierta)'});m[2].update({'Casos que lo cubren':c[2]['casos'],'Estado de ejecución':'Aprobado','Defectos':'DEF-243 (cerrado)'})
b('Historias')['filas'][0].update({'Estado en tablero':'En pruebas QA','Por qué no pasa':'DEF-227 y DEF-259 abiertos','Código en dev':f'Sí ({C})'})
json.dump(d,open(T+'APO-147_HU-31_R5_datos.json','w',encoding='utf8'),ensure_ascii=False,indent=1)
t=lambda H,R:'| '+' | '.join(H)+' |\n|'+'---|'*len(H)+'\n'+'\n'.join('| '+' | '.join(x)+' |' for x in R)
u=lambda s:s.replace('\n\n',' ')
txt=f'''❌ QA APO-147 · Ronda 5 (retest) · NO APTO

Commit probado: dev {C} · Fecha: {F} · Evidencia: APO-151

1. Por qué no pasa

{t(['Hallazgo','Esperado','Observado','Veredicto','Justificación'],[[f'{x[0]} · {x[2]}',x[5],u(x[6]),'❌ Abierto',J(x)] for x in A]+[[f'{Z[0]} · {Z[1]}',Z[2],u(Z[3]),'✅ Cerrado',Z[4]],[f'{O[0]} · {O[1]}',O[2],O[3],'⚠️ Observación',O[4]]])}

2. Qué corregir

{t(['Defecto','Cómo reproducirlo','Causa y dónde','Qué debe lograr el arreglo'],[
['DEF-259 · APO-148','1) Construir la imagen con apps/api/Dockerfile y levantarla con --memory=1024m --memory-swap=1024m. 2) En «Imágenes de los juegos», elegir un JPG vertical de 108 MP y 8,9 MB. 3) Pulsar «Guardar imagen» sin tocar el recorte. La API termina con salida 137. (2 de 2 veces; con el código anterior, 0 de 1)','imagenes-banco.ts · Para obtener la huella anterior, la foto completa se gira y se vuelve a codificar, ahora sin tope de tamaño. La web envía el recorte en todas las subidas, así que ese cálculo se hace con todo JPG o WebP. El límite de 1024 MB es el de infra/cdk/src/stacks.ts','Toda foto permitida (hasta 10 MB y 120 MP) se asigna sin que la API pase de 1024 MB, y DEF-243 sigue corregido. Sugerencia: calcular esa huella solo si la empresa tiene fotos anteriores a HT-21, o ponerle un tope de tamaño medido. Entre 64 y 108 MP no se midió'],
['DEF-227 · APO-148','1) En una base con la misma foto dos veces, cada copia usada en un juego, aplicar la migración 20261224103000 en su versión del 24/12 (52a7e7c). 2) Actualizar a dev e620853. 3) Abrir el juego que usaba la segunda copia: la foto está rota. (Siempre)','La migración ya aplicada no se vuelve a ejecutar. reparar-referencias-hu31.sql lo resuelve, pero es manual y necesita un respaldo','Confirmar en este ticket, base por base, el checksum de 20261224103000. Si empieza por e36c4dd5, ejecutar el script y pegar su resultado con «referencias_sin_imagen» en 0. Si no hay respaldo, reasignar esas fotos. Las otras dos versiones (4f295b32 y d9b9047a) no dejan fotos rotas']])}

3. Criterios de aceptación

{t(['Criterio','¿Cumple?','Qué falta para cumplirlo'],[
['CA-01 · Subir JPG, PNG o WebP de hasta 10 MB y asignarla','❌ No (DEF-259, DEF-227)','Que toda foto de hasta 10 MB y 120 MP se asigne sin detener la API, y que ninguna base con datos tenga juegos con la foto rota'],
['CA-02 · Recorte automático y ajuste','✅ Sí','Nada. No romperlo: recorteImagen.test.ts'],
['CA-03 · WebP y banco de la empresa','✅ Sí','Nada. No romperlo al corregir DEF-259: imagenes-banco.spec.ts'],
['Detalle 1 · Recomendación sobre rostros','✅ Sí','Nada. El aviso debe seguir visible en cada espacio']])}

4. Pruebas que debe traer el arreglo

{t(['#','Cubre','Tipo','Archivo','Qué debe comprobar','Datos y variantes'],[[str(i+1),f'{x[0]} · {x[1]}',*x[2:]] for i,x in enumerate(PR)])}

De las 4 pruebas pedidas en la ronda 4 llegó una, y parcial: la unitaria de DEF-243, con 24 y 48 MP.

Antes de pasarlo a «Listo para QA»

{t(['Paso','Listo cuando'],[['Pruebas nuevas','Fallan sin el arreglo y pasan con él'],['Suites del módulo','`pnpm --filter api test` y `pnpm --filter api test:rls` en verde'],['Prueba a mano','Los pasos de la tabla 2 ya no reproducen el fallo'],['Servidor de pruebas','El checksum de 20261224103000 de cada base con datos está en este ticket'],['Pre-QA','`/pre-qa APO-147` termina en «LISTO PARA QA» y su comentario está en el ticket'],['Integración','El arreglo y sus pruebas están en dev, con la CI en verde']])}

5. Pruebas de QA en esta ronda

{t(['Pruebas','Resultado'],[['CI (citado)','✅ Verde en e620853 · suites, aislamiento, lint, compilación y arranque de la API'],['Pre-QA del dev','No válido: el PR lo cita sobre otro commit y no hay comentario en el ticket'],['Smoke','✅ Pasa'],['Sanity','✅ Pasa'],['Re-testing','DEF-243: ✅ corregido (CP-1124, CP-1148) · DEF-227: ❌ sigue (CP-1123)'],['Script de reparación','✅ Repara 6 de 6 juegos y no toca los demás (CP-1147)'],['Memoria con 1024 MB','48 MP: 775 MB ✅ · 64 MP: 739 MB ✅ · tres de 48 MP: 899 MB ✅ · 108 MP: ❌ la API se detiene (CP-1149)'],['Casos funcionales','28/30 · 2 fallidos'],['API (Jest)','114/114 ✅'],['Pantalla en laptop','18/18 ✅'],['Celulares emulados','Pixel 7 6/6 ✅ · iPhone 15 6/6 ✅ · 375 px 5/5 ✅'],['Regresión, HU-30','API 29/29 ✅ · pantalla 8/8 ✅'],['Regresión, HU-34','API 39/39 ✅ · pantalla 23/23 ✅ (4 se repitieron por carga del equipo)'],['Regresión, HU-32','API 79/83 · pantalla 20/21 · solo falla DEF-251, ya abierto en su ticket']])}

6. Subtareas

{t(['Subtarea','¿Pasa?','Estado propuesto'],[['APO-148 · Subir imagen y banco','❌ No pasa (DEF-259, DEF-227)','En curso'],['APO-149 · Recorte','✅ Pasa','Listo para validación'],['APO-150 · Componente de carga','✅ Pasa','Listo para validación'],['APO-151 · Pruebas QA','❌ No pasa (falta el retest)','En curso']])}

En la próxima ronda QA repite CP-1149, CP-1123 y CP-1124, y la regresión de lo que toque el arreglo.
Informe: INFORME_QA_Subir_una_foto_a_un_espacio_de_imagen_v1.4_NO_APTO.pdf
Elliot_QA | Aseguramiento de Calidad
'''
open(T+'APO-147_HU-31_R5_consolidado.md','w',encoding='utf8',newline='\n').write(txt)
