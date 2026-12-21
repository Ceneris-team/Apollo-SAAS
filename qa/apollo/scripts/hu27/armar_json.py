# Arma qa/apollo/_trabajo/APO-128_HU-27_R1_datos.json (ronda 1 de HU-27).
import json, pathlib
raiz = pathlib.Path(__file__).resolve().parents[2]
EVR = '../03_Evidencias/HU27/R1-3bc98ea/'
F = '21/12/2026'; SHA = '3bc98ea'
SUBS = 'APO-129, APO-130, APO-131, APO-558'

defectos = [
  dict(id='DEF-187', sev='Media', sub='APO-129, APO-130', caso='CP-907, CP-908',
       titulo='Fallo de la IA al generar un escenario termina en HTTP 500 genérico',
       esperado='Si la IA no logra un escenario válido o el proveedor falla, la API responde un error controlado (502/503) y la pantalla dice que la IA no generó un escenario válido y qué hacer.',
       observado='Con 1 o 5 opciones, o una opción sin consecuencia, en los dos intentos: HTTP 500 «Ocurrió un error interno. Intenta nuevamente.». Lo mismo si Bedrock responde 500. No se guarda nada (correcto). Log: ErrorGeneracionInvalida e InternalServerException sin capturar.',
       just='juegos.service.ts generarEscenario no captura ErrorGeneracionInvalida ni el error del proveedor. Capturarlos y responder 502 con mensaje en español (como paquete-ia.service). Media. Bloquea el cierre (EV-HU27-R1-03, 14).'),
  dict(id='DEF-188', sev='Alta', sub='APO-131', caso='CP-915',
       titulo='Generar escenario reemplaza el escenario editado sin pedir confirmación',
       esperado='Antes de reemplazar un escenario ya editado o guardado, la pantalla pide confirmación (U3); si el usuario cancela, conserva lo que tenía.',
       observado='Con un borrador editado a mano y guardado, «Generar escenario con IA» lo sobrescribe en la base y en pantalla sin ningún aviso (0 diálogos). El texto «QA UI: texto escrito a mano…» se perdió.',
       just='JuegoAutorPage.generarEscenario y JuegosService.guardar actualizan el DRAFT activo sin confirmar. Agregar confirmación cuando exista juego o revisión. Alta: pérdida de trabajo sin aviso ni rodeo. Bloquea el cierre (EV-HU27-R1-13).'),
  dict(id='DEF-189', sev='Media', sub='APO-131', caso='CP-918',
       titulo='La consecuencia editada de la opción correcta no se refleja en la vista previa',
       esperado='CA-02: al editar una consecuencia y guardar, el cambio se ve en la vista previa, sea la opción correcta o no.',
       observado='Se editaron las consecuencias de la opción 1 (correcta) y de la 2 y se guardó. En la vista previa solo aparece, en el resultado final, la consecuencia de la opción incorrecta elegida. La de la opción correcta no se muestra en ningún momento.',
       just='seleccionGame.review solo devuelve las respuestas falladas y la pública quita consecuencia; las decisiones correctas nunca muestran su consecuencia. Incumple CA-02 y el objetivo de entrenar con consecuencias. Media. Bloquea el cierre (EV-HU27-R1-12).'),
  dict(id='DEF-190', sev='Media', sub='APO-131', caso='CP-921',
       titulo='SUPERADMIN ve «Generar escenario con IA» y recibe «Forbidden» en inglés',
       esperado='Si SUPERADMIN no puede generar, el botón no se muestra; si puede, genera. En cualquier caso, mensajes en español.',
       observado='En /superadmin/…/juego el panel de generación se muestra. Al pulsar, la API responde 403 y la pantalla muestra «Forbidden».',
       just='@Roles del controlador incluye SUPERADMIN, pero generarEscenario llama a filtroCapacitacion, que lanza ForbiddenException sin mensaje. Ocultar el panel para SUPERADMIN o permitirlo, con mensaje en español. Media (rodeo: editar a mano). Bloquea el cierre (EV-HU27-R1-15).'),
]

casos = [
  ('CP-906','CA1','Generación válida desde la API con proveedor simulado','HTTP 201, borrador DRAFT decision_scenario: 2 situaciones, 3 opciones por situación, 3/3 opciones con consecuencia. Guardado en juegos_revisiones.','EV-HU27-R1-03','','Aprobado'),
  ('CP-907','CA1','La IA devuelve 1 o 5 opciones, o falla el proveedor','Reintenta una vez con correcciones (2 llamadas) y no guarda nada. Cuando el segundo intento también falla: HTTP 500 «Ocurrió un error interno». Si el reintento es válido, guarda (201).','EV-HU27-R1-03, EV-HU27-R1-14','DEF-187','Fallido'),
  ('CP-908','CA1','Opción sin consecuencia en la salida de la IA','Se rechaza y no se guarda, pero responde HTTP 500 genérico.','EV-HU27-R1-03','DEF-187','Fallido'),
  ('CP-909','Detalle','Ruteo al modelo de escenarios y registro de costo','La petición a Bedrock usa AI_GATEWAY_SCENARIO_MODEL_ID; usos_ia_modelo registra GENERAR_ESCENARIO, el modelo de escenario y su precio (0.0126 USD). Sin la variable, usa el modelo base sin aviso.','EV-HU27-R1-03, EV-HU27-R1-04','','Aprobado'),
  ('CP-910','CA1','Validación del tema','Vacío, solo espacios, 1001 caracteres, número o sin tema → 400 «Describe el escenario con entre 1 y 1000 caracteres.». 1000 caracteres → 201.','EV-HU27-R1-03','','Aprobado'),
  ('CP-911','CA1','Generar desde la pantalla','El botón está deshabilitado sin tema y con solo espacios; muestra «Generando escenario…» deshabilitado; aviso «Escenario generado» y editor con opciones, consecuencias y situaciones.','EV-HU27-R1-06, EV-HU27-R1-10','','Aprobado'),
  ('CP-912','CA2','Editar situación y opción, guardar y ver la vista previa','La situación y la opción editadas se ven en la vista previa. La vista previa está deshabilitada mientras hay cambios sin guardar.','EV-HU27-R1-06, EV-HU27-R1-11','','Aprobado'),
  ('CP-913','CA2','Guardar con consecuencia o situación vacía','400 «data.opciones.1.consecuencia · Cada opción del escenario debe tener una consecuencia.» y «data.items.0.texto · El texto es obligatorio.».','EV-HU27-R1-03','','Aprobado'),
  ('CP-914','CA2','Generar con la revisión en IN_REVIEW','409 «La revisión ya está en revisión o fue publicada.»; el contenido no cambia (md5 igual).','EV-HU27-R1-03','','Aprobado'),
  ('CP-915','CA1','Generar sobre un escenario editado','Reemplaza el borrador editado y guardado sin pedir confirmación.','EV-HU27-R1-06, EV-HU27-R1-13','DEF-188','Fallido'),
  ('CP-916','Transversal','Sesión, rol, autoría y aislamiento entre empresas','Sin sesión 401; TRABAJADOR 403; admin de B sobre una cápsula de A 404; supervisor no autor 404; admin de A 201. La cápsula de B queda intacta.','EV-HU27-R1-03','','Aprobado'),
  ('CP-917','CA1','Proveedor sin configurar','503 «La generación con IA no está configurada…», sin llamada al proveedor, sin borrador ni consumo.','EV-HU27-R1-05','','Aprobado'),
  ('CP-918','CA2','Consecuencias editadas en la vista previa','Solo se ve la consecuencia de la opción incorrecta elegida, en el resultado final; la consecuencia editada de la opción correcta no aparece.','EV-HU27-R1-12','DEF-189','Fallido'),
  ('CP-919','CA1/CA2','Usabilidad a 375 px, axe y teclado','Sin desborde horizontal a 375 px; axe WCAG 2 A/AA sin violaciones; Tab lleva del tema al botón Generar.','EV-HU27-R1-06, EV-HU27-R1-16','','Aprobado'),
  ('CP-920','Detalle','Generación real con Claude Sonnet','No ejecutado: en local no hay Bedrock ni Sonnet, y Renzo confirmó (21/12) que la configuración de Sonnet aún no está hecha. No se prueba en producción.','—','','Bloqueado'),
  ('CP-921','Transversal','SUPERADMIN intenta generar','El panel se muestra; al pulsar, la API responde 403 y la pantalla muestra «Forbidden».','EV-HU27-R1-03, EV-HU27-R1-15','DEF-190','Fallido'),
]

ev = [
  ('Reportes de las herramientas','EV-HU27-R1-01','Smoke: build con caché de schemas, api y client (6/6, 4 en caché); web 200, API 200, login de supervisor y editor de juego','Smoke','Pasa',dict(consola=EVR+'smoke-build.log',comando='pnpm turbo run build --filter=api --filter=client --filter=@apollo/schemas',lineas=8)),
  ('Reportes de las herramientas','EV-HU27-R1-02','Migraciones desde cero en apollo_hu27_qa, segunda ejecución sin pendientes','CP-906','Pasa',dict(consola=EVR+'migraciones.log',comando='prisma migrate deploy ×2 · migrate status',lineas=16)),
  ('Reportes de las herramientas','EV-HU27-R1-03','API real con Bedrock simulado: 13 pruebas, 9 pasan, 4 fallan (DEF-187)','CP-906 a CP-916, CP-921','4 fallidas',dict(consola=EVR+'api-hu27.log',comando='node --test api-hu27.cjs',lineas=60)),
  ('Reportes de las herramientas','EV-HU27-R1-04','Sin AI_GATEWAY_SCENARIO_MODEL_ID: cae al modelo base','CP-909','Pasa',dict(consola=EVR+'api-hu27-sin-modelo-escenario.log',comando='FASE=sin_escenario node --test api-hu27.cjs',lineas=6)),
  ('Reportes de las herramientas','EV-HU27-R1-05','Sin proveedor IA: 503 en español, sin borrador ni consumo','CP-917','Pasa',dict(consola=EVR+'api-hu27-sin-ia.log',comando='FASE=sin_ia node --test api-hu27.cjs',lineas=6)),
  ('Reportes de las herramientas','EV-HU27-R1-06','App real con Playwright (Edge): generar, editar, vista previa, sobrescribir, error, 375 px, axe, teclado','CP-911, 912, 915, 918, 919','4 fallos',dict(consola=EVR+'ui-hu27.log',comando='node ui-hu27.cjs',lineas=20)),
  ('Reportes de las herramientas','EV-HU27-R1-07','Regresión por impacto API: juegos, ai-gateway, cápsulas y matriz de autorización, 765/765','Regresión','Pasa',dict(html=EVR+'jest-stare-impacto/index.html',ancho_px=1300,max_partes=1)),
  ('Reportes de las herramientas','EV-HU27-R1-08','Esquemas: node --test 35/35, incluye el contrato HU-27','CP-906 a CP-908','Pasa',dict(consola=EVR+'schemas-node-test.log',comando='pnpm --filter @apollo/schemas test',lineas=12,desde='ℹ tests')),
  ('Reportes de las herramientas','EV-HU27-R1-09','Cliente: Vitest de juegos 52/52 (editor, motor, escenario)','Regresión','Pasa',dict(consola=EVR+'vitest-client-juegos.log',comando='vitest run src/features/player/juegos',lineas=6)),
  ('Capturas de la app','EV-HU27-R1-10','Escenario generado: opciones con consecuencia y situaciones editables (1366 px)','CP-906, CP-911','Pasa',dict(imagen=EVR+'ui-02-escenario-generado.png',alto_cm=9.4,recorte=[190,100,990,920])),
  ('Capturas de la app','EV-HU27-R1-11','Situación, opción y consecuencias editadas y guardadas','CP-912','Pasa',dict(imagen=EVR+'ui-03-editado-guardado.png',alto_cm=9.4,recorte=[190,620,990,700])),
  ('Capturas de la app','EV-HU27-R1-12','DEF-189: el resultado de la vista previa solo muestra la consecuencia de la opción fallada','CP-918','Fallido',dict(imagen=EVR+'cp918-4-tras-correcta.png',alto_cm=9.4)),
  ('Capturas de la app','EV-HU27-R1-13','DEF-188: tras generar «Segundo escenario», la situación 1 editada a mano («QA UI: texto escrito a mano…») quedó reemplazada sin aviso','CP-915','Fallido',dict(imagen=EVR+'ui-07-sobrescrito-sin-aviso.png',alto_cm=4,recorte=[190,1120,990,150])),
  ('Capturas de la app','EV-HU27-R1-14','DEF-187: «Ocurrió un error interno. Intenta nuevamente.» cuando la IA falla','CP-907','Fallido',dict(imagen=EVR+'ui-08-error-ia.png',alto_cm=6,recorte=[190,60,990,330])),
  ('Capturas de la app','EV-HU27-R1-15','DEF-190: SUPERADMIN recibe «Forbidden»','CP-921','Fallido',dict(imagen=EVR+'ui-10-superadmin-forbidden.png',alto_cm=6,recorte=[190,60,990,330])),
  ('Capturas de la app','EV-HU27-R1-16','Editor a 375 px sin desborde horizontal','CP-919','Pasa',dict(imagen=EVR+'ui-09-movil-375.png',alto_cm=9.4)),
  ('Reportes de las herramientas','EV-HU27-R1-17','Regresión base del mismo commit 3bc98ea (HU-23 R2): RLS 28/28','Regresión','Pasa',dict(consola='../03_Evidencias/HU23/R2-3bc98ea/regresion-rls.log',comando='pnpm --filter api test:rls',lineas=12)),
]
evidencias = [dict(grupo=g, id=i, titulo=t, casos=c, subtareas=SUBS, resultado=r, **x) for g,i,t,c,r,x in ev]

hv = [dict(hallazgo=f"{d['id']} · {d['titulo']}", esperado=d['esperado'], observado=d['observado'], veredicto='❌ Fallido', justificacion=d['just']) for d in defectos]
hv.append(dict(hallazgo='Impedimento · Generación real con Claude Sonnet (CP-920)', esperado='Generar con el modelo Sonnet configurado y comprobar en usos_ia_modelo que se usó Sonnet.',
  observado='En local no hay Bedrock ni credenciales. Con un proveedor simulado se comprobó que la generación va a AI_GATEWAY_SCENARIO_MODEL_ID. Si esa variable no está definida, se usa el modelo base sin aviso.',
  veredicto='⏸ Bloqueado', justificacion='Renzo confirmó el 21/12/2026 que la configuración de Sonnet aún no está hecha. Falta: definir AI_GATEWAY_SCENARIO_MODEL_ID (Sonnet) en QA y producción, desplegar HU-27 en QA y dar la URL a QA. No se prueba en producción. Criterio QA: si falta la variable, registrar una advertencia.'))
hv.append(dict(hallazgo='OBS-145 · Commit sin referencia a HU-27', esperado='El commit que integra HU-27 cita la historia.', observado='HU-27 llegó a dev en 1c44198 «feat: complete sprint HU and HT updates» (55 archivos, varias HU); la rama feature/hu27-escenarios no se integró.',
  veredicto='⚠️ Observación', justificacion='Pasa la prueba de la OBS: no afecta CA-01 ni CA-02, solo la trazabilidad. Tarea técnica de proceso; no bloquea.'))

subtareas = [
  dict(clave='APO-129', tarea='Diseñar el prompt de escenarios de decisión', pasa='No pasa', estado='En curso', estado_actual='Por hacer', fundamento='El prompt genera escenarios válidos (CP-906), pero cuando la salida es inválida responde 500 (DEF-187).'),
  dict(clave='APO-130', tarea='Validar el esquema JSON del escenario', pasa='Pasa', estado='Listo', estado_actual='Por hacer', fundamento='Exige de 2 a 4 opciones y una consecuencia por opción (CP-906, 908, 913; 35/35 schemas). El 500 de DEF-187 está en el servicio, no en el esquema.'),
  dict(clave='APO-131', tarea='Construir editor de escenarios', pasa='No pasa', estado='En curso', estado_actual='Por hacer', fundamento='Edición, guardado y vista previa de situación y opción OK (CP-911 a 914). Fallan DEF-188, DEF-189 y DEF-190.'),
  dict(clave='APO-558', tarea='Revisar CA, criterio de terminado y registrar evidencias', pasa='No pasa', estado='En curso', estado_actual='Por hacer', fundamento='CA-02 incumplido (DEF-189); la evidencia del dev es de datos demo, sin generación real.'),
  dict(clave='APO-132', tarea='Pruebas QA de los criterios de aceptación de HU-27', pasa='Pendiente', estado='Bloqueado', estado_actual='Por hacer', fundamento='Ronda 1 NO APTO. Retest cuando DEF-187 a DEF-190 estén en dev y haya URL de QA con Sonnet (CP-920).'),
]

criterios = [
  dict(criterio='CA-01', nombre='Escenario generado con situación, 2 a 4 opciones por paso y una consecuencia por opción', casos='CP-906 a CP-911, CP-915, CP-917, CP-920',
       esperado='Al terminar la IA, el escenario tiene situación, de 2 a 4 opciones por paso y una consecuencia por opción.',
       observado='Con salida válida se cumple (CP-906, 911) y lo inválido no se guarda. Pero los fallos de la IA terminan en 500 genérico (DEF-187), generar reemplaza sin aviso (DEF-188) y Sonnet real queda pendiente (CP-920).',
       justificacion='DEF-187 y DEF-188 abiertos; CP-920 bloqueado.', veredicto='Fallido'),
  dict(criterio='CA-02', nombre='Editar situación, opción o consecuencia y ver los cambios en la vista previa', casos='CP-912, CP-913, CP-914, CP-918',
       esperado='Al editar una situación, opción o consecuencia y guardar, los cambios se reflejan en la vista previa.',
       observado='La situación y la opción editadas se ven. La consecuencia de la opción correcta editada no se ve nunca; la de una opción incorrecta, solo en el resumen final si se elige.',
       justificacion='DEF-189 abierto.', veredicto='Fallido'),
  dict(criterio='Transversal', nombre='Seguridad y aislamiento', casos='CP-916, CP-921',
       esperado='Solo admin y supervisor autor de su empresa generan; otra empresa no ve la cápsula; mensajes en español.',
       observado='Aislamiento y roles correctos (401/403/404). SUPERADMIN ve el botón y recibe «Forbidden» (DEF-190).',
       justificacion='Sin fuga entre empresas. DEF-190 abierto.', veredicto='Fallido'),
]

ciclo = [
  dict(tipo='Smoke', alcance='rápido sobre 3bc98ea: sin cambios en el lockfile; build con caché (4/6 en caché); migraciones desde cero en base propia; web 200, API 200, login de supervisor y editor de juego.', comando='pnpm turbo run build --filter=api --filter=client --filter=@apollo/schemas · prisma migrate deploy · HTTP/login', evidencia='EV-HU27-R1-01, 02, 06', resultado='Pasa'),
  dict(tipo='Regresión', alcance='impacto: API juegos/ai-gateway/cápsulas/autorización 765/765, schemas 35/35, cliente juegos 52/52. Base del mismo commit citada de HU-23 R2: API 561/561, cliente 230/230, RLS 28/28.', comando='jest --json · pnpm --filter @apollo/schemas test · vitest run · test:rls', evidencia='EV-HU27-R1-07, 08, 09, 17', resultado='Pasa'),
]

usabilidad = [
  dict(pantalla='Configurar juego', punto='U3 · Confirmación', observado='«Generar escenario con IA» reemplaza el escenario editado sin preguntar.', esperado='Confirmar antes de reemplazar y permitir cancelar.', registro='DEF-188', nivel='Alto'),
  dict(pantalla='Configurar juego (SUPERADMIN)', punto='U1 · Mensajes', observado='Muestra «Forbidden».', esperado='Mensaje en español, u ocultar la acción.', registro='DEF-190', nivel='Alto'),
  dict(pantalla='Configurar juego', punto='U1 · Mensajes', observado='«Ocurrió un error interno. Intenta nuevamente.» cuando la IA no genera un escenario válido.', esperado='Decir que la IA no logró un escenario válido y sugerir reintentar o ajustar el tema.', registro='DEF-187', nivel='Medio'),
  dict(pantalla='Vista previa', punto='U2 · Aviso de lo que pasó', observado='Tras una decisión correcta no se muestra su consecuencia.', esperado='Mostrar la consecuencia de cada decisión.', registro='DEF-189', nivel='Medio'),
]

def fila_cp(c):
  i,ca,n,obs,evi,de,r = c
  return {'ID':i,'Historia':'APO-128','Requisito':ca,'Tipo':'API/E2E/Funcional','Prioridad':'Alta' if de else 'Media','Rol / usuario':'Supervisor / Admin empresa','Precondición':'Base apollo_hu27_qa, API 3127 y Bedrock simulado','Pasos':n,'Datos de prueba':'Fixture 2727…','Resultado esperado':'Según CA','Resultado obtenido':obs,'Estado':r,'Defecto':de,'Evidencia':evi,'Ejecutado por':'Elliot_QA','Fecha':F,'Test automatizado':'qa/apollo/_local/hu27','Entorno':'Local QA','Commit probado':SHA}

d = dict(
  proyecto='APOLLO', proyecto_nombre='Apollo SaaS', alcance='qa', tablero='APO', clave='APO-128', hu='HU-27',
  titulo='Generar escenarios de decisión («¿qué harías?»)', nombre_ticket='Generar escenarios de decisión',
  subtarea_qa='APO-132', modulo='escenarios', ronda=1, sprint='APO Sprint 2', nivel='Estándar', fecha=F, version='1.0',
  rama='dev', commit=SHA, integracion='origin/dev 3bc98ea, 18/12/2026 (HU-27 por 1c44198, 17/12/2026)',
  ambiente='Local QA: PostgreSQL con RLS, API y cliente reales; proveedor Bedrock simulado (HTTP/2, 4599). Sin Sonnet real.',
  veredicto='NO APTO', sello='Creado por Elliot_QA | Aseguramiento de Calidad', responsable_qa='Elliot_QA',
  resumen='La generación válida y la edición de situación y opción funcionan. Siguen abiertos 4 defectos: error 500 cuando la IA falla, reemplazo sin aviso, la consecuencia correcta no se ve en la vista previa y «Forbidden» para SUPERADMIN. Sonnet real pendiente.',
  hallazgos_veredicto=hv,
  defectos_detalle=[dict(id=x['id'], subtarea=x['sub'], caso=x['caso'], titulo=x['titulo'], esperado=x['esperado'], observado=x['observado'], veredicto='❌ Abierto', justificacion=x['just']) for x in defectos],
  metricas=dict(casos_disenados=16, casos_ejecutados=15, casos_aprobados=10, casos_fallidos=5, casos_bloqueados=1, casos_pendientes=0, casos_inestables=0, casos_parciales=0,
    defectos_producto=4, defectos_abiertos=4, defectos_bloqueantes=4, defectos_sin_integrar=0, automatizadas_aprobadas=867, automatizadas_fallidas=8,
    automatizadas_detalle='765 Jest API por impacto, 35 schemas, 52 Vitest cliente, 15 API HU-27 (11 pasan, 4 fallan) y 8 comprobaciones de pantalla (4 pasan, 4 fallan).',
    rq_total=3, rq_cubiertos=3, rq_aprobados=0, obligatorios_fallidos=2, obligatorios_sin_aprobar=2, observaciones=1, observaciones_abiertas=1, observaciones_po=0),
  subtareas=subtareas, criterios=criterios, ciclo=ciclo, usabilidad=usabilidad, evidencias=evidencias,
  casos=[dict(id=i, criterio=ca, caso=n, observado=o, evidencia=e, defecto=de, resultado=r) for i,ca,n,o,e,de,r in casos],
  observaciones=[dict(id='OBS-145', texto='HU-27 se integró en 1c44198, un commit de varias HU que no la cita; la rama feature/hu27-escenarios quedó sin integrar. Pedir commits por historia.', decide='Dev')],
  pendientes=[
    dict(pendiente='Corregir DEF-187 a DEF-190 e integrarlos en dev.', responsable='Dev', bloquea='Sí'),
    dict(pendiente='Configurar AI_GATEWAY_SCENARIO_MODEL_ID (Sonnet) en QA y producción (Renzo confirmó el 21/12 que falta), desplegar HU-27 en QA y dar la URL a QA para CP-920.', responsable='Renzo / Matías', bloquea='Sí'),
  ],
  conclusion=dict(texto='<b>NO APTO.</b> Con proveedor simulado, la generación válida, el esquema (2 a 4 opciones y consecuencia), la edición de situación y opción, la seguridad y el aislamiento pasan. Fallan CA-01 (DEF-187, DEF-188), CA-02 (DEF-189) y el control de SUPERADMIN (DEF-190). La regresión por impacto pasa (765 + 35 + 52). La generación real con Sonnet queda bloqueada hasta tener la URL de QA.'),
  _estado=dict(ronda=1, fecha=F, estado='NO APTO', falta='DEF-187 a DEF-190; CP-920 con Sonnet real en QA; documentos al cierre del sprint.'),
  documentos=dict(sincronizar_rtm=False, libros=[
    dict(archivo='02_Casos_de_Prueba/Casos_de_Prueba.xlsx', hoja='Casos de Prueba', clave='ID', filas=[fila_cp(c) for c in casos]),
    dict(archivo='03_Evidencias/Registro_de_Evidencias.xlsx', hoja='Registro', clave='ID evidencia', filas=[{'ID evidencia':e['id'],'Caso':e['casos'],'Historia':'APO-128','Tipo':'Captura' if 'imagen' in e else 'Reporte','Qué muestra':e['titulo'],'Nombre de archivo':pathlib.PurePosixPath(e.get('imagen') or e.get('html') or e.get('consola')).name,'Ubicación':(e.get('imagen') or e.get('html') or e.get('consola')).replace('../',''),'Capturado por':'Elliot_QA','Fecha y hora (Lima)':F,'Commit probado':SHA,'Estado':'Registrada','Resultado del caso':e['resultado']} for e in evidencias]),
    dict(archivo='04_Defectos/Registro_de_Defectos.xlsx', hoja='Defectos', clave='ID', filas=[{'ID':x['id'],'Título':x['titulo'],'Historia':'APO-128','Requisito':'CA-01' if x['id'] in ('DEF-187','DEF-188') else ('CA-02' if x['id']=='DEF-189' else 'Transversal'),'Caso':x['caso'],'Severidad':x['sev'],'Ambiente':'Local QA · dev @ 3bc98ea','Resultado esperado':x['esperado'],'Resultado obtenido':x['observado'],'Evidencia':'03_Evidencias/HU27/R1-3bc98ea','Reportado por':'Elliot_QA','Estado':'Abierto','Fecha cierre':'','Comentarios / resolución':x['just']} for x in defectos]),
    dict(archivo='04_Defectos/Registro_de_Defectos.xlsx', hoja='Observaciones', clave='ID', filas=[{'ID':'OBS-145','Historia':'APO-128','Observación':'HU-27 integrada en un commit de varias HU sin referencia (1c44198).','Reportado por':'Elliot_QA','Estado':'Abierta','Responsable':'Dev','Fecha de cierre':''}]),
    dict(archivo='04_Defectos/Registro_de_Defectos.xlsx', hoja='Historial de rondas', clave=None, filas=[{'Ronda':1,'Historia':'APO-128','Fecha':F,'Commit probado':SHA,'Casos ejecutados':15,'Aprobados':10,'Fallidos':5,'Bloqueados':1,'Defectos nuevos':'DEF-187 a DEF-190','Defectos cerrados':'','Observaciones nuevas':'OBS-145','Evidencias':'EV-HU27-R1-01 a 17','Comentario':'NO APTO; Sonnet real pendiente (CP-920).'}]),
  ]),
)
out = raiz / '_trabajo' / 'APO-128_HU-27_R1_datos.json'
out.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding='utf-8')
print(out)
