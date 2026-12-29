# HU-44: ver mis capacitaciones pendientes, en curso y aprobadas

Estado al 01/12/2026: APO-204 (backend) y APO-205 (pantalla) implementados, con pruebas automatizadas y verificación en el navegador. Falta APO-206 (QA).

## Contexto

Antes de esta HU no existían ni las asignaciones de capacitaciones a puestos ni el registro del avance del trabajador. Esta HU crea esas dos tablas y la lectura del trabajador:

- La **pantalla para asignar** llegará en otra HU. Mientras tanto, los datos se cargan con el script `seed:hu44`.
- El **avance** lo escribirá la HU de ejecución del curso. Aquí solo se lee.

## APO-204: endpoint de capacitaciones asignadas con avance

### Modelo (migración `20261204120000_hu44_asignaciones_avances`)

| Tabla                       | Campos                                                                                                                 | Reglas                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `asignaciones_capacitacion` | capacitación, puesto, `fecha_limite` (DATE, opcional), quién asignó                                                    | Una capacitación se asigna una sola vez a cada puesto. |
| `avances_capacitacion`      | trabajador, capacitación, `capsulas_completadas`, `mejor_nota` (0–20), `intentos_usados`, `iniciado_en`, `aprobado_en` | Un solo avance por trabajador y capacitación.          |

### `GET /mis-capacitaciones` (solo TRABAJADOR)

- Muestra capacitaciones **PUBLISHED** de la empresa, **asignadas al puesto actual** del trabajador.
- Si el trabajador cambió de puesto, las que **aprobó** antes se siguen mostrando como **historial** (`historial: true`). Las que no terminó del puesto anterior ya no aparecen.
- Sin puesto devuelve `sinPuesto: true` (y solo el historial, si existe).
- Estado de cada capacitación (`mis-capacitaciones/politica.ts`):
  - `APROBADA`: mejor nota ≥ nota mínima.
  - `SIN_INTENTOS`: no aprobó y usó todos los intentos.
  - `EN_CURSO`: la empezó, o desaprobó pero le quedan intentos.
  - `PENDIENTE`: todavía no la empieza.
- Avance: cápsulas completadas sobre el total de cápsulas de la capacitación. Una aprobada cuenta como 100%.
- **CA1:** el orden es pendientes → en curso → sin intentos → aprobadas. Dentro de cada grupo va primero la que vence antes (las que no tienen fecha, al final). Las aprobadas van de la más reciente a la más antigua.
- **CA2:** la urgencia se calcula con la **fecha de Perú** (`hoyEnPeru`), para que a las 23:30 en Lima no se tome el día siguiente de UTC:
  - `VENCIDA`: ya pasó la fecha límite.
  - `HOY`: vence hoy.
  - `PRONTO`: vence en 7 días o menos (`DIAS_PRONTO`).
  - Las aprobadas nunca se destacan.
- También devuelve un resumen (conteos y próximo vencimiento) y `continuarId`, que es la capacitación en curso con actividad más reciente.
- Contrato: `packages/shared/src/dtos/mis-capacitaciones.dto.ts`.

## APO-205: pantalla «Mis capacitaciones»

- Ruta `/mis-capacitaciones`. El trabajador llega ahí al iniciar sesión (`destinoPorRol`) y también desde `/`.
- Diseño propio del trabajador (`TrabajadorLayout`), pensado primero para el celular:
  - En el celular hay una sola columna y todos los botones miden al menos 44 px.
  - En PC (desde 1024 px) el contenido se ensancha: el resumen y «Continúa donde lo dejaste» van lado a lado y las tarjetas en dos columnas.
  - La cabecera usa los mismos componentes de HU-13 que el resto de la app: `SelectorTema` (claro, oscuro o sistema) y `MenuPerfil` (perfil y «Cerrar sesión»).
- Si el trabajador abre una ruta de administración (`/admin`, `/supervisor` o `/superadmin`), se lo redirige a «Mis capacitaciones».
- **Contenido de la pantalla:**
  - Saludo con el puesto.
  - Resumen con un anillo «N de M aprobadas» y el aviso del vencimiento más cercano.
  - Tarjeta **«Continúa donde lo dejaste»**.
  - Grupos con su contador. Las aprobadas aparecen plegadas.
- **Cada tarjeta muestra:**
  - categoría y duración;
  - barra de avance con porcentaje;
  - nota en color según la mínima;
  - intentos que quedan;
  - fecha límite o fecha de aprobación.
- **CA2:** las capacitaciones urgentes llevan un borde izquierdo de color y una etiqueta con ícono y texto: «Venció ayer», «Vence hoy», «Vence en 3 días». Rojo para vencida u hoy, ámbar para pronto. Nunca se usa solo el color.
- Se agregaron los tokens `--warning` y `--warning-subtle` (`ds-warning`, `ds-warning-bg`) al sistema de diseño, con valores para el modo claro y para el oscuro.
- «Continúa donde lo dejaste» usa los colores del tema (`primary` / `primary-foreground`), así que se lee bien en los dos modos.
- **Estados vacíos:** sin puesto, sin asignaciones y «¡Estás al día!».
- Mientras carga se muestra un esqueleto; si hay un error, aparece el botón «Reintentar».
- Los botones «Empezar», «Continuar» y «Reintentar» por ahora solo avisan, hasta que exista la ejecución del curso.

## Datos de prueba

```powershell
pnpm --filter api seed:hu44 -- --empresa andina
```

- Publica 7 capacitaciones «[Demo HU-44] …» y una en borrador (que no debe verse). Cada una tiene 4 cápsulas de juego.
- Las asigna al primer puesto activo con área, con fechas límite: vencida, hoy, en 3, 5, 10 y 30 días, y sin fecha.
- Opciones: `--puesto "<nombre>"` y `--usuario <usuario>` (por defecto `trabajador.demo`).
- Crea el trabajador de prueba en ese puesto o lo reutiliza si ya existe. Le carga avances en todos los estados: pendiente, en curso, desaprobada con intentos, sin intentos y aprobada.
- La contraseña del trabajador nuevo se toma de `SEED_TRABAJADOR_PASSWORD`, o se genera y se imprime una vez (en ese caso se pide cambiarla al ingresar).
- Se puede repetir: reutiliza las capacitaciones «[Demo HU-44]» existentes y conserva los avances y eventos de aprendizaje. Actualiza las fechas límite de las asignaciones del puesto seleccionado.

## Evidencia

- API: 643 pruebas en 24 suites. Incluye `mis-capacitaciones/politica.spec.ts` (estados, porcentaje, días, urgencia, orden) y `mis-capacitaciones.service.spec.ts`, que cubre:
  - solo trabajadores;
  - solo publicadas del puesto;
  - CA1 y CA2;
  - medianoche en Lima;
  - historial;
  - sin puesto.
- La matriz de autorización incluye la ruta. `nest build` aprobado.
- Cliente: `tsc -b`, `oxlint` y `eslint` sin errores.
- Navegador, con el trabajador de prueba de «andina» en ancho de teléfono y de escritorio:
  - Al iniciar sesión llega a «Mis capacitaciones».
  - Se ven 7 capacitaciones (la de borrador no) en el orden esperado.
  - Bordes y etiquetas de vencida (rojo) y en 3 días (ámbar).
  - «Continúa donde lo dejaste» con la más reciente.
  - Aprobadas plegables.
  - Aviso al pulsar «Empezar».
  - Sin puesto: mensaje y aprobada del puesto anterior como historial.

## Fuera de alcance

- Asignar capacitaciones a puestos desde la interfaz (otra HU).
- Hacer la capacitación y guardar avance o nota (HU de ejecución).
