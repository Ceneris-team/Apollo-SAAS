# Arma qa/apollo/_trabajo/APO-229_HU-50_R1_datos.json (ronda 1 de HU-50).
import json, pathlib
raiz = pathlib.Path(__file__).resolve().parents[2]
EVR = '../03_Evidencias/HU50/R1-3bc98ea/'
F = '21/12/2026'; SHA = '3bc98ea'
SUBS = 'APO-230, APO-231, APO-562'

defectos = [
  dict(id='DEF-191', sev='Media', sub='APO-230, APO-231', caso='CP-926',
       titulo='El trabajador nuevo recibe vencida la capacitación cuyo plazo de la matriz ya pasó',
       esperado='Un trabajador que se registra hoy (alta individual o carga Excel) recibe las capacitaciones de su puesto con un plazo que todavía puede cumplir; no empieza con cursos «Vencidos».',
       observado='Puesto Electricista con «QA HU50 Trabajo eléctrico seguro» y fecha límite 10/12/2026 en la matriz. El trabajador creado el 21/12/2026, por alta (hu50.nuevo.electricista) o por Excel (hu50.xls.ele), lo recibe con fechaLimite 2026-12-10, diasRestantes −11 y urgencia VENCIDA. En pantalla aparece en «Vencidas · Plazo vencido» y en resumen.proximoVencimiento.',
       just='La fecha límite es absoluta por puesto (asignaciones_capacitacion.fecha_limite) y mis-capacitaciones.service la compara con hoy sin tener en cuenta cuándo entró el trabajador (usuarios.creado_en / historial de puesto). Solución propuesta para el dev: para quien entra al puesto después de la fecha límite, no marcarla vencida y darle un plazo propio desde su ingreso (regla de días a definir con el PO). Media: el curso se puede tomar, pero el trabajador nuevo figura como incumplido desde el primer día. Bloquea el cierre (EV-HU50-R1-04, 15).'),
]

casos = [
  ('CP-922','CA1','Alta individual desde la pantalla con puesto «Operario de planta» (2 cursos publicados en la matriz)','El admin crea a hu50.ui.rosa desde «Nuevo usuario»; el trabajador entra, cambia la contraseña temporal y ve en «Mis capacitaciones» «Asignadas a tu puesto: Operario de planta» con Bloqueo y etiquetado y Uso de EPP (fecha límite 31/03/2027 heredada de la matriz).','EV-HU50-R1-05, 10, 11, 12','','Aprobado'),
  ('CP-923','CA1','POST /usuarios y GET /mis-capacitaciones del trabajador nuevo; bordes del alta','201 y, tras el primer ingreso, exactamente los 2 cursos de la matriz del puesto. Sin puesto 400 «Selecciona un puesto»; puesto inactivo 400; puesto de otra empresa 400 «no existe en tu empresa».','EV-HU50-R1-04','','Aprobado'),
  ('CP-924','CA1','Alta con un puesto sin cursos en la matriz (Almacenero)','0 capacitaciones, sinPuesto=false y el puesto «Almacenero» indicado; sin error.','EV-HU50-R1-04','','Aprobado'),
  ('CP-925','CA1','Curso en borrador asignado al puesto y curso publicado sin puesto','Ninguno de los dos aparece al trabajador nuevo; la matriz solo lista cursos publicados.','EV-HU50-R1-04, 09','','Aprobado'),
  ('CP-926','CA1/CA2','Plazo de la matriz ya pasado (10/12/2026) para un trabajador que entra el 21/12/2026','Por alta y por Excel, el curso llega con diasRestantes −11 y urgencia VENCIDA: «Vencidas · Plazo vencido» desde el primer ingreso.','EV-HU50-R1-04, 15','DEF-191','Fallido'),
  ('CP-927','CA1','Alta con rol Supervisor y puesto Mecánico (informativo)','Alta 201; GET /mis-capacitaciones del supervisor responde 403. Acordado: HU-50 aplica solo al rol Trabajador.','EV-HU50-R1-04','','Aprobado'),
  ('CP-928','CA2','Carga Excel desde la plantilla real (pantalla y API)','«Carga terminada»: 6 filas, 4 creados, 2 con error. Cada trabajador creado ve los cursos de su puesto: operarios → Bloqueo y EPP; mecánico → Izaje; electricista → Trabajo eléctrico.','EV-HU50-R1-04, 05, 14','','Aprobado'),
  ('CP-929','CA2','POST /usuarios/carga: resumen y contraseñas cifradas','200: totalFilas 6, creados 4, conError 2. El Excel de contraseñas (cifrado) permite el primer ingreso de cada trabajador.','EV-HU50-R1-04','','Aprobado'),
  ('CP-930','CA2','Excel con filas válidas y con error (puesto inactivo, puesto inexistente)','Las 2 filas con error se informan («está inactivo», «no existe en tu empresa») y no crean usuario; las válidas sí reciben sus cursos.','EV-HU50-R1-04, 14','','Aprobado'),
  ('CP-931','CA2','Puesto y área escritos con otras mayúsculas o sin tilde («operario de PLANTA», «MECANICO»)','Se asocian al puesto correcto y los trabajadores reciben sus cursos.','EV-HU50-R1-04','','Aprobado'),
  ('CP-932','CA2','Excel de 200 filas con el mismo puesto','200 creados en 3,8 s; la muestra (filas 1, 100 y 200) ve los 2 cursos del puesto.','EV-HU50-R1-04','','Aprobado'),
  ('CP-933','Detalle 1','Asignación dinámica: se marca un curso en la matriz después del alta','El almacenero creado antes pasa a ver «QA HU50 Curso sin puesto» en cuanto se marca en la matriz (PUT 200).','EV-HU50-R1-04, 09','','Aprobado'),
  ('CP-934','Transversal','Aislamiento: puesto homónimo «Operario de planta» en la empresa B','El trabajador nuevo de B ve solo el curso de B; el de A no ve el curso de B. test:rls 28/28.','EV-HU50-R1-04, 07','','Aprobado'),
  ('CP-935','Transversal','Usabilidad del alta, el resultado de la carga y «Mis capacitaciones» (1366 px y 390 px)','Textos claros, el puesto se indica en «Mis capacitaciones», sin desborde a 390 px. Mejora: al crear no se informa qué capacitaciones recibió (OBS-146).','EV-HU50-R1-10 a 14','','Aprobado'),
]

ev = [
  ('Reportes de las herramientas','EV-HU50-R1-01','Smoke: prisma generate y build de la API sobre dev 3bc98ea','Smoke','Pasa',dict(consola=EVR+'smoke-01-build-api.txt',comando='prisma generate · pnpm --filter api build',lineas=8)),
  ('Reportes de las herramientas','EV-HU50-R1-02','Smoke: migraciones desde cero en apollo_hu50_qa (dos veces) y fixture 5050…','Smoke','Pasa',dict(consola=EVR+'smoke-02-migraciones-fixture.txt',comando='node qa/apollo/scripts/hu50/preparar.cjs',lineas=16)),
  ('Reportes de las herramientas','EV-HU50-R1-03','Smoke: web 200, API 200 y login del admin','Smoke','Pasa',dict(consola=EVR+'smoke-03-arranque-login.txt',comando='curl · POST /api/auth/login',lineas=4)),
  ('Reportes de las herramientas','EV-HU50-R1-04','API real: alta, carga Excel, aislamiento y asignación dinámica; 17 comprobaciones, 16 pasan, 1 falla (DEF-191)','CP-922 a CP-934','1 fallida',dict(consola=EVR+'api-consola.txt',comando='node qa/apollo/scripts/hu50/verificar_hu50_api.cjs',lineas=31)),
  ('Reportes de las herramientas','EV-HU50-R1-05','App real con Playwright (Edge): alta por pantalla, carga Excel, primer ingreso del trabajador','CP-922, CP-926, CP-928','1 fallo',dict(consola=EVR+'ui-consola.txt',comando='node qa/apollo/scripts/hu50/ui-hu50.cjs',lineas=6)),
  ('Reportes de las herramientas','EV-HU50-R1-06','Regresión por impacto: usuarios, carga, asignaciones, mis-capacitaciones y matriz de autorización, 942/942','Regresión','Pasa',dict(html=EVR+'jest-stare-impacto/index.html',ancho_px=1300,max_partes=1)),
  ('Reportes de las herramientas','EV-HU50-R1-07','Aislamiento entre empresas: test:rls con rol sin BYPASSRLS, 28/28','CP-934, Regresión','Pasa',dict(consola=EVR+'regresion-rls-consola.txt',comando='pnpm --filter api test:rls',lineas=8)),
  ('Reportes de las herramientas','EV-HU50-R1-08','Estáticas: ESLint de los módulos tocados y tsc del cliente, sin problemas','Regresión','Pasa',dict(consola=EVR+'regresion-estaticas-consola.txt',comando='eslint · tsc --noEmit',lineas=10)),
  ('Capturas de la app','EV-HU50-R1-09','Matriz de HU-49 de la empresa A (al final de la prueba: incluye el curso marcado para Almacenero en CP-933)','CP-925, CP-933','Pasa',dict(imagen=EVR+'ui-01-matriz-hu49.png',alto_cm=8)),
  ('Capturas de la app','EV-HU50-R1-10','Alta individual: puesto «Operario de planta» elegido','CP-922','Pasa',dict(imagen=EVR+'ui-02-alta-formulario.png',alto_cm=8)),
  ('Capturas de la app','EV-HU50-R1-11','«¡Usuario creado!» con la contraseña temporal enmascarada','CP-922','Pasa',dict(imagen=EVR+'ui-03-alta-creada.png',alto_cm=8)),
  ('Capturas de la app','EV-HU50-R1-12','Primer ingreso del trabajador nuevo: «Asignadas a tu puesto: Operario de planta», 2 cursos','CP-922','Pasa',dict(imagen=EVR+'ui-05-trabajador-alta-mis-capacitaciones.png',alto_cm=7,recorte=[180,0,1000,600])),
  ('Capturas de la app','EV-HU50-R1-13','El mismo trabajador a 390 px','CP-935','Pasa',dict(imagen=EVR+'ui-06-trabajador-alta-movil.png',alto_cm=9.4)),
  ('Capturas de la app','EV-HU50-R1-14','Carga Excel terminada: 4 creados, 2 con error (clave enmascarada)','CP-928, CP-930','Pasa',dict(imagen=EVR+'ui-04-carga-resultado.png',alto_cm=8)),
  ('Capturas de la app','EV-HU50-R1-15','DEF-191: el electricista dado de alta hoy ve su curso en «Vencidas · Plazo vencido»','CP-926','Fallido',dict(imagen=EVR+'ui-07-electricista-nace-vencido.png',alto_cm=7,recorte=[180,0,1000,620])),
]
evidencias = [dict(grupo=g, id=i, titulo=t, casos=c, subtareas=SUBS, resultado=r, **x) for g,i,t,c,r,x in ev]

hv = [dict(hallazgo=f"{d['id']} · {d['titulo']}", esperado=d['esperado'], observado=d['observado'], veredicto='❌ Fallido', justificacion=d['just']) for d in defectos]
hv.append(dict(hallazgo='OBS-146 · Al crear al trabajador no se informa qué capacitaciones recibió', esperado='El admin sabe, al crear o importar, que el trabajador recibió N capacitaciones de su puesto.',
  observado='«¡Usuario creado!» y «Carga terminada» no mencionan las capacitaciones asignadas; solo se ve entrando como el trabajador o en la matriz.',
  veredicto='⚠️ Observación', justificacion='Pasa la prueba de la OBS: CA1 y CA2 piden que el trabajador reciba los cursos, y los recibe; esto es solo información para el admin. Mejora como tarea técnica (Bajo); no bloquea. Criterio QA: conveniente, no necesaria para esta HU.'))

subtareas = [
  dict(clave='APO-230', tarea='Asignar capacitaciones al crear un usuario', pasa='No pasa', estado='En curso', estado_actual='Por confirmar', fundamento='El alta guarda el puesto y el trabajador ve los cursos de la matriz (CP-922 a 925, 933, 934). Falla el plazo ya pasado: el curso llega vencido (CP-926 · DEF-191).'),
  dict(clave='APO-231', tarea='Asignar capacitaciones en la carga masiva', pasa='No pasa', estado='En curso', estado_actual='Por confirmar', fundamento='Cada fila creada recibe los cursos de su puesto, también con 200 filas (CP-928 a 932). El electricista importado también recibe el curso vencido (CP-926 · DEF-191).'),
  dict(clave='APO-562', tarea='Revisar CA, criterio de terminado y registrar evidencias', pasa='No pasa', estado='En curso', estado_actual='Por confirmar', fundamento='CA1 y CA2 no se cumplen del todo por DEF-191. La evidencia del dev eran capturas con datos demo, sin los flujos completos (los ejecutó QA).'),
  dict(clave='APO-232', tarea='Pruebas QA de los criterios de aceptación de HU-50', pasa='Pendiente', estado='Bloqueado', estado_actual='Por confirmar', fundamento='Ronda 1 NO APTO. Retest cuando DEF-191 esté en dev.'),
]

criterios = [
  dict(criterio='CA-01', nombre='Alta individual: se le asignan las capacitaciones de su puesto', casos='CP-922 a CP-927, CP-933',
       esperado='Al registrar a un trabajador de forma individual, recibe las capacitaciones de su puesto según la matriz de HU-49.',
       observado='Recibe exactamente los cursos publicados de su puesto, con la fecha de la matriz, y los cambios posteriores de la matriz se le aplican. Si el plazo de la matriz ya pasó, el curso le llega vencido (DEF-191).',
       justificacion='DEF-191 abierto.', veredicto='Fallido'),
  dict(criterio='CA-02', nombre='Carga Excel: cada trabajador recibe las capacitaciones de su puesto', casos='CP-926, CP-928 a CP-932',
       esperado='Al terminar la carga, cada trabajador creado recibe las capacitaciones de su puesto.',
       observado='Cada fila creada recibe los cursos de su puesto (también con otras mayúsculas o sin tilde, y con 200 filas); las filas con error no crean usuario. Mismo defecto de plazo vencido (DEF-191).',
       justificacion='DEF-191 abierto.', veredicto='Fallido'),
  dict(criterio='Detalle 1', nombre='La asignación usa la matriz de HU-49', casos='CP-925, CP-933',
       esperado='Lo que se marca en la matriz es lo que recibe el trabajador.',
       observado='Se cumple: solo cursos publicados marcados para su puesto, y un cambio en la matriz se refleja al instante.',
       justificacion='Sin hallazgos.', veredicto='Aprobado'),
  dict(criterio='Transversal', nombre='Seguridad, aislamiento y usabilidad', casos='CP-934, CP-935',
       esperado='Un puesto homónimo de otra empresa no comparte cursos; pantallas claras en laptop y celular.',
       observado='Sin fuga entre empresas (CP-934, RLS 28/28). Pantallas claras; mejora OBS-146.',
       justificacion='Solo OBS-146 (mejora).', veredicto='Aprobado'),
]

ciclo = [
  dict(tipo='Smoke', alcance='rápido sobre dev 3bc98ea: prisma generate y build de la API; migraciones desde cero en base propia (dos veces); web 200, API 200 y login del admin.', comando='pnpm --filter api build · prisma migrate deploy ×2 · HTTP/login', evidencia='EV-HU50-R1-01, 02, 03', resultado='Pasa'),
  dict(tipo='Regresión', alcance='impacto: Jest de usuarios, carga, cambio de puesto, asignaciones, mis-capacitaciones y matriz de autorización 942/942; aislamiento test:rls 28/28; ESLint de los módulos tocados y tsc del cliente sin errores.', comando='jest --json → jest-stare · test:rls · eslint · tsc --noEmit', evidencia='EV-HU50-R1-06, 07, 08', resultado='Pasa'),
]

usabilidad = [
  dict(pantalla='Mis capacitaciones (trabajador nuevo)', punto='U2 · Estado del sistema', observado='El trabajador que entra hoy ve su curso en «Vencidas · Plazo vencido».', esperado='Un trabajador nuevo empieza con un plazo que puede cumplir.', registro='DEF-191', nivel='Medio'),
  dict(pantalla='Nuevo usuario / Carga Excel', punto='U2 · Aviso de lo que pasó', observado='Al crear o importar no se informa qué capacitaciones recibió el trabajador.', esperado='Indicar «Recibirá N capacitaciones de su puesto».', registro='OBS-146', nivel='Mejora'),
  dict(pantalla='Mis capacitaciones', punto='U1 · Lenguaje', observado='«Asignadas a tu puesto: Operario de planta. Primero las que vencen antes.»', esperado='Que el trabajador entienda por qué tiene esos cursos.', registro='—', nivel='Bajo'),
  dict(pantalla='Mis capacitaciones (390 px)', punto='U8 · Celular', observado='Tarjetas en una columna, sin desborde horizontal.', esperado='Usable en celular.', registro='—', nivel='Bajo'),
]

def fila_cp(c):
  i,ca,n,obs,evi,de,r = c
  return {'ID':i,'Historia':'APO-229','Requisito':ca,'Tipo':'API/E2E/Funcional','Prioridad':'Alta' if de else 'Media','Rol / usuario':'Admin empresa / Trabajador nuevo','Precondición':'Base apollo_hu50_qa con matriz de HU-49, API 3150 y Vite 5350','Pasos':n,'Datos de prueba':'Fixture 5050…','Resultado esperado':'Según CA','Resultado obtenido':obs,'Estado':r,'Defecto':de,'Evidencia':evi,'Ejecutado por':'Elliot_QA','Fecha':F,'Test automatizado':'qa/apollo/scripts/hu50','Entorno':'Local QA','Commit probado':SHA}

d = dict(
  proyecto='APOLLO', proyecto_nombre='Apollo SaaS', alcance='qa', tablero='APO', clave='APO-229', hu='HU-50',
  titulo='Asignar automáticamente las capacitaciones a un trabajador nuevo', nombre_ticket='Asignar automáticamente las capacitaciones a un trabajador nuevo',
  subtarea_qa='APO-232', modulo='capacitaciones', ronda=1, sprint='APO Sprint 2', nivel='Estándar', fecha=F, version='1.0',
  rama='dev', commit=SHA, integracion='origin/dev 3bc98ea, 18/12/2026. HU-50 no tiene commit propio: usa el puesto del alta (HU-08/09) y la matriz de HU-49 (515b4bc, PR #69, APO-225).',
  ambiente='Local QA: PostgreSQL con RLS (apollo_hu50_qa), API y cliente reales (3150/5350), Edge con Playwright.',
  veredicto='NO APTO', sello='Creado por Elliot_QA | Aseguramiento de Calidad', responsable_qa='Elliot_QA',
  resumen='El trabajador nuevo, por alta o por Excel, recibe los cursos publicados de su puesto según la matriz de HU-49, sin cruces entre empresas. Queda 1 defecto abierto: si el plazo de la matriz ya pasó, el curso le llega vencido desde el primer día (DEF-191).',
  hallazgos_veredicto=hv,
  defectos_detalle=[dict(id=x['id'], subtarea=x['sub'], caso=x['caso'], titulo=x['titulo'], esperado=x['esperado'], observado=x['observado'], veredicto='❌ Abierto', justificacion=x['just']) for x in defectos],
  metricas=dict(casos_disenados=14, casos_ejecutados=14, casos_aprobados=13, casos_fallidos=1, casos_bloqueados=0, casos_pendientes=0, casos_inestables=0, casos_parciales=0,
    defectos_producto=1, defectos_abiertos=1, defectos_bloqueantes=1, defectos_sin_integrar=0, automatizadas_aprobadas=990, automatizadas_fallidas=2,
    automatizadas_detalle='942 Jest por impacto, 28 test:rls, 17 comprobaciones API de HU-50 (16 pasan, 1 falla) y 5 de pantalla (4 pasan, 1 falla).',
    rq_total=3, rq_cubiertos=3, rq_aprobados=1, obligatorios_fallidos=2, obligatorios_sin_aprobar=2, observaciones=1, observaciones_abiertas=1, observaciones_po=1),
  subtareas=subtareas, criterios=criterios, ciclo=ciclo, usabilidad=usabilidad, evidencias=evidencias,
  casos=[dict(id=i, criterio=ca, caso=n, observado=o, evidencia=e, defecto=de, resultado=r) for i,ca,n,o,e,de,r in casos],
  observaciones=[dict(id='OBS-146', texto='Al crear o importar trabajadores, mostrar cuántas capacitaciones de su puesto recibieron. Mejora (tarea técnica), no bloquea.', decide='PO', criterio_qa='No es necesaria para cerrar HU-50: CA1 y CA2 piden que el trabajador reciba los cursos, y los recibe. QA la considera conveniente para un sprint posterior, porque hoy el admin solo puede confirmarlo entrando a la matriz. Para probar se asumió que no hace falta ningún aviso.')],
  pendientes=[
    dict(pendiente='Corregir DEF-191 (plazo propio para quien entra al puesto después de la fecha límite; regla de días a definir con el PO) e integrarlo en dev.', responsable='Dev / PO', bloquea='Sí'),
    dict(pendiente='HU-49 (matriz) aún no tiene ronda QA propia; aquí solo se usó como precondición.', responsable='QA', bloquea='No'),
  ],
  conclusion=dict(texto='<b>NO APTO.</b> La asignación por puesto funciona en alta individual y en carga Excel (también con 200 filas, otras mayúsculas y filas con error), usa la matriz de HU-49 y no cruza empresas; la regresión por impacto pasa (942 + 28). Falla el plazo: un trabajador nuevo recibe vencida la capacitación cuyo plazo de la matriz ya pasó (DEF-191, CA-01 y CA-02).'),
  _estado=dict(ronda=1, fecha=F, estado='NO APTO', falta='DEF-191; OBS-146 como tarea técnica; documentos al cierre del sprint.'),
  documentos=dict(sincronizar_rtm=False, libros=[
    dict(archivo='02_Casos_de_Prueba/Casos_de_Prueba.xlsx', hoja='Casos de Prueba', clave='ID', filas=[fila_cp(c) for c in casos]),
    dict(archivo='03_Evidencias/Registro_de_Evidencias.xlsx', hoja='Registro', clave='ID evidencia', filas=[{'ID evidencia':e['id'],'Caso':e['casos'],'Historia':'APO-229','Tipo':'Captura' if 'imagen' in e else 'Reporte','Qué muestra':e['titulo'],'Nombre de archivo':pathlib.PurePosixPath(e.get('imagen') or e.get('html') or e.get('consola')).name,'Ubicación':(e.get('imagen') or e.get('html') or e.get('consola')).replace('../',''),'Capturado por':'Elliot_QA','Fecha y hora (Lima)':F,'Commit probado':SHA,'Estado':'Registrada','Resultado del caso':e['resultado']} for e in evidencias]),
    dict(archivo='04_Defectos/Registro_de_Defectos.xlsx', hoja='Defectos', clave='ID', filas=[{'ID':x['id'],'Título':x['titulo'],'Historia':'APO-229','Requisito':'CA-01, CA-02','Caso':x['caso'],'Severidad':x['sev'],'Ambiente':'Local QA · dev @ 3bc98ea','Resultado esperado':x['esperado'],'Resultado obtenido':x['observado'],'Evidencia':'03_Evidencias/HU50/R1-3bc98ea','Reportado por':'Elliot_QA','Estado':'Abierto','Fecha cierre':'','Comentarios / resolución':x['just']} for x in defectos]),
    dict(archivo='04_Defectos/Registro_de_Defectos.xlsx', hoja='Observaciones', clave='ID', filas=[{'ID':'OBS-146','Historia':'APO-229','Observación':'Al crear o importar no se informa qué capacitaciones del puesto recibió el trabajador.','Reportado por':'Elliot_QA','Estado':'Abierta','Responsable':'PO','Fecha de cierre':''}]),
    dict(archivo='04_Defectos/Registro_de_Defectos.xlsx', hoja='Historial de rondas', clave=None, filas=[{'Ronda':1,'Historia':'APO-229','Fecha':F,'Commit probado':SHA,'Casos ejecutados':14,'Aprobados':13,'Fallidos':1,'Bloqueados':0,'Defectos nuevos':'DEF-191','Defectos cerrados':'','Observaciones nuevas':'OBS-146','Evidencias':'EV-HU50-R1-01 a 15','Comentario':'NO APTO por DEF-191 (plazo vencido para trabajador nuevo).'}]),
  ]),
)
out = raiz / '_trabajo' / 'APO-229_HU-50_R1_datos.json'
out.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding='utf-8')
print(out)
