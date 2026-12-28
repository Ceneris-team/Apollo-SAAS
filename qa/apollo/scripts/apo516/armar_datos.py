# QA APO-516 R1 · arma el JSON del informe v1.0 y el consolidado desde las evidencias. Uso, en la raíz: python -X utf8 -I qa/apollo/scripts/apo516/armar_datos.py [CLAVE-SUBTAREA-QA]
import json,re,sys
SUB=sys.argv[1] if len(sys.argv)>1 else "";W="qa/apollo/_trabajo/";C="00fa7385";F="28/12/2026";Q="Elliot_QA";EVD="03_Evidencias/HU19/APO516-R1-00fa7385/";P="qa/apollo/"+EVD
T="Mensajes de validación de la API en español y rango de diapositivas en PPT"
leer=lambda f:open(P+f,encoding="utf8").read()
api=leer("apo516-api.log");A=len(re.findall(r"^OK ",api,re.M));fal=re.findall(r"^FAIL.*$",api,re.M)
assert len(fal)==3 and all("CP-1118" in x and "bytes enteros" in x for x in fal),fal
assert re.search(r'"total":\s*%d'%(A+3),api),"la corrida de API no terminó"
assert "15 passed" in leer("playwright.log")
for f,n in(("hu19-api.log",107),("hu19-navegador.log",23),("mensajes-modulos.log",11),("hu19-def98-99.log",30)): assert f'"aprobados":{n},"fallidos":0' in leer(f),f
assert '"aprobados":43,"fallidos":0' in leer("hu18-api.log")
D={"id":"DEF-253","t":"Un mensaje del límite de tamaño habla en bytes y la pantalla en MB",
 "esp":"El límite de tamaño se informa en español y en la misma unidad que la pantalla: MB o GB (CA-04).",
 "obs":"Si el límite llega con decimales o como texto, la API responde «El límite debe expresarse en bytes enteros.». La pantalla pide ese dato en MB. Pasa en 3 de 3 valores probados.",
 "jus":"Severidad baja; bloquea el cierre porque el criterio pide la misma unidad. Hoy solo lo ve quien llama a la API sin pasar por la pantalla, que avisa antes en MB. Los demás mensajes del límite sí usan MB o GB.",
 "rep":"1) Entrar como superadministrador. 2) Enviar PATCH a /api/empresas/{id}/limite-material con maxArchivoBytes 1.5 (o un texto). 3) Leer el mensaje de la respuesta 400.",
 "causa":"apps/api/src/materiales/materiales.dto.ts, LimiteMaterialDto: el mensaje de @IsInt está escrito en bytes. Causa confirmada en el código.",
 "sol":"Que ningún mensaje del límite hable de bytes. Sugerencia: usar el mismo texto de la pantalla, «Ingresa un límite mayor que cero y de hasta 5000 MB (5 GB).»"}
casos=[
 ("CP-163","CA-01","RQ-257","Título vacío o de 121 caracteres","400 con mensaje en español","Se cumple: «titulo» es obligatorio / admite hasta 120 caracteres.","EV-APO516-01"),
 ("CP-166","CA-01","RQ-257","Cápsulas repetidas al ordenar, campo no permitido y falta de versión","400 con mensaje en español","Se cumple en los 3 casos y nada cambia en la base.","EV-APO516-01"),
 ("CP-1114","CA-01","RQ-257","Otros datos inválidos en cápsulas, orden y materiales, y en todos los formularios de la API","400 en español, sin textos en inglés","28 de 28 casos en español. Además, 2789 envíos inválidos a 60 tipos de datos: ningún mensaje en inglés.","EV-APO516-01, 03"),
 ("CP-1115","CA-02","RQ-258","Crear y editar un fragmento con el inicio después del fin","«El inicio debe ser menor que el fin.»","Se cumple al crear y al editar, también cuando dura menos de 5 segundos.","EV-APO516-01"),
 ("CP-162","CA-03","RQ-259","«Desde» fuera del archivo en PDF, PPTX y PPT sin contar","400 con mensaje en español","Se cumple en los 3 formatos, al crear y al editar.","EV-APO516-01"),
 ("CP-1116","CA-03","RQ-259","Subir un PPT y un PPTX reales de 50 diapositivas y pedir de la 999, de la 51 y de 3 a 50","Se cuentan las 50; 999 y 51 se rechazan; 3 a 50 se acepta","Se cumple en los 2 archivos.","EV-APO516-01, 04"),
 ("CP-1117","CA-03","RQ-259","En la ventana de cápsula: PPT sin contar, «Desde» 999 y fragmento de 1:10 a 0:10","La ventana avisa y no envía nada","Se cumple en laptop, Android e iPhone emulados.","EV-APO516-02, 10 a 12"),
 ("CP-151","CA-04","RQ-260","Subir un archivo mayor que el límite de la empresa (5 GB, 1.5 GB, 750 MB y 1.5 MB)","El mensaje dice el límite en MB o GB","Se cumple en los 4 límites.","EV-APO516-01"),
 ("CP-152","CA-04","RQ-260","Guardar un límite de cero, negativo, vacío o mayor de 5 GB","400 en español","Se cumple: «El límite máximo por archivo es 5 GB (5000 MB).»","EV-APO516-01"),
 ("CP-1118","CA-04","RQ-260","Comparar la unidad de los mensajes de la API con la de la pantalla","Los dos usan MB o GB","La pantalla usa MB y GB. Con un límite decimal, de texto o de otro tipo, la API responde en bytes.","EV-APO516-01, 02, 13, 14"),
 ("CP-1119","Transversal","RQ-257","Las mismas operaciones sin sesión, con un rol sin permiso y desde otra empresa","401, 403 o 404 y nada cambia","Se cumple en los 10 intentos; los datos de la empresa no cambian.","EV-APO516-01")]
R="Reportes de las herramientas";K="Capturas de la app"
def e(n,g,t,c,res="Pasa",**k): return {"grupo":g,"id":f"EV-APO516-{n:02d}","titulo":t,"casos":c,"subtareas":"APO-516","resultado":res,**k}
cons=lambda f,cmd,l:{"consola":"../"+EVD+f,"comando":cmd,"lineas":l}
img=lambda f,a=6:{"imagen":"../"+EVD+f,"alto_cm":a}
ev=[
 e(1,R,f"API del ticket: {A} de {A+3}. Las 3 que fallan son DEF-253","CP-151, CP-152, CP-162, CP-163, CP-166, CP-1114 a CP-1116, CP-1118, CP-1119","Fallido",**cons("apo516-api.log","node api.mjs",44)),
 e(2,R,"Playwright: 15 de 15 en laptop (Edge), Android e iPhone emulados","CP-1117, CP-1118",html="../"+EVD+"playwright/index.html",max_partes=1,ancho_px=1300),
 e(3,R,"Mensajes en inglés: ninguno en 2789 envíos inválidos a 60 tipos de datos","CP-1114",**cons("dto-ingles.log","node dto.cjs",16)),
 e(4,R,"Los dos archivos reales quedan listos y con 50 diapositivas","CP-1116",**cons("pptx-repaso.log","psql (base de prueba)",8)),
 e(5,R,"HU-19, API de cápsulas: 107 de 107","Regresión",**cons("hu19-api.log","node verificar_hu19_r2_api.mjs",12)),
 e(6,R,"HU-19, editor en navegador a 1440 y 375 px: 23 de 23","Regresión",**cons("hu19-navegador.log","node verificar_hu19_r5_regresion_navegador.mjs",24)),
 e(7,R,"HU-19, campos vacíos o ausentes: 30 de 30","Regresión",**cons("hu19-def98-99.log","node verificar_hu19_r5_retest.mjs",10)),
 e(8,R,"HU-18, API de materiales: 43 de 43 (y límites, 7 de 7)","Regresión",**cons("hu18-api.log","node verificar_hu18_api.mjs",12)),
 e(9,R,"Mensajes de error en otros módulos: 11 de 11","Regresión",**cons("mensajes-modulos.log","node (mensajes de otros módulos)",12)),
 e(10,K,"PPT sin contar: la ventana avisa y usa la presentación completa","CP-1117",**img("EV-CP-1117-A_ppt-sin-contar_laptop.png")),
 e(11,K,"«Desde» 999 en Android emulado: el error aparece junto al campo","CP-1117",**img("EV-CP-1117-B_desde-999_android.png",8)),
 e(12,K,"Inicio después del fin: la ventana explica el orden","CP-1117",**img("EV-CP-1117-C_inicio-mayor_laptop.png")),
 e(13,K,"DEF-253: la pantalla del límite trabaja en MB, no en bytes","CP-1118",**img("EV-CP-1118-B_limite-error_laptop.png")),
 e(14,K,"Materiales en iPhone emulado: máximo de 5 GB","CP-1118",**img("EV-CP-1118-C_materiales_iphone.png",7))]
arch=lambda x:next(x[k] for k in("html","consola","imagen") if k in x)[3:]
def crit(n,nom,cs,esp,obs,jus,v): return {"criterio":n,"nombre":nom,"casos":cs,"esperado":esp,"observado":obs,"justificacion":jus,"veredicto":v}
crits=[crit("CA-01","Datos inválidos: 400 con mensaje en español","CP-163, CP-166, CP-1114","Título vacío o de 121, repetidos, campo no permitido y falta de versión responden 400 en español","Los 5 casos y otros 28 responden en español, y nada se guarda","Sin defectos","Aprobado"),
 crit("CA-02","Inicio después del fin","CP-1115","El mensaje dice que el inicio debe ser menor que el fin","Dice «El inicio debe ser menor que el fin.» al crear y al editar","Sin defectos","Aprobado"),
 crit("CA-03","PPT con «Desde» fuera del archivo","CP-162, CP-1116, CP-1117","Se rechaza con 400 en español, o la ventana avisa que no puede comprobar el rango","Se cumplen las dos cosas: se rechaza, y la ventana avisa mientras no se conoce el total","Sin defectos","Aprobado"),
 crit("CA-04","Límite de tamaño en español y en la unidad de la pantalla","CP-151, CP-152, CP-1118","Todos los mensajes del límite usan MB o GB","Todos están en español. Uno habla de bytes: «El límite debe expresarse en bytes enteros.»","DEF-253 abierto","Fallido")]
subt=[{"clave":"APO-516","tarea":T,"pasa":"No pasa","estado":"En curso","estado_actual":"Listo para QA","fundamento":"DEF-253 (CP-1118). Los otros 10 casos pasan."}]
if SUB: subt.append({"clave":SUB,"tarea":"Pruebas QA","pasa":"No pasa","estado":"En curso","estado_actual":"Por hacer","fundamento":"Falta el retest de DEF-253."})
prueba={"def":"DEF-253","ca":"CA-04","tipo":"Unitaria","archivo":"apps/api/src/validacion.spec.ts (ampliar «CA-04: el límite de material se informa en GB/MB»)","comprueba":"Dado un límite inválido, cuando se valida LimiteMaterialDto, entonces hay un solo mensaje, en español, que no contiene «bytes» y usa MB o GB si nombra una unidad","datos":"1.5, texto, lista, nulo, campo ausente, 0, -1 y 5 000 000 001; caso válido: 5 000 000 000"}
estado=lambda i:"Fallido" if i=="CP-1118" else "Aprobado"
cc=[{"ID":i,"Historia":"APO-516","Requisito":rq,"Tipo":"E2E" if i=="CP-1117" else "API/E2E" if i=="CP-1118" else "API","Prioridad":"Alta" if ca in("CA-01","CA-03","Transversal") else "Media","Rol / usuario":"Superadministrador" if i in("CP-152","CP-1118") else "Sin sesión, trabajador, supervisor y otra empresa" if i=="CP-1119" else "Administrador","Precondición":"Copia de la base QA con el curso ficticio de HU-19","Pasos":c,"Datos de prueba":"qa/apollo/scripts/apo516","Resultado esperado":es,"Resultado obtenido":ob,"Estado":estado(i),"Defecto":"DEF-253" if i=="CP-1118" else "","Evidencia":evi,"Ejecutado por":Q,"Fecha":F,"Test automatizado":"ui.spec.cjs" if i=="CP-1117" else "api.mjs, ui.spec.cjs" if i=="CP-1118" else "api.mjs","Entorno":"Local QA","Commit probado":C} for i,ca,rq,c,es,ob,evi in casos]
rg=[("RG-333","CP-1114","RQ-257","Alta","Datos inválidos: 400 en español en toda la API","Los formularios nuevos pueden volver a responder en inglés",""),("RG-334","CP-1115","RQ-258","Media","Fragmento con inicio después del fin","Protege el orden de los mensajes",""),("RG-335","CP-1116","RQ-259","Alta","PPT real: se cuentan las diapositivas y se rechaza lo que está fuera","Evita cápsulas que apuntan a diapositivas que no existen",""),("RG-336","CP-1118","RQ-260","Media","Mensajes del límite en MB o GB","Cubre DEF-253","DEF-253")]
rq=[("RQ-257","CA-01","Los datos inválidos responden 400 en español.","CP-163, CP-166, CP-1114, CP-1119","Aprobado"),("RQ-258","CA-02","El inicio después del fin se explica con un mensaje claro.","CP-1115","Aprobado"),("RQ-259","CA-03","Un «Desde» fuera del archivo se rechaza, o la ventana avisa que no puede comprobarlo.","CP-162, CP-1116, CP-1117","Aprobado"),("RQ-260","CA-04","El límite de tamaño se informa en español y en la unidad de la pantalla.","CP-151, CP-152, CP-1118","Fallido")]
L=lambda a,h,k,f:{"archivo":a,"hoja":h,**({"clave":k} if k else {}),"filas":f}
CB,DB,RB="02_Casos_de_Prueba/Casos_de_Prueba.xlsx","04_Defectos/Registro_de_Defectos.xlsx","05_Matriz_Trazabilidad_RTM/Matriz_de_Trazabilidad_RTM.xlsx"
docs={"sincronizar_rtm":True,"libros":[L(CB,"Casos de Prueba","ID",cc),
 L(CB,"Regresión","ID",[{"ID":a,"Nivel":"Historia","Caso":b,"Historia":"APO-516","Requisito":c,"Prioridad":p,"Qué verifica":v,"Por qué está en la suite":w,"Cuándo se ejecuta":"Cambios en validación, cápsulas o materiales y regresión de sprint","Defecto relacionado":x,"Resultado regresión":"Fallido" if x else "Aprobado","Fecha":F,"Ejecutado por":Q,"Sprint":"APO Sprint 3"} for a,b,c,p,v,w,x in rg]),
 L("03_Evidencias/Registro_de_Evidencias.xlsx","Registro","ID evidencia",[{"ID evidencia":x["id"],"Caso":x["casos"],"Historia":"APO-516","Tipo":"Captura" if "imagen" in x else "Reporte","Qué muestra":x["titulo"],"Nombre de archivo":arch(x).split("/")[-1],"Ubicación":arch(x),"Capturado por":Q,"Fecha y hora (Lima)":F,"Commit probado":C,"Estado":"Vigente","Resultado del caso":x["resultado"]} for x in ev]),
 L(DB,"Defectos","ID",[{"ID":"DEF-253","Título":D["t"],"Historia":"APO-516","Requisito":"RQ-260","Caso":"CP-1118","Severidad":"Baja","Prioridad":"Media","Ambiente":f"Local · dev @ {C}","Pasos para reproducir":D["rep"],"Resultado esperado":D["esp"],"Resultado obtenido":D["obs"],"Evidencia":"EV-APO516-01, 13","Reportado por":Q,"Fecha reporte":F,"Estado":"Abierto","Comentarios / resolución":D["jus"]+" Solución: "+D["sol"]}]),
 L(DB,"Historial de rondas",None,[{"Ronda":"Ronda 1","Historia":"APO-516","Fecha":F,"Commit probado":C,"Casos ejecutados":"11","Aprobados":"10","Fallidos":"1","Bloqueados":"0","Defectos nuevos":"1","Defectos cerrados":"0","Observaciones nuevas":"0","Evidencias":"EV-APO516-01 a 14","Comentario":"NO APTO; DEF-253 abierto."}]),
 L(RB,"RTM","ID Requisito",[{"ID Requisito":a,"Requisito del cliente":t,"Origen":"APO-516 · "+c,"Historia":"APO-516","ID en backlog":"HU-19","Prioridad":"Media","Casos que lo cubren":k,"Estado de ejecución":s,"Defectos":"DEF-253 (abierto)" if s=="Fallido" else ""} for a,c,t,k,s in rq]),
 L(RB,"Historias","Historia",[{"Historia":"APO-516","HU":"HU-19","Título":T,"Estado en tablero":"Listo para QA",**({"Subtarea: ejecución":SUB} if SUB else {}),"Requisitos":"RQ-257 a RQ-260","Por qué no pasa":"DEF-253 abierto","Código en dev":f"Sí ({C})"}])]}
d={"proyecto":"APOLLO","proyecto_nombre":"Apollo SaaS","alcance":"qa","tablero":"APO","clave":"APO-516","hu":"HU-19","titulo":T,"nombre_ticket":T.replace(" ","_"),"subtarea_qa":SUB or "Pendiente","modulo":"validacion","ronda":1,"sprint":"APO Sprint 3","nivel":"Estándar","fecha":F,"version":"1.0","rama":"dev","commit":C,
 "integracion":"Integrado en dev (c40293af, bee0af3f y 9f149184).","ambiente":"Local: base, API, pantalla, almacenamiento y conversión de PPT reales. Laptop 1440; Pixel 7 e iPhone 15 emulados. Empresas y cursos ficticios.",
 "veredicto":"NO APTO","sello":"Creado por Elliot_QA | Aseguramiento de Calidad","responsable_qa":Q,
 "resumen":"<b>No aprueba, por un solo mensaje.</b> Tres de los cuatro criterios se cumplen por completo. En el cuarto, un mensaje del límite de tamaño habla de «bytes» cuando la pantalla trabaja en MB. Hay 1 defecto abierto, de severidad baja.",
 "hallazgos_veredicto":[{"hallazgo":f"DEF-253 · {D['t']}","esperado":D["esp"],"observado":D["obs"],"veredicto":"Fallido","justificacion":D["jus"]}],
 "defectos_detalle":[{"id":"DEF-253","subtarea":"APO-516","caso":"CP-1118","titulo":D["t"],"severidad":"Baja","esperado":D["esp"],"observado":D["obs"],"veredicto":"Abierto","justificacion":f"{D['jus']} Causa: {D['causa']} Solución: {D['sol']}"}],
 "fallos_previos":None,
 "metricas":{"casos_disenados":11,"casos_ejecutados":11,"casos_aprobados":10,"casos_fallidos":1,"casos_bloqueados":0,"casos_pendientes":0,"casos_inestables":0,"casos_parciales":0,"defectos_producto":1,"defectos_abiertos":1,"defectos_bloqueantes":1,"defectos_sin_integrar":0,"automatizadas_aprobadas":A+15,"automatizadas_fallidas":3,"automatizadas_detalle":f"API {A}/{A+3}; pantalla 15/15. Los 3 fallos son de DEF-253. Aparte, regresión 221/221.","rq_total":4,"rq_cubiertos":4,"rq_aprobados":3,"obligatorios_fallidos":1,"obligatorios_sin_aprobar":0,"observaciones":0,"observaciones_abiertas":0,"observaciones_po":0,"defectos_num":1,"defectos_texto":"defecto abierto"},
 "subtareas":subt,"criterios":crits,
 "ciclo":[{"tipo":"Smoke","alcance":"Compilación de API y web, arranque, inicio de sesión con cada rol y apertura del editor. El CI está en verde en este commit.","comando":"turbo build · Playwright","evidencia":"EV-APO516-02","resultado":"Pasa"},
  {"tipo":"Pruebas del ticket","alcance":"11 casos: 10 pasan y 1 falla.","comando":"node api.mjs · Playwright","evidencia":"EV-APO516-01 a 04, 10 a 14","resultado":"No pasa"},
  {"tipo":"Regresión","alcance":"Corta. HU-19: API 107/107, navegador 23/23, campos vacíos 30/30. HU-18: API 43/43, límites 7/7. Otros módulos 11/11. Suites, lint, compilación y aislamiento citados del CI.","comando":"scripts QA de HU-18 y HU-19","evidencia":"EV-APO516-05 a 09","resultado":"Pasa"}],
 "usabilidad":[{"pantalla":"Nueva cápsula","punto":"U1 · Mensaje claro","observado":"Los errores aparecen junto al campo y en español; con un PPT sin contar explica qué pasará.","esperado":"Decir qué pasa y qué hacer","registro":"Cumple","nivel":"—"},
  {"pantalla":"Límite de archivos","punto":"U6 · Consistencia","observado":"La pantalla usa MB y GB; un mensaje de la API usa bytes.","esperado":"La misma unidad en todo","registro":"DEF-253","nivel":"Bajo"},
  {"pantalla":"Cápsula, límite y materiales","punto":"U9 · Celular","observado":"En Android e iPhone emulados, los mensajes se leen completos.","esperado":"Sin cortes ni desborde","registro":"Cumple","nivel":"—"}],
 "evidencias":ev,"casos":[{"id":i,"criterio":ca,"caso":c,"observado":ob,"evidencia":evi,"defecto":"DEF-253" if i=="CP-1118" else "","resultado":estado(i)} for i,ca,rq_,c,es,ob,evi in casos],
 "observaciones":[],"pendientes":[{"pendiente":"Corregir DEF-253 e integrarlo en dev; después, retest.","responsable":"Dev","bloquea":"Sí"}],
 "conclusion":{"texto":"<b>NO APTO.</b> 10 de 11 casos pasan. Los mensajes están en español y el rango de diapositivas se controla también con PPT reales. Falta que un mensaje del límite deje de hablar en bytes.","temas":[],"no_probado":[{"tema":"Celular físico y servidor de pruebas","estado":"Sin probar","porque":"Se probó en local, con Android e iPhone emulados","falta":"Nada para este ticket: son mensajes de la API"}]},
 "_estado":{"ronda":1,"fecha":F,"commit":C,"estado":"NO APTO","falta":"Retest de DEF-253 (CP-1118). Documentos 01-06 al cierre del sprint. Siguientes: CP-1120, DEF-254, OBS-178, RG-337, RQ-261, EV-APO516-15."},"documentos":docs,"_pruebas_dev":[prueba]}
json.dump(d,open(W+"APO-516_HU-19_datos.json","w",encoding="utf8",newline="\n"),ensure_ascii=False,indent=1)
filas="\n".join(f"| {c['criterio']} · {c['nombre']} | "+("✅ Sí | Nada. No romperlo: "+c['casos'] if c['veredicto']=="Aprobado" else "❌ No (DEF-253) | Que todos los mensajes del límite estén en español y en MB o GB, para cualquier valor inválido: decimal, texto, otro tipo, vacío, cero, negativo y mayor de 5 GB")+" |" for c in crits)
t=f"""❌ QA APO-516 · Ronda 1 (validación) · NO APTO

Commit probado: dev {C} · Fecha: {F} · Evidencia: {SUB or 'informe PDF adjunto'}

1. Por qué no pasa

| Hallazgo | Esperado | Observado | Veredicto | Justificación |
|---|---|---|---|---|
| DEF-253 · {D['t']} | {D['esp']} | {D['obs']} | ❌ Abierto | {D['jus']} |

2. Qué corregir

| Defecto | Cómo reproducirlo | Causa y dónde | Qué debe lograr el arreglo |
|---|---|---|---|
| DEF-253 · APO-516 | {D['rep']} (3/3 valores) | {D['causa']} | {D['sol']} |

3. Criterios de aceptación

| Criterio | ¿Cumple? | Qué falta para cumplirlo |
|---|---|---|
{filas}

4. Pruebas que debe traer el arreglo

| # | Cubre | Tipo | Archivo | Qué debe comprobar | Datos y variantes |
|---|---|---|---|---|---|
| 1 | DEF-253 · CA-04 | Unitaria | {prueba['archivo']} | {prueba['comprueba']} | {prueba['datos']} |

La prueba actual solo revisa un límite mayor de 5 GB; por eso no detectó el mensaje en bytes.

Antes de pasarlo a «Listo para QA»

| Paso | Listo cuando |
|---|---|
| Prueba nueva | Falla sin el arreglo y pasa con él |
| Suite de la API | `pnpm --filter api test` en verde |
| Prueba a mano | Los pasos de la tabla 2 ya no muestran «bytes» |
| Pre-QA | `/pre-qa APO-516` termina en «LISTO PARA QA» y su comentario está en el ticket |
| Integración | El arreglo y su prueba están en dev, con la CI en verde |

5. Pruebas de QA en esta ronda

| Pruebas | Resultado |
|---|---|
| CI (citado) | ✅ Verde en {C} · suites, lint, compilación y aislamiento |
| Pre-QA del dev | No válido (es una verificación manual anterior a cambios en la ventana de cápsula) |
| Smoke | ✅ Pasa |
| Casos funcionales | 10/11 · 1 fallido |
| API del ticket | {A}/{A+3} · 3 fallidas (DEF-253) |
| Mensajes en inglés | ✅ Ninguno en 2789 envíos inválidos |
| PPT y PPTX reales de 50 diapositivas | ✅ Se cuentan y se controla el rango |
| Pantalla | Laptop 5/5 ✅ · Android emulado 5/5 ✅ · iPhone emulado 5/5 ✅ |
| Regresión corta | HU-19 160/160 ✅ · HU-18 50/50 ✅ · otros módulos 11/11 ✅ |

6. Subtareas

| Subtarea | ¿Pasa? | Estado propuesto |
|---|---|---|
| APO-516 · Mensajes en español y rango en PPT | ❌ No pasa (DEF-253) | En curso |
"""+(f"| {SUB} · Pruebas QA | ❌ No pasa (falta el retest) | En curso |\n" if SUB else "")+f"""
En la próxima ronda QA repite CP-151, CP-152 y CP-1118, y la regresión de lo que toque el arreglo.
Informe: INFORME_QA_{d['nombre_ticket']}_v1.0_NO_APTO.pdf
Creado por Elliot_QA | Aseguramiento de Calidad
"""
open(W+"APO-516_HU-19_consolidado.md","w",encoding="utf8",newline="\n").write(t);print("listo",A,A+3)
