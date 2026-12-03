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
