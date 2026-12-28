# HU-20: ver diapositivas y PDF en celular y PC

## APO-99: carga de diapositivas optimizada para 4G (backend)

Estado: implementado con pruebas automatizadas al 02/12/2026. Falta APO-98 (visor con zoom). APO-100 corresponde al equipo de QA.

### Qué hace

Cuando un PDF, PPT o PPTX termina su verificación (HU-18), queda en cola para **generar imágenes por diapositiva**. Así se ve igual en cualquier dispositivo y la primera diapositiva pesa decenas de KB en lugar del archivo completo.

```
PPT/PPTX ──LibreOffice (sin interfaz)──▶ PDF ──pdf.js + canvas──▶ página en 2560 px
                                                     │
                                       sharp ────────┴──▶ WebP 480 / 1280 / 2560 + LQIP 24 px
                                                          └─▶ texto por página (texto.json)
```

- **Tres anchos por diapositiva**: 480 px (redes lentas, miniaturas), 1280 px (vista normal) y 2560 px (zoom y pantallas retina, para el CA2). El lado mayor de cada página queda en 2560 px.
- **LQIP**: una versión de 24 px, en base64, incluida en el manifiesto. El visor la muestra borrosa al instante mientras llega la imagen buena.
- **Peso medido** (diapositiva 16:9 de prueba): 4 KB a 480 px, 15 KB a 1280 px y 35 KB a 2560 px. Se renderizan unas 3 páginas en 2,4 s.
- **Texto extraído** por página, en `texto.json`, para búsqueda y accesibilidad en el visor.
- En **PPT**, al terminar se guarda el número real de diapositivas en `metadatos.diapositivas`. Desaparece la limitación de «hasta el final» de HU-19.

### Estado y cola

- Columnas nuevas en `materiales_capacitacion` (migración `20261202120000_hu20_render_diapositivas`): `render_estado` (`NO_APLICA | PENDIENTE | PROCESANDO | LISTO | ERROR`), `render_motivo`, `render` (manifiesto), `render_intentos` y la concesión temporal (`render_lease_*`).
- El estado del render es **independiente** del estado del material: un material sigue `LISTO` (y usable en cápsulas) mientras se generan sus diapositivas.
- `RenderWorker` usa la fila como cola durable con concesión de 20 minutos, igual que el worker de HU-18. Tras 3 intentos fallidos el render queda en `ERROR` (evita bucles con archivos que tumban el proceso).
- El proceso de render corre aparte (`scripts/renderizar-diapositivas.mjs`), con un tiempo límite de 15 minutos y como máximo 500 páginas.
- **Reprocesado**: la migración pone en `PENDIENTE` los documentos ya verificados. Un render en `ERROR` se reintenta con `POST /capacitaciones/:id/materiales/:materialId/reintentar-render`.

### Almacenamiento

- Ruta: `empresas/<empresa>/capacitaciones/<curso>/render/<material>/<versión>/<n>-<ancho>.webp`, más `texto.json`. Cada render usa una carpeta nueva, así que las imágenes son inmutables (`Cache-Control: private, max-age=31536000, immutable`).
- No requiere permisos IAM nuevos (ya hay `PutObject`/`GetObject` sobre `empresas/`). Las imágenes se cargan con `<img>`, así que no hace falta cambiar CORS.

### Endpoint

`GET /capacitaciones/:id/capsulas/:capsulaId/diapositivas?desde=1&cantidad=6` (administrador y supervisor, mismas reglas de acceso que HU-19).

- Devuelve **todas** las diapositivas de la cápsula con dimensiones y LQIP (para reservar espacio y mostrar algo de inmediato). Solo el tramo pedido lleva las URLs firmadas de los 3 anchos; por defecto son 6 y como máximo 40. Así la primera respuesta es pequeña también en 4G.
- `estado`: `LISTO`, `PROCESANDO` (volver a consultar) o `ERROR` (con `motivo`).
- **URLs estables por hora**: todas se firman con la hora en punto y duran 2 horas. Dentro de la misma hora la URL es idéntica, así que el navegador reutiliza su caché, y siempre queda al menos 1 hora de validez.
- La lista de materiales (`GET …/materiales`) ahora incluye `renderEstado` y `renderMotivo`.

### Instalación

- Dependencias nuevas de la API: `pdfjs-dist`, `@napi-rs/canvas` y `sharp`. Las tres usan binarios precompilados para Windows y Linux; no hace falta compilar nada.
- **LibreOffice** solo es necesario para PPT/PPTX; los PDF se renderizan sin él. Instalarlo y poner la ruta en `SOFFICE_PATH`, o tenerlo en el `PATH`. Sin LibreOffice, el render de presentaciones queda en `ERROR` con el motivo «El conversor de presentaciones (LibreOffice) no está instalado».
- **Fuentes**: LibreOffice no es PowerPoint. En el servidor hay que instalar fuentes métricamente compatibles (Carlito por Calibri, Caladea por Cambria, Liberation por Arial, Times y Courier) para que las diapositivas no se descuadren.
- El despliegue debe incluir `scripts/renderizar-diapositivas.mjs` junto a `dist`, igual que `inspeccionar-material.cjs`.
- La imagen runtime de `apps/api/Dockerfile` incluye LibreOffice Impress sin interfaz, las fuentes compatibles y ambos scripts. El proceso `dist/worker.js` importa `MaterialesModule`; el servicio API deja desactivados los pollers y el servicio worker los activa con `S3_MATERIALES_BUCKET`.
- `RENDER_WORKER=false` desactiva el render en un proceso (por ejemplo, para correrlo en otra máquina).
- Recomendación: un contenedor del worker con LibreOffice, poppler y las fuentes; y, a medio plazo, CloudFront con cookies firmadas para servir desde Lima.

### Pruebas

- `node --test scripts/renderizar-diapositivas.test.mjs`: renderizado real de un PDF (anchos, peso menor de 150 KB a 1280 px, LQIP, texto), PDF dañado y ausencia de LibreOffice.
- Jest: `materiales/render.spec.ts`, `materiales/render.worker.spec.ts`, `materiales/reintentar-render.spec.ts`, `capsulas/diapositivas.service.spec.ts` y la matriz de autorización.
- Integración: `materiales/render.integracion.spec.ts` ejecuta el worker con el proceso de render real sobre un PDF generado; solo S3 y la base están simulados.

### Resumen de verificación (02/12/2026)

| Qué | Comando (desde la raíz) | Resultado |
|---|---|---|
| API, Jest | `pnpm --filter api test` | 19 suites, 542 pruebas ✔ |
| API, scripts | `pnpm --filter api exec node --test scripts/renderizar-diapositivas.test.mjs scripts/inspeccionar-material.test.cjs` | 8 ✔ |
| API, tipos y build | `pnpm --filter api exec tsc --noEmit` · `pnpm --filter api build` | ✔ |
| API, lint de los archivos que toca HU-20 | `eslint` sobre los archivos cambiados respecto de `dev` | 0 errores |
| Cliente, pruebas | `pnpm --filter client exec node --test scripts/zoom-diapositivas.test.cjs scripts/subida-material.test.cjs` | 10 ✔ |
| Cliente, build y lint | `pnpm --filter client build` · `pnpm --filter client lint` | ✔, 0 errores |
| CA1 con 4G lento | `node apps/client/scripts/medir-primera-diapositiva.mjs <url>` | Mediana 1711 ms desde la app ✔ |

Los scripts JS planos de `apps/api/scripts/` quedan fuera del lint con tipos (se prueban con `node --test`). El resto de la API conserva avisos de lint de antes de esta HU, también en archivos de HU-18 y HU-19 que esta historia no toca (sobre todo formato de prettier).

## APO-98: visor de diapositivas con zoom (frontend)

Estado: implementado y probado en el navegador al 02/12/2026 con el PPTX real de 40 diapositivas.

- Ruta: `/admin|supervisor/capacitaciones/:id/capsulas/:capsulaId/diapositivas`. Se abre con «Ver diapositivas» desde la vista del trabajador (`/recorrido`) o desde el menú ⋮ del editor de cápsulas. Por ahora la usan el creador y el administrador; el trabajador entrará cuando exista la asignación de capacitaciones.
- **Carga rápida (CA1)**:
  - El visor se descarga aparte del resto de la app (6,9 KB comprimido) y se pide por adelantado al pasar el cursor sobre «Ver diapositivas».
  - La vista previa borrosa aparece con la primera respuesta.
  - Se elige el ancho justo para la pantalla (480, 1280 o 2560 px según ancho × densidad × zoom; 480 px con ahorro de datos o red 2G).
  - Las 2 diapositivas siguientes se precargan en segundo plano, y las URLs se piden por tramos y se renuevan antes de caducar.
  - El visor anota `data-primera-diapositiva-ms` y la marca `performance` `apollo:primera-diapositiva`.
- **Zoom sin pérdida (CA2)**:
  - Al ampliar se carga la versión de 2560 px y nunca se baja de calidad.
  - La caja cambia de tamaño real, no usa `transform: scale`, así que el navegador dibuja la imagen a su resolución verdadera.
  - El zoom va del 100 % al 500 %; al desplazar no quedan franjas vacías.
- **Celular**: deslizar para avanzar, pellizcar para ampliar, arrastrar para desplazar, doble toque para ampliar o ver completa, y un aviso para girar el teléfono con diapositivas horizontales.
- **PC**:
  - Teclado: flechas, Inicio y Fin, `+`, `−`, `0` y `F` (pantalla completa).
  - Ratón: Ctrl + rueda (o pellizco del trackpad) para ampliar, rueda para desplazar cuando está ampliado y doble clic.
  - Flechas laterales y barra de zoom.
- **Miniaturas**: tira con las 40 en 480 px (carga diferida y vista previa mientras llegan).
- Estados de «preparando diapositivas» (se actualiza solo) y de error con reintento.
- **Materiales**: cada PDF, PPT o PPTX muestra si sus diapositivas están listas, en preparación o con error, con el botón «Reintentar diapositivas».

### Pruebas

- `node --test scripts/zoom-diapositivas.test.cjs` (en `apps/client`): geometría del zoom, límites al desplazar, doble toque, elección de resolución y gesto de deslizar.
- Prueba manual en el navegador integrado:
  - Navegación con teclado, deslizar y miniaturas.
  - Ctrl + rueda y pellizco hasta el 400–500 % con cambio a 2560 px; desplazamiento acotado a los bordes.
  - Vista móvil (375 px ×2) sin scroll horizontal y con el aviso de girar.
- Primera diapositiva sin limitar la red: 546 ms en la vista móvil (servidor de desarrollo).
- **CA1 medido con 4G lento** (build de producción, celular 375×812 ×2, CPU 4× más lenta, 1,6 Mbps y 150 ms, 3 repeticiones, 02/12/2026):
  - Desde la app ya abierta (criterio): **mediana 1800 ms** (1870 / 1647 / 1800). ✔ Menos de 3 s.
  - Enlace directo sin nada en caché: mediana 2905 ms (2843 / 2905 / 3042). Queda al límite porque incluye descargar toda la app (196 KB comprimido). Mejoras posibles: cargar el resto de páginas bajo demanda y comprimir las respuestas de la API.

### Medición del CA1 con 4G simulado

`apps/client/scripts/medir-primera-diapositiva.mjs` abre Chrome sin interfaz y emula un celular (375×812 ×2, CPU 4× más lenta) con 4G lento (1,6 Mbps, 150 ms). Mide dos casos y da la mediana de 3 repeticiones: desde la app ya abierta (el criterio) y con enlace directo sin caché (el peor caso). Las credenciales se leen de variables de entorno y no se imprimen; en localhost la empresa se toma de `VITE_APOLLO_DEFAULT_TENANT` (o de `APOLLO_SUBDOMINIO`). Conviene medir contra el build de producción (`vite preview`, puerto 4173), no contra el servidor de desarrollo.

```powershell
$env:APOLLO_USUARIO = "<usuario>"; $env:APOLLO_CLAVE = "<contraseña>"
node apps/client/scripts/medir-primera-diapositiva.mjs "http://localhost:4173/admin/capacitaciones/<id>/capsulas/<capsula>/diapositivas"
```

## Ronda 5 de QA: DEF-42, DEF-160, DEF-183 y DEF-184

### DEF-42 · nitidez en el tope del zoom

El tope del zoom aplicaba la misma tolerancia del 10 % que se usa para elegir qué
archivo descargar, así que al máximo la imagen cubría el 90 % de los píxeles
físicos (relación 0,90) y en pantallas densas se notaba. Ahora el tope es la
paridad exacta —un píxel de imagen por píxel físico, relación 1,00—, que es lo
que pide el CA2. En una laptop ×2 a pantalla completa eso deja el máximo en
~180 % en vez de ~206 %, pero sin estirar nada; la tolerancia sigue vigente solo
para elegir el archivo cuando no hay zoom.

### DEF-160 · celular en horizontal

El visor integrado pedía `86dvh`, más de lo que dejan libres el encabezado de la
ventana, el título de la sección y el pie, y la diapositiva caía por debajo de lo
visible. Dos cambios:

- El visor mide en el navegador lo que queda hasta el final del cuerpo de la
  ventana del curso y publica ese alto en `--visor-alto` (`VisorDiapositivas.tsx`);
  fuera del celular en horizontal sigue mandando el CSS.
- Con el visor delante y poca altura, la ventana del curso se compacta: sin
  subtítulo, con el título más chico, sin el encabezado de la sección (el visor ya
  muestra el título) y con el pie en una sola fila.

Medido en el navegador con el mismo armado de la ventana del curso: a 812 × 375 la
diapositiva queda entera y visible (visor de 187 px de alto, diapositiva de
187 × 105 desde el borde 144 al 249) y a 932 × 430, de 292 × 164. En vertical y en
PC no cambia nada.

### DEF-183 · primera diapositiva en 4G lento por enlace directo

Era una fila de descargas: toda la app, después la comprobación de sesión, después
los datos y por último la imagen. Cambios:

- Cada pantalla se carga bajo demanda (`App.tsx`): el paquete inicial pasó de
  784 KB a ~507 KB (163 KB comprimido).
- Fuera la hoja de estilos de Google Fonts (Material Symbols no se usaba en ningún
  lado) y de Inter solo el subconjunto latino.
- El icono de la pestaña pesaba 63 KB (era el logo completo): ahora 1 KB.
- Los iconos de `lucide-react` van en un solo trozo y los trozos minúsculos se
  agrupan: diez peticiones menos antes de ver la diapositiva.
- Con un enlace directo al visor, el paquete del visor, los datos de la cápsula y
  la primera imagen se piden al arrancar, en paralelo con `/api/auth/me`
  (`precargaVisor.ts` y `precargaApi.ts`), y el visor se muestra con la sesión
  guardada mientras esa comprobación termina (la API sigue validando el permiso en
  cada petición).
- Las dos diapositivas siguientes se precargan solo cuando la actual ya está en
  pantalla: antes le quitaban ancho de banda a la que mide el CA1.

Medido con el script del CA1 sobre el build de producción (celular 375×812 ×2, CPU
4× más lenta, 1,6 Mbps y 150 ms, 5 repeticiones, 23/12/2026, respuestas comprimidas
como en producción, material de 12 diapositivas generado con el renderizador real):

- Desde la app ya abierta (criterio): **mediana 1244 ms** (1148–1447).
- Enlace directo sin caché (peor caso): **mediana 2343 ms** (2264–2418), 5 de 5 por
  debajo de 3 s. En el mismo banco, antes de los cambios: 5151–5215 ms.

### DEF-184 · material convertido antes de la alta resolución

Los renders anteriores a DEF-42 solo llegan a 2560 px, y en una pantalla densa la
diapositiva ya se dibuja con más píxeles físicos que esos, así que no hay forma de
ampliar sin estirar: hay que volver a generarlos.

- `POST /api/capacitaciones/:curso/materiales/:id/reintentar-render` ahora acepta
  también un material **LISTO** cuyo manifiesto no tiene 5120 px (antes respondía
  409). En «Materiales» aparece el botón «Volver a generar en alta resolución» y el
  estado lo explica.
- Mientras se vuelve a generar —y si el reproceso fallara—, el visor sigue
  mostrando el render anterior: el worker escribe en una carpeta nueva y solo
  reemplaza el manifiesto al terminar.
- Para el material ya existente, en el despliegue:

```powershell
pnpm --filter api reprocesar-renders                 # en seco: lista qué se volvería a generar
pnpm --filter api reprocesar-renders -- --aplicar    # los encola
pnpm --filter api reprocesar-renders -- --aplicar --limite 20   # por tandas
```

> Documentos de más de ~300 páginas pueden quedarse sin la versión de 5120 px en las
> últimas páginas (presupuesto del render): esas páginas siguen sin poder ampliarse
> en pantallas densas. Queda anotado como mejora aparte.

## Ronda 6 de QA: DEF-160, DEF-183 y DEF-184 (DEF-42 cerrado)

### DEF-184 · el botón no aparecía en «Materiales»

La API ya aceptaba volver a generar un render antiguo, pero el listado de materiales
no leía el manifiesto: `select` no incluía `render`, así que `renderReprocesable`
siempre salía `false` y el botón nunca se mostraba. El listado ahora pide aparte solo
los anchos de cada render (`render->'anchos'`): traer el manifiesto entero son
cientos de KB por material —lleva una vista previa por página— en una pantalla que se
consulta cada pocos segundos mientras hay conversiones en curso.

### DEF-160 · celular en horizontal

Con los cambios de la ronda 5 la diapositiva ya se veía entera, pero diminuta
(110 × 62 px): más chica que en vertical, así que no se leía. Dos cambios:

- **Con pantalla táctil**, al girar el teléfono el visor pasa a ocupar la pantalla
  (lo mismo que hace el botón de pantalla completa). Se sale con el botón de la barra
  y no vuelve a entrar solo hasta el siguiente giro; al volver a vertical se deshace.
  Medido en el navegador: **530 × 298 px** de diapositiva, contra 333 × 187 en vertical.
- **Sin pantalla táctil** (una ventana baja y apaisada en PC), la ventana del curso se
  queda, pero ocupa toda la pantalla y suelta lo que no es la diapositiva: el índice
  —para eso está el pie—, el encabezado de la sección y la barra de progreso del pie.
  A 812 × 375 la diapositiva pasa de 112 × 63 a **281 × 158 px**, en pantalla desde el
  primer momento.

### DEF-183 · primera diapositiva en 4G lento por enlace directo

El enlace directo sin «?consulta=1» abre la cápsula dentro de la ventana del curso, y
eso encadenaba: descargar la aplicación → comprobar la sesión → la pantalla del curso
→ dos consultas → la ventana → el visor → los datos → la imagen. Ahora:

- `index.html` pide los datos de la cápsula, los del curso y la **primera imagen**
  apenas se abre la página, sin esperar a que la aplicación arranque; `apiFetch`
  recoge esas respuestas en lugar de repetirlas.
- También desde el HTML se adelantan los trozos de JavaScript y las hojas de estilo de
  esas dos pantallas (`vite.config.ts` deja la lista al compilar), y solo en esas URLs.
- El SDK de Sentry (unos 30 KB comprimidos) se carga cuando la página terminó de
  cargar, no antes. No se pierde ningún error: los de arranque se guardan y se envían
  en cuanto el SDK está listo (HT-25 sigue igual de cubierto).
- Mientras el reproductor está encima, el curso que queda detrás no se dibuja hasta
  que el navegador tiene un hueco, y el marco del trabajador tampoco se monta.
- El renderizador genera además la versión de **960 px**, que es la que necesita un
  celular corriente: 40 KB en lugar de los 59 KB de la de 1280.
- Sin `experimentalMinChunkSize`: al fundir los trozos pequeños, los reproductores de
  video y de pantallas pasaban a ser dependencias fijas de la ventana del curso y se
  descargaban (41 KB) también para una cápsula de diapositivas.

> El material ya convertido no tiene la versión de 960 px: hay que volver a generarlo
> (`pnpm --filter api reprocesar-renders -- --aplicar`, el mismo paso de DEF-184).

**Medición (23–24/12/2026).** Mismo banco que en la ronda 5 (build de producción con
las respuestas comprimidas, celular 375 × 812 ×2, CPU 4× más lenta, 4G lento de
1,6 Mbps y 150 ms, material de 12 diapositivas generado con el renderizador real),
contra el enlace directo **sin** «?consulta=1», que es el caso que mide QA:

| Caso | Antes (ronda 6 de QA) | Después |
|---|---|---|
| Enlace directo sin caché | 3078–3238 ms | mediana 2,9 s (2,86–3,20 s) |
| Desde la app ya abierta (criterio) | — | 1,9–2,1 s |
| Enlace de repaso («?consulta=1») | 2282 ms | ~2,3 s |

En la cascada de red, que no depende de la carga de la máquina, se ve el cambio de
fondo: la consulta de la cápsula ahora sale a los **240 ms** (antes, a los 1500 ms,
cuando arrancaba la aplicación) y la primera imagen termina de bajar a los **2,0 s**
(antes, a los 2,5 s), con los trozos de las dos pantallas ya descargados.

> El banco es sensible a lo que esté haciendo la máquina: con otros procesos
> compilando al mismo tiempo, los mismos commits miden entre 3,4 y 5,9 s. Las cifras
> de arriba son de una ventana con la máquina libre; conviene medir igual.

## Correcciones de la ronda 7 de QA

- **DEF-183 (CA1).** En el enlace directo ya no se pintan «Verificando tu sesión…» ni
  «Cargando…»: con un trabajador guardado se muestra el curso mientras se comprueba la
  sesión, y `main.tsx` espera (máx. 1,5 s) a tener la pantalla descargada. `index.html`
  pide también `/api/auth/me`, porque una **pestaña nueva** no tiene usuario guardado.
  El curso de detrás se dibuja después de la diapositiva, no antes.
- **DEF-230.** Cualquier petición que no sea GET vacía lo precargado al abrir: al cerrar
  el módulo, el avance se vuelve a pedir a la API.
- **DEF-231.** El aviso «Gira el celular» se oculta en horizontal (`landscape:hidden`).

**Medición de DEF-183 (28/12/2026).** 4G lento (1,6 Mbps, 150 ms), 375 × 812 ×2, CPU 4×,
sin caché, 7 intentos por caso, alternando las dos versiones en la misma corrida:

| Enlace directo | dev `1dd323e` | Con el arreglo |
|---|---|---|
| Misma pestaña | mediana 3036 ms, 3/7 bajo 3 s | mediana 2593 ms, máx. 2810, **7/7** |
| Pestaña nueva | mediana 2965 ms, 5/7 bajo 3 s | mediana 2461 ms, máx. 2869, **7/7** |
