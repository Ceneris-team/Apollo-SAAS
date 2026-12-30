# Arma el JSON y el consolidado de la ronda 7 de HU-31 a partir de la ronda 6. Los conteos se leen de los reportes.
import json,os
R='C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/';T=R+'_trabajo/'
d=json.load(open(T+'APO-147_HU-31_R6_datos.json',encoding='utf8'))
F='30/12/2026';C='4a63b58';P='../03_Evidencias/HU31/R7-4a63b58/';A_=R+'03_Evidencias/HU31/R7-4a63b58/';SC='qa/apollo/scripts/hu31-r7'
V='APTO CON OBSERVACIONES';VA=V+' - AWS'
def jest(n):
    j=json.load(open(A_+n+'.json',encoding='utf8'));return j['numPassedTests'],j['numPassedTests']+j['numFailedTests']
def pw(n):
    s=json.load(open(A_+n+'.json',encoding='utf8'))['stats'];ok=s['expected']+s['flaky'];return ok,ok+s['unexpected']
f_=lambda x:f'{x[0]}/{x[1]}'
j1,j7,j8,j9,j10,jc=[jest('jest-'+x) for x in('1','7','8','9','10','cola')]
u={x:pw('playwright-'+x) for x in('laptop','pixel7','iphone15','celular375','defectos','def259')}
rj={n:jest(f'reg{n}/jest') for n in(30,32,34)}
def rp_(n):
    for x in('playwright-laptop','playwright'):
        if os.path.exists(A_+f'reg{n}/{x}.json'): return pw(f'reg{n}/{x}')
rp={n:rp_(n) for n in(30,32,34)}
print(j1,j7,j8,j9,j10,jc,u,rj,rp)
assert j8==(11,12) and j9==(2,4),'cambió OBS-195'
for x in [j1,j7,j10,jc,*u.values(),*rj.values(),*rp.values()]: assert x[0]==x[1],x
E=lambda s:'EV-HU31-'+s
CER=[('DEF-259','CP-1149, CP-1232','Varias fotos grandes subidas a la vez detenían la API','Alta','Toda foto permitida se asigna y la API sigue disponible.',
 'ANTES: Dos fotos de 40 o 47 MP subidas a la vez agotaban los 1024 MB y la API se detenía.\n\nAHORA: Dos y tres fotos de 47 MP a la vez se asignan con un pico de 549 MB. Tres de 108 MP llegan a 737 MB. Con 1024 MB la API no se detuvo ninguna vez.',
 'Arreglo integrado en dev (PR 162). Comprobado por API y en pantalla con un supervisor y un administrador, con la imagen Docker de la API y 1024 MB.'),
 ('DEF-279','CP-1229, CP-1231','Las fotos WebP grandes con mucho detalle se rechazaban por tiempo','Media','Una foto WebP de hasta 10 MB se asigna al espacio.',
 'ANTES: Los WebP de 36 y 48 MP se rechazaban a los 10 segundos y retenían a las demás fotos: una de 12 MP esperaba de 38 a 53 segundos.\n\nAHORA: Se asignan en 7 a 9 segundos, y uno de 100 MP en 4. Con medio procesador, el valor definido para AWS, tardan 10 y 17 segundos.',
 'Arreglo integrado en dev (PR 162). El tiempo máximo es ahora de 30 segundos por foto y la espera en la cola no cuenta.')]
O=('OBS-195','Algunas fotos grandes guardadas antes de HT-21 se repiten en el banco','El banco guarda una sola vez la misma imagen.',
 'La foto se asigna bien, pero queda una segunda copia. Pasaba con las de más de 64 MP; desde este arreglo pasa también con WebP de 24 MP o más que tardan en compararse. Las fotos subidas con la versión actual no se repiten.',
 'No incumple el criterio: la foto se asigna, se optimiza y entra al banco. El servidor de pruebas no tiene fotos así, porque el banco de imágenes se creó ahí hoy, con la versión nueva. No bloquea.')
O2=('OBS-196','Con 768 MB y sin swap, una foto WebP de 48 MP puede detener la API','La API sigue disponible con cualquier foto permitida.',
 'El contenedor de apollo-dev tiene 768 MB, no 1024. Con esa memoria y el swap que hoy permite, todo pasa. Sin swap, un WebP de 48 MP detuvo la API en 2 de 5 intentos.',
 'No ocurre con la configuración actual de apollo-dev. Es un riesgo si el servidor se queda sin swap: conviene subir la API a 1024 MB. No bloquea.')
AWS=['Publicar en apollo-dev la API con el PR 162','Subir a la vez dos fotos de 47 MP y comprobar que la API sigue disponible','Subir un WebP de 48 MP y uno de 100 MP y medir el tiempo']
d.update(ronda=7,version='1.6',fecha=F,commit=C,veredicto=V,etiqueta='AWS',pendiente_aws=AWS,integracion='Integrado en dev: PR 162 (4a63b58).',
 ambiente='Local: base, API y pantalla reales. Laptop 1366, celular 375, Pixel 7 e iPhone 15 emulados. Memoria y tiempo: imagen Docker de la API con 1024 MB, con 2 y con 0,5 CPU, y con 768 MB como apollo-dev. Fotos generadas, sin personas.',
 resumen='<b>HU-31 aprueba.</b> DEF-259 y DEF-279 están cerrados: varias fotos grandes a la vez ya no detienen la API y los WebP grandes se asignan. Quedan dos observaciones que no bloquean (OBS-195 y OBS-196) y la prueba en el servidor.')
H=lambda x:f'{x[0]} · {x[2]}'
d['hallazgos_veredicto']=[dict(hallazgo=H(x),esperado=x[4],observado=x[5],veredicto='Cerrado',justificacion=x[6]) for x in CER]+[dict(hallazgo=f'{O[0]} · {O[1]}',esperado=O[2],observado=O[3],veredicto='Observación',justificacion=O[4]),dict(hallazgo=f'{O2[0]} · {O2[1]}',esperado=O2[2],observado=O2[3],veredicto='Observación',justificacion=O2[4])]
d['defectos_detalle']=[]
api_='134';g='134, 136 a 139'
EV={'CP-1032':'128','CP-1122':'128','CP-1123':'128, 129, 148','CP-1147':'129','CP-1124':'130, 147','CP-1148':'131','CP-1230':'132','CP-1149':'125, 126, 145','CP-1229':'125, 126, 127, 144','CP-1231':'133','CP-1232':'124, 125, 143'}
OB={'CP-1148':'11 de 11 hasta 24 MP. La de 108 MP se asigna y se repite (OBS-195).',
 'CP-1123':'Igual que en la ronda 6: una base que recibió la versión del 24/12 necesita el script, que la repara. apollo-dev no la recibió.',
 'CP-1149':'Las de 48, 64, 108 y 119 MP se asignan, también tres a la vez, con un pico de 737 MB.',
 'CP-1229':'Todos se asignan, por API y en pantalla, en 4 a 9 s. Con 0,5 CPU, en unos 10 s.',
 'CP-1231':'Las cuatro pruebas pasan. Una foto normal que llega junto a siete más termina en 1 s; antes esperaba 38 s o más.',
 'CP-1232':'Todas se asignan y la API sigue en pie, por API y en pantalla. Pico de 549 MB.'}
for c in d['casos']:
    viejo=c['evidencia'].replace('EV-HU31-','');c['evidencia']=E(EV.get(c['id'],api_ if viejo in('108','109') else g))
    if c['id'] in OB: c['observado']=OB[c['id']]
    c.update(resultado='Aprobado',defecto='')
N=[('CP-1233','CA-01','Subir un WebP de 100 MP y 9,7 MB, y PNG grandes con transparencia, con la API en Linux y 1024 MB','La foto se asigna y la API sigue en pie.','El WebP se asigna en 4 s, y en 17 s con 0,5 CPU. Los PNG se asignan en 6 s o menos.','125, 126, 127, 146','Rendimiento/E2E','Alta','RQ-245','qa_hu31_def259_ui.spec.cjs'),
 ('CP-1234','CA-03','WebP de 24, 36 y 48 MP guardados antes de HT-21, y WebP de 48 y 100 MP subidos dos veces con la versión actual','La foto se asigna; repetida con la versión actual, queda una sola vez.','Todas se asignan. Con la versión actual quedan una sola vez; las anteriores a HT-21 crean otra copia (OBS-195).','135, 149','API','Media','RQ-247','qa_hu31_api10.test.cjs')]
for n in N: d['casos'].append(dict(id=n[0],criterio=n[1],caso=n[2],observado=n[4],evidencia=E(n[5]),defecto='',resultado='Aprobado'))
tot=len(d['casos']);assert tot==36
sm=lambda L:(sum(x[0] for x in L),sum(x[1] for x in L))
api=sm([j1,j7,j8,j9,j10,jc]);ui=sm([u[x] for x in('laptop','pixel7','iphone15','celular375')]);uid=sm([u['defectos'],u['def259']]);au=sm([api,ui,uid])
d['metricas'].update(casos_disenados=tot,casos_ejecutados=tot,casos_aprobados=tot,casos_fallidos=0,defectos_producto=12,defectos_abiertos=0,defectos_bloqueantes=0,defectos_num=0,defectos_texto='defectos abiertos (12 cerrados)',automatizadas_aprobadas=au[0],automatizadas_fallidas=au[1]-au[0],automatizadas_detalle=f'API de HU-31 {f_(api)}; las 3 que no pasan son las fotos de OBS-195. Pantalla {f_(ui)}, más {f_(uid)} de los defectos. La base y la memoria se probaron con scripts aparte.',rq_aprobados=4,obligatorios_fallidos=0,observaciones=2,observaciones_abiertas=2)
M={'APO-148':'DEF-259 y DEF-279 cerrados (CP-1149, CP-1229, CP-1231, CP-1232).','APO-149':'CP-968 a CP-971 aprobados en dev.','APO-150':'CP-962, CP-976 y CP-1087 aprobados.','APO-151':'Ronda 7 terminada: 36 de 36 casos.'}
for s in d['subtareas']: s.update(pasa='Pasa',estado='Listo para validación',fundamento=M[s['clave']])
c=d['criterios']
c[0].update(casos=c[0]['casos']+', CP-1233',observado='ANTES: Dos fotos de 40 a 47 MP a la vez detenían la API y un WebP grande con mucho detalle se rechazaba.\n\nAHORA: Las dos situaciones terminan con la foto asignada.',justificacion='DEF-259 y DEF-279 cerrados.',veredicto='Aprobado')
c[2].update(casos=c[2]['casos']+', CP-1234',observado='Se optimiza en WebP y entra al banco una sola vez por empresa, salvo algunas fotos grandes anteriores a HT-21 (OBS-195).',justificacion='OBS-195 no bloquea.')
d['ciclo']=[dict(tipo='Smoke',alcance='Compilación, imagen Docker, migraciones, web, API, inicio de sesión y pantalla. Base citada del CI, en verde en 4a63b58.',comando='turbo build · docker build · prisma migrate deploy · smoke.cjs',evidencia=E('123'),resultado='Pasa'),
 dict(tipo='Sanity',alcance='Subir una foto y que llegue a la vista previa; un GIF se rechaza.',comando='smoke.cjs',evidencia=E('123'),resultado='Pasa'),
 dict(tipo='Re-testing',alcance='DEF-259 (CP-1149, CP-1232) y DEF-279 (CP-1229, CP-1231) cerrados, por API y en pantalla. Con 0,5 CPU también pasan.',comando='linux_r6.cjs · linux_cpu.cjs · Jest · Playwright',evidencia=E('124 a 127, 133, 143 a 145'),resultado='Pasa'),
 dict(tipo='Regresión',alcance=f'API de HU-31, {f_(j1)}; pantalla, {f_(ui)}. Migración y script de reparación, sin cambios. Vecinas: HU-30, {f_(rj[30])} en API y {f_(rp[30])} en pantalla; HU-34, {f_(rj[34])} y {f_(rp[34])}; HU-32, {f_(rj[32])} y {f_(rp[32])}. OBS-195 abarca ahora más fotos.',comando='Jest · Playwright · migracion_variantes.cjs · reparacion.cjs',evidencia=E('128 a 132, 134 a 142, 146, 147, 149'),resultado='Pasa')]
d['usabilidad']=[]
h='Reportes de las herramientas';k='Capturas de la app';S='APO-148, APO-149, APO-150';w='APO-148'
def e(n,g,t,cs,r='Pasa',s=S,**x): return dict(grupo=g,id=E(str(n)),titulo=t,casos=cs,subtareas=s,resultado=r,**x)
hp=lambda n:dict(html=P+f'playwright-{n}-html/index.html',ancho_px=1280,max_partes=1);js=lambda n:dict(html=P+n+'/index.html',ancho_px=1300,max_partes=1)
con=lambda f,c,l:dict(consola=P+f,comando=c,lineas=l)
CEL='CP-966, CP-969, CP-970, CP-976, CP-1012, CP-1086'
d['evidencias']=[e(123,h,'Smoke y sanity: web, API, sesión, foto en la vista previa y rechazo de un GIF','Smoke, Sanity',**con('smoke.log','node smoke.cjs',7)),
 e(124,h,'DEF-259: dos o tres fotos a la vez, por tamaño, con 1024 MB','CP-1232',s=w,**con('def259-simultaneas.log','node linux_r6.cjs',9)),
 e(125,h,f'En pantalla, dos corridas: 108 MP, WebP de 48 y 100 MP y dos fotos de 47 MP a la vez: {f_(u["def259"])}','CP-1149, CP-1229, CP-1232, CP-1233',s=w,**hp('def259')),
 e(126,h,'Memoria y tiempo por foto con el límite de 1024 MB','CP-1149, CP-1229, CP-1233',s=w,**con('memoria.log','node linux_r6.cjs',24)),
 e(127,h,'Tiempo por foto con 2 y con 0,5 CPU; el límite se leyó dentro del contenedor','CP-1229, CP-1232, CP-1233',s=w,**con('tiempos-cpu.log','node linux_cpu.cjs',16)),
 e(150,h,'Con 768 MB y 0,75 CPU, como apollo-dev: sin swap puede detenerse; con swap pasa','CP-1229, CP-1232, OBS-196','Observación',w,**con('memoria-768.log','node linux_mem.cjs',22)),
 e(128,h,'Base que se actualiza por primera vez, como apollo-dev: los 7 juegos conservan su foto. La que ya recibió la versión del 24/12 necesita el script','CP-1032, CP-1122, CP-1123',s=w,**con('migracion.log','node migracion_variantes.cjs CP-1122 CP-1123',37)),
 e(129,h,'Script de reparación: recupera 6 juegos, no toca los controles y se detiene si la cuenta no ve todo','CP-1123, CP-1147',s=w,**con('reparacion-52a7e7c.log','node reparacion.cjs CP-1147 52a7e7cd',33)),
 e(130,h,f'Fotos anteriores a HT-21: {f_(j7)}','CP-1124',s=w,**js('jest-stare-7')),
 e(131,h,f'Fotos grandes anteriores a HT-21: {f_(j8)}; se repite la de 108 MP','CP-1148','Observación',w,**js('jest-stare-8')),
 e(132,h,f'Límite de 64 MP: {f_(j9)}; se repiten las de 65 y 108 MP','CP-1230','Observación',w,**js('jest-stare-9')),
 e(133,h,f'Cola de fotos, con la API en Linux: {f_(jc)}','CP-1231',s=w,**js('jest-stare-cola')),
 e(134,h,f'API, casos ya aprobados: {f_(j1)}','CP-962 a CP-975, CP-1009 a CP-1012, CP-1084 a CP-1086',**js('jest-stare-1')),
 e(135,h,f'WebP grandes y banco: {f_(j10)}','CP-1234',s=w,**js('jest-stare-10')),
 e(149,h,'WebP anteriores a HT-21: qué fotos reconoce la versión de la ronda 6 y la actual','CP-1234','Observación',w,**con('webp-anteriores.log','node huella_webp.cjs',8)),
 e(136,h,f'Pantalla en laptop: {f_(u["laptop"])}','CP-962 a CP-976, CP-1009, CP-1086, CP-1087',**hp('laptop')),
 e(137,h,f'Pixel 7 emulado: {f_(u["pixel7"])}',CEL,**hp('pixel7')),
 e(138,h,f'iPhone 15 emulado: {f_(u["iphone15"])}',CEL,**hp('iphone15')),
 e(139,h,f'Celular de 375 px: {f_(u["celular375"])}','CP-966, CP-976, CP-1012, CP-1086',**hp('celular375')),
 e(140,h,f'Vecina HU-30, API: {f_(rj[30])}','Regresión',s='HU-30',**js('reg30/jest-stare')),
 e(141,h,f'Vecina HU-34, API: {f_(rj[34])}','Regresión',s='HU-34',**js('reg34/jest-stare')),
 e(142,h,f'Vecina HU-32, API: {f_(rj[32])}','Regresión',s='HU-32',**js('reg32/jest-stare')),
 e(143,k,'DEF-259: la foto de 47 MP queda asignada, subida a la vez que otra igual','CP-1232',s=w,imagen=P+'def259-dos-47mp.png'),
 e(144,k,'DEF-279: el WebP de 48 MP y 4,5 MB queda asignado','CP-1229',s=w,imagen=P+'def279-webp48.png'),
 e(145,k,'La foto de 108 MP y 8,9 MB queda asignada','CP-1149',s=w,imagen=P+'def259-108mp.png'),
 e(146,k,'El WebP de 100 MP y 9,7 MB queda asignado','CP-1233',s=w,imagen=P+'webp100.png'),
 e(147,k,'La foto de la bomba 7 sigue una sola vez en el banco','CP-1124',s=w,imagen=P+'def243-una-sola-foto.png'),
 e(148,k,'Servidor de pruebas antes de actualizarlo: su última migración era del 17/12 (consulta de Elliot en la ronda 6, 30/12/2026)','CP-1123, OBS-195',s=w,imagen='../03_Evidencias/HU31/R6-b36a01a/servidor-control.png')]
for x in d['evidencias']:
    y=x.get('imagen') or x.get('html') or x['consola'];assert os.path.exists(T+y),y
d['observaciones']=[dict(id=O[0],texto=O[3]+' '+O[4],decide='Dev'),dict(id=O2[0],texto=O2[3]+' '+O2[4],decide='DevOps')]
d['pendientes']=[dict(pendiente='Publicar en apollo-dev la API desde dev en 4a63b58 y subir su memoria a 1024 MB. Hoy no tiene este arreglo.',responsable='DevOps',bloquea='No'),dict(pendiente='Probar en el servidor dos fotos de 47 MP a la vez y los WebP de 48 y 100 MP.',responsable='QA',bloquea='No'),dict(pendiente='Que otra persona revise el arreglo: quien lo programó también hizo esta reprueba.',responsable='Dev',bloquea='No'),dict(pendiente='Aceptar OBS-195 o comparar también esas fotos después de responder.',responsable='Dev',bloquea='No')]
d['conclusion']={'texto':f'<b>HU-31 queda {VA}.</b> Los {tot} casos pasan, los criterios se cumplen y no hay defectos abiertos. Falta comprobar las fotos grandes en el servidor de pruebas.'}
d['_estado']={'ronda':7,'fecha':F,'commit':C,'estado':VA,'falta':'Servidor de pruebas (pendiente_aws). OBS-195 y OBS-196 abiertas. Documentos 01-06 al cierre del sprint. Siguientes: CP-1235, DEF-280, OBS-197, RG-390, RQ-283, EV-HU31-151.'}
d['_pruebas_dev']=[]
L=d['documentos']['libros'];b=lambda x:next(l for l in L if l['hoja']==x);por={x['id']:x for x in d['casos']}
cp=b('Casos de Prueba')['filas'];base=dict(cp[0])
for n in N: cp.append({**base,'ID':n[0],'Requisito':n[8],'Tipo':n[6],'Prioridad':n[7],'Pasos':n[2],'Resultado esperado':n[3],'Test automatizado':n[9]})
for f in cp:
    x=por[f['ID']];f.update({'Resultado obtenido':x['observado'],'Estado':'Aprobado','Defecto':'','Evidencia':x['evidencia'],'Fecha':F,'Commit probado':C,'Datos de prueba':SC})
rg=b('Regresión')['filas']
for f in rg: f.update({'Resultado regresión':'Aprobado','Fecha':F})
for i,cn,q,de in [('RG-386','CP-1232','Dos y tres fotos de 24 a 47 MP a la vez se asignan con la API limitada a 1024 MB.','DEF-259'),('RG-387','CP-1229','Los WebP de 36 y 48 MP con mucho detalle se asignan.','DEF-279'),('RG-388','CP-1231','Una foto lenta no retiene a las demás.','DEF-279'),('RG-389','CP-1233','Un WebP de 100 MP se asigna y la API sigue en pie.','DEF-279')]:
    rg.append({**rg[0],'ID':i,'Caso':cn,'Requisito':'RQ-245','Prioridad':'Alta','Qué verifica':q,'Por qué está en la suite':f'Evita regresión de {de}.','Defecto relacionado':de})
r=b('Registro');R0=dict(r['filas'][0]);r['filas']=[]
for x in sorted(d['evidencias'],key=lambda x:int(x['id'].split('-')[-1])):
    y=x.get('imagen') or x.get('html') or x['consola'];cm='b36a01a' if 'R6-' in y else C
    r['filas'].append({**R0,'ID evidencia':x['id'],'Caso':x['casos'],'Tipo':'Captura' if 'imagen' in x else 'Reporte','Qué muestra':x['titulo'],'Nombre de archivo':y.split('/')[-1],'Ubicación':y.replace('../',''),'Fecha y hora (Lima)':F,'Commit probado':cm,'Resultado del caso':x['resultado']})
for f in b('Defectos')['filas']:
    for x,ev in zip(CER,('124 a 126, 143, 145','125 a 127, 133, 144')):
        if f['ID']==x[0]: f.update({'Estado':'Cerrado','Fecha cierre':F,'Resultado obtenido':x[5],'Evidencia':E(ev),'Comentarios / resolución':x[6]})
for f in b('Observaciones')['filas']:
    if f['ID']=='OBS-195': f.update({'Caso':'CP-1148, CP-1230, CP-1234','Observación':O[3],'Sugerencia':'Buscar esa copia después de responder, o aceptar el límite por escrito.'})
b('Observaciones')['filas'].append({**b('Observaciones')['filas'][-1],'ID':O2[0],'Caso':'CP-1229','Observación':O2[3],'Sugerencia':'Subir la memoria de la API a 1024 MB.','Fecha':F,'Estado':'Abierta','Responsable':'DevOps'})
b('Historial de rondas')['filas']=[{'Ronda':'Ronda 7','Historia':'HU-31','Fecha':F,'Commit probado':C,'Casos ejecutados':str(tot),'Aprobados':str(tot),'Fallidos':'0','Bloqueados':'0','Defectos nuevos':'0','Defectos cerrados':'2','Observaciones nuevas':'1','Evidencias':E('123 a 150'),'Comentario':VA+'; DEF-259 y DEF-279 cerrados, OBS-195 abierta y OBS-196 nueva.'}]
m=b('RTM')['filas'];m[0].update({'Casos que lo cubren':c[0]['casos'],'Estado de ejecución':'Aprobado','Defectos':'DEF-227, DEF-259, DEF-279 (cerrados)'});m[2].update({'Casos que lo cubren':c[2]['casos'],'Estado de ejecución':'Aprobado'})
b('Historias')['filas'][0].update({'Subtarea: ejecución':'APO-151: Listo para validación','Por qué no pasa':'','Código en dev':f'Sí ({C})'})
json.dump(d,open(T+'APO-147_HU-31_R7_datos.json','w',encoding='utf8'),ensure_ascii=False,indent=1)
t=lambda H,Q:'| '+' | '.join(H)+' |\n|'+'---|'*len(H)+'\n'+'\n'.join('| '+' | '.join(x)+' |' for x in Q)
z=lambda s:s.replace('\n\n',' ');ok=lambda x:f_(x)+' ✅'
txt=f'''✅ QA APO-147 · Ronda 7 (retest) · {VA}

Commit probado: dev {C} · Fecha: {F} · Evidencia: APO-151

1. Por qué pasa

{t(['Hallazgo','Esperado','Observado','Veredicto','Justificación'],[[H(x),x[4],z(x[5]),'✅ Cerrado',x[6]] for x in CER]+[[f'{O[0]} · {O[1]}',O[2],O[3],'⚠️ Observación',O[4]],[f'{O2[0]} · {O2[1]}',O2[2],O2[3],'⚠️ Observación',O2[4]]])}

2. Qué falta probar en el servidor de pruebas

{t(['#','Prueba','Quién'],[['1','Publicar en apollo-dev la API desde dev en 4a63b58: las migraciones ya están, el arreglo no. Subir su memoria de 768 a 1024 MB','DevOps'],['2','Subir a la vez dos fotos de 47 MP: las dos se asignan y la API sigue disponible','QA'],['3','Subir un WebP de 48 MP y uno de 100 MP: se asignan en menos de 30 segundos','QA']])}

Además, conviene que otra persona revise el arreglo: quien lo programó también hizo esta reprueba.

3. Criterios de aceptación

{t(['Criterio','¿Cumple?','Qué falta para cumplirlo'],[
['CA-01 · Subir JPG, PNG o WebP de hasta 10 MB y asignarla','✅ Sí','Nada. No romperlo: imagenes-banco.spec.ts'],
['CA-02 · Recorte automático y ajuste','✅ Sí','Nada. No romperlo: recorteImagen.test.ts'],
['CA-03 · WebP y banco de la empresa','✅ Sí','Nada. OBS-195 no bloquea'],
['Detalle 1 · Recomendación sobre rostros','✅ Sí','Nada. El aviso debe seguir visible en cada espacio']])}

4. Pruebas pedidas en la ronda 6

{t(['Prueba','¿Llegó?'],[['Dos fotos a la vez con la imagen Docker y 1024 MB','⚠️ Se midió a mano; no quedó como prueba en el repositorio. QA la repitió'],['WebP grandes','⚠️ En parte: 36 MP y un plazo simulado. QA probó 12, 24, 36, 48 y 100 MP'],['Una foto lenta no retiene a una normal','✅ Sí'],['Huella anterior a HT-21','⚠️ En parte: 24 y 48 MP; falta 20 MP, que QA sí probó']])}

5. Pruebas de QA en esta ronda

{t(['Pruebas','Resultado'],[['CI del PR 162 (citado)',f'✅ Verde en {C} · suites, aislamiento, lint y compilación'],['Smoke','✅ Pasa'],['Sanity','✅ Pasa'],['Re-testing','DEF-259: ✅ corregido (CP-1149, CP-1232) · DEF-279: ✅ corregido (CP-1229, CP-1231)'],['Dos fotos a la vez, 1024 MB','24, 33, 40 y 47 MP ✅ · pico de 549 MB · tres de 108 MP: 737 MB ✅'],['WebP','12, 24, 36, 48 y 100 MP ✅ · 9 s o menos con 2 CPU'],['Con 0,5 CPU','WebP de 48 MP: 10 s ✅ · WebP de 100 MP: 17 s ✅ · tres WebP de 48 MP a la vez: el último en 30 s ✅'],['Con 768 MB, como apollo-dev','Con swap: dos fotos de 47 MP, tres WebP de 48 MP y mezclas ✅ · sin swap: la API puede detenerse (OBS-196)'],['Casos funcionales',f'{tot}/{tot} · 0 fallidos'],['API (Jest)',f'{f_(api)} · las 3 que no pasan son las fotos de OBS-195'],['Pantalla en laptop',ok(u['laptop'])],['Celulares emulados',f'Pixel 7 {ok(u["pixel7"])} · iPhone 15 {ok(u["iphone15"])} · 375 px {ok(u["celular375"])}'],['Defectos en pantalla',ok(uid)]]+[[f'Regresión, HU-{n}',f'API {ok(rj[n])} · pantalla {ok(rp[n])}'] for n in(30,34,32)])}

6. Subtareas

{t(['Subtarea','¿Pasa?','Estado propuesto'],[[x,'✅ Pasa','Listo para validación'] for x in('APO-148 · Subir imagen y banco','APO-149 · Recorte','APO-150 · Componente de carga','APO-151 · Pruebas QA')])}

Informe: INFORME_QA_Subir_una_foto_a_un_espacio_de_imagen_v1.6_APTO_CON_OBSERVACIONES_AWS.pdf
Elliot_QA | Aseguramiento de Calidad
'''
open(T+'APO-147_HU-31_R7_consolidado.md','w',encoding='utf8',newline='\n').write(txt)
