# QA APO-515 R4 · arma _trabajo/APO-515_HU-19_R4_datos.json (informe v1.3) y el consolidado, a partir del JSON de la ronda 3. Se ejecuta en la raíz del repo.
import json,re,copy
W="qa/apollo/_trabajo/";C="fe3d0d06";ARR="0ca92474";F="28/12/2026";EVD="03_Evidencias/HU19/APO-515_R4-fe3d0d06/";EV="../"+EVD;QA="Elliot_QA"
log=open("qa/apollo/"+EVD+"playwright.log",encoding="utf8").read();PW=int(re.search(r"(\d+) passed",log)[1]);assert PW==52 and not re.search(r"\d+ (failed|flaky|did not run)",log),"playwright no está limpio"
d=json.load(open(W+"APO-515_HU-19_R3_datos.json",encoding="utf8"))
po168,po169=[o["criterio_qa"] for o in d["observaciones"]]
OBS=[{**h,"observado":h["observado"]} for h in d["hallazgos_veredicto"] if h["hallazgo"].startswith("OBS")]
m169=re.search(r"sesión cerrada en (\d+) de (\d+)",log);OBS[1]["observado"]=f"Sin la función que coordina las pestañas (Safari anterior a 15.4), 2 a la vez cierran la sesión ({m169[1]} de {m169[2]})"
AP="DEF-252 · Fuera de este ticket (HU-19, APO-93): mensaje en inglés al guardar sin conexión"
hall=[
 {"hallazgo":"DEF-238 · El certificado oculta por qué no se puede ver si la cuenta está bloqueada","esperado":"Ir al login con el motivo; con clave temporal, ir a cambiarla","observado":"ANTES: fallaba en las 12 situaciones probadas.\n\nAHORA: con usuario desactivado o empresa suspendida va al login con el motivo (8 de 8), y con clave temporal va a cambiarla (4 de 4).","veredicto":"Cerrado","tono":"ok","justificacion":f"Corregido en {ARR}, en dev. Se repitió con los mismos pasos (CP-1065)."},
 {"hallazgo":"DEF-239 · Un fallo de un instante cierra una sesión válida","esperado":"Con sesión válida no se vuelve a pedir el inicio de sesión","observado":"ANTES: iba al login y la sesión se cerraba (4 de 4).\n\nAHORA: la sesión sigue abierta (4 de 4), se avisa y «Reintentar» recupera la página, también en el certificado y al guardar.","veredicto":"Cerrado","tono":"ok","justificacion":f"Corregido en {ARR}, en dev. Se repitió con los mismos pasos (CP-1067) y con casos nuevos (CP-1111 a CP-1113)."},
 *OBS,
 {"hallazgo":AP,"esperado":"Un mensaje en español que diga qué hacer","observado":"En el editor de cápsulas, si se corta la red al pulsar «Guardar orden», el aviso dice «No se pudo guardar el orden. Failed to fetch».","veredicto":"Aparte","tono":"am","justificacion":"Severidad menor. Pertenece al editor de HU-19 y ocurre igual sin este arreglo. No afecta los criterios de APO-515. El orden no se pierde y se puede volver a guardar."}]
casos_n=[("CP-1111","RQ-165","E2E + BD","Alta","Administrador","Con el acceso vencido, hacer fallar la renovación una vez (sin red, 500 y 503) y pulsar «Reintentar» con el teclado, en laptop y a 375 px","La página se recupera sin iniciar sesión de nuevo","Se recupera en los 6 casos; sin desborde","EV-APO515-42, 52"),
 ("CP-1112","RQ-165","E2E + BD","Alta","Trabajador","Lo mismo en el certificado, y abrir el certificado de otra persona","Avisa, no cierra la sesión y «Reintentar» lo abre; el ajeno no se muestra","Correcto en los 3 fallos; el ajeno no se muestra","EV-APO515-42, 53"),
 ("CP-1113","RQ-165","E2E + BD","Alta","Administrador","Cambiar el orden de las cápsulas y guardar cuando la renovación falla una vez (sin red y 500)","Avisa, conserva el cambio y al repetir guarda","Correcto en los 2 fallos; comprobado en la base","EV-APO515-42, 54")]
R="Reportes de las herramientas";A="Capturas de la app"
ev=[
 {"grupo":R,"id":"EV-APO515-42","casos":"CP-1051 a CP-1068, CP-1111 a CP-1113","subtareas":"APO-515","titulo":f"Playwright · app real en Edge: {PW} de {PW}. En la ronda 3 eran 33 de 40","html":EV+"playwright/index.html","max_partes":2,"ancho_px":1300,"resultado":"Pasa"},
 {"id":"EV-APO515-43","casos":"CP-1065","subtareas":"APO-515","titulo":"DEF-238 · Certificado con cuenta bloqueada o clave temporal: 12 de 12 situaciones correctas","consola":EV+"certificado-bloqueado.log","comando":"node certificado_bloqueado.cjs","lineas":14,"resultado":"Pasa"},
 {"id":"EV-APO515-44","casos":"DEF-238, DEF-239","subtareas":"APO-515","titulo":"Vitest · las pruebas del dev pasan en dev (111 de 111) y 18 fallan si se quita el arreglo, así que lo protegen","consola":EV+"vitest.log","comando":"vitest run (sesión, certificado, arranque)","lineas":26,"resultado":"Pasa"},
 {"id":"EV-APO515-45","casos":"CP-1055 a CP-1060","subtareas":"APO-515","titulo":"Jest · API de sesión, permisos y dos empresas: 16 de 16","jest_json":EV+"jest-api.json","max_filas":18,"resultado":"Pasa"},
 {"id":"EV-APO515-46","casos":"CP-1055, CP-1056","subtareas":"APO-515","titulo":"Con el vencimiento real de 5 minutos: 6 de 6 sesiones siguen abiertas","consola":EV+"vencimiento-real.log","comando":"node vencimiento_real.cjs","lineas":12,"resultado":"Pasa"},
 {"id":"EV-APO515-47","casos":"Smoke, Sanity","titulo":"Compilación, API, web, inicio de sesión y zona del ticket: 6 de 6","consola":EV+"smoke-sanity.log","comando":"nest build · vite build · playwright (6 casos)","lineas":14,"resultado":"Pasa"},
 {"id":"EV-APO515-48","casos":"CP-1055, CP-1056, CP-1061","subtareas":"APO-515","titulo":"iPhone emulado (WebKit): 7 de 7","consola":EV+"iphone.log","comando":"node iphone.cjs","lineas":10,"resultado":"Pasa"},
 {"id":"EV-APO515-49","casos":"Regresión","titulo":"HU-19 · editor de cápsulas y pestañas: 23 de 23","consola":EV+"regresion-hu19.log","comando":"node verificar_hu19_r5_regresion_navegador.mjs","lineas":26,"resultado":"Pasa"},
 {"id":"EV-APO515-50","casos":"Regresión","titulo":"HU-06 · inicio de sesión y vencimientos: 8 de 8","jest_json":EV+"jest-hu06.json","max_filas":10,"resultado":"Pasa"},
 {"id":"EV-APO515-51","casos":"Regresión","titulo":"HU-20 · enlace directo a diapositivas reales, una y dos pestañas: 8 de 8","consola":EV+"regresion-hu20.log","comando":"node hu20_directo.mjs","lineas":12,"resultado":"Pasa"},
 {"grupo":A,"id":"EV-APO515-55","casos":"CP-1065","subtareas":"APO-515","titulo":"DEF-238 cerrado · Usuario desactivado: el certificado lleva al login con el motivo","imagen":EV+"EV-CP-1065-baja-C.png","alto_cm":7,"resultado":"Pasa"},
 {"id":"EV-APO515-52","casos":"CP-1067, CP-1111","subtareas":"APO-515","titulo":"DEF-239 cerrado · Tras un error al renovar, se avisa y se puede reintentar","imagen":EV+"EV-CP-1111_laptop-500.png","alto_cm":7,"resultado":"Pasa"},
 {"id":"EV-APO515-53","casos":"CP-1112","subtareas":"APO-515","titulo":"Certificado con un error al renovar: ofrece reintentar y no pide iniciar sesión","imagen":EV+"EV-CP-1112_500.png","alto_cm":7,"resultado":"Pasa"},
 {"id":"EV-APO515-54","casos":"DEF-252","titulo":"DEF-252 · Fuera de este ticket: el aviso al guardar sin red termina en «Failed to fetch»","imagen":EV+"EV-APO515_aviso-tapa-boton.png","alto_cm":7,"resultado":"Observación"}]
casos_n=[(*c[:8],c[8].replace(", 54","")) for c in casos_n]
def archivo(e): return "playwright/index.html" if "html" in e else (e.get("jest_json") or e.get("consola") or e.get("imagen")).split("/")[-1]
N=19
d.update({"_estado":{"ronda":4,"fecha":F,"falta":"Nada por reprobar. OBS-168 y OBS-169 esperan al PO. DEF-252 es de HU-19 (APO-93). Documentos 01-06 al cierre del sprint. Siguientes: CP-1114, DEF-253, OBS-178, RG-333, RQ-257, EV-APO515-56"},
 "ronda":4,"version":"1.3","commit":C,"ramas":f"dev en {C} (arreglo {ARR}, PR 137)","integracion":f"Integrado en dev ({C})","veredicto":"APTO CON OBSERVACIONES","sprint":"Sprint 3",
 "resumen":"<b>Aprueba con observaciones.</b> DEF-238 y DEF-239 están corregidos y cerrados, y lo que ya funcionaba sigue funcionando. No quedan defectos abiertos de este ticket. Hay dos decisiones del PO que no bloquean.",
 "metricas":{**d["metricas"],"casos_disenados":N,"casos_ejecutados":N,"casos_aprobados":N,"casos_fallidos":0,"defectos_producto":2,"defectos_num":0,"defectos_texto":"defectos abiertos (DEF-238 y DEF-239 cerrados)","defectos_abiertos":0,"defectos_bloqueantes":0,"automatizadas_aprobadas":PW+16,"automatizadas_fallidas":0,"automatizadas_detalle":f"pantalla {PW}/{PW} · API 16/16","rq_aprobados":3,"obligatorios_fallidos":0},
 "hallazgos_veredicto":hall,"defectos_detalle":[],"fallos_previos":None,
 "subtareas":[{"clave":"APO-515","tarea":d["titulo"],"estado":"Listo para validación","estado_actual":"En pruebas QA","fundamento":"DEF-238 y DEF-239 corregidos. Los 19 casos pasan.","pasa":"Pasa"},{"clave":"APO-660","tarea":"Pruebas QA","estado":"Listo para validación","estado_actual":"Por hacer","fundamento":"Ronda 4 terminada: 19 de 19 casos pasan.","pasa":"Pasa"}],
 "criterios":[
  {"criterio":"CA-01","nombre":"Con sesión válida, la pestaña nueva muestra la página","casos":"CP-1051 a CP-1056, CP-1066 a CP-1068, CP-1111 a CP-1113","esperado":"La página abre sin volver a iniciar sesión","observado":"Un fallo de un instante al renovar: antes cerraba la sesión, ahora sigue abierta y se puede reintentar. Varias pestañas a la vez y el certificado siguen abriendo","justificacion":"DEF-239 cerrado","veredicto":"Aprobado"},
  {"criterio":"CA-02","nombre":"Sin sesión o vencida, redirige al login","casos":"CP-1057, CP-1058, CP-1061, CP-1062, CP-1065","esperado":"Carga y luego el login","observado":"Certificado con la cuenta bloqueada: antes no explicaba el motivo, ahora va al login y lo dice. Una sesión vencida, revocada o cerrada sigue yendo al login","justificacion":"DEF-238 cerrado","veredicto":"Aprobado"},
  {**d["criterios"][2]}],
 "ciclo":[
  {"tipo":"Smoke","alcance":"Compilación de API y web, arranque, login y editor en pestaña nueva. Sin cambios en dependencias. CI de dev en verde en fe3d0d06 (citado)","comando":"nest build · vite build · playwright -g Smoke","evidencia":"EV-APO515-47","resultado":"Pasa"},
  {"tipo":"Sanity","alcance":"Certificado, cuenta bloqueada en el editor y API caída con «Reintentar»","comando":"playwright (5 casos)","evidencia":"EV-APO515-47","resultado":"Pasa"},
  {"tipo":"Re-testing","alcance":"DEF-238 (12 situaciones) y DEF-239 (4 fallos) con los mismos pasos y datos","comando":"playwright apo515_r2 · node certificado_bloqueado.cjs","evidencia":"EV-APO515-42, 43","resultado":"Pasa"},
  {"tipo":"Regresión","alcance":"Corta: los otros 14 casos del ticket, 3 casos nuevos, API de sesión 16/16, HU-19 23/23, HU-06 8/8, HU-20 8/8, espera real de 5 min 6/6, iPhone emulado 7/7","comando":"playwright · jest · node verificar_hu19_r5…","evidencia":"EV-APO515-42, 45, 46, 48 a 51","resultado":"Pasa"}],
 "usabilidad":[
  {"pantalla":"Certificado","punto":"U1 · Mensaje claro","observado":"Con la cuenta bloqueada va al login y dice el motivo","esperado":"Login con el motivo","registro":"DEF-238 cerrado","nivel":"—"},
  {"pantalla":"Editor y certificado","punto":"U1 · Recuperarse de un error","observado":"Avisa y «Reintentar» recupera la página, también con teclado y a 375 px","esperado":"Avisar y permitir reintentar","registro":"DEF-239 cerrado","nivel":"—"},
  {"pantalla":"Editor de cápsulas","punto":"U1 · Mensaje claro","observado":"Sin red al guardar: «Failed to fetch»","esperado":"Mensaje en español","registro":"DEF-252 (HU-19)","nivel":"Bajo"},
  d["usabilidad"][2],d["usabilidad"][3]],
 "evidencias":ev,"_pruebas_dev":[],
 "conclusion":{"texto":"<b>Apto con observaciones:</b> 19 de 19 casos aprobados y ningún defecto abierto de este ticket. Los tres criterios de aceptación se cumplen.","temas":[],"no_probado":d["conclusion"]["no_probado"][:2]},
 "pendientes":[{"pendiente":"Decidir OBS-168 y OBS-169.","responsable":"PO","bloquea":"No"},{"pendiente":"Corregir DEF-252 en el editor de cápsulas (HU-19, APO-93).","responsable":"Dev","bloquea":"No"}]})
for k in("secciones_extra","defectos_titulo"): d.pop(k,None)
regr=[("RG-330","CP-1065","RQ-166","Media","Certificado con la cuenta bloqueada: login con el motivo","Evita que vuelva DEF-238","DEF-238"),("RG-331","CP-1067","RQ-165","Alta","Un fallo al renovar no cierra la sesión y se puede reintentar","Evita que vuelva DEF-239","DEF-239"),("RG-332","CP-1113","RQ-165","Alta","Guardar con la renovación caída conserva el cambio","Evita perder trabajo por un corte de red","DEF-239")]
d["_regresion_propuesta"]=d["_regresion_propuesta"]+[r[0] for r in regr]
L={(l["archivo"].split("/")[-1],l["hoja"]):l for l in d["documentos"]["libros"]}
cp=L["Casos_de_Prueba.xlsx","Casos de Prueba"]["filas"]
for f in cp:
    f.update({"Commit probado":C,"Fecha":F,"Evidencia":"EV-APO515-42"})
    if f["ID"]=="CP-1065": f.update({"Resultado obtenido":"Login con el motivo (8 de 8) y cambio de clave (4 de 4)","Estado":"Aprobado","Defecto":"DEF-238 (cerrado)","Evidencia":"EV-APO515-42, 43, 55"})
    if f["ID"]=="CP-1067": f.update({"Resultado obtenido":"La sesión sigue abierta y se puede reintentar (4 de 4)","Estado":"Aprobado","Defecto":"DEF-239 (cerrado)","Evidencia":"EV-APO515-42, 52"})
    if f["ID"]=="CP-1068": f["Resultado obtenido"]=f"1 pestaña abre; con 2, se cierra la sesión {m169[1]} de {m169[2]} (OBS-169)"
for c in casos_n: cp.append({**copy.deepcopy(cp[0]),**dict(zip(("ID","Requisito","Tipo","Prioridad","Rol / usuario","Pasos","Resultado esperado","Resultado obtenido","Evidencia"),c)),"Estado":"Aprobado","Defecto":"DEF-252 (de HU-19)" if c[0]=="CP-1113" else "Ninguno"})
assert len(cp)==N and all(f["Estado"]=="Aprobado" for f in cp)
rg=L["Casos_de_Prueba.xlsx","Regresión"]["filas"]
for r in regr: rg.append({**rg[0],**dict(zip(("ID","Caso","Requisito","Prioridad","Qué verifica","Por qué está en la suite","Defecto relacionado"),r)),"Resultado regresión":"Aprobado"})
L["Registro_de_Evidencias.xlsx","Registro"]["filas"]=[{"ID evidencia":e["id"],"Caso":e["casos"],"Historia":"APO-515","Tipo":"Captura" if "imagen" in e else "Reporte","Qué muestra":e["titulo"],"Nombre de archivo":archivo(e),"Ubicación":EVD,"_archivo":EVD+archivo(e),"Capturado por":QA,"Fecha y hora (Lima)":F,"Commit probado":C,"Estado":"Vigente","Resultado del caso":"Aprobado" if e["resultado"]=="Pasa" else "Fallido"} for e in sorted(ev,key=lambda e:e["id"])]
D=L["Registro_de_Defectos.xlsx","Defectos"]
D["filas"]=[{"ID":i,"Historia":"APO-515","Estado":"Cerrado","Comentarios / resolución":f"{t}. Arreglo {ARR} (PR 137), verificado en {C} el {F}."} for i,t in(("DEF-238","El certificado lleva al login con el motivo o a cambiar la clave temporal"),("DEF-239","Un fallo al renovar no cierra la sesión"))]+[{"ID":"DEF-252","Historia":"APO-93","Estado":"Abierto","Comentarios / resolución":"Hallado en la ronda 4 de APO-515. Editor de cápsulas, «Guardar orden» sin red: el aviso muestra «Failed to fetch». Severidad menor. Solución: en CapsulasPage.tsx, mostrar «Sin conexión. Comprueba tu conexión de red y vuelve a intentarlo.», como en CargaImagenEspacio.tsx."}]
h=L["Registro_de_Defectos.xlsx","Historial de rondas"]["filas"][0];h.update({"Ronda":"Ronda 4","Commit probado":C,"Casos ejecutados":str(N),"Aprobados":str(N),"Fallidos":"0","Defectos nuevos":"1 (de HU-19)","Defectos cerrados":"2","Evidencias":EVD,"Comentario":"APTO CON OBSERVACIONES"})
for f in L["Matriz_de_Trazabilidad_RTM.xlsx","RTM"]["filas"]:
    f["Estado de ejecución"]="Aprobado"
    if f["ID Requisito"]=="RQ-165": f.update({"Casos que lo cubren":"CP-1051 a CP-1056, CP-1066 a CP-1068, CP-1111 a CP-1113","Defectos":"DEF-239 (cerrado)","Casos de regresión":f["Casos de regresión"]+", RG-331, RG-332"})
    if f["ID Requisito"]=="RQ-166": f.update({"Defectos":"DEF-238 (cerrado)","Casos de regresión":f["Casos de regresión"]+", RG-330"})
L["Matriz_de_Trazabilidad_RTM.xlsx","Historias"]["filas"][0].update({"Estado en tablero":"Listo para validación","Por qué no pasa":"—"})
json.dump(d,open(W+"APO-515_HU-19_R4_datos.json","w",encoding="utf8"),ensure_ascii=False,indent=1)
t=f"""✅ QA APO-515 · Ronda 4 (retest) · APTO CON OBSERVACIONES

Commit probado: dev {C} (arreglo {ARR}) · Fecha: {F} · Evidencia: APO-660

1. Por qué pasa

| Hallazgo | Esperado | Observado | Veredicto | Justificación |
|---|---|---|---|---|
| DEF-238 · El certificado oculta por qué no se puede ver | Ir al login con el motivo; con clave temporal, ir a cambiarla | Con usuario desactivado o empresa suspendida va al login con el motivo; con clave temporal va a cambiarla (12 de 12 situaciones) | ✅ Cerrado | {ARR}, verificado con CP-1065 |
| DEF-239 · Un fallo de un instante cierra una sesión válida | Con sesión válida no se vuelve a pedir el inicio de sesión | La sesión sigue abierta (4 de 4), se avisa y «Reintentar» recupera la página, también en el certificado y al guardar | ✅ Cerrado | {ARR}, verificado con CP-1067 y CP-1111 a CP-1113 |
| OBS-168 · Tras el login no se vuelve a la página pegada | El ticket no lo define | Lleva al inicio | ⚠️ Decisión del PO | Criterio QA: conviene, pero puede ir en una mejora posterior. No bloquea |
| OBS-169 · Navegadores antiguos (Safari anterior a 15.4) | El ticket no define navegadores | Con 2 pestañas a la vez se cierra la sesión ({m169[1]} de {m169[2]}); con una funciona | ⚠️ Decisión del PO | Criterio QA: aceptarlo y escribir la versión mínima de navegador. No bloquea |
| DEF-252 · Fuera de este ticket (HU-19, APO-93): mensaje en inglés al guardar sin conexión | Un mensaje en español que diga qué hacer | En el editor de cápsulas, sin red al pulsar «Guardar orden», el aviso dice «Failed to fetch» | ⚠️ Aparte | Severidad menor. Ocurre igual sin este arreglo y no afecta los criterios de APO-515. El orden no se pierde. Corregir en CapsulasPage.tsx con el texto que ya usa CargaImagenEspacio.tsx. No bloquea |

2. Criterios de aceptación

| Criterio | ¿Cumple? | Qué falta para cumplirlo |
|---|---|---|
| CA-01 · Con sesión válida se muestra la página | ✅ Sí | Nada. No romperlo: CP-1056, CP-1067 y CP-1111 a CP-1113 |
| CA-02 · Sin sesión o vencida, va al login | ✅ Sí | Nada. No romperlo: CP-1057, CP-1058 y CP-1065 |
| CA-03 · Un rol sin permiso no entra | ✅ Sí | Nada. No romperlo: CP-1059 y CP-1060 |

3. Pruebas de QA en esta ronda

| Pruebas | Resultado |
|---|---|
| CI de dev (citado) | ✅ Verde en {C} · suites, aislamiento, lint y compilación |
| Pre-QA del dev | No hay |
| Pruebas pedidas al dev | ✅ Las 3 están en dev; fallan sin el arreglo y pasan con él |
| Smoke y sanity | ✅ 6/6 |
| Re-testing | DEF-238 y DEF-239: ✅ corregidos |
| Casos funcionales | 19/19 · 0 fallidos |
| API de sesión y permisos | 16 ✅ · 0 fallidas |
| E2E en Edge | {PW}/{PW} |
| iPhone emulado | ✅ 7/7 |
| Regresión corta | ✅ HU-19 23/23 · HU-06 8/8 · HU-20 8/8 · espera real de 5 min 6/6 |
| Sin probar | Firefox, un iPhone físico y el servidor de pruebas |

4. Subtareas

| Subtarea | ¿Pasa? | Estado propuesto |
|---|---|---|
| APO-515 · Restaurar la sesión en una pestaña nueva | ✅ Pasa | Listo para validación |
| APO-660 · Pruebas QA | ✅ Pasa | Listo para validación |

Informe: INFORME_QA_Restaurar_la_sesión_al_abrir_el_editor_en_una_pestaña_nueva_v1.3_APTO.pdf
Creado por Elliot_QA | Aseguramiento de Calidad
"""
open(W+"APO-515_HU-19_R4_consolidado.md","w",encoding="utf8",newline="\n").write(t);print("listo",PW,m169[0])
