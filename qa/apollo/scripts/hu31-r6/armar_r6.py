# Arma el JSON y el consolidado de la ronda 6 de HU-31 a partir de la ronda 5. Los conteos se leen de los reportes.
import json,re,os
R='C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/';T=R+'_trabajo/'
d=json.load(open(T+'APO-147_HU-31_R5_datos.json',encoding='utf8'))
F='30/12/2026';C='b36a01a';P='../03_Evidencias/HU31/R6-b36a01a/';A_=R+'03_Evidencias/HU31/R6-b36a01a/';SC='qa/apollo/scripts/hu31-r6'
def jest(n):
    j=json.load(open(A_+n+'.json',encoding='utf8'));return j['numPassedTests'],j['numPassedTests']+j['numFailedTests']
def pw(n):
    s=json.load(open(A_+n+'.json',encoding='utf8'))['stats'];ok=s['expected']+s['flaky'];return ok,ok+s['unexpected']
f_=lambda x:f'{x[0]}/{x[1]}'
j1,j2,j7,j8,j9,jc=[jest('jest-'+x) for x in('1','2','7','8','9','cola')]
u={x:pw('playwright-'+x) for x in('laptop','pixel7','iphone15','celular375','defectos','def259')}
rj={n:jest(f'reg{n}/jest') for n in(30,32,34)}
def rp_(n):
    for x in('playwright-laptop','playwright'):
        if os.path.exists(A_+f'reg{n}/{x}.json'): return pw(f'reg{n}/{x}')
rp={n:rp_(n) for n in(30,32,34)}
print(j1,j2,j7,j8,j9,jc,u,rj,rp)
E=lambda s:'EV-HU31-'+s
# id, caso, título, severidad, subtarea, esperado, observado, justificación, solución corta
D259=('DEF-259','CP-1232','Dos fotos de 40 a 47 MP subidas a la vez tumban la API','Alta','CA-01',
 'Toda foto permitida se asigna y la API sigue disponible.',
 'ANTES: Una foto de 108 MP detenía la API.\n\nAHORA: Esa foto ya se asigna. Pero dos fotos JPG de 40 o 47 MP (de 4 a 7 MB), subidas a la vez por dos personas, agotan los 1024 MB: la API se detiene y ninguna se guarda.',
 'Severidad alta. Todas las empresas pierden el servicio hasta que la API reinicia. Ocurrió 5 de 5 veces, también con una foto de aspecto real; con el código de la ronda 5, 0 de 2.',
 'procesar de una en una toda foto que se recodifique completa, o bajar el umbral de 48 MP con la memoria medida.')
D279=('DEF-279','CP-1229','Las fotos WebP grandes con mucho detalle se rechazan por tardar más de 10 segundos','Media','CA-01',
 'Una foto WebP de hasta 10 MB se asigna al espacio.',
 'Un WebP de 36 MP (3,8 MB) y uno de 48 MP (4,5 MB) se rechazan en todos los intentos: «El procesamiento de la imagen tardó demasiado.» Otro de 48 MP con menos detalle (1,6 MB) sí pasa, en 8 segundos. Mientras tanto, otras fotos esperan: una de 12 MP tardó de 38 a 53 segundos.',
 'Severidad media. El usuario no puede subir una foto permitida y reintentar no ayuda. Depende del detalle de la foto y de la potencia del servidor. Con el código de la ronda 5 se guardaban. El límite de 10 segundos llegó con el arreglo de DEF-255 de HT-21 (b139ecf5).',
 'quitar la recodificación completa del camino de subida, o limitarla también por formato y tiempo.')
AB=[D259,D279]
CER=[('DEF-227','CP-1123','Los juegos de una base ya actualizada quedaban con la foto rota','Media','Los juegos conservan la foto que tenían asignada.',
 'ANTES: Faltaba saber qué bases recibieron la versión del 24/12 de la migración.\n\nAHORA: El servidor de pruebas nunca la recibió. Al actualizar una base así, los 7 juegos conservan su foto.',
 'Consulta en apollo-dev del 30/12/2026: su última migración es del 17/12. Si otra base de Apollo la recibió, el script la repara (CP-1147).')]
OC=('OBS-183','El script de reparación no avisaba si la cuenta no ve los datos','El script avisa cuando no puede revisar todas las empresas.','ANTES: Terminaba bien e informaba 0 reparadas.\n\nAHORA: Se detiene con un error y no cambia nada.','Commit 2d7add69, en dev. Comprobado con el rol de la API.')
O=('OBS-195','Una foto de más de 64 MP guardada antes de HT-21 se repite en el banco','El banco guarda una sola vez la misma imagen.','Las de 65 y 108 MP se asignan, pero crean una segunda copia. Hasta 64 MP se reutiliza la foto anterior.',
 'El arreglo de DEF-259 dejó de comparar esas fotos por memoria; QA sugirió un tope en la ronda 5. Solo afecta a fotos de ese tamaño subidas antes de HT-21, y apollo-dev aún no tiene esa versión. No bloquea.')
J=lambda x:x[7]+' Bloquea el cierre.'
d.update(ronda=6,version='1.5',fecha=F,commit=C,veredicto='NO APTO',integracion='Integrado en dev: PR 157 (2d7add69).',
 ambiente='Local: base, API y pantalla reales. Laptop 1366, celular 375, Pixel 7 e iPhone 15 emulados. Memoria y tiempo: imagen Docker de la API con 1024 MB y 2 CPU. Fotos generadas, sin personas.',
 resumen='<b>No aprueba.</b> La foto de 108 MP ya se asigna y DEF-227 queda cerrado. DEF-259 (alta) sigue abierto: ahora la API se cae con dos fotos de 40 a 47 MP a la vez. DEF-279 (media) es nuevo: los WebP grandes con mucho detalle se rechazan por tiempo.')
d['hallazgos_veredicto']=[dict(hallazgo=f'{x[0]} · {x[2]}',esperado=x[5],observado=x[6],veredicto='Fallido',justificacion=J(x)+' Solución: '+x[8]) for x in AB]+[dict(hallazgo=f'{x[0]} · {x[2]}',esperado=x[4],observado=x[5],veredicto='Cerrado',justificacion=x[6]) for x in CER]+[dict(hallazgo=f'{O[0]} · {O[1]}',esperado=O[2],observado=O[3],veredicto='Observación',justificacion=O[4]),dict(hallazgo=f'{OC[0]} · {OC[1]}',esperado=OC[2],observado=OC[3],veredicto='Cerrado',justificacion=OC[4])]
d['defectos_detalle']=[dict(id=x[0],subtarea='APO-148',caso=x[1],titulo=x[2],severidad=x[3],esperado=x[5],observado=x[6],veredicto='Abierto',justificacion=J(x)+' Solución: '+x[8]) for x in AB]+[dict(id=x[0],subtarea='APO-148',caso=x[1],titulo=x[2],severidad=x[3],esperado=x[4],observado=x[5],veredicto='Cerrado',justificacion=x[6]) for x in CER]
g='108 a 113';EV={'CP-963':'108','CP-968':'108','CP-971':'108','CP-972':'108','CP-973':'108','CP-974':'108','CP-1010':'108','CP-1011':'108','CP-1084':'109','CP-1085':'109','CP-1032':'101','CP-1122':'101','CP-1123':'101, 103, 118, 119','CP-1124':'104, 117','CP-1147':'102','CP-1148':'105','CP-1149':'98, 99, 116'}
for c in d['casos']:
    c['evidencia']=E(EV.get(c['id'],g))
    if c['id']=='CP-1123': c.update(observado='apollo-dev no recibió la versión del 24/12; una base así conserva las 7 fotos. Una base que sí la recibió necesita el script.',resultado='Aprobado',defecto='')
    if c['id']=='CP-1147': c['observado']='Repara 6 de 6 juegos y no toca los demás. Con una cuenta sin acceso a todas las empresas se detiene con error.'
    if c['id']=='CP-1148': c['observado']='11 de 11 hasta 24 MP. La de 108 MP se asigna y se repite (OBS-195).'
    if c['id']=='CP-1149': c.update(observado='La foto original de 108 MP y 8,9 MB se asigna en pantalla y por API, con hasta 787 MB. {EXTRA108}',resultado='Aprobado',defecto='')
    if c['id']=='CP-965': c['observado']='Las de 12, 48 y 50 MP se asignan (JPG, de una en una).'
N=[('CP-1229','CA-01','Subir WebP de 12, 24, 36 y 48 MP, de hasta 4,5 MB, con la API en Linux','La foto se asigna.','12 y 24 MP se asignan (6 de 6), y uno de 48 MP con poco detalle también, en 8 s. Los de 36 y 48 MP con mucho detalle se rechazan por tiempo en todos los intentos, por API y en pantalla.','98, 100, 115','DEF-279','Rendimiento/E2E','Alta','RQ-245','qa_hu31_def259_ui.spec.cjs'),
 ('CP-1230','CA-03','Fotos de 64, 65 y 108 MP guardadas antes de HT-21 y subidas de nuevo','Hasta 64 MP se reutiliza la foto del banco; por encima, se asigna sin error.','La de 64 MP se reutiliza. Las de 65 y 108 MP se asignan y crean otra copia una sola vez (OBS-195).','106','','API','Baja','RQ-247','qa_hu31_api9.test.cjs'),
 ('CP-1231','CA-01','Cola de fotos: dos empresas a la vez, foto lenta, fotos dañadas seguidas y ocho fotos mezcladas','Todas terminan y ninguna empresa queda detenida.','{COLA}','107','DEF-279','API','Alta','RQ-245','qa_hu31_cola.test.cjs'),
 ('CP-1232','CA-01','Dos personas suben a la vez fotos de 24, 33, 40 y 47 MP, con la API en Linux y 1024 MB','Las fotos se asignan y la API sigue en pie.','24 y 33 MP pasan (hasta 970 MB). Con 40 y 47 MP la API se detiene por falta de memoria, por API y en pantalla.','97, 98, 114','DEF-259','Rendimiento/E2E','Alta','RQ-245','linux_r6.cjs')]
X=json.load(open(R+'_local/hu31-r6/extra.json',encoding='utf8'))
sub=lambda s:s.replace('{EXTRA108}',X['108']).replace('{COLA}',X['cola'])
N=[tuple(sub(y) for y in n) for n in N]
for c in d['casos']: c['observado']=sub(c['observado'])
for n in N: d['casos'].append(dict(id=n[0],criterio=n[1],caso=n[2],observado=n[4],evidencia=E(n[5]),defecto=n[6],resultado='Fallido' if n[6] else 'Aprobado'))
tot=len(d['casos']);ap=sum(c['resultado']=='Aprobado' for c in d['casos']);assert (tot,ap)==(34,31),(tot,ap)
sm=lambda L:(sum(x[0] for x in L),sum(x[1] for x in L))
api=sm([j1,j2,j7,j8,j9,jc]);ui=sm([u[x] for x in('laptop','pixel7','iphone15','celular375')]);uid=sm([u['defectos'],u['def259']]);au=sm([api,ui,uid])
d['metricas'].update(casos_disenados=tot,casos_ejecutados=tot,casos_aprobados=ap,casos_fallidos=tot-ap,defectos_producto=12,defectos_abiertos=2,defectos_bloqueantes=2,defectos_num=2,defectos_texto='defectos abiertos (10 cerrados)',automatizadas_aprobadas=au[0],automatizadas_fallidas=au[1]-au[0],automatizadas_detalle=f'API de HU-31 {f_(api)}; pantalla {f_(ui)}, más {uid[1]} pruebas de los defectos: {uid[0]} pasan y {uid[1]-uid[0]} fallan. La base y la memoria se probaron con scripts aparte.',rq_aprobados=3,obligatorios_fallidos=1,observaciones=1,observaciones_abiertas=1)
M={'APO-148':('No pasa','En curso','DEF-259: dos fotos de 40 a 47 MP a la vez tumban la API (CP-1232). DEF-279: WebP grandes con mucho detalle rechazados (CP-1229).'),'APO-149':('Pasa','Listo para validación','CP-968 a CP-971 aprobados en dev.'),'APO-150':('Pasa','Listo para validación','CP-962, CP-976 y CP-1087 aprobados.'),'APO-151':('No pasa','En curso','Ronda 6 terminada; falta el retest de 2 defectos.')}
for s in d['subtareas']: s['pasa'],s['estado'],s['fundamento']=M[s['clave']]
c=d['criterios']
c[0].update(casos=c[0]['casos']+', CP-1229, CP-1231, CP-1232',observado='ANTES: Una foto de 108 MP detenía la API.\n\nAHORA: Esa foto se asigna. Dos fotos de 40 a 47 MP a la vez detienen la API, y un WebP grande con mucho detalle se rechaza.',justificacion='DEF-259 y DEF-279 abiertos. DEF-227 cerrado.')
c[2].update(casos=c[2]['casos']+', CP-1230',observado='Se optimiza en WebP y queda una sola vez por empresa, salvo fotos de más de 64 MP guardadas antes de HT-21 (OBS-195).',justificacion='Casos aprobados repetidos en esta ronda.',veredicto='Aprobado')
V32='' if rj[32][0]==rj[32][1] and rp[32][0]==rp[32][1] else X['reg32']
d['ciclo']=[dict(tipo='Smoke',alcance='Dependencias, compilación, migraciones nuevas, web, API, inicio de sesión y pantalla. Base citada del CI, en verde en b36a01a.',comando='pnpm install · turbo build · prisma migrate deploy · smoke.cjs',evidencia=E('96'),resultado='Pasa'),
 dict(tipo='Sanity',alcance='Subir una foto y que llegue a la vista previa; un GIF se rechaza; el script sin aplicar no cambia nada.',comando='smoke.cjs · reparacion.cjs',evidencia=E('96, 102'),resultado='Pasa'),
 dict(tipo='Re-testing',alcance='DEF-227 y OBS-183 cerrados. DEF-259: la foto original de 108 MP pasa (CP-1149), pero dos fotos de 40 a 47 MP a la vez detienen la API (CP-1232).',comando='migracion_variantes.cjs · reparacion.cjs · linux_r6.cjs · Playwright',evidencia=E('97 a 99, 101 a 103, 114, 116, 118, 119'),resultado='No pasa'),
 dict(tipo='Regresión',alcance=f'DEF-279 nuevo: WebP grandes con mucho detalle rechazados. Lo demás ya aprobado pasa: API {f_(sm([j1,j2]))} y pantalla {f_(ui)}. Vecinas: HU-30, {f_(rj[30])} en API y {f_(rp[30])} en pantalla; HU-34, {f_(rj[34])} y {f_(rp[34])}; HU-32, {f_(rj[32])} y {f_(rp[32])}. {V32}'.strip(),comando='Jest · Playwright · tiempos.cjs',evidencia=E('100, 104 a 113, 115, 120 a 122'),resultado='No pasa')]
d['usabilidad']=[dict(pantalla='Imágenes de los juegos',punto='U5 · Errores',observado='Al caerse la API, dice «No se pudo subir la imagen.» a las dos personas.',esperado='Las fotos se asignan.',registro='DEF-259',nivel='Alto'),
 dict(pantalla='Imágenes de los juegos',punto='U5 · Errores',observado='«El procesamiento de la imagen tardó demasiado.» no dice qué hacer, y reintentar da lo mismo.',esperado='La foto se asigna.',registro='DEF-279',nivel='Medio')]
h='Reportes de las herramientas';k='Capturas de la app';S='APO-148, APO-149, APO-150';FA='Fallido';w='APO-148'
def e(n,g,t,cs,r='Pasa',s=S,**x): return dict(grupo=g,id=E(str(n)),titulo=t,casos=cs,subtareas=s,resultado=r,**x)
hp=lambda n:dict(html=P+f'playwright-{n}-html/index.html',ancho_px=1280,max_partes=1);js=lambda n:dict(html=P+n+'/index.html',ancho_px=1300,max_partes=1)
con=lambda f,c,l:dict(consola=P+f,comando=c,lineas=l)
al=lambda x:'Pasa' if x[0]==x[1] else FA
d['evidencias']=[e(96,h,'Smoke y sanity: web, API, sesión, foto en la vista previa y rechazo de un GIF','Smoke, Sanity',**con('smoke-sanity.log','node smoke.cjs',8)),
 e(97,h,'DEF-259: dos fotos a la vez, por tamaño, con dev y con el código de la ronda 5 (1024 MB)','CP-1232',FA,w,**con('def259-simultaneas.log','node linux_r6.cjs',14)),
 e(98,h,'En pantalla: la foto de 108 MP pasa; el WebP de 48 MP se rechaza y dos fotos de 47 MP detienen la API','CP-1149, CP-1229, CP-1232',FA,w,**hp('def259')),
 e(99,h,'Memoria por foto con el límite de 1024 MB','CP-1149',s=w,**con('memoria.log','node linux_r6.cjs',16)),
 e(100,h,'DEF-279: tiempo por foto con dev, con el código de la ronda 5 y con 0,5 CPU','CP-1229',FA,w,**con('def279-tiempos.log','node tiempos.cjs',18)),
 e(101,h,'Base que se actualiza por primera vez, como apollo-dev: los 7 juegos conservan su foto','CP-1032, CP-1122, CP-1123',s=w,**con('migracion-CP-1122.log','node migracion_variantes.cjs CP-1122',13)),
 e(102,h,'Script de reparación: recupera 6 juegos, no toca los controles y se detiene si la cuenta no ve todo','CP-1147, OBS-183',s=w,**con('reparacion-52a7e7c.log','node reparacion.cjs CP-1147 52a7e7cd',34)),
 e(103,h,'Referencia: una base que sí recibió la versión del 24/12 sigue necesitando el script','CP-1123','Observación',w,**con('migracion-CP-1123.log','node migracion_variantes.cjs CP-1123',24)),
 e(104,h,f'Fotos anteriores a HT-21: {f_(j7)}','CP-1124',al(j7),w,**js('jest-stare-7')),
 e(105,h,f'Fotos grandes anteriores a HT-21: {f_(j8)}; solo se repite la de 108 MP','CP-1148','Observación',w,**js('jest-stare-8')),
 e(106,h,f'Límite de 64 MP: {f_(j9)}; se repiten las de 65 y 108 MP','CP-1230','Observación',w,**js('jest-stare-9')),
 e(107,h,f'Cola de fotos: {f_(jc)}','CP-1231',al(jc),w,**js('jest-stare-cola')),
 e(108,h,f'API, casos ya aprobados, parte 1: {f_(j1)}','CP-962 a CP-975, CP-1009 a CP-1012',al(j1),**js('jest-stare-1')),
 e(109,h,f'API, casos ya aprobados, parte 2: {f_(j2)}','CP-1009 a CP-1012, CP-1084 a CP-1086',al(j2),**js('jest-stare-2')),
 e(110,h,f'Pantalla en laptop: {f_(u["laptop"])}','CP-962 a CP-976, CP-1009, CP-1086, CP-1087',al(u['laptop']),**hp('laptop')),
 e(111,h,f'Pixel 7 emulado: {f_(u["pixel7"])}','CP-966, CP-969, CP-970, CP-976, CP-1012, CP-1086',al(u['pixel7']),**hp('pixel7')),
 e(112,h,f'iPhone 15 emulado: {f_(u["iphone15"])}','CP-966, CP-969, CP-970, CP-976, CP-1012, CP-1086',al(u['iphone15']),**hp('iphone15')),
 e(113,h,f'Celular de 375 px: {f_(u["celular375"])}','CP-966, CP-976, CP-1012, CP-1086',al(u['celular375']),**hp('celular375')),
 e(120,h,f'Vecina HU-30, API: {f_(rj[30])}','Regresión',al(rj[30]),'HU-30',**js('reg30/jest-stare')),
 e(121,h,f'Vecina HU-34, API: {f_(rj[34])}','Regresión',al(rj[34]),'HU-34',**js('reg34/jest-stare')),
 e(122,h,f'Vecina HU-32, API: {f_(rj[32])}','Regresión',al(rj[32]),'HU-32',**js('reg32/jest-stare')),
 e(114,k,'DEF-259: la foto de 47 MP no se guarda porque la API se detuvo','CP-1232',FA,w,imagen=P+'def259-dos-47mp.png'),
 e(115,k,'DEF-279: el WebP de 48 MP y 4,5 MB se rechaza','CP-1229',FA,w,imagen=P+'def279-webp48.png'),
 e(116,k,'La foto original de 108 MP ya queda asignada','CP-1149',s=w,imagen=P+'def259-108mp.png'),
 e(117,k,'La foto de la bomba 7 sigue una sola vez en el banco','CP-1124',s=w,imagen=P+'def243-una-sola-foto.png'),
 e(118,k,'Servidor de pruebas: la migración 20261224103000 no está aplicada (consulta de Elliot, 30/12/2026)','CP-1123',s=w,imagen=P+'servidor-checksum.png'),
 e(119,k,'Servidor de pruebas: su última migración es del 17/12, aplicada el 21/12','CP-1123',s=w,imagen=P+'servidor-control.png')]
d['observaciones']=[dict(id=O[0],texto=O[3]+' '+O[4],decide='Dev')]
d['pendientes']=[dict(pendiente='Corregir DEF-259 y DEF-279 e integrarlos en dev; después, retest.',responsable='Dev',bloquea='Sí'),dict(pendiente='Si existe otra base de Apollo con datos además de apollo-dev, consultar ahí la migración 20261224103000.',responsable='DevOps',bloquea='No')]
d['conclusion']={'texto':f'<b>NO APTO.</b> {ap} de {tot} casos pasan. DEF-227 y OBS-183 quedan cerrados y la foto de 108 MP ya se asigna. Falta que varias fotos grandes a la vez no detengan la API (DEF-259) y que se acepten los WebP grandes con mucho detalle (DEF-279).'}
d['_estado']={'ronda':6,'fecha':F,'commit':C,'estado':'NO APTO','falta':'Retest de DEF-259 (CP-1232) y DEF-279 (CP-1229, CP-1231). OBS-195 abierta. Documentos 01-06 al cierre del sprint. Siguientes: CP-1233, DEF-280, OBS-196, RG-386, RQ-283, EV-HU31-123.'}
PR=[('DEF-259','CA-01','Integración, con la imagen de la API','Nueva; guardar el resultado en el ticket','Dada la imagen Docker de la API con 1024 MB, cuando dos personas suben a la vez una foto con recorte, entonces las dos responden 201 y la API sigue en pie','JPG verticales (EXIF 6) de 24, 33, 40 y 47 MP; pares y tríos; una de 47 con una de 12 MP. La medición del ticket usó el procesador aislado y tres fotos de 108 MP, que ya van de una en una'),
 ('DEF-279','CA-01','Unitaria e integración con la imagen de la API','imagenes-banco.spec.ts y la prueba anterior','Dado un WebP de hasta 10 MB con recorte, cuando se sube, entonces responde 201 en menos de 10 s','WebP de 24, 36, 48 y 100 MP, con detalle; también con 0,5 CPU, el valor de stacks.ts. Las pruebas actuales no usan WebP grandes'),
 ('DEF-279','CA-01','Unitaria','imagenes-banco.spec.ts','Dada una foto lenta en proceso, cuando otra persona sube una normal, entonces la normal se guarda sin esperar a que termine la lenta','Una foto que supera el tiempo máximo y una de 12 MP detrás'),
 ('DEF-259','CA-03','Unitaria','imagenes-banco.spec.ts','Dada una foto de 20, 24 y 48 MP con recorte, cuando se procesa, entonces sha256Anteriores sigue trayendo la huella anterior a HT-21','JPG y WebP, giradas. Se pidió en la ronda 5 y falta; evita reabrir DEF-243')]
d['_pruebas_dev']=[dict(zip(('def','ca','tipo','archivo','comprueba','datos'),x)) for x in PR]
L=d['documentos']['libros'];b=lambda x:next(l for l in L if l['hoja']==x);por={x['id']:x for x in d['casos']}
cp=b('Casos de Prueba')['filas'];base=dict(cp[0])
for f in cp:
    x=por[f['ID']];f.update({'Resultado obtenido':x['observado'],'Estado':x['resultado'],'Defecto':x['defecto'],'Evidencia':x['evidencia'],'Fecha':F,'Commit probado':C,'Datos de prueba':SC})
for n in N:
    f=dict(base);f.update({'ID':n[0],'Requisito':n[9],'Tipo':n[7],'Prioridad':n[8],'Pasos':n[2],'Datos de prueba':SC,'Resultado esperado':n[3],'Resultado obtenido':n[4],'Estado':'Fallido' if n[6] else 'Aprobado','Defecto':n[6],'Evidencia':E(n[5]),'Fecha':F,'Test automatizado':n[10],'Commit probado':C});cp.append(f)
rg=b('Regresión')['filas']
for f in rg:
    f.update({'Resultado regresión':'Aprobado','Fecha':F})
    if f['ID']=='RG-354': f['Qué verifica']='Fotos de 20 a 64 MP, giradas y en WebP, no se repiten ni dejan archivos temporales.'
for i,cn,rq,q,de in [('RG-384','CP-1149','RQ-245','Una foto vertical de 108 MP se asigna con la API limitada a 1024 MB.','DEF-259'),('RG-385','CP-1147','RQ-245','El script de reparación se detiene si la cuenta no ve todas las empresas.','OBS-183')]:
    f=dict(rg[0]);f.update({'ID':i,'Caso':cn,'Requisito':rq,'Prioridad':'Alta','Qué verifica':q,'Por qué está en la suite':f'Evita regresión de {de}.','Defecto relacionado':de,'Resultado regresión':'Aprobado'});rg.append(f)
r=b('Registro');R0=dict(r['filas'][0]);r['filas']=[]
for x in sorted(d['evidencias'],key=lambda x:int(x['id'].split('-')[-1])):
    y=x.get('imagen') or x.get('html') or x['consola'];f=dict(R0);f.update({'ID evidencia':x['id'],'Caso':x['casos'],'Tipo':'Captura' if 'imagen' in x else 'Reporte','Qué muestra':x['titulo'],'Nombre de archivo':y.split('/')[-1],'Ubicación':y.replace('../',''),'Fecha y hora (Lima)':F,'Commit probado':C,'Resultado del caso':x['resultado']});r['filas'].append(f)
df=b('Defectos')['filas'];D0=dict(df[-1])
for f in df:
    if f['ID']=='DEF-227': f.update({'Estado':'Cerrado','Fecha cierre':F,'Resultado obtenido':CER[0][5],'Evidencia':E('101, 102, 118, 119'),'Comentarios / resolución':CER[0][6]})
    if f['ID']=='DEF-259': f.update({'Título':D259[2],'Caso':'CP-1149, CP-1232','Ambiente':f'Local · imagen Docker de la API, 1024 MB · dev @ {C}','Pasos para reproducir':'1. Levantar la imagen de la API con 1024 MB. 2. Dos personas eligen a la vez un JPG vertical de 47 MP y 6,5 MB en «Imágenes de los juegos». 3. Las dos pulsan «Guardar imagen».','Resultado esperado':D259[5],'Resultado obtenido':D259[6],'Evidencia':E('97, 98, 114'),'Comentarios / resolución':J(D259)})
D0.update({'ID':'DEF-279','Título':D279[2],'Requisito':'RQ-245','Caso':'CP-1229','Severidad':'Media','Prioridad':'Alta','Ambiente':f'Local · imagen Docker de la API, 1024 MB y 2 CPU · dev @ {C}','Pasos para reproducir':'1. En «Imágenes de los juegos», elegir una foto WebP de 48 MP y 4,5 MB. 2. Pulsar «Guardar imagen».','Resultado esperado':D279[5],'Resultado obtenido':D279[6],'Evidencia':E('98, 100, 107, 115'),'Fecha reporte':F,'Estado':'Abierto','Comentarios / resolución':J(D279),'Fecha cierre':''});df.append(D0)
o=b('Observaciones')['filas']
for f in o:
    if f['ID']=='OBS-183': f.update({'Estado':'Cerrada','Sugerencia':OC[4]})
f=dict(o[-1]);f.update({'ID':O[0],'Caso':'CP-1230','Observación':O[3],'Sugerencia':'Comparar también la huella del archivo original o aceptar el límite de 64 MP por escrito.','Fecha':F,'Estado':'Abierta','Tipo':'Mejora','Severidad':'Baja','Responsable':'Dev'});o.append(f)
b('Historial de rondas')['filas']=[{'Ronda':'Ronda 6','Historia':'HU-31','Fecha':F,'Commit probado':C,'Casos ejecutados':str(tot),'Aprobados':str(ap),'Fallidos':str(tot-ap),'Bloqueados':'0','Defectos nuevos':'1','Defectos cerrados':'1','Observaciones nuevas':'1','Evidencias':E('96 a 122'),'Comentario':'NO APTO; DEF-227 y OBS-183 cerrados, DEF-259 sigue abierto, DEF-279 y OBS-195 nuevos.'}]
m=b('RTM')['filas'];m[0].update({'Casos que lo cubren':c[0]['casos'],'Estado de ejecución':'Fallido','Defectos':'DEF-259, DEF-279 (DEF-227 cerrado)','Observación':'OBS-183 (cerrada)'});m[2].update({'Casos que lo cubren':c[2]['casos'],'Estado de ejecución':'Aprobado','Defectos':'DEF-243 (cerrado)','Observación':'OBS-195 (abierta)'})
b('Historias')['filas'][0].update({'Estado en tablero':'En pruebas QA','Por qué no pasa':'DEF-259 y DEF-279 abiertos','Código en dev':f'Sí ({C})'})
json.dump(d,open(T+'APO-147_HU-31_R6_datos.json','w',encoding='utf8'),ensure_ascii=False,indent=1)
t=lambda H,Q:'| '+' | '.join(H)+' |\n|'+'---|'*len(H)+'\n'+'\n'.join('| '+' | '.join(x)+' |' for x in Q)
z=lambda s:s.replace('\n\n',' ')
ic=lambda x:f'{f_(x)} ✅' if x[0]==x[1] else f'{f_(x)}'
txt=f'''❌ QA APO-147 · Ronda 6 (retest) · NO APTO

Commit probado: dev {C} · Fecha: {F} · Evidencia: APO-151

1. Por qué no pasa

{t(['Hallazgo','Esperado','Observado','Veredicto','Justificación'],[[f'{x[0]} · {x[2]}',x[5],z(x[6]),'❌ Abierto',J(x)] for x in AB]+[[f'{x[0]} · {x[2]}',x[4],z(x[5]),'✅ Cerrado',x[6]] for x in CER]+[[f'{OC[0]} · {OC[1]}',OC[2],z(OC[3]),'✅ Cerrado',OC[4]],[f'{O[0]} · {O[1]}',O[2],O[3],'⚠️ Observación',O[4]]])}

2. Qué corregir

{t(['Defecto','Cómo reproducirlo','Causa y dónde','Qué debe lograr el arreglo'],[
['DEF-259 · APO-148','1) Construir la imagen con apps/api/Dockerfile y levantarla con --memory=1024m --memory-swap=1024m --cpus=2. 2) Dos personas eligen en «Imágenes de los juegos» un JPG vertical de 47 MP y 6,5 MB. 3) Las dos pulsan «Guardar imagen» a la vez, sin tocar el recorte. La API termina con salida 137. (5 de 5 veces: 3 con 47 MP y 1 con 40 MP por API, y 1 en pantalla)','imagenes-banco.ts · UMBRAL_PROCESAMIENTO_EXCLUSIVO es de 48 MP, así que dos fotos más pequeñas se procesan juntas, y cada una se gira y recodifica completa para la huella anterior. Antes de b139ecf5 iban de una en una. Dos de 33 MP ya llegan a 970 MB y tres de 64 MP, a 1021 MB','Cualquier combinación de fotos permitidas se procesa sin pasar de 1024 MB, con margen. Sugerencia: turno exclusivo para toda foto que se recodifique completa (desde unos 20 MP), o calcular esa huella solo si la empresa tiene fotos anteriores a HT-21'],
['DEF-279 · APO-148','1) En «Imágenes de los juegos», elegir un WebP con mucho detalle de 48 MP y 4,5 MB (también falla con 36 MP y 3,8 MB; qa/apollo/scripts/hu31-r6/nuevas_webp.cjs los genera). 2) Pulsar «Guardar imagen». Sale «El procesamiento de la imagen tardó demasiado.» (En todos los intentos)','imagenes-banco.ts · La recodificación completa en WebP tarda de 9 a 35 s en esas fotos y TIEMPO_MAXIMO_PROCESAMIENTO_MS corta a los 10 s. El proceso no se cancela: sigue hasta 17 s más y retiene la cola. Con 0,5 CPU, como en stacks.ts, falla ya con 24 MP','Todo WebP de hasta 10 MB y 120 MP se asigna, y una foto lenta no retiene a las demás. Sugerencia: no recodificar completo en WebP; si hace falta la huella, calcularla después de responder']])}

3. Criterios de aceptación

{t(['Criterio','¿Cumple?','Qué falta para cumplirlo'],[
['CA-01 · Subir JPG, PNG o WebP de hasta 10 MB y asignarla','❌ No (DEF-259, DEF-279)','Que toda foto de hasta 10 MB y 120 MP se asigne, en los tres formatos, también cuando varias personas suben a la vez y sin detener la API'],
['CA-02 · Recorte automático y ajuste','✅ Sí','Nada. No romperlo: recorteImagen.test.ts'],
['CA-03 · WebP y banco de la empresa','✅ Sí','Nada. No romperlo al corregir: imagenes-banco.spec.ts'],
['Detalle 1 · Recomendación sobre rostros','✅ Sí','Nada. El aviso debe seguir visible en cada espacio']])}

4. Pruebas que debe traer el arreglo

{t(['#','Cubre','Tipo','Archivo','Qué debe comprobar','Datos y variantes'],[[str(i+1),f'{x[0]} · {x[1]}',*x[2:]] for i,x in enumerate(PR)])}

De las 3 pruebas pedidas en la ronda 5 ninguna llegó completa: la de memoria midió el procesador aislado, no la API.

Antes de pasarlo a «Listo para QA»

{t(['Paso','Listo cuando'],[['Pruebas nuevas','Fallan sin el arreglo y pasan con él'],['Suites del módulo','`pnpm --filter api test` y `pnpm --filter api test:rls` en verde'],['Prueba a mano','Los pasos de la tabla 2 ya no reproducen el fallo, con la API en Docker y 1024 MB'],['Pre-QA','`/pre-qa APO-147` termina en «LISTO PARA QA» y su comentario está en el ticket'],['Integración','El arreglo y sus pruebas están en dev, con la CI en verde']])}

5. Pruebas de QA en esta ronda

{t(['Pruebas','Resultado'],[['CI (citado)','✅ Verde en b36a01a · suites, aislamiento, lint y compilación'],['Pre-QA del dev','No válido: el comentario no trae el formato ni el «LISTO PARA QA»'],['Smoke','✅ Pasa'],['Sanity','✅ Pasa'],['Re-testing','DEF-227: ✅ corregido (CP-1122, CP-1123) · OBS-183: ✅ corregida (CP-1147) · DEF-259: ❌ sigue (CP-1149 pasa, CP-1232 falla)'],['Servidor de pruebas','✅ apollo-dev no tiene la migración 20261224103000: no hay fotos que reparar'],['Dos fotos a la vez, 1024 MB','24 MP: 792 MB ✅ · 33 MP: 970 MB ✅ · 40 y 47 MP: ❌ la API se detiene'],['WebP','12 y 24 MP ✅ · 48 MP con poco detalle ✅ en 8 s · 36 y 48 MP con mucho detalle ❌ rechazados por tiempo'],['Casos funcionales',f'{ap}/{tot} · {tot-ap} fallidos'],['API (Jest)',f'{f_(api)} · fallan OBS-195 y DEF-279'],['Pantalla en laptop',ic(u['laptop'])],['Celulares emulados',f'Pixel 7 {ic(u["pixel7"])} · iPhone 15 {ic(u["iphone15"])} · 375 px {ic(u["celular375"])}'],['Regresión, HU-30',f'API {ic(rj[30])} · pantalla {ic(rp[30])}'],['Regresión, HU-34',f'API {ic(rj[34])} · pantalla {ic(rp[34])}'],['Regresión, HU-32',f'API {ic(rj[32])} · pantalla {ic(rp[32])}'+(' · '+V32 if V32 else '')]])}

6. Subtareas

{t(['Subtarea','¿Pasa?','Estado propuesto'],[['APO-148 · Subir imagen y banco','❌ No pasa (DEF-259, DEF-279)','En curso'],['APO-149 · Recorte','✅ Pasa','Listo para validación'],['APO-150 · Componente de carga','✅ Pasa','Listo para validación'],['APO-151 · Pruebas QA','❌ No pasa (falta el retest)','En curso']])}

En la próxima ronda QA repite CP-1149, CP-1229, CP-1231 y CP-1232, y la regresión de lo que toque el arreglo.
Informe: INFORME_QA_Subir_una_foto_a_un_espacio_de_imagen_v1.5_NO_APTO.pdf
Elliot_QA | Aseguramiento de Calidad
'''
open(T+'APO-147_HU-31_R6_consolidado.md','w',encoding='utf8',newline='\n').write(txt)
