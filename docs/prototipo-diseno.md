# Prototipo de diseño Apollo

Rama `prototipo-diseno`, basada en `dev` (`902860e`).

## Dirección visual

- Barra lateral blanca con el archivo original `apollo-logo.webp` integrado sin recuadro y selección negra.
- Fondo celeste pastel y blanco, tarjetas translúcidas, acciones azul profundo y un panel casi negro con motivo orbital discreto.
- Cabecera celeste pastel, sin migas de navegación. La empresa actual aparece a la izquierda en una tarjeta independiente con nombre y logo real de la sesión; no se ofrece un selector de empresas.
- El mismo sistema de tokens, tarjetas, botones, tablas y modales se aplica a todas las rutas existentes en `dev`.
- Las tablas de gestión usan encabezados celestes discretos, bordes finos, números alineados y estados compactos; conservan el desplazamiento horizontal en pantallas pequeñas.
- Diseño adaptable: menú lateral completo en escritorio, compacto en tableta y cajón en móvil.

## Datos del inicio

El panel inicial consulta `/api/capacitaciones` y muestra totales, pendientes de revisión, distribución por estado y cursos recientes de la empresa autenticada. No se muestran cifras inventadas del diseño de referencia. La vista del superadministrador mantiene su acceso a Empresas.

## Alcance de la rama base

Esta rama nace exactamente de `dev`. Algunas pantallas presentes en otras ramas de desarrollo (por ejemplo, la experiencia del trabajador) no forman parte de esa base y no se incorporan artificialmente aquí. Al integrarlas, reutilizarán la paleta y los componentes del prototipo.
