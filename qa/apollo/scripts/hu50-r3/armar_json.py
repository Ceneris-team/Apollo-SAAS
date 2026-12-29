# Arma qa/apollo/_trabajo/APO-229_HU-50_R3_datos.json y el consolidado, a partir de la ronda 2 (que no se modifica).
import json, pathlib, copy
T = pathlib.Path(__file__).resolve().parents[2] / '_trabajo'
r2 = json.loads((T / 'APO-229_HU-50_R2_datos.json').read_text(encoding='utf-8')); d = copy.deepcopy(r2)
E = '../03_Evidencias/HU50/R3-e6208538/'; F = '29/12/2026'; SHA = 'e6208538'; SUBS = 'APO-230, APO-231, APO-562'
EV = lambda s: 'EV-HU50-R3-' + s
d.update(ronda=3, fecha=F, version='1.2', rama='dev', commit=SHA, veredicto='APTO CON OBSERVACIONES', fallos_previos=None, _pruebas_dev=[],
  integracion='Integrado en dev: PR 101 (DEF-191, 315c739) y PR 142 (DEF-209, 88e7a941).',
  ambiente='Local QA: PostgreSQL con RLS (apollo_hu50_r3, base nueva), API en hora UTC y web compiladas de dev e6208538 (3150/5350), Edge con Playwright.',
  resumen='<b>Aprueba.</b> Los dos defectos están cerrados en dev y los dos criterios de aceptación se cumplen: 21 de 21 casos pasan. Quedan dos observaciones para el PO, que no bloquean. Aparte, DEF-214 sigue abierto en HT-22 y no pertenece a esta historia.')
D = {x['id']: x for x in r2['defectos_detalle']}
def209 = dict(D['DEF-209'], veredicto='✅ Cerrado',
  observado='Antes: el reporte ocultaba el curso vencido de quien ingresó desde las 14:00. Ahora, con ingresos a las 10:00, 13:59, 14:00, 15:00, 20:00 y 23:59 del día del plazo, el trabajador ve «Plazo vencido» y el reporte lo incluye en «Solo vencidas» con la misma fecha, en pantalla y en PDF.',
  justificacion='Arreglo 88e7a941, integrado en dev con el PR 142. La prueba que agregó el dev falla con el código anterior y pasa con el nuevo, así que detecta el fallo.')
def191 = dict(D['DEF-191'], veredicto='✅ Cerrado',
  observado='Antes: el trabajador nuevo recibía el curso con «Plazo vencido». Ahora, por alta y por Excel, lo recibe en «Pendientes», sin fecha límite y sin aviso de vencido; tampoco sale vencido en el reporte.',
  justificacion='Arreglo 315c739, integrado en dev con el PR 101. Repetido en dev con los mismos datos de las rondas 1 y 2. Quien ya estaba antes del plazo sigue apareciendo vencido.')
d['defectos_detalle'] = [def209, def191]
hv = lambda x: dict(hallazgo=f"{x['id']} · {x['titulo']}", esperado=x['esperado'], observado=x['observado'], veredicto=x['veredicto'], justificacion=x['justificacion'])
obs = {h['hallazgo'].split(' ')[0]: h for h in r2['hallazgos_veredicto'] if h['hallazgo'].startswith('OBS')}
obs['OBS-146']['justificacion'] = 'Sin cambios desde la ronda 1. Los trabajadores reciben sus cursos; el aviso es solo una ayuda para el administrador. No bloquea.'
ap = dict(hallazgo='Aparte · DEF-214 (HT-22): el QR del PDF del reporte tapa filas', esperado='Todas las filas del reporte se leen completas.',
  observado='Con 10 filas, el QR y su dirección se imprimen encima de las últimas filas y tapan parte de la columna «Estado». Los nombres y las fechas límite sí se leen.',
  veredicto='⚠️ Fuera de HU-50', justificacion='Ya estaba registrado en HT-22 (APO-418) y sigue abierto allí. Lo causa el diseño del PDF, no la asignación ni el plazo. No bloquea HU-50.')
d['hallazgos_veredicto'] = [hv(def209), hv(def191), obs['OBS-146'], obs['OBS-152'], ap]
d['metricas'].update(defectos_num='0', defectos_texto='defectos abiertos<br>(2 cerrados)', casos_disenados=21, casos_ejecutados=21, casos_aprobados=21, casos_fallidos=0, casos_parciales=0,
  defectos_producto=2, defectos_abiertos=0, defectos_bloqueantes=0, defectos_sin_integrar=0, automatizadas_aprobadas=459, automatizadas_fallidas=0,
  automatizadas_detalle='303 Jest de la API, 49 de aislamiento, 68 del cliente y 39 comprobaciones por API. La pantalla se revisó aparte, con Edge.',
  rq_aprobados=3, obligatorios_fallidos=0, obligatorios_sin_aprobar=0, observaciones=2, observaciones_abiertas=2, observaciones_po=2)
fund = ['El alta asigna los cursos del puesto, sin plazos ya vencidos (CP-922 a CP-927). El reporte coincide con lo que ve el trabajador (CP-980).',
  'Cada trabajador importado recibe los cursos de su puesto, también con 200 filas (CP-926, CP-928 a CP-932).',
  'Los dos criterios se cumplen y los dos defectos están cerrados en dev.', 'Ronda 3 terminada: 21 de 21 casos pasan.']
for s, f in zip(d['subtareas'], fund): s.update(pasa='Pasa', estado='Listo para validación', estado_actual='Listo para QA', fundamento=f)
c = d['criterios']
c[0].update(casos='CP-922 a CP-927, CP-933, CP-977 a CP-980, CP-1145', veredicto='Aprobado', observado='Antes: el curso con plazo ya pasado llegaba vencido. Después: llega pendiente y sin fecha límite. Los demás cursos conservan la fecha de la matriz.', justificacion='DEF-191 cerrado en dev.')
c[1].update(veredicto='Aprobado', observado='Antes: el electricista importado recibía el curso vencido. Después: lo recibe pendiente. Cada fila creada recibe los cursos de su puesto, también con 200 filas; las filas con error no crean usuario.', justificacion='DEF-191 cerrado en dev.')
c[3].update(casos='CP-934, CP-935, CP-980, CP-1144 a CP-1146', veredicto='Aprobado', observado='Antes: el reporte no coincidía con el trabajador si ingresó desde las 14:00 del día del plazo. Después: coincide a toda hora, en pantalla y en PDF. Sin cruces entre empresas (aislamiento 49/49); el supervisor solo ve su área.', justificacion='DEF-209 cerrado en dev.')
d['ciclo'] = [
  dict(tipo='Smoke', alcance='Compilación de la API y la web en e6208538; migraciones en una base nueva, dos veces; web, API e inicio de sesión responden 200.', comando='turbo run build · prisma migrate deploy · humo.cjs', evidencia=EV('01 a 03'), resultado='Pasa'),
  dict(tipo='Sanity', alcance='Matriz, reporte y PDF responden 200; un administrador no entra a «Mis capacitaciones» (403) y un alta sin puesto se rechaza (400).', comando='node humo.cjs', evidencia=EV('03'), resultado='Pasa'),
  dict(tipo='Re-testing', alcance='DEF-191 (CP-926) y DEF-209 (CP-980) con los mismos pasos de la ronda 2, por API y en pantalla: corregidos.', comando='retest-plazo.cjs · verificar_hu50_api.cjs · ui-reporte.cjs', evidencia=EV('04, 05, 08, 12 a 14'), resultado='Pasa'),
  dict(tipo='Regresión', alcance='Corta: los casos ya aprobados de la historia, más bordes de hora, supervisor y PDF (CP-1144 a CP-1146). Jest de los módulos tocados 303/303, aislamiento 49/49, cliente 68/68.', comando='nuevas.cjs · jest · test:rls · vitest', evidencia=EV('04 a 11'), resultado='Pasa')]
d['usabilidad'] = [
  dict(pantalla='Reportes de formación', punto='U2 · Estado del sistema', observado='«Solo vencidas» muestra a todos los que tienen el curso vencido, también a 390 px y sin desborde.', esperado='Mostrar a todos los que tienen el curso vencido.', registro='DEF-209 cerrado', nivel='Cumple'),
  dict(pantalla='Mis capacitaciones (trabajador nuevo)', punto='U2 · Estado del sistema', observado='El curso con plazo anterior al ingreso sale en «Pendientes».', esperado='Un trabajador nuevo no empieza con cursos vencidos.', registro='DEF-191 cerrado', nivel='Cumple'),
  r2['usabilidad'][2]]
H, A = 'Reportes de las herramientas', 'Capturas de la app'
con = lambda f, cmd, n: dict(consola=E + f, comando=cmd, lineas=n)
img = lambda f, cm, **k: dict(imagen=E + f, alto_cm=cm, **k)
ev = [
 (H,'Smoke: compilación de la API y la web','Smoke',con('smoke-01-build.txt','turbo run build --filter=api --filter=client',14)),
 (H,'Smoke: migraciones en base nueva, dos veces, y datos de prueba','Smoke',con('smoke-02-migraciones-fixture.txt','node preparar.cjs',14)),
 (H,'Smoke y sanity: respuestas, inicio de sesión y negativas','Smoke, Sanity',con('smoke-03-arranque-login-sanity.txt','node humo.cjs',8)),
 (H,'API real: alta, Excel, aislamiento y matriz, 18/18','CP-922 a CP-934',con('api-consola.txt','node verificar_hu50_api.cjs',24)),
 (H,'Plazo según el ingreso, trabajador frente a reporte, 9/9 (en la ronda 2: 6/9). La hora de ingreso se fijó en la base','CP-926, CP-977 a CP-980',con('plazo-consola.txt','node retest-plazo.cjs',16)),
 (H,'Bordes de hora, supervisor y PDF, 12/12','CP-1144 a CP-1146',con('nuevas-consola.txt','node nuevas.cjs',18)),
 (H,'Pantalla: alta, carga Excel y primer ingreso','CP-922, CP-926, CP-928, CP-935',con('ui-consola.txt','node ui-hu50.cjs',6)),
 (H,'Pantalla: reporte frente a trabajador, supervisor y 390 px','CP-926, CP-980, CP-1144, CP-1146',con('ui-reporte-consola.txt','node ui-reporte.cjs',12)),
 (H,'Pruebas del cliente, 68/68','Regresión',con('regresion-vitest-cliente.txt','vitest run (trabajador, espacios, usuarios, matriz)',8)),
 (H,'Jest de los módulos tocados, 303/303','Regresión',dict(html=E+'jest-stare-impacto/index.html',ancho_px=1300,max_partes=1)),
 (H,'Aislamiento entre empresas, 49/49; incluye la prueba nueva del dev para DEF-209','CP-934, CP-980',dict(html=E+'jest-stare-rls/index.html',ancho_px=1300,max_partes=1)),
 (A,'DEF-209: «Solo vencidas» muestra las altas de las 10:00, 13:59, 14:00, 15:00 y 20:00','CP-980',img('ui-08-reporte-solo-vencidas.png',10)),
 (A,'DEF-209: quien ingresó a las 15:00 ve el mismo plazo, vencido','CP-980',img('ui-09-trabajador-alta-1500-vencido.png',6.5,recorte=[180,0,1000,600])),
 (A,'DEF-191: el electricista nuevo ve su curso en «Pendientes», sin «Plazo vencido»','CP-926',img('ui-07-electricista-sin-vencer.png',6.5,recorte=[180,0,1000,600])),
 (A,'El supervisor de Operaciones ve solo a los trabajadores de su área','CP-1144',img('ui-11-reporte-supervisor.png',9)),
 (A,'Carga Excel terminada: 4 creados y 2 con error (clave enmascarada)','CP-928, CP-930',img('ui-04-carga-resultado.png',8)),
 (A,'PDF del reporte «Solo vencidas»: incluye las mismas filas. El QR tapa las últimas (DEF-214, de HT-22)','CP-1146',img('reporte-pdf-1.png',8))]
d['evidencias'] = [dict(grupo=g, id=EV(f'{i:02d}'), titulo=t, casos=k, subtareas=SUBS, resultado='Pasa', **x) for i, (g, t, k, x) in enumerate(ev, 1)]
EVC = {'CP-922':'04, 07','CP-926':'04, 05, 07, 08, 14','CP-928':'04, 07, 16','CP-930':'04, 16','CP-934':'04, 11','CP-935':'07, 08','CP-977':'05','CP-978':'05','CP-979':'05','CP-980':'05, 08, 11, 12, 13'}
for k in d['casos']:
  k['evidencia'] = EV(EVC.get(k['id'], '04')); k['resultado'] = 'Aprobado'
  if k['id'] == 'CP-926': k.update(observado=def191['observado'], caso='Plazo de la matriz ya pasado (10/12/2026) para un trabajador que entra el 29/12/2026')
  if k['id'] == 'CP-980': k['observado'] = 'Antes: el reporte no incluía las altas de las 14:00, 15:00 y 20:00. Ahora las cinco salen con la misma fecha y como vencidas, igual que para el trabajador.'
  if k['id'] == 'CP-932': k['observado'] = '200 creados en 4,8 s; la muestra (1, 100 y 200) ve los 2 cursos del puesto.'
  if k['id'] == 'CP-934': k['observado'] = k['observado'].replace('31/31', '49/49')
nuevos = [('CP-1144','Transversal','Supervisor de Operaciones y trabajador frente al reporte','El supervisor ve 9 vencidas, las mismas que el administrador ve en esa área, y ninguna de Mantenimiento. Pedir otra área responde 403. El trabajador no abre el reporte (403).','06, 08, 15'),
 ('CP-1145','CA1','Ingresos a las 23:59, 00:00 y 00:30; plazo del propio curso; asignación directa; alta hoy con plazo hoy','Con ingreso hasta las 23:59 del día del plazo sale vencido; desde las 00:00 del día siguiente queda pendiente y sin fecha. Con plazo hoy se ve la fecha y no sale vencido. El reporte coincide en todos.','06'),
 ('CP-1146','Transversal','PDF de «Solo vencidas» y reporte a 390 px','El PDF trae las mismas 10 filas que la pantalla, con sus fechas. A 390 px no hay desborde. El QR tapa las últimas filas: DEF-214, ya registrado en HT-22.','06, 08, 17')]
d['casos'] += [dict(id=i, criterio=ca, caso=n, observado=o, evidencia=EV(e), defecto='', resultado='Aprobado') for i, ca, n, o, e in nuevos]
d['pendientes'] = [dict(pendiente='Decidir OBS-146 y OBS-152.', responsable='PO', bloquea='No'), dict(pendiente='DEF-214, fuera de esta historia: corregirlo en HT-22 (APO-418).', responsable='Dev', bloquea='No')]
d['conclusion'] = dict(texto='<b>APTO CON OBSERVACIONES.</b> El trabajador nuevo recibe las capacitaciones de su puesto, por alta y por Excel, sin plazos ya vencidos, y el reporte muestra lo mismo que ve el trabajador. DEF-191 y DEF-209 están cerrados en dev. OBS-146 y OBS-152 quedan para el PO.')
d['_estado'] = dict(ronda=3, fecha=F, commit=SHA, estado='APTO CON OBSERVACIONES', falta='Documentos 01-06 al cierre del sprint. Siguientes: CP-1147, DEF-259, OBS-183, RG-353, RQ-265, EV-HU50-R3-18.')
base = r2['documentos']['libros'][0]['filas'][0]; rgb = r2['documentos']['libros'][1]['filas'][0]; defs = r2['documentos']['libros'][3]['filas']
fila = lambda k: {**base, 'ID':k['id'],'Requisito':k['criterio'],'Prioridad':'Alta' if k['id'] in ('CP-926','CP-980') else 'Media','Precondición':'Base apollo_hu50_r3 con matriz de HU-49, API 3150 y web 5350','Pasos':k['caso'],'Resultado obtenido':k['observado'],'Estado':'Aprobado','Defecto':k['defecto'],'Evidencia':k['evidencia'],'Fecha':F,'Test automatizado':'qa/apollo/scripts/hu50-r3','Commit probado':SHA}
rg = lambda i, cp, q, p, de: {**rgb, 'ID':i,'Caso':cp,'Qué verifica':q,'Por qué está en la suite':p,'Defecto relacionado':de,'Fecha':F}
arch = lambda e: e.get('imagen') or e.get('html') or e.get('consola')
d['documentos'] = dict(sincronizar_rtm=False, libros=[
 dict(archivo='02_Casos_de_Prueba/Casos_de_Prueba.xlsx',hoja='Casos de Prueba',clave='ID',filas=[fila(k) for k in d['casos']]),
 dict(archivo='02_Casos_de_Prueba/Casos_de_Prueba.xlsx',hoja='Regresión',clave='ID',filas=[{**x,'Fecha':F} for x in r2['documentos']['libros'][1]['filas']] + [
  rg('RG-351','CP-980','El reporte y «Mis capacitaciones» muestran el mismo plazo sin importar la hora de ingreso.','Cubre DEF-209.','DEF-209'),
  rg('RG-352','CP-1145','El cambio de día se calcula en hora de Perú (23:59, 00:00 y 00:30).','Borde del arreglo de DEF-191 y DEF-209.','DEF-209')]),
 dict(archivo='03_Evidencias/Registro_de_Evidencias.xlsx',hoja='Registro',clave='ID evidencia',filas=[{'ID evidencia':e['id'],'Caso':e['casos'],'Historia':'APO-229','Tipo':'Captura' if 'imagen' in e else 'Reporte','Qué muestra':e['titulo'],'Nombre de archivo':pathlib.PurePosixPath(arch(e)).name,'Ubicación':arch(e).replace('../',''),'Capturado por':'Elliot_QA','Fecha y hora (Lima)':F,'Commit probado':SHA,'Estado':'Registrada','Resultado del caso':'Pasa'} for e in d['evidencias']]),
 dict(archivo='04_Defectos/Registro_de_Defectos.xlsx',hoja='Defectos',clave='ID',filas=[{**x,'Estado':'Cerrado','Fecha cierre':F,'Comentarios / resolución':{'DEF-191':def191,'DEF-209':def209}[x['ID']]['justificacion']} for x in defs]),
 dict(archivo='04_Defectos/Registro_de_Defectos.xlsx',hoja='Historial de rondas',clave=None,filas=[{'Ronda':3,'Historia':'APO-229','Fecha':F,'Commit probado':SHA,'Casos ejecutados':21,'Aprobados':21,'Fallidos':0,'Bloqueados':0,'Defectos nuevos':'','Defectos cerrados':'DEF-191, DEF-209','Observaciones nuevas':'','Evidencias':EV('01 a 17'),'Comentario':'APTO CON OBSERVACIONES. OBS-146 y OBS-152 para el PO. DEF-214 sigue en HT-22.'}])])
assert defs[0]['ID'] == 'DEF-191'
(T / 'APO-229_HU-50_R3_datos.json').write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding='utf-8')
