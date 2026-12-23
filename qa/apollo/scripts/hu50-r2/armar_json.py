# Arma qa/apollo/_trabajo/APO-229_HU-50_R2_datos.json a partir de la ronda 1 (que no se modifica).
import json, pathlib, copy
T = pathlib.Path(__file__).resolve().parents[2] / '_trabajo'
d = json.loads((T / 'APO-229_HU-50_R1_datos.json').read_text(encoding='utf-8')); r1 = copy.deepcopy(d)
E = '../03_Evidencias/HU50/R2-315c739/'; F = '23/12/2026'; SHA = '315c739'; RAMA = 'fix/def-191-hu50'; SUBS = 'APO-230, APO-231, APO-562'
SOL209 = 'Solución para el dev: en apps/api/src/espacios/reportes-formacion.ts convertir la hora como UTC antes de pasarla a Perú: t.creado_en AT TIME ZONE \'UTC\' AT TIME ZONE \'America/Lima\', en los dos usos.'
d.update(ronda=2, fecha=F, version='1.1', rama=RAMA, commit=SHA, veredicto='NO APTO',
  integracion='Rama fix/def-191-hu50, commit 315c739 (23/12/2026). No está integrada en dev (ecb7d05) ni en main (152baa6). Parte de dev 9c3a615 y se une a dev sin conflictos.',
  ambiente='Local QA: PostgreSQL con RLS (apollo_hu50_r2), API y cliente reales (3150/5350), Edge con Playwright.',
  resumen='No aprueba. El trabajador nuevo ya no recibe cursos vencidos (DEF-191), pero el arreglo está solo en la rama del dev. Además, el arreglo trae un defecto nuevo: el reporte de formación oculta el plazo de quien ingresa desde las 14:00 del mismo día en que vence (DEF-209).')
def209 = dict(id='DEF-209', subtarea='APO-230, APO-231', caso='CP-980', titulo='El reporte de formación oculta la capacitación vencida de quien ingresó desde las 14:00 del día del plazo',
  esperado='El reporte del administrador y «Mis capacitaciones» muestran el mismo plazo y el mismo estado para el mismo trabajador, sin importar la hora en que se registró.',
  observado='Trabajador que ingresó el 22/12 a las 15:00 con plazo 22/12: el 23/12 él ve «Plazo vencido», pero el reporte no muestra fecha límite y no lo incluye en «Solo vencidas». Pasa igual a las 14:00 y a las 20:00; a las 10:00 y a las 13:59 sí coincide.',
  veredicto='❌ Abierto',
  justificacion='Media, defecto de regresión introducido por 315c739. El reporte suma 5 horas a la hora de ingreso en lugar de restarlas, y toma como ingreso el día siguiente. El administrador no se entera de que ese trabajador está vencido. ' + SOL209 + ' Bloquea el cierre.')
def191 = dict(id='DEF-191', subtarea='APO-230, APO-231', caso='CP-926', titulo=r1['defectos_detalle'][0]['titulo'], esperado=r1['defectos_detalle'][0]['esperado'],
  observado='Antes: el electricista nuevo recibía el curso con «Plazo vencido» y −11 días. Ahora, por alta y por Excel, lo recibe en «Pendientes», sin fecha límite y sin aviso de vencido; tampoco sale vencido en el reporte.',
  veredicto='⏳ Parcial', justificacion='El arreglo 315c739 funciona en la rama fix/def-191-hu50, pero no está en dev. Se cierra cuando se integre y QA lo repita en dev.')
d['defectos_detalle'] = [def209, def191]
OBS152 = dict(hallazgo='OBS-152 · El curso cuyo plazo venció antes del ingreso queda sin fecha límite', esperado='El PO define si el trabajador nuevo debe tener un plazo propio, contado desde su ingreso.',
  observado='El curso queda pendiente y sin fecha, así que nunca vence para ese trabajador. Si el administrador pone una fecha futura en la matriz, el trabajador la recibe.',
  veredicto='⚠️ Decisión del PO', justificacion='Los criterios de aceptación piden que reciba los cursos, no definen un plazo, y los recibe. No bloquea.',
  criterio_qa='No es necesaria para cerrar HU-50. QA la recomienda para un sprint posterior, porque sin plazo nadie avisa si el trabajador nuevo no completa el curso. Para probar se asumió que «sin fecha límite» es válido.')
CRIT146 = r1['observaciones'][0]['criterio_qa']
o146 = dict(r1['hallazgos_veredicto'][1], veredicto='⚠️ Decisión del PO', criterio_qa=CRIT146, justificacion='Sin cambios desde la ronda 1. Los trabajadores reciben sus cursos; el aviso es solo una ayuda para el administrador. No bloquea.')
hv = lambda x, v: dict(hallazgo=f"{x['id']} · {x['titulo']}", esperado=x['esperado'], observado=x['observado'], veredicto=v, justificacion=x['justificacion'])
d['hallazgos_veredicto'] = [hv(def209, '❌ Fallido'), hv(def191, '⏳ Parcial'), o146, OBS152]
d['metricas'].update(defectos_num='1', defectos_texto='defecto abierto (DEF-209); DEF-191 corregido en la rama, sin integrar en dev', casos_disenados=18, casos_ejecutados=18, casos_aprobados=16, casos_fallidos=1, casos_parciales=1, defectos_producto=2, defectos_abiertos=1, defectos_bloqueantes=1, defectos_sin_integrar=1,
  automatizadas_aprobadas=1770, automatizadas_fallidas=6, automatizadas_detalle='1645 Jest de la API, 31 de aislamiento, 62 del cliente, 27 comprobaciones por API (24 pasan, 3 fallan) y 11 de pantalla (8 pasan, 3 fallan). Las 6 fallas son DEF-209.',
  rq_aprobados=1, obligatorios_fallidos=0, obligatorios_sin_aprobar=2, observaciones=2, observaciones_abiertas=2, observaciones_po=2)
fund = ['El alta asigna los cursos del puesto y ya no llegan vencidos (CP-922 a 927). No pasa porque el arreglo no está en dev y porque el reporte oculta un plazo vencido (CP-980 · DEF-209).',
  'La carga Excel asigna los cursos, también con 200 filas, y el electricista importado ya no llega vencido (CP-926, CP-928 a 932). No pasa por lo mismo: falta integrar y DEF-209.',
  'Quedan abiertos DEF-209 y la integración de DEF-191 en dev.', 'Ronda 2 NO APTO. Repetir cuando DEF-191 y DEF-209 estén en dev.']
for s, f in zip(d['subtareas'], fund): s.update(fundamento=f, estado_actual='Listo para QA')
c = d['criterios']
c[0].update(casos='CP-922 a CP-927, CP-933, CP-977 a CP-980', veredicto='Parcial', observado='Antes: el curso con plazo ya pasado llegaba vencido. Después: llega pendiente y sin fecha límite. Los demás cursos conservan la fecha de la matriz.', justificacion='Funciona en la rama del dev; falta integrarlo en dev (DEF-191).')
c[1].update(veredicto='Parcial', observado='Antes: el electricista importado recibía el curso vencido. Después: lo recibe pendiente. Cada fila creada recibe los cursos de su puesto, también con 200 filas; las filas con error no crean usuario.', justificacion='Funciona en la rama del dev; falta integrarlo en dev (DEF-191).')
c[2].update(casos='CP-925, CP-933, CP-979', observado='Se cumple: solo cursos publicados del puesto, y un cambio de curso o de fecha en la matriz se refleja al instante.')
c[3].update(nombre='Aislamiento, usabilidad y coherencia con el reporte', casos='CP-934, CP-935, CP-980', esperado='Las empresas no comparten cursos, las pantallas son claras y el reporte coincide con lo que ve el trabajador.',
  observado='Sin cruces entre empresas (aislamiento 31/31) y sin desborde a 390 px. El reporte no coincide con el trabajador si ingresó desde las 14:00 del día del plazo.', justificacion='DEF-209 abierto.', veredicto='Fallido')
d['ciclo'] = [
  dict(tipo='Smoke', alcance='Compilación de la API en 315c739; migraciones en una base nueva; web, API y login responden 200. Sin cambios en dependencias.', comando='turbo run build --filter=api · prisma migrate deploy · humo.cjs', evidencia='EV-HU50-R2-01, 02, 03', resultado='Pasa'),
  dict(tipo='Sanity', alcance='Matriz, reporte y PDF del reporte responden 200; un administrador no entra a «Mis capacitaciones» (403) y un alta sin puesto se rechaza (400).', comando='node humo.cjs', evidencia='EV-HU50-R2-03', resultado='Pasa'),
  dict(tipo='Re-testing', alcance='DEF-191 (CP-926) con los mismos datos de la ronda 1, por alta y por Excel, en API y pantalla: ya no llega vencido.', comando='node verificar_hu50_api.cjs · ui-hu50.cjs', evidencia='EV-HU50-R2-04, 06, 12', resultado='Pasa'),
  dict(tipo='Regresión', alcance='Casos aprobados de la ronda 1: todos pasan. API 1645/1645, aislamiento 31/31, cliente 62/62, ESLint y tsc sin errores. Impacto en el reporte: CP-977 a 979 pasan; CP-980 falla (DEF-209).', comando='jest · test:rls · vitest · eslint · tsc · retest-plazo.cjs', evidencia='EV-HU50-R2-05, 07 a 11', resultado='No pasa')]
d['usabilidad'] = [
  dict(pantalla='Reportes de formación', punto='U2 · Estado del sistema', observado='«Solo vencidas» no muestra a quien ingresó desde las 14:00 del día del plazo.', esperado='Mostrar a todos los que tienen el curso vencido.', registro='DEF-209', nivel='Medio'),
  dict(pantalla='Mis capacitaciones (trabajador nuevo)', punto='U2 · Estado del sistema', observado='Antes «Vencidas · Plazo vencido»; ahora el curso sale en «Pendientes».', esperado='Un trabajador nuevo no empieza con cursos vencidos.', registro='DEF-191', nivel='Medio'),
  dict(r1['usabilidad'][1])]
H, A = 'Reportes de las herramientas', 'Capturas de la app'
ev = [
 (H,'Smoke: compilación de la API en 315c739','Smoke','Pasa',dict(consola=E+'smoke-01-build-api.txt',comando='prisma generate · turbo run build --filter=api',lineas=18)),
 (H,'Smoke: migraciones en base nueva, dos veces, y datos de prueba','Smoke','Pasa',dict(consola=E+'smoke-02-migraciones-fixture.txt',comando='node preparar.cjs',lineas=14)),
 (H,'Smoke y sanity: respuestas, login y negativas','Smoke, Sanity','Pasa',dict(consola=E+'smoke-03-arranque-login-sanity.txt',comando='node humo.cjs',lineas=8)),
 (H,'API real: alta, Excel, aislamiento y matriz, 18/18; DEF-191 ya no ocurre','CP-922 a CP-934','Pasa',dict(consola=E+'api-consola.txt',comando='node verificar_hu50_api.cjs',lineas=24)),
 (H,'Plazo según el ingreso, trabajador frente a reporte: 6/9; las 3 fallas son DEF-209. La hora de ingreso se fijó en la base','CP-926, CP-977 a CP-980','3 fallidas',dict(consola=E+'plazo-consola.txt',comando='node retest-plazo.cjs',lineas=16)),
 (H,'Pantalla: alta, carga Excel y primer ingreso','CP-922, CP-926, CP-928','Pasa',dict(consola=E+'ui-consola.txt',comando='node ui-hu50.cjs',lineas=6)),
 (H,'Pantalla: reporte frente a trabajador','CP-926, CP-980','3 fallidas',dict(consola=E+'ui-reporte-consola.txt',comando='node ui-reporte.cjs',lineas=12)),
 (H,'Pruebas del cliente, 62/62','Regresión','Pasa',dict(consola=E+'regresion-vitest-cliente.txt',comando='vitest run (trabajador, espacios, usuarios, matriz)',lineas=6)),
 (H,'ESLint y tsc sin errores','Regresión','Pasa',dict(consola=E+'regresion-estaticas-consola.txt',comando='eslint · tsc --noEmit',lineas=4)),
 (H,'Regresión de la API, 1645/1645','Regresión','Pasa',dict(html=E+'jest-stare-api/index.html',ancho_px=1300,max_partes=1)),
 (H,'Aislamiento entre empresas, 31/31','CP-934, Regresión','Pasa',dict(html=E+'jest-stare-rls/index.html',ancho_px=1300,max_partes=1)),
 (A,'DEF-191: el electricista nuevo ve su curso en «Pendientes», sin «Plazo vencido»','CP-926','Pasa',dict(imagen=E+'ui-07-electricista-sin-vencer.png',alto_cm=6.5,recorte=[180,0,1000,600])),
 (A,'DEF-209: quien ingresó a las 15:00 ve su curso vencido','CP-980','Fallido',dict(imagen=E+'ui-09-trabajador-alta-1500-vencido.png',alto_cm=6.5,recorte=[180,0,1000,600])),
 (A,'DEF-209: «Solo vencidas» muestra las altas de 10:00 y 13:59, pero no las de 14:00, 15:00 y 20:00','CP-980','Fallido',dict(imagen=E+'ui-08-reporte-solo-vencidas.png',alto_cm=8)),
 (A,'Carga Excel terminada: 4 creados y 2 con error (clave enmascarada)','CP-928, CP-930','Pasa',dict(imagen=E+'ui-04-carga-resultado.png',alto_cm=8))]
d['evidencias'] = [dict(grupo=g,id=f'EV-HU50-R2-{i:02d}',titulo=t,casos=k,subtareas=SUBS,resultado=r,**x) for i,(g,t,k,r,x) in enumerate(ev,1)]
EVC = {'CP-922':'04, 06','CP-926':'04, 05, 06, 07, 12','CP-928':'04, 06, 15','CP-930':'04, 15','CP-934':'04, 11','CP-935':'06, 07'}
for k in d['casos']:
  k['evidencia'] = 'EV-HU50-R2-' + EVC.get(k['id'], '04')
  if k['id']=='CP-926': k.update(resultado='Parcial', observado=def191['observado'])
  if k['id']=='CP-932': k['observado']='200 creados en 9,1 s; la muestra (1, 100 y 200) ve los 2 cursos del puesto.'
  if k['id']=='CP-934': k['observado']=k['observado'].replace('28/28','31/31')
nuevos = [('CP-977','Transversal','Trabajador que ya estaba antes del plazo (ingreso 01/12, plazo 10/12)','Sigue vencido para él y en el reporte: el arreglo no lo oculta.','','Aprobado','05'),
 ('CP-978','CA1','Plazo pasado puesto en el propio curso, sin fecha en la matriz','El trabajador nuevo no lo recibe vencido; el reporte coincide.','','Aprobado','05'),
 ('CP-979','Detalle 1','El administrador cambia el plazo pasado por una fecha futura','El trabajador nuevo y el reporte muestran 15/01/2027.','','Aprobado','05'),
 ('CP-980','Transversal','El plazo vence el mismo día del ingreso; altas a las 10:00, 13:59, 14:00, 15:00 y 20:00',def209['observado'],'DEF-209','Fallido','05, 07, 13, 14')]
d['casos'] += [dict(id=i,criterio=ca,caso=n,observado=o,evidencia='EV-HU50-R2-'+e,defecto=de,resultado=r) for i,ca,n,o,de,r,e in nuevos]
d['observaciones'] = [dict(r1['observaciones'][0]), dict(id='OBS-152', texto='Definir si el trabajador nuevo debe tener un plazo propio cuando el de la matriz ya venció. Hoy el curso queda sin fecha límite.', decide='PO', criterio_qa=OBS152['criterio_qa'])]
d['pendientes'] = [dict(pendiente='Corregir DEF-209 en la rama fix/def-191-hu50.', responsable='Dev', bloquea='Sí'), dict(pendiente='Integrar la rama en dev y avisar a QA para la ronda 3.', responsable='Dev', bloquea='Sí'), dict(pendiente='Decidir OBS-146 y OBS-152.', responsable='PO', bloquea='No')]
d['conclusion'] = dict(texto='<b>NO APTO.</b> El trabajador nuevo ya no recibe cursos vencidos, ni por alta ni por Excel, y las pruebas automatizadas del repositorio pasan completas. HU-50 no puede cerrarse porque el arreglo no está en dev y porque el reporte de formación oculta el curso vencido de quien ingresó desde las 14:00 del día del plazo (DEF-209).')
d['_estado'] = dict(ronda=2, fecha=F, estado='NO APTO', falta='DEF-209; integrar DEF-191 en dev; ronda 3 en dev.')
base = r1['documentos']['libros'][0]['filas'][0]
def fila(k):
  return {**base,'ID':k['id'],'Requisito':k['criterio'],'Prioridad':'Alta' if k['defecto'] else 'Media','Precondición':'Base apollo_hu50_r2 con matriz de HU-49, API 3150 y Vite 5350','Pasos':k['caso'],'Resultado obtenido':k['observado'],'Estado':k['resultado'],'Defecto':k['defecto'],'Evidencia':k['evidencia'],'Fecha':F,'Test automatizado':'qa/apollo/scripts/hu50-r2','Entorno':'Local QA','Commit probado':SHA}
def arch(e): return e.get('imagen') or e.get('html') or e.get('consola')
rg = lambda i,cp,q,p,de: {'ID':i,'Nivel':'Historia','Caso':cp,'Historia':'APO-229','Requisito':'CA-01, CA-02','Prioridad':'Alta','Qué verifica':q,'Por qué está en la suite':p,'Cuándo se ejecuta':'Cambios en matriz, reportes o usuarios y regresión de sprint','Defecto relacionado':de,'Resultado regresión':'Aprobado','Fecha':F,'Ejecutado por':'Elliot_QA','Sprint':'APO Sprint 2'}
defb = dict(r1['documentos']['libros'][2]['filas'][0])
d['documentos'] = dict(sincronizar_rtm=False, libros=[
 dict(archivo='02_Casos_de_Prueba/Casos_de_Prueba.xlsx',hoja='Casos de Prueba',clave='ID',filas=[fila(k) for k in d['casos']]),
 dict(archivo='02_Casos_de_Prueba/Casos_de_Prueba.xlsx',hoja='Regresión',clave='ID',filas=[rg('RG-243','CP-926','El trabajador nuevo no recibe vencido un curso cuyo plazo ya pasó.','Cubre DEF-191.','DEF-191'),rg('RG-244','CP-977','Quien ya estaba antes del plazo sigue vencido.','Evita que el arreglo oculte vencidos reales.','')]),
 dict(archivo='03_Evidencias/Registro_de_Evidencias.xlsx',hoja='Registro',clave='ID evidencia',filas=[{'ID evidencia':e['id'],'Caso':e['casos'],'Historia':'APO-229','Tipo':'Captura' if 'imagen' in e else 'Reporte','Qué muestra':e['titulo'],'Nombre de archivo':pathlib.PurePosixPath(arch(e)).name,'Ubicación':arch(e).replace('../',''),'Capturado por':'Elliot_QA','Fecha y hora (Lima)':F,'Commit probado':SHA,'Estado':'Registrada','Resultado del caso':e['resultado']} for e in d['evidencias']]),
 dict(archivo='04_Defectos/Registro_de_Defectos.xlsx',hoja='Defectos',clave='ID',filas=[
  {**defb,'Comentarios / resolución':def191['justificacion']},
  {**defb,'ID':'DEF-209','Título':def209['titulo'],'Caso':'CP-980','Ambiente':f'Local QA · {RAMA} @ {SHA}','Resultado esperado':def209['esperado'],'Resultado obtenido':def209['observado'],'Evidencia':'03_Evidencias/HU50/R2-315c739','Comentarios / resolución':def209['justificacion']}]),
 dict(archivo='04_Defectos/Registro_de_Defectos.xlsx',hoja='Observaciones',clave='ID',filas=[{'ID':'OBS-152','Historia':'APO-229','Observación':d['observaciones'][1]['texto'],'Reportado por':'Elliot_QA','Estado':'Abierta','Responsable':'PO','Fecha de cierre':''}]),
 dict(archivo='04_Defectos/Registro_de_Defectos.xlsx',hoja='Historial de rondas',clave=None,filas=[{'Ronda':2,'Historia':'APO-229','Fecha':F,'Commit probado':SHA,'Casos ejecutados':18,'Aprobados':16,'Fallidos':1,'Bloqueados':0,'Defectos nuevos':'DEF-209','Defectos cerrados':'','Observaciones nuevas':'OBS-152','Evidencias':'EV-HU50-R2-01 a 15','Comentario':'NO APTO por DEF-209. DEF-191 parcial: corregido en la rama del dev, sin integrar (CP-926).'}])])
(T / 'APO-229_HU-50_R2_datos.json').write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding='utf-8')
