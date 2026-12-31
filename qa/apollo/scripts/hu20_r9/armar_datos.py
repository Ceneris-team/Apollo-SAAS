# QA HU-20 R9: arma los datos del informe a partir de la ronda 8 (no la modifica). Ejecutar desde qa/apollo.
import json
d = json.load(open('_trabajo/APO-97_HU-20_R8_datos.json', encoding='utf8'))
E, F, C = '../03_Evidencias/HU20/R9-02eb60dc/', '31/12/2026', '02eb60dc'
ok = lambda t: {'texto': t, 'tono': 'ok'}
NUBE = 'Servidor de pruebas (AWS): apollo-dev.ceneris.com'
d.update(ronda=9, version='1.11', fecha=F, commit=C, ambiente=f'{NUBE} · Edge en PC y celular emulado · 4G simulado.',
  integracion='Integrado en dev por el PR 169: arreglo 61c21f5e, punta 02eb60dc. En el servidor: web 02eb60dc; API y worker 724611c3.',
  veredicto='APTO CON OBSERVACIONES', matriz=None, matriz_nota=None, usabilidad=None, defectos_detalle=None, _pruebas_dev=[],
  resumen='<b>Aprueba.</b> Los dos criterios de aceptación también se cumplen en el servidor de pruebas y no quedan defectos abiertos. En esta ronda se encontró DEF-283 (la flecha lateral no respondía al ratón); ya está corregido, publicado y cerrado. <b>Observaciones:</b> OBS-39 espera la respuesta del PO y OBS-198 avisa que un PDF de 320 páginas se convierte a solo 43 segundos del límite. <b>AWS:</b> falta medir con la red 4G de un operador y convertir un PDF de 500 páginas.')
d['hallazgos_veredicto'] = [
 {'hallazgo': 'DEF-283 · La flecha lateral del visor no responde al ratón', 'esperado': 'Un clic en la flecha pasa a la diapositiva siguiente o a la anterior.', 'observado': 'Antes el clic no hacía nada y había que usar los controles de abajo. Ahora pasa de la 1 a la 2 y vuelve a la 1.', 'veredicto': 'Cerrado', 'tono': 'ok', 'justificacion': 'Severidad menor. Afectaba a quien estudia en PC con ratón. Arreglo 61c21f5e, comprobado en el servidor.'},
 {'hallazgo': 'OBS-198 · Un PDF de 320 páginas se convierte casi en el límite', 'esperado': 'Convertirse en menos de 15 minutos.', 'observado': 'Tardó 14 min 17 s. Uno de 101 páginas tardó 4 min 25 s. La app admite hasta 500 páginas, y a ese ritmo no alcanzaría el tiempo.', 'veredicto': 'Observación', 'tono': 'am', 'justificacion': 'Los criterios no fijan cantidad de páginas ni tiempo de conversión, y el PDF de 320 se ve y amplía bien. No bloquea.'},
 {'hallazgo': 'OBS-39 · CA1 no define qué 4G ni si cuenta el enlace directo', 'esperado': 'Primera diapositiva en menos de 3 s al abrir una cápsula con conexión 4G.', 'observado': 'Desde la app cumple en el servidor: 14 de 14, máximo 1,3 s. El enlace directo con 4G lento no se repitió: en la ronda 8, 39 de 42 con sesión reciente y 0 de 21 con más de 5 minutos sin usar la app.', 'veredicto': 'Decisión del PO', 'tono': 'am', 'justificacion': 'Se consultó el 28/12 y no hay respuesta. Si el PO dice que cuenta, se reabre DEF-183. No bloquea.'}]
CASOS = [ # id, observado, defecto, evidencia
 ('CP-214', 'En el servidor, desde «Vista previa» y sin caché. 4G lento: 7 de 7, mediana 994 ms y máximo 1281 ms. 4G típico: 7 de 7, mediana 836 ms y máximo 1007 ms.', '—', '02'),
 ('CP-218', 'En el servidor: PPT y PPTX de 50 diapositivas convertidos en imágenes. El PPTX se recorrió hasta la 50; el PPT quedó listo, sin abrirlo.', '—', '08'),
 ('CP-222', 'La imagen ampliada se arrastra con el ratón y sigue en la misma diapositiva.', '—', '04'),
 ('CP-223', 'Zoom de 500 % en PC con imagen de 2560 px para 1340 px en pantalla: nítido.', '—', '04'),
 ('CP-998', '320 páginas: convertido en 14 min 17 s; la 1 y la 320 amplían nítidas en laptop, monitor y celular. 500 páginas: no se repitió en el servidor; aprobado en local en la ronda 8.', 'OBS-198', '03'),
 ('CP-1243', 'Clic en la flecha derecha: de la 1 a la 2. Izquierda: de la 2 a la 1. Doble clic: avanza dos y no amplía.', 'DEF-283 cerrado', '04')]
m = d['metricas']
m.update(casos_disenados=6, casos_ejecutados=6, casos_aprobados=6, defectos_texto='defectos abiertos (DEF-283 encontrado y cerrado)', automatizadas_aprobadas=13, automatizadas_detalle='Pruebas del visor en dev 755cd1cd, incluida la nueva de la flecha lateral.', observaciones=2, observaciones_abiertas=2, observaciones_po=1)
d['subtareas'] = [
 {'clave': 'APO-98', 'tarea': 'Construir visor de diapositivas y PDF con zoom', 'pasa': 'Pasa', 'estado': 'Listo para validación', 'fundamento': 'DEF-283 cerrado. Zoom, arrastre y flechas correctos en el servidor (CP-222, CP-223, CP-998, CP-1243).'},
 {'clave': 'APO-99', 'tarea': 'Optimizar la carga de diapositivas para 4G', 'pasa': 'Pasa', 'estado': 'Listo para validación', 'fundamento': '14 de 14 intentos en menos de 3 s en el servidor, con 4G simulado (CP-214). OBS-39 espera al PO.'},
 {'clave': 'APO-100', 'tarea': 'Pruebas QA de los criterios de aceptación de HU-20', 'pasa': 'Pasa', 'estado': 'Listo para validación', 'fundamento': 'Los dos criterios se probaron en local y en el servidor.'},
 {'clave': 'APO-481', 'tarea': 'QA · Pruebas de rendimiento en 4G y calidad del zoom', 'pasa': 'Pasa', 'estado': 'Listo para validación', 'fundamento': '6 de 6 casos aprobados en el servidor. Falta medir con la red de un operador.'}]
d['criterios'] = [
 {'criterio': 'CA1', 'nombre': 'Primera diapositiva con 4G', 'casos': 'CP-214', 'esperado': 'Menos de 3 s al abrir la cápsula', 'observado': 'Antes solo se había medido en local. Ahora, en el servidor: 14 de 14 intentos. Con 4G lento, máximo 1,3 s; con 4G típico, máximo 1 s.', 'justificacion': 'Cumple. El 4G es simulado y las diapositivas de prueba son livianas.', 'veredicto': 'Aprobado', 'tono': 'ok'},
 {'criterio': 'CA2', 'nombre': 'Zoom y desplazamiento sin perder calidad', 'casos': 'CP-222, CP-223, CP-998', 'esperado': 'Ampliar y desplazar con nitidez', 'observado': 'En el servidor: nítido al 500 % en PC, y en la primera y la última página de un PDF de 320 en laptop, monitor y celular.', 'justificacion': 'Cumple. Sin defectos abiertos.', 'veredicto': 'Aprobado', 'tono': 'ok'},
 {'criterio': 'Detalle 1', 'nombre': 'PPT convertido a imágenes', 'casos': 'CP-218', 'esperado': 'Imágenes por diapositiva', 'observado': 'Antes la conversión estaba apagada en el servidor. Ahora PPT y PPTX de 50 diapositivas quedan listos.', 'justificacion': 'Cumple', 'veredicto': 'Aprobado', 'tono': 'ok'},
 {'criterio': 'Declaración', 'nombre': 'Estudiar desde celular y PC', 'casos': 'CP-1243', 'esperado': 'Recorrer las diapositivas', 'observado': 'Flecha lateral con ratón: antes no respondía, ahora avanza y retrocede.', 'justificacion': 'DEF-283 cerrado', 'veredicto': 'Aprobado', 'tono': 'ok'}]
d['criterios_nota'] = '4G simulado en Edge: lento, 1,6 Mbps y 150 ms; típico, 9 Mbps y 60 ms; procesador 4 veces más lento y sin caché. Son los valores de la ronda 8. Se midió con la cuenta de Supervisor en «Vista previa»; el recorrido del Trabajador se aprobó en local en la ronda 8.'
d['cobertura'] = [
 {'criterio': 'CA1', 'requisito': 'Primera diapositiva con 4G', 'casos': 'CP-214', 'resultado': 'Aprobado', 'obs': 'OBS-39: decisión del PO'},
 {'criterio': 'CA2', 'requisito': 'Zoom y desplazamiento sin perder calidad', 'casos': 'CP-222, CP-223, CP-998', 'resultado': 'Aprobado', 'obs': 'OBS-198: tiempo de conversión'},
 {'criterio': 'Detalle 1', 'requisito': 'PPT convertido a imágenes', 'casos': 'CP-218', 'resultado': 'Aprobado', 'obs': '—'},
 {'criterio': 'Declaración', 'requisito': 'El Trabajador estudia desde PC y celular', 'casos': 'CP-1243', 'resultado': 'Aprobado', 'obs': 'DEF-283 cerrado'},
 {'criterio': 'Transversal', 'requisito': 'Navegación, estados, sesión y aislamiento', 'casos': 'CP-220, CP-224, CP-225, CP-996, CP-999, CP-1033', 'resultado': 'Aprobado', 'obs': 'Aprobados en la ronda 8, no repetidos: el arreglo no los toca'}]
d['cobertura_nota'] = 'CP-1243 es nuevo (DEF-283). Los otros 19 casos aprobados en la ronda 8 no se repitieron: el arreglo solo cambia cómo responde el visor al ratón.'
d['herramientas'] = [
 {'herramienta': 'Playwright', 'usada': 'Sí', 'tipo': 'E2E, 4G y zoom', 'porque': 'App publicada en el servidor, con Edge.', 'resultado': '6/6 casos'},
 {'herramienta': 'Vitest', 'usada': 'Sí', 'tipo': 'Pruebas del visor', 'porque': 'Comprobar la prueba nueva del arreglo.', 'resultado': '13/13'}]
def ev(n, t, casos, **k): return {'id': f'EV-HU20-R9-{n}', 'titulo': t, 'casos': casos, 'subtareas': 'APO-481', 'resultado': 'Aprobado', 'grupo': 'Reportes de las herramientas' if 'consola' in k else 'Capturas de la app', **{a: E + b if a in ('consola', 'imagen') else b for a, b in k.items()}}
d['evidencias'] = [
 ev('01', 'Smoke: web y API del servidor', '—', consola='smoke.log', lineas=8), ev('02', 'Primera diapositiva con 4G simulado, en el servidor', 'CP-214', consola='cp214.log', lineas=10),
 ev('03', 'PDF largos: tiempo de conversión y zoom', 'CP-998', consola='cp998.log', lineas=20), ev('04', 'Flechas laterales, zoom y arrastre con ratón', 'CP-222, CP-223, CP-1243', consola='flecha.log', lineas=8),
 ev('05', 'Vitest: pruebas del visor', 'CP-1243', consola='vitest.log', lineas=22),
 ev('06', 'DEF-283: la flecha lateral lleva a la diapositiva 2', 'CP-1243', imagen='EV-CP-1243-R9-flecha-lateral.png'), ev('07', 'Zoom de 500 % nítido en PC', 'CP-223', imagen='EV-CP-223-R9-zoom-500.png'),
 ev('08', 'PPT, PPTX y PDF convertidos en el servidor', 'CP-218', imagen='EV-CP-218-R9-ppt-pptx-listos.png'), ev('09', 'PPTX recorrido hasta la diapositiva 50', 'CP-218', imagen='EV-CP-218-R9-diapositiva-50.png'),
 ev('10', 'PDF de 320 páginas convertido', 'CP-998', imagen='EV-CP-998-R9-320-listo.png'), ev('11', 'Primera diapositiva en celular emulado con 4G lento', 'CP-214', imagen='EV-CP-214-R9-4g-lento.png')]
o39 = d['observaciones'][0]
o39['texto'] += ' El 31/12 seguía sin respuesta del PO.'
d['observaciones'] = [o39, {'id': 'OBS-198', 'texto': '<b>El servidor convierte un PDF de 320 páginas con solo 43 segundos de margen.</b> Tardó 14 min 17 s de 15. Con el servidor ocupado podría no alcanzar, y uno de 500 páginas, que la app admite, tomaría unos 22 minutos a ese ritmo. Sugerencia: dar más procesador al servicio que convierte, ampliar el límite o bajar el máximo de páginas.', 'decide': 'Dev'}]
d['conclusion'] = {'texto': '<b>APTO CON OBSERVACIONES - AWS.</b> Los dos criterios de aceptación se cumplen en local y en el servidor, y no hay defectos abiertos. Quedan una decisión del PO (OBS-39) y una observación para Desarrollo (OBS-198).', 'temas': [],
 'no_probado': [{'tema': 'Red 4G de un operador', 'estado': 'Pendiente', 'porque': 'No había un celular con datos móviles.', 'falta': 'Abrir la cápsula tres veces desde un celular con 4G.'}, {'tema': 'PDF de 500 páginas en el servidor', 'estado': 'Pendiente', 'porque': 'A 2,7 s por página superaría el límite de 15 minutos y ocuparía el servidor compartido.', 'falta': 'Resolver OBS-198 y convertirlo.'}]}
d['pendientes'] = [{'pendiente': p, 'responsable': r, 'bloquea': 'No'} for p, r in [
 ('OBS-39: responder si CA1 incluye el enlace directo con 4G lento.', 'Product Owner'), ('OBS-198: decidir entre más procesador, más tiempo o menos páginas.', 'Desarrollo y DevOps'),
 ('Decidir si la conversión queda encendida en el servidor. Si se apaga, los archivos nuevos no se convertirán en diapositivas.', 'DevOps'),
 ('Jira: retirar la bandera de impedimento de APO-97 y pasar APO-614 (DEF-42, cerrado en la ronda 6) a «Listo para validación».', 'QA'),
 ('Medir la primera diapositiva con la red 4G de un operador, y probar en un iPhone y un Android físicos.', 'QA'), ('Que otra persona repita CP-1243, porque quien corrigió también probó.', 'Equipo')]]
d['ciclo'] = [
 {'tipo': 'Smoke', 'alcance': 'Web y API del servidor en 200, inicio de sesión, materiales y visor', 'comando': 'curl · Playwright', 'resultado': 'Pasa', 'evidencia': 'EV-HU20-R9-01', 'tono': 'ok'},
 {'tipo': 'Sanity', 'alcance': 'La flecha lateral avanza y retrocede; el doble clic no amplía', 'comando': 'Playwright con Edge', 'resultado': 'Pasa', 'evidencia': 'EV-HU20-R9-04', 'tono': 'ok'},
 {'tipo': 'Re-testing', 'alcance': 'DEF-283 corregido. Pendientes del servidor: 4G simulado, PPT, PPTX y PDF de 320 páginas', 'comando': 'Playwright con Edge', 'resultado': 'Pasa', 'evidencia': 'EV-HU20-R9-03', 'tono': 'ok'},
 {'tipo': 'Regresión', 'alcance': 'Corta: zoom, arrastre y pruebas del visor. Sin fallos nuevos', 'comando': 'Playwright · Vitest', 'resultado': 'Pasa', 'evidencia': 'EV-HU20-R9-05', 'tono': 'ok'}]
j, q, r = d['secciones_extra']
j['tabla']['filas'] = [['Listo para validación', ok('Corresponde'), 'Los dos criterios se cumplen en local y en el servidor, y no hay defectos abiertos.'],
 ['Hecho', {'texto': 'Todavía no', 'tono': 'am'}, 'Falta la respuesta del PO a OBS-39. Si el enlace directo con 4G lento cuenta, se reabre DEF-183 y HU-20 vuelve a NO APTO.'],
 ['Impedimento', {'texto': 'No corresponde', 'tono': 'gr'}, 'Ya se probó en el servidor. La bandera debe retirarse.']]
q['titulo'] = 'Quién corrigió DEF-283'
q['tabla']['filas'] = [['Arreglo', '61c21f5e (PR 169), integrado en dev el 30/12/2026. Lo hizo Elliot_QA, que ese día también cubría Desarrollo.'], ['Qué cambió', 'El visor ya no toma el clic de la flecha como inicio de un arrastre. Trae una prueba automática nueva.'], ['Límite', 'Quien corrigió también probó. Conviene que otra persona repita CP-1243.']]
r['tabla']['filas'] = [[c, ok('Aprobado'), t, x, f'EV-HU20-R9-{e}'] for c, t, x, e in CASOS]
d['secciones_extra'] = [j, q, r]
d['pendiente_aws'] = ['Medir la primera diapositiva con la red 4G de un operador.', 'CP-998: convertir un PDF de 500 páginas, después de resolver OBS-198.']
# Libros: solo lo que cambia en esta ronda; se aplican al cierre del sprint.
L = {(b['archivo'].split('/')[0][:2], b['hoja']): b for b in d['documentos']['libros']}
cp = L['02', 'Casos de Prueba']; viejos = {f['ID']: f for f in cp['filas']}
viejos.setdefault('CP-1243', {'ID': 'CP-1243', 'Historia': 'APO-97', 'Requisito': 'RQ-90', 'Tipo': 'E2E', 'Prioridad': 'Media', 'Rol / usuario': 'Supervisor', 'Precondición': 'Cápsula de PPTX con 50 diapositivas lista', 'Pasos': 'En PC, con ratón: clic en la flecha lateral derecha, clic en la izquierda y doble clic en la derecha', 'Datos de prueba': 'QA HU-20 PPTX 50', 'Resultado esperado': 'Avanza una, retrocede una y el doble clic avanza dos sin ampliar'})
cp['filas'] = [{**viejos[c], 'Resultado obtenido': t, 'Estado': 'Aprobado', 'Defecto': x.replace(' cerrado', ''), 'Evidencia': f'EV-HU20-R9-{e}', 'Ejecutado por': 'Elliot_QA', 'Fecha': F, 'Entorno': 'Servidor de pruebas (AWS) · R9', 'Commit probado': C, 'Test automatizado': 'scripts/hu20_r9/'} for c, t, x, e in CASOS]
rg = L['03', 'Registro']; rg['filas'] = [{'ID evidencia': e['id'], 'Caso': e['casos'], 'Historia': 'APO-97', 'Tipo': 'Captura' if 'imagen' in e else 'Reporte', 'Qué muestra': e['titulo'], 'Nombre de archivo': (e.get('imagen') or e['consola']).split('/')[-1], 'Ubicación': 'apollo/03_Evidencias/HU20/R9-02eb60dc/', '_archivo': e.get('imagen') or e['consola'], 'Capturado por': 'Elliot_QA', 'Fecha y hora (Lima)': '30/12/2026' if e['id'][-2:] in ('07', '08', '09') else F, 'Commit probado': C, 'Estado': 'Vigente', 'Resultado del caso': 'Aprobado', 'Por qué falló (si falló)': ''} for e in d['evidencias']]
L['04', 'Defectos']['filas'] = [{'ID': 'DEF-283', 'Título': 'La flecha lateral del visor no responde al ratón', 'Historia': 'APO-97', 'Requisito': 'RQ-90', 'Caso': 'CP-1243', 'Severidad': 'Baja', 'Prioridad': 'Media', 'Ambiente': 'Servidor de pruebas (AWS)', 'Resultado esperado': 'Un clic en la flecha cambia de diapositiva.', 'Resultado obtenido': 'El clic no hacía nada. Tras el arreglo avanza y retrocede.', 'Evidencia': 'EV-HU20-R9-04', 'Reportado por': 'Elliot_QA', 'Estado': 'Cerrado', 'Comentarios / resolución': 'Encontrado el 30/12/2026. Arreglo 61c21f5e (PR 169). Cerrado el 31/12/2026.'}]
L['04', 'Historial de rondas']['filas'] = [{'Ronda': 'Ronda 9', 'Historia': 'HU-20', 'Fecha': F, 'Commit probado': C, 'Casos ejecutados': '6', 'Aprobados': '6', 'Fallidos': '0', 'Bloqueados': '0', 'Defectos nuevos': '1', 'Defectos cerrados': '1', 'Observaciones nuevas': '1', 'Evidencias': 'EV-HU20-R9-01 a EV-HU20-R9-11', 'Comentario': 'APTO CON OBSERVACIONES - AWS. Probado en el servidor. DEF-283 encontrado y cerrado. OBS-198 nueva; OBS-39 espera al PO.'}]
for f in L['05', 'RTM']['filas']:
    if f['ID Requisito'] == 'RQ-90' and 'CP-1243' not in f['Casos que lo cubren']: f['Casos que lo cubren'] += ', CP-1243'
for f in L['05', 'Historias']['filas']: f['Código en dev'] = 'Sí (02eb60dc)'
d['_estado'] = {'ronda': 9, 'fecha': F, 'commit': C, 'falta': 'Respuesta del PO a OBS-39; 4G de un operador y PDF de 500 páginas en el servidor. Siguientes: CP-1244, DEF-285, OBS-199. Proponer CP-1243 como caso de regresión al cierre del sprint.'}
json.dump(d, open('_trabajo/APO-97_HU-20_R9_datos.json', 'w', encoding='utf8'), ensure_ascii=False, indent=2)
