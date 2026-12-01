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
- `RENDER_WORKER=false` desactiva el render en un proceso (por ejemplo, para correrlo en otra máquina).
- Recomendación: un contenedor del worker con LibreOffice, poppler y las fuentes; y, a medio plazo, CloudFront con cookies firmadas para servir desde Lima.

### Pruebas

- `node --test scripts/renderizar-diapositivas.test.mjs`: renderizado real de un PDF (anchos, peso menor de 150 KB a 1280 px, LQIP, texto), PDF dañado y ausencia de LibreOffice.
- Jest: `materiales/render.spec.ts`, `materiales/render.worker.spec.ts`, `capsulas/diapositivas.service.spec.ts` y la matriz de autorización.
