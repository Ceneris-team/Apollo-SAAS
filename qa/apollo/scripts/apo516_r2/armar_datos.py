# QA APO-516 R2 · arma el JSON v1.1 y el consolidado desde las evidencias y el JSON de la ronda 1. Uso, en la raíz: py -X utf8 -I qa/apollo/scripts/apo516_r2/armar_datos.py
import json,re,copy
W="qa/apollo/_trabajo/";C="6d13976b";F="29/12/2026";Q="Elliot_QA";EVD=f"03_Evidencias/HU19/APO516-R2-{C}/";P="qa/apollo/"+EVD
d=json.load(open(W+"APO-516_HU-19_datos.json",encoding="utf8"));T=d["titulo"];leer=lambda f:open(P+f,encoding="utf8").read()
api=leer("apo516-api.log");A=len(re.findall(r"^OK ",api,re.M));fal=re.findall(r"^FAIL.*$",api,re.M);N=A+len(fal)
assert len(fal)==3 and all("CP-1163" in x and "bytes" in x for x in fal) and f'"total":{N}' in api
r253=re.findall(r"^OK\s+CP-1118.*$",api,re.M);assert len(r253)==13 and not any("bytes" in x for x in r253)
assert "15 passed" in leer("playwright.log") and "6 failed" in leer("playwright-limite-pequeno.log") and "FAIL" not in leer("smoke-sanity.log")
for f,n in(("hu19-api.log",107),("hu19-navegador.log",23),("mensajes-modulos.log",11),("hu19-def98-99.log",30),("hu18-api.log",43)): assert f'"aprobados":{n},"fallidos":0' in leer(f),f
assert len(re.findall("^PASA",leer("hu18-limites.log"),re.M))==7 and '"en_ingles": []' in leer("dto-ingles.log")
D=[{"id":"DEF-265","t":"Con un límite menor de 1 MB, la API lo dice en bytes y la pantalla en KB","ca":"CA-04",
 "esp":"El mensaje usa la misma unidad que la pantalla (CA-04): «500 KB».",
 "obs":"Con un límite de 0.5 MB, la pantalla dice «Máximo 500 KB» y el mensaje de la API, «El tamaño máximo por archivo de tu empresa es 500,000 bytes.». Pasa con los 3 límites probados y en laptop, Android e iPhone emulados.",
 "jus":"Severidad baja: solo afecta a empresas con un límite menor de 1 MB. Bloquea el cierre porque incumple CA-04. Ya ocurría antes del arreglo; la ronda 1 no probó límites tan pequeños.",
 "rep":"1) Como superadministrador, poner en 0.5 MB el «Límite por archivo» de una empresa. 2) Como su administrador, enviar POST a /api/capacitaciones/{id}/materiales con bytes 600000. 3) Leer el mensaje 413. En pantalla: abrir Material con el límite en 5 GB, elegir un PDF de 600 KB, bajar el límite a 0.5 MB y pulsar «Iniciar subida».",
 "veces":"6/6 veces: 3 por la API y 3 en pantalla","causa":"apps/api/src/materiales/politica.ts, tamanoLegible(): no tiene el tramo de KB que sí tiene formatoTamano() en apps/client/src/shared/lib/tamano.ts. Causa confirmada en el código.",
 "sol":"Que la API escriba el límite igual que la pantalla en cualquier tamaño. Sugerencia: agregar a tamanoLegible() el tramo de KB desde 1000 bytes, con el mismo redondeo."},
 {"id":"DEF-266","t":"La pantalla repite el límite en bytes al rechazar un archivo","ca":"CA-04",
 "esp":"El límite se dice una sola vez, en la unidad de la pantalla: «no superar 5 GB».",
 "obs":"Al elegir un archivo vacío o muy grande dice «El archivo debe tener contenido y no superar 5 GB (5,000,000,000 bytes).». Pasa con 5 GB y con 0.5 MB, en los 3 dispositivos.",
 "jus":"Severidad baja: el dato es correcto, pero está repetido en una unidad que el usuario no usa. Bloquea el cierre porque es un mensaje del límite de HU-18 (CA-04). Ya ocurría en la ronda 1 y QA no lo reportó.",
 "rep":"1) Como administrador, abrir una capacitación en borrador, pestaña Material. 2) Elegir un PDF vacío o mayor que el límite. 3) Leer el mensaje.",
 "veces":"6/6 veces: 3 con 5 GB y 3 con 0.5 MB","causa":"apps/client/src/features/admin/capacitaciones/MaterialesPage.tsx, elegir(): agrega el límite en bytes después de formatoTamano(). Causa confirmada en el código.",
 "sol":"Quitar el paréntesis con los bytes y dejar solo el texto de formatoTamano()."}]
PD=[{"def":"DEF-265","ca":"CA-04","tipo":"Unitaria","archivo":"apps/api/src/materiales/politica.spec.ts (existente)","comprueba":"Dado un límite, cuando el archivo lo supera, entonces validarArchivo responde 413 con el mismo texto que formatoTamano() da en la pantalla","datos":"1000 → «1 KB», 500000 → «500 KB», 999999 → «1,000 KB», 1.5 MB, 750 MB y 5 GB. Menos de 1000 bytes queda en bytes, como en la pantalla"},
 {"def":"DEF-266","ca":"CA-04","tipo":"Componente","archivo":"apps/client/src/features/admin/capacitaciones/MaterialesPage.test.tsx (nuevo)","comprueba":"Dado un límite, cuando se elige un archivo vacío o mayor, entonces el mensaje dice el límite una vez, sin «bytes», y no se envía nada","datos":"Límites de 5 GB y 0.5 MB; archivo vacío y archivo mayor. Caso válido: un PDF dentro del límite queda seleccionado"}]
O253="Ningún mensaje del límite habla de bytes: responde «Ingresa un límite mayor que cero y de hasta 5000 MB (5 GB).»"
R="Reportes de las herramientas";K="Capturas de la app"
def e(n,g,t,c,res="Pasa",**k): return {"grupo":g,"id":f"EV-APO516-{n:02d}","titulo":t,"casos":c,"subtareas":"APO-516","resultado":res,**k}
cons=lambda f,cmd,l:{"consola":"../"+EVD+f,"comando":cmd,"lineas":l}
img=lambda f,a=6:{"imagen":"../"+EVD+f,"alto_cm":a}
def recorte(n,pat):
 t="\n".join(x for x in api.splitlines() if re.search(pat,x));open(P+n,"w",encoding="utf8",newline="\n").write(t+"\n");return n
ev=[e(15,R,"Smoke y sanity: la app arranca, entran los 4 roles y el límite responde","Smoke, sanity",**cons("smoke-sanity.log","node smoke.mjs",12)),
 e(16,R,"DEF-253 corregido: 13 de 13 valores inválidos, sin «bytes»","CP-1118",**cons(recorte("retest-def253.log","CP-1118"),"node api.mjs (líneas de CP-1118)",14)),
 e(17,R,"DEF-265: con un límite menor de 1 MB, la API responde en bytes","CP-1163","Fallido",**cons(recorte("limite-pequeno-api.log","CP-1163|CP-151"),"node api.mjs (líneas de CP-151 y CP-1163)",8)),
 e(18,R,f"API del ticket: {A} de {N}. Las 3 que fallan son DEF-265","CP-151, CP-152, CP-162, CP-163, CP-166, CP-1114 a CP-1116, CP-1118, CP-1119, CP-1163","Fallido",**cons("apo516-api.log","node api.mjs",30)),
 e(19,R,"Playwright, casos de la ronda 1: 15 de 15 en laptop, Android e iPhone emulados","CP-1117, CP-1118",html="../"+EVD+"playwright/index.html",max_partes=1,ancho_px=1300),
 e(20,R,"Playwright, límite de 0.5 MB: fallan 6 de 6 por DEF-265 y DEF-266","CP-1163","Fallido",html="../"+EVD+"playwright-limite-pequeno/index.html",max_partes=1,ancho_px=1300),
 e(21,R,"Mensajes en inglés: ninguno en 2789 envíos inválidos","CP-1114",**cons("dto-ingles.log","node dto.cjs",10)),
 e(22,R,"HU-19, API de cápsulas: 107 de 107","Regresión",**cons("hu19-api.log","node hu19-api.mjs",8)),
 e(23,R,"HU-19, editor en navegador: 23 de 23","Regresión",**cons("hu19-navegador.log","node hu19-navegador.mjs",8)),
 e(24,R,"HU-19, campos vacíos o ausentes: 30 de 30","Regresión",**cons("hu19-def98-99.log","node verificar_hu19_r5_retest.mjs",8)),
 e(25,R,"HU-18, API de materiales: 43 de 43","Regresión",**cons("hu18-api.log","node verificar_hu18_api.mjs",8)),
 e(26,R,"HU-18, límites: 7 de 7","Regresión",**cons("hu18-limites.log","node verificar_hu18_r2_limites.mjs",8)),
 e(27,R,"Mensajes de error en otros módulos: 11 de 11","Regresión",**cons("mensajes-modulos.log","node verificar_hu19_r2_mensajes.mjs",12)),
 e(28,K,"DEF-253: la ventana del límite, con el mismo texto que ahora usa la API","CP-1118",**img("EV-CP-1118-B_limite-error_laptop.png")),
 e(29,K,"DEF-265: la pantalla dice 500 KB y el mensaje de la API, 500,000 bytes","CP-1163","Fallido",**img("EV-CP-1163-C_api_laptop.png",8)),
 e(30,K,"DEF-266: el límite de 5 GB aparece repetido en bytes (iPhone emulado)","CP-1163","Fallido",**img("EV-CP-1118-C_materiales_iphone.png",8)),
 e(31,K,"DEF-266 con un límite de 0.5 MB","CP-1163","Fallido",**img("EV-CP-1163-B_pantalla_laptop.png"))]
EVC={"CP-1117":"EV-APO516-19","CP-1118":"EV-APO516-16, 19, 28","CP-1114":"EV-APO516-18, 21","CP-151":"EV-APO516-17, 18"}
cs=copy.deepcopy(d["casos"])
for c in cs:
 c["evidencia"]=EVC.get(c["id"],"EV-APO516-18")
 if c["id"]=="CP-1118": c.update(resultado="Aprobado",defecto="DEF-253 (cerrado)",observado=O253+" 13 de 13 valores.")
 if c["id"]=="CP-151": c["observado"]="Se cumple en los 4 límites, todos mayores de 1 MB."
N163={"id":"CP-1163","criterio":"CA-04","caso":"Límite menor de 1 MB: comparar el mensaje de la API y el de la pantalla","observado":"La API responde en bytes (DEF-265) y la pantalla repite el límite en bytes (DEF-266).","evidencia":"EV-APO516-17, 20, 29 a 31","defecto":"DEF-265, DEF-266","resultado":"Fallido"}
cs.append(N163)
crits=copy.deepcopy(d["criterios"]);crits[3].update(casos="CP-151, CP-152, CP-1118, CP-1163",esperado="Los mensajes del límite están en español y en la unidad de la pantalla",observado="ANTES: un límite decimal o de texto respondía en bytes.\n\nAHORA: eso está corregido. Falla el mensaje de archivo muy grande cuando el límite es menor de 1 MB, y la pantalla repite el límite en bytes.",justificacion="DEF-253 cerrado; DEF-265 y DEF-266 abiertos",veredicto="Fallido")
docs=copy.deepcopy(d["documentos"]);L={(l["archivo"].split("/")[0][:2],l["hoja"]):l for l in docs["libros"]}
filas=L[("02","Casos de Prueba")]["filas"];porid={c["id"]:c for c in cs};base=copy.deepcopy(next(x for x in filas if x["ID"]=="CP-1118"))
filas.append({**base,"ID":"CP-1163","Pasos":N163["caso"],"Resultado esperado":D[0]["esp"],"Test automatizado":"api.mjs, pequeno.spec.cjs"})
for x in filas:
 c=porid[x["ID"]];x.update({"Resultado obtenido":c["observado"],"Estado":c["resultado"],"Defecto":c["defecto"],"Evidencia":c["evidencia"],"Fecha":F,"Commit probado":C,"Datos de prueba":"qa/apollo/scripts/apo516_r2"})
for x in L[("02","Regresión")]["filas"]: x.update({"Resultado regresión":"Aprobado","Fecha":F})
arch=lambda x:next(x[k] for k in("html","consola","imagen") if k in x)[3:]
L[("03","Registro")]["filas"]=[{"ID evidencia":x["id"],"Caso":x["casos"],"Historia":"APO-516","Tipo":"Captura" if "imagen" in x else "Reporte","Qué muestra":x["titulo"],"Nombre de archivo":arch(x).split("/")[-1],"Ubicación":arch(x),"Capturado por":Q,"Fecha y hora (Lima)":F,"Commit probado":C,"Estado":"Vigente","Resultado del caso":x["resultado"]} for x in ev]
df=L[("04","Defectos")]["filas"];df[0].update({"Estado":"Cerrado","Comentarios / resolución":f"Corregido en d12dadcc (PR 140). Verificado en dev {C} el {F}: 13 de 13 valores sin «bytes» (EV-APO516-16)."})
df+=[{"ID":x["id"],"Título":x["t"],"Historia":"APO-516","Requisito":"RQ-260","Caso":"CP-1163","Severidad":"Baja","Prioridad":"Media","Ambiente":f"Local · dev @ {C}","Pasos para reproducir":x["rep"],"Resultado esperado":x["esp"],"Resultado obtenido":x["obs"],"Evidencia":"EV-APO516-17, 20, 29" if i==0 else "EV-APO516-20, 30, 31","Reportado por":Q,"Fecha reporte":F,"Estado":"Abierto","Comentarios / resolución":x["jus"]+" Solución: "+x["sol"]} for i,x in enumerate(D)]
L[("04","Historial de rondas")]["filas"]=[{"Ronda":"Ronda 2","Historia":"APO-516","Fecha":F,"Commit probado":C,"Casos ejecutados":"12","Aprobados":"11","Fallidos":"1","Bloqueados":"0","Defectos nuevos":"2","Defectos cerrados":"1","Observaciones nuevas":"0","Evidencias":"EV-APO516-15 a 31","Comentario":"NO APTO; DEF-253 cerrado, DEF-265 y DEF-266 abiertos."}]
for x in L[("05","RTM")]["filas"]:
 if x["ID Requisito"]=="RQ-260": x.update({"Casos que lo cubren":crits[3]["casos"],"Estado de ejecución":"Fallido","Defectos":"DEF-253 (cerrado), DEF-265 y DEF-266 (abiertos)"})
L[("05","Historias")]["filas"][0].update({"Por qué no pasa":"DEF-265 y DEF-266 abiertos","Código en dev":f"Sí ({C})"})
d.update({"ronda":2,"fecha":F,"version":"1.1","commit":C,"integracion":"Integrado en dev (d12dadcc, PR 140).",
 "resumen":"<b>No aprueba, por dos mensajes del límite de tamaño.</b> El defecto de la ronda 1 (DEF-253) está corregido. Al probar límites menores de 1 MB aparecieron dos mensajes que todavía hablan de bytes. Los otros tres criterios se cumplen. Hay 2 defectos abiertos, de severidad baja.",
 "hallazgos_veredicto":[{"hallazgo":f"{x['id']} · {x['t']}","esperado":x["esp"],"observado":x["obs"],"veredicto":"Fallido","justificacion":x["jus"]} for x in D]+[{"hallazgo":"DEF-253 · Un mensaje del límite hablaba en bytes","esperado":"Usar MB o GB, como la pantalla","observado":"ANTES: un límite decimal o de texto respondía en bytes (3 de 3).\n\nAHORA: 13 de 13 valores inválidos responden en español y sin bytes.","veredicto":"Cerrado","tono":"ok","justificacion":"Corregido en d12dadcc, en dev. Se repitió con los mismos pasos (CP-1118)."}],
 "defectos_detalle":[{"id":x["id"],"subtarea":"APO-516","caso":"CP-1163","titulo":x["t"],"severidad":"Baja","esperado":x["esp"],"observado":x["obs"],"veredicto":"Abierto","justificacion":f"{x['jus']} Causa: {x['causa']} Solución: {x['sol']}"} for x in D],
 "subtareas":[{"clave":"APO-516","tarea":T,"pasa":"No pasa","estado":"En curso","estado_actual":"Listo para QA","fundamento":"DEF-265 y DEF-266 (CP-1163). DEF-253 cerrado; los otros 11 casos pasan."}],"criterios":crits,"casos":cs,"evidencias":ev,
 "ciclo":[{"tipo":"Smoke","alcance":"Compilación de API y web, arranque, inicio de sesión con 4 roles y consulta del límite. Sin migraciones ni dependencias nuevas.","comando":"turbo build · node smoke.mjs","evidencia":"EV-APO516-15","resultado":"Pasa"},
  {"tipo":"Sanity","alcance":"Guardar un límite de 5 GB y rechazar uno decimal.","comando":"node smoke.mjs","evidencia":"EV-APO516-15","resultado":"Pasa"},
  {"tipo":"Re-testing","alcance":"DEF-253 con los mismos pasos y 13 valores inválidos.","comando":"node api.mjs","evidencia":"EV-APO516-16, 28","resultado":"Pasa"},
  {"tipo":"Pruebas del ticket","alcance":"Caso nuevo CP-1163, límites menores de 1 MB: falla en la API (3 de 3) y en pantalla (6 de 6).","comando":"node api.mjs · Playwright","evidencia":"EV-APO516-17, 20, 29 a 31","resultado":"No pasa"},
  {"tipo":"Regresión","alcance":"Corta. Los otros casos de APO-516, con PPT y PPTX reales; HU-19 160/160; HU-18 50/50; otros módulos 11/11. Suites, lint y aislamiento: cubiertos por el CI al integrar en dev.","comando":"scripts QA de HU-18 y HU-19 · Playwright","evidencia":"EV-APO516-18, 19, 21 a 27","resultado":"Pasa"}],
 "observaciones":[],"pendientes":[{"pendiente":"Corregir DEF-265 y DEF-266 e integrarlos en dev; después, retest.","responsable":"Dev","bloquea":"Sí"}],"_pruebas_dev":PD,
 "_escapes_pre_qa":[{"def":x["id"],"dio_por_bueno":"CA-04, límite en español y en la unidad de la pantalla","falto":y,"regla_nueva":z} for x,y,z in zip(D,["Límites menores de 1 MB en el mensaje 413","Leer el mensaje de la pantalla de materiales"],["Sí: al corregir un texto, buscar los demás mensajes del mismo dato","La misma"])],
 "_estado":{"ronda":2,"fecha":F,"commit":C,"estado":"NO APTO","falta":"Retest de DEF-265 y DEF-266 (CP-1163, CP-151). Documentos 01-06 al cierre del sprint. Siguientes: CP-1164, DEF-267, OBS-185, RG-364, RQ-267, EV-APO516-32."},"documentos":docs})
d["usabilidad"][1].update(pantalla="Materiales",observado="Con un límite de 0.5 MB, la pantalla dice KB y el mensaje de la API, bytes. Al rechazar un archivo, la pantalla repite el límite en bytes.",registro="DEF-265, DEF-266")
d["metricas"].update({"casos_disenados":12,"casos_ejecutados":12,"casos_aprobados":11,"casos_fallidos":1,"defectos_producto":3,"defectos_abiertos":2,"defectos_bloqueantes":2,"defectos_num":2,"defectos_texto":"defectos abiertos (DEF-253 cerrado)","automatizadas_aprobadas":A+15,"automatizadas_fallidas":9,"automatizadas_detalle":f"API {A}/{N}; pantalla 15/21. Los 9 fallos son de DEF-265 y DEF-266. Aparte, regresión 221/221."})
d["conclusion"]["texto"]="<b>NO APTO.</b> DEF-253 está corregido y 11 de 12 casos pasan. Falta que la API diga los límites menores de 1 MB en KB, como la pantalla, y que la pantalla deje de repetir el límite en bytes."
json.dump(d,open(W+"APO-516_HU-19_R2_datos.json","w",encoding="utf8",newline="\n"),ensure_ascii=False,indent=1)
fc="\n".join(f"| {c['criterio']} · {c['nombre']} | "+(f"✅ Sí | Nada. No romperlo: {c['casos']}" if c["veredicto"]=="Aprobado" else "❌ No (DEF-265, DEF-266) | Que todos los mensajes del límite, de la API y de la pantalla, digan el tamaño una sola vez y en la misma unidad, con límites de KB, MB y GB")+" |" for c in crits)
t=f"""❌ QA APO-516 · Ronda 2 (retest) · NO APTO

Commit probado: dev {C} · Fecha: {F} · Evidencia: informe PDF adjunto

1. Por qué no pasa

| Hallazgo | Esperado | Observado | Veredicto | Justificación |
|---|---|---|---|---|
"""+"\n".join(f"| {x['id']} · {x['t']} | {x['esp']} | {x['obs']} | ❌ Abierto | {x['jus']} |" for x in D)+f"""
| DEF-253 · Un mensaje del límite hablaba en bytes | Usar MB o GB, como la pantalla | 13 de 13 valores inválidos responden en español y sin bytes | ✅ Cerrado | Corregido en d12dadcc. Se repitió con los mismos pasos (CP-1118) |

2. Qué corregir

| Defecto | Cómo reproducirlo | Causa y dónde | Qué debe lograr el arreglo |
|---|---|---|---|
"""+"\n".join(f"| {x['id']} · APO-516 | {x['rep']} ({x['veces']}) | {x['causa']} | {x['sol']} |" for x in D)+f"""

3. Criterios de aceptación

| Criterio | ¿Cumple? | Qué falta para cumplirlo |
|---|---|---|
{fc}

4. Pruebas que debe traer el arreglo

| # | Cubre | Tipo | Archivo | Qué debe comprobar | Datos y variantes |
|---|---|---|---|---|---|
"""+"\n".join(f"| {i} | {p['def']} · {p['ca']} | {p['tipo']} | {p['archivo']} | {p['comprueba']} | {p['datos']} |" for i,p in enumerate(PD,1))+f"""

Antes de pasarlo a «Listo para QA»

| Paso | Listo cuando |
|---|---|
| Pruebas nuevas | Fallan sin el arreglo y pasan con él |
| Suites del módulo | `pnpm --filter api test` y `pnpm --filter client test` en verde |
| Prueba a mano | Los pasos de la tabla 2 ya no reproducen el fallo |
| Pre-QA | `/pre-qa APO-516` termina en «LISTO PARA QA» y su comentario está en el ticket |
| Integración | El arreglo y sus pruebas están en dev, con la CI en verde |

5. Pruebas de QA en esta ronda

| Pruebas | Resultado |
|---|---|
| Pre-QA del dev (citado) | ✅ Válido · 52 pruebas unitarias |
| Smoke | ✅ Pasa |
| Sanity | ✅ Pasa |
| Re-testing | DEF-253: ✅ corregido |
| Casos funcionales | 11/12 · 1 fallido (CP-1163, nuevo) |
| API del ticket | {A}/{N} · 3 fallidas (DEF-265) |
| Pantalla, casos de la ronda 1 | Laptop 5/5 ✅ · Android emulado 5/5 ✅ · iPhone emulado 5/5 ✅ |
| Pantalla, límite de 0.5 MB | 0/6 · falla en los 3 dispositivos (DEF-265, DEF-266) |
| Mensajes en inglés | ✅ Ninguno en 2789 envíos inválidos |
| Regresión corta | HU-19 160/160 ✅ · HU-18 50/50 ✅ · otros módulos 11/11 ✅ |

6. Subtareas

| Subtarea | ¿Pasa? | Estado propuesto |
|---|---|---|
| APO-516 · Mensajes en español y rango en PPT | ❌ No pasa (DEF-265, DEF-266) | En curso |

En la próxima ronda QA repite CP-151, CP-1118 y CP-1163, y la regresión de lo que toque el arreglo.
Informe: INFORME_QA_{d['nombre_ticket']}_v1.1_NO_APTO.pdf
Creado por Elliot_QA | Aseguramiento de Calidad
"""
open(W+"APO-516_HU-19_R2_consolidado.md","w",encoding="utf8",newline="\n").write(t);print("listo",A,N)
