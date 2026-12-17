# Apollo · Sistema de diseño v2 «Soft Blue» — MASTER

> Fuente de verdad global. Si existe `pages/<pantalla>.md`, sus reglas mandan sobre este archivo para esa pantalla.
> Tokens: [`tokens.css`](tokens.css) · Prototipo navegable (login + 3 roles): [`prototipo.html`](prototipo.html)

**v2 (7 dic 2026)**: se conserva la estructura de la v1 (app shell, tablas, recorrido de cápsulas, reproductor) y se cambia el lenguaje visual al estilo de dashboard suave de la referencia: lienzo gris, tarjetas blancas muy redondeadas, pastillas y una tarjeta oscura protagonista, todo en azul.

## 1. Principios

1. **Superficies, no bordes.** Las tarjetas blancas se separan del lienzo gris azulado por contraste. Sin borde ni sombra en tarjetas.
2. **Un dato protagonista.** Cada vista tiene como máximo **una** tarjeta azul marino (`--strong`): el número más importante de esa pantalla (cumplimiento global, "Al día", "Continuar").
3. **Dos azules, dos significados.** Azul real `--primary` = acción (botón primario, enlace, foco, progreso). Marino `--strong` = énfasis y selección (pastilla activa, día elegido, barra de acciones masivas, toast).
4. **El estado no decora.** Verde, ámbar y rojo solo para cumplimiento y validación, siempre con texto o icono.
5. **Todo redondo.** Botones, pastillas, badges, búsqueda y avatares son pastillas completas.

## 2. Color

### Azules
| Token | Hex | Uso | Contraste |
|---|---|---|---|
| `--strong` (navy-900) | `#0B1B3A` | Tarjeta destacada, pastilla activa, barras del gráfico, barra masiva, toast | 17:1 con blanco |
| `--primary` (blue-500) | `#1A5FD0` | Botón primario, enlace, foco, progreso | 5.9:1 con blanco |
| `--primary-hover` | `#1652B8` | Hover del primario | 7.2:1 |
| blue-400 | `#5B8DEF` | Segunda serie de gráficos | — |
| `--highlight` (blue-300) | `#8EB4F0` | Barra seleccionada, progreso sobre marino | 8:1 con marino |
| `--primary-subtle` (blue-100) | `#E3EDFC` | Ítem de menú activo, fila seleccionada, mosaico de tipo de contenido | texto primario 6:1 |

`--primary` lee `--marca-primary` si la empresa tiene color propio; validar 4.5:1 con blanco antes de aceptarlo.
El énfasis (`--strong`, `--strong-hover`, `--strong-muted`, `--strong-fill`, `--highlight`) también sigue a la
empresa (DEF-62): los hex de la tabla son los de Apollo y, con tema propio, `superficieFuerte()`
(`packages/shared/src/utils/tema.util.ts`) reproduce esas mismas luminancias con el color de la marca.
El marino fijo se queda solo en la identidad del producto: el logo (`.apollo-marca`) y el login, que no tienen empresa.

### Neutrales
| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--bg` | `#EEF1F6` | `#0B1220` | Lienzo |
| `--surface` | `#FFFFFF` | `#121A2B` | Tarjetas, sidebar |
| `--surface-2` | `#F4F6FA` | `#182236` | Inputs, botones icono, filas internas |
| `--surface-3` | `#E9EDF3` | `#1F2A40` | Pistas de progreso, hover |
| `--border` | `#E3E8EF` | `#222D42` | Solo divisores de tabla e inputs |
| `--text` | `#0E1A2B` | `#E8EDF5` | 15.4:1 sobre lienzo |
| `--text-secondary` | `#5A6578` | `#A3AEC2` | 5.2:1 sobre lienzo |
| `--text-tertiary` | `#5F6A7B` | `#8B95A7` | 4.8:1 sobre lienzo |

### Estados (pastilla con fondo suave)
| Estado | Texto | Fondo |
|---|---|---|
| Al día / Publicada / Completada | `#15803D` | `#E8F6EE` |
| Por vencer / En revisión | `#96590A` | `#FBF3E2` |
| Vencido / Error | `#B91C1C` | `#FCEDED` |
| Borrador / Sin iniciar | `--text-secondary` | `--surface-3` |

## 3. Tipografía

**Plus Jakarta Sans** (400, 500, 600 y 700), geométrica y amable como la referencia; respaldo Inter. Números tabulares en KPIs y tablas.

| Rol | Tamaño / interlínea | Peso |
|---|---|---|
| Título de página | 28 / 36 | 600, -0.025em |
| KPI | 30 / 38 | 600, -0.02em |
| Título de modal / sección | 20 / 28 | 700 |
| Título de tarjeta | 17 / 24 | 600 |
| Cuerpo trabajador | 16 / 24 | 400 |
| Cuerpo admin | 14 / 20 | 400–500 |
| Cabecera de tabla, ayudas | 13 / 18 | 500 |
| Metadato, badge | 12 / 16 | 500–600 |

Login: titular de 34–52 px, 700, -0.035em.

## 4. Forma, espacio y elevación

- **Radios**: 10 (checkbox) · 14 (input, fila, mosaico) · 20 (tarjeta, popover) · 28 (modal, drawer, hero) · pastilla (botón, badge, búsqueda, avatar).
- **Espacio**: rejilla de 4 px. Página 32 px, separación entre tarjetas 20 px, padding de tarjeta 24 px.
- **Alturas**: botón y pastilla 44 px (36 compacto, 52 trabajador/login); input 48 px; botón icono 44 px (36 dentro de tarjetas).
- **Elevación**: tarjetas planas. `--shadow-pop` en menús y toasts; `--shadow-modal` en modales y drawers.
- **Superficie marina**: sólida, sin texturas. Degradado muy sutil `--strong-fill` (155°, `#17325F` → `#0B1B3A`) y un filo de luz arriba `--strong-edge` (`inset 0 1px 0 rgb(255 255 255 / .09)`). Se usa en la tarjeta destacada, la tarjeta del plan, el hero del trabajador, las barras del gráfico y el login.

## 5. Componentes

| Componente | Regla |
|---|---|
| **Sidebar** | Blanca, 248 px, **colapsable** a un riel de 84 px con el botón junto al logo (en tableta va siempre en riel; en móvil es cajón). Ítems de 44 px, radio 14; activo en `--primary-subtle` + texto primario 600; en riel solo icono con `title`. Abajo: tarjeta marina del plan (solo administrador) y la tarjeta de la cuenta (avatar, nombre y empresa). |
| **Topbar** | Sin fondo y **sin buscador**: título de página de 28 px a la izquierda; a la derecha la **pastilla de empresa** (logo circular + "Empresa" + nombre; en tableta y móvil solo el logo), la campana y el avatar. El avatar abre el menú de cuenta: nombre y correo, bloque de empresa con rol y sede, Mi perfil, Configuración y Cerrar sesión. Toda cuenta muestra siempre a qué empresa pertenece. |
| **Herramientas de página** | Fila alineada a la derecha: pastillas de periodo (Día/Semana/Mes/Año, activa en marino), pastilla de fechas y el botón primario. |
| **KPI** | 4 tarjetas en fila; la primera marina. Etiqueta 14/500, valor 30/600, tendencia con flecha y color de estado + texto de comparación. |
| **Gráfico de barras** | Barras marinas de radio 16 con textura; la seleccionada en celeste con tooltip en pastilla marina y su etiqueta en negrita. Eje Y en 12 px terciario. |
| **Calendario semanal** | Días en columnas; el elegido en pastilla marina con sombra suave; punto ámbar si hay vencimientos. Debajo, lista del día y tarjeta con anillo de progreso. |
| **Tabla** | Dentro de tarjeta. Cabecera de texto terciario entre dos líneas finas; filas de 72 px con mosaico de tipo, nombre en 600 y subtítulo; hover redondeado en `--surface-2`; estado en pastilla; acciones en botón circular suave. |
| **Botones** | Pastilla. Primario (azul real), Énfasis (marino), Secundario (blanco con borde), Suave (`--surface-2`), Fantasma, Destructivo (solo en confirmación). Un primario por vista. |
| **Inputs** | 48 px, radio 14, fondo `--surface-2`; al enfocar pasan a blanco con borde azul y halo de 4 px `--primary-subtle`. Etiqueta visible en 13/600 y error debajo con icono. |
| **Tabs** | Segmentado en pastilla blanca; activa en marino. |
| **Filtros** | Pastillas `--surface-2`; activa en marino. Selección múltiple: barra marina en pastilla con "Cancelar" y "Enviar recordatorio". |
| **Tipos de contenido** | Mosaico 44 × 44 radio 14 en `--primary-subtle` con icono Lucide (presentation, square-play, file-text, gamepad-2, circle-help). Nunca un color por tipo. |
| **Recorrido de cápsulas** | Filas en `--surface-2` radio 14 con asa, número, mosaico, título 600 y metadatos; la evaluación final en `--primary-subtle`. |
| **Modal / drawer** | Radio 28; el drawer flota a 12 px de los bordes. Cerrar con botón circular suave. Pie con secundario + primario. |
| **Toast** | Pastilla marina abajo a la derecha con icono verde y "Deshacer". |

## 6. Login

Dos columnas (60 / 40) sobre blanco:
- **Izquierda**: tarjeta marina lisa de radio 28 con **un solo** resplandor azul suave arriba a la derecha. Logo arriba, una tarjeta translúcida con un dato del producto (cumplimiento) y abajo el titular grande con una palabra en celeste `--highlight` y una línea de bajada. Sin franjas, sin puntos de colores, sin avatares ni bloques resaltados: el panel acompaña, no compite con el formulario.
- **Derecha**: logo, "Bienvenido de vuelta", campos con icono (Usuario: DNI o correo; Contraseña con mostrar/ocultar), enlace "Olvidé mi contraseña" junto a la etiqueta, "Mantener la sesión iniciada", botón primario de 52 px a todo el ancho, separador y SSO Microsoft / Google en botones secundarios.
- **Errores en línea**, no en modal: "Tu cuenta está inactiva. Comunícate con tu coordinador…" como alerta roja encima del formulario.
- Móvil: el hero se reduce a una franja con el titular; el formulario va debajo.

## 7. Pantallas por rol

| Rol | Pantalla | Tarjeta marina |
|---|---|---|
| Administrador | Panel: KPIs, gráfico mensual, calendario de vencimientos, tabla de capacitaciones; detalle con recorrido | Cumplimiento global |
| Supervisor | Mi equipo: KPIs, filtros en pastilla, selección masiva, drawer del trabajador | Al día |
| Trabajador | Una columna, 16 px, nav en pastilla; reproductor con recorrido a la izquierda | Continuar donde lo dejaste |

## 8. Movimiento

140 ms color/hover, 200 ms menús, 260 ms drawers y modales. Botones con `scale(.98)` al presionar. Solo `opacity` y `transform`. `prefers-reduced-motion` anula todo.

## 9. Anti-patrones

- Rayas, texturas o patrones decorativos en superficies marinas.
- Más de una tarjeta marina por vista, o marino para acciones primarias (eso es azul real).
- Bordes o sombras en tarjetas planas; textura sobre fondos blancos.
- Colores por tipo de contenido; emojis como iconos; mezclar Material Symbols con Lucide.
- Foto de banco en el login; error de login en un modal; recargar el panel del login con texturas, puntos o avatares.
- Estado solo con color; texto gris por debajo de `--text-tertiary`.
- Autoplay de video en el reproductor.

## 10. Checklist de entrega

- [ ] Contraste ≥ 4.5:1 en claro y oscuro (pares de la sección 2)
- [ ] Foco visible; botones icono con `aria-label`
- [ ] Objetivos ≥ 44 px
- [ ] Un primario y una tarjeta marina por vista
- [ ] Probado a 375, 768, 1024 y 1440 px sin scroll horizontal de página
- [ ] `prefers-reduced-motion` respetado

## 11. Migración en el código

1. Agregar `@fontsource/plus-jakarta-sans` y cambiar `--font-sans`.
2. Reemplazar la capa semántica de `apps/client/src/index.css` con `tokens.css`, mapeando a shadcn: `--background`→`--bg`, `--card`→`--surface`, `--primary`→`--primary`, `--secondary`→`--surface-2`, `--muted-foreground`→`--text-secondary`, `--input`→`--border`, `--destructive`→`--danger`; agregar `--strong` y `--highlight`.
3. Radios: `--radius-ds-control: 999px` (botones), inputs 14, `--radius-ds-card: 20px`, `--radius-ds-modal: 28px`.
4. Eliminar `.ds-app` (degradado), `backdrop-filter` de tarjetas y tablas, y `.apollo-feature::before`.
5. Retirar `apollo-cian`, `-turquesa`, `-dorado` y los `material-symbols-outlined` restantes.

## 12. Vista del trabajador por módulos

Prototipo: [`prototipo-trabajador.html`](prototipo-trabajador.html). Inspirada en los cursos por módulos (índice lateral + temas numerados), sin copiar la marca de ninguna plataforma.

- **Decisión (7 dic 2026): cápsula = módulo.** No se agrega un nivel de módulo al modelo de datos. Cada cápsula del recorrido se muestra como `Módulo n`, en el orden guardado. Sus **temas** (`n.0`, `n.1`…) se derivan del contenido: `n.0` introducción con el objetivo (descripción de la cápsula), tramos de diapositivas o páginas, tramos de video entre preguntas ancladas y un «Comprueba tu comprensión» con esas preguntas. Las cápsulas de juego son módulos de actividades prácticas. La **evaluación final** (banco de preguntas sueltas, nota mínima, intentos) va al cierre y se desbloquea al completar todos los módulos.
- **Índice lateral** (320 px): módulos plegables con anillo de avance, temas con punto de estado (hecho, actual, pendiente), icono para actividades y cuestionarios. En tableta y móvil es un cajón que se abre con «Contenido».
- **Cabecera del curso**: tarjeta marina con título, fecha límite, módulos completados y «Salir».
- **Página del tema**: miga «Módulo n › n.m», título grande, contenido (visor de diapositivas con zoom y miniaturas, video con preguntas que lo pausan, documento, actividad o cuestionario) y **paginador** con el nombre del tema anterior y siguiente.
- **Actividades prácticas** (juegos de la HU): ordenar, emparejar y clasificar, con cabecera marina, «Reiniciar» y aviso de que no cuentan para la nota.
- **Mis capacitaciones**: grupos Pendientes → En curso → Sin intentos → Aprobadas, urgencia (venció, vence hoy, vence pronto), barra segmentada por módulo e historial del puesto anterior.
