# HT-16 · Evaluación de generación de cursos

[APO-389](https://saavedragarciafabio-1777398107223.atlassian.net/browse/APO-389) pide medir los cambios de prompt o modelo en diez capacitaciones reales y bloquear la publicación por debajo de 80 %. **Pendiente de validación real**. La última ronda de QA documentó DEF-5024 a DEF-5027 y la falta de evidencia en Bedrock.

## Materiales de evaluación

[referencias.json](../apps/api/scripts/evaluacion-ia/referencias.json) es la fuente común para la verificación local, CI, QA y producción. Incluye 20 preguntas de ejemplo con citas y diez microcapacitaciones originales en español, adaptadas de [casos de OSHA sobre riesgos en construcción](https://www.osha.gov/vtools/construction). No se presentan como cursos históricos de clientes ni como certificaciones. El contenido se centra en los incidentes y no sustituye los procedimientos de cada obra.

- [Aberturas en el piso](../docs/ht16/sst-01.pdf) · [Caso OSHA](https://www.osha.gov/vtools/construction/falls-floor-fnl-spa-web-transcript)
- [Claraboyas en cubiertas](../docs/ht16/sst-02.pdf) · [Caso OSHA](https://www.osha.gov/vtools/construction/skylight-fnl-spa-web-transcript)
- [Plataformas de andamio](../docs/ht16/sst-03.pdf) · [Caso OSHA](https://www.osha.gov/vtools/construction/scaffolding-fnl-spa-web-transcript)
- [Tendido de cables sin sobreesfuerzo](../docs/ht16/sst-04.pdf) · [Caso OSHA](https://www.osha.gov/vtools/construction/pullingcables-fnl-spa-web-transcript)
- [Colocación manual de piedra](../docs/ht16/sst-05.pdf) · [Caso OSHA](https://www.osha.gov/vtools/construction/stone-laying-fnl-eng-web-transcript)
- [Retroceso de maquinaria en obra](../docs/ht16/sst-06.mp4) · [Caso OSHA](https://www.osha.gov/vtools/construction/struck-by-backover-fnl-spa-web-transcript) · [Medidas adicionales](https://www.osha.gov/preventing-backovers/solutions) · Video narrado de 3 min 41 s
- [Radio de giro de grúas](../docs/ht16/sst-07.pdf) · [Caso OSHA](https://www.osha.gov/vtools/construction/struck-by-crane-fnl-spa-web-transcript)
- [Monóxido de carbono en interiores](../docs/ht16/sst-08.pdf) · [Caso OSHA](https://www.osha.gov/vtools/construction/carbon-monoxide-fnl-spa-web-transcript)
- [Protección frente a derrumbes en zanjas](../docs/ht16/sst-09.pdf) · [Caso OSHA](https://www.osha.gov/vtools/construction/trench-fnl-spa-web-transcript)
- [Escaleras y líneas eléctricas aéreas](../docs/ht16/sst-10.pdf) · [Caso OSHA](https://www.osha.gov/vtools/construction/ladder-powerline-fnl-spa-web-transcript)

Los PDF tienen una página con objetivo, incidente, controles y práctica. El video tiene diez segmentos medidos sobre la narración de Apollo. Los tiempos corresponden al MP4 local. La verificación comprueba la huella de cada archivo, las citas y la continuidad de los segmentos. La ejecución completa prevé 91 llamadas iniciales de generación, más los reintentos y la evaluación del juez. Solo el curso de maquinaria tiene entrada para cápsulas de video.

## Preguntas y juegos

Cada curso tiene como meta cuatro preguntas de opción única (una propuesta, dos del paquete y una regeneración), dos de selección múltiple, dos de verdadero o falso y dos situaciones de decisión. Son 100 unidades en los diez cursos. La cápsula de video añade una pregunta. Las 20 preguntas de referencia siguen siendo ejemplos, no respuestas que deban copiarse.

Cada propuesta solicita además un minijuego. Los temas de prueba son entradas de usuario de la misma función que usa Apollo. Para solicitar una plantilla en la aplicación, incluye la frase correspondiente en el tema. Sin una petición específica se conserva el juego de orden.

| Frase en el tema           | Cursos  | Control pedagógico                            |
| -------------------------- | ------- | --------------------------------------------- |
| juego de clasificación     | 01 y 09 | Tarjetas coherentes y ninguna categoría vacía |
| juego de verdadero o falso | 02 y 08 | Valores de verdad y explicaciones             |
| juego de emparejamiento    | 03 y 04 | Correspondencias distintas y justificables    |
| juego de orden             | 05 y 10 | De tres a diez pasos con secuencia sustentada |
| juego de decisión          | 06 y 07 | Opciones locales, claves y consecuencias      |

Los juegos de orden adicionales del paquete se califican si existen. El paquete solo debe sugerirlos cuando el material establezca una secuencia. Un juego se califica completo, mientras que el servicio independiente de decisiones se califica por situación. El informe conserva el origen para distinguir ambas vías.

## Vista previa y aceptación por propuesta

La pantalla de creación muestra las cápsulas y sus actividades cuando el JSON cumple el contrato de Apollo. «Probar como participante» usa GameEngine y el contenido público del juego. El puntaje obtenido al jugar mide el desempeño del participante. La revisión del autor se realiza por separado. Los votos son locales y duran hasta que se cierra la vista. La creación de borradores sigue disponible para corregir el contenido.

El informe automático distingue la propuesta generada de los demás flujos del banco de pruebas. Cada pregunta y cada juego completo cuentan una vez. Las faltantes se cuentan como no aceptadas y se incluyen los excedentes en la calidad del producto. Cada propuesta debe alcanzar el 80 % sin redondeo y tener preguntas y el juego solicitado. Un error técnico deja el porcentaje pendiente. La comprobación en despliegue evalúa las propuestas de referencia. No certifica automáticamente cursos creados posteriormente en producción.

El catálogo compartido de iconos de Apollo se usa en los prompts, los esquemas de autoría, la revisión de actividades y el reproductor. Los iconos son opcionales. La evaluación automática revisa su significado en contexto a partir del identificador. La persona que calibra ve el SVG real mediante EtiquetaJuego y debe comprobar que sea pertinente y no delate la solución. Si se cambia un juego, hay que volver a exportar las calificaciones. Conservar las evidencias previas para identificar la versión que se probó.

## Calibración humana

1. Descargar o abrir localmente [revision.html](ht16/revision.html) en un navegador. Mantener los archivos del curso junto al HTML para abrir los enlaces. Revisar las cinco preguntas y los cinco juegos completos. Hay ejemplos con errores deliberados. Las etiquetas de la versión anterior ya no son válidas. La selección se mantiene mientras la página siga abierta.
2. Guardar la descarga como **apps/api/calibracion.json** o indicar su ubicación con HT16_CALIBRACION. El archivo solo contiene identificadores, huellas y decisiones. Se exige al menos un caso de cada clase. No cambiar una decisión para cumplir la cuota.
3. Si cambia el contenido o la pregunta, regenerar la página desde la raíz con `pnpm --filter api exec node scripts/evaluacion-ia/revision.mjs` y volver a revisar. El evaluador rechaza etiquetas desactualizadas. Las etiquetas no se envían al juez. Se exige acuerdo total en estos diez casos antes de generar cursos.
4. Para un corpus privado alternativo usar HT16_REFERENCIAS y HT16_CALIBRACION juntos. En ese caso la calibración externa debe incluir material, pregunta y aceptada por caso, con ejemplos positivos y negativos. No incorporar datos personales.

## Ejecución desde la raíz

```sh
pnpm --filter api evaluacion:ia -- --block --report ht16-informe.json
pnpm --filter api evaluacion:ia -- --real --block --report ht16-informe.json
```

La primera orden verifica los materiales sin AWS. La segunda requiere las dependencias de la API y @apollo/schemas compilado, AWS_REGION, credenciales de Bedrock, HT16_JUEZ_MODEL_ID y la configuración habitual de AiGatewayConfigService, incluidos los precios. AI_GATEWAY_SCENARIO_MODEL_ID reemplaza el modelo general para decisiones cuando está configurado. La ejecución real consume tokens. No escribe en la base de datos ni descuenta créditos a clientes.

QA y producción usan las referencias del repositorio y descargan solo calibracion.json desde el prefijo privado `HT16_DATA_URI` (s3://bucket/prefijo sin barra final). Configurar esa variable, HT16_JUEZ_MODEL_ID y acceso de lectura para el rol del flujo antes de integrar. El paso de evaluación tiene un límite de 45 minutos. Las llamadas de generación usan los límites de la aplicación y el juez dispone de 30 segundos por pregunta. Se archivan los informes JSON y Markdown. Un fallo previo en la descarga impide iniciar la evaluación.

## Validación de las referencias

El archivo de referencias, incluido el indicado por `HT16_REFERENCIAS`, debe contener diez capacitaciones con `real: true`. Esta marca declara la procedencia. El conjunto incluido también se verifica contra los archivos de origen. Cada pregunta esperada puede incluir `respuestasAceptadas`, una lista de alternativas que recibe el juez para valorar equivalencias sin exigir coincidencia literal.

## Cómo leer el informe

- [Generación compartida](../apps/api/src/ai-gateway/generacion.ts) contiene los prompts, contratos y reintentos usados por los cinco servicios. Se evalúan ficha, propuesta, paquete, regeneración de los tres tipos de pregunta y decisión en cada curso. Cápsulas solo aplica a videos compatibles de 3 a 5 minutos por fragmento.
- La ficha solo mide validez estructural. Se separan las situaciones de decisión de las preguntas. Los bloques de regeneración múltiple y verdadero o falso realizan dos solicitudes independientes por curso. Para video se usa el mínimo que calcula la app.
- El porcentaje principal cuenta las aceptadas de las primeras N posiciones sobre N solicitadas. Las faltantes no suman. También se evalúan todos los excedentes y se calcula válidas sobre generadas. Una salida que incumple el contrato aun tras el reintento pierde todas las posiciones del flujo.
- El informe separa faltantes, excedentes y salidas malformadas. Las preguntas requieren al menos ocho caracteres en el enunciado y en la explicación tras normalizar el texto. Los juegos usan sus propias reglas.
- La tercera tasa divide las aceptadas entre las posiciones evaluadas. Para cada curso y flujo se toma la mayor cantidad entre solicitadas y generadas y se suman esos máximos. Así los excedentes de un curso no compensan las faltantes de otro.
- Como salvaguarda adicional se exige 80 % en las tres tasas para el conjunto de preguntas, las decisiones, las fichas, cada flujo de regeneración y cada plantilla de juego. Con dos juegos de una plantilla, un rechazo basta para quedar por debajo del umbral. El cálculo usa recuentos sin redondear. Los resultados por flujo ayudan a detectar regresiones que el promedio oculta.
- Un fallo técnico deja el informe incompleto y devuelve código 2. Un rechazo con --block devuelve 1. La verificación local satisfactoria devuelve 0 para CI y nunca autoriza publicación.
- Para comparar versiones, mantener fijos conjunto, calibración y juez. Revisar commit, modelo, hash del mensaje de sistema, hashes de solicitudes, intentos y motivos por caso. Repetir las corridas cercanas al umbral para estimar variabilidad. No incluir materiales ni salidas crudas en artefactos públicos.
