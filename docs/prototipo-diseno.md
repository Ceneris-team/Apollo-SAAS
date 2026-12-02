# Prototipo de diseño Apollo

Rama `prototipo-diseno`, basada en `dev` (`902860e`).

## Dirección visual

- Marco exterior celeste pastel con un lienzo blanco redondeado; barra lateral flotante azul grisáceo de esquinas suaves con el archivo original `apollo-logo.webp` integrado y selección azul pastel en forma de cápsula.
- Tarjetas claras con transparencia sutil, acciones azul profundo, iconos lineales y acentos oscuros pequeños. Los bloques usan radios suaves y espacios regulares.
- Cabecera blanca sin migas de navegación. La empresa actual aparece a la izquierda en una tarjeta independiente con nombre y logo real de la sesión; no se ofrece un selector de empresas.
- El mismo sistema de tokens, tarjetas, botones, tablas y modales se aplica a todas las rutas existentes en `dev`.
- Las tablas de gestión se colocan dentro de superficies claras redondeadas, con encabezados suaves, separadores finos, números alineados y estados compactos; conservan el desplazamiento horizontal en pantallas pequeñas.
- Diseño adaptable: menú lateral completo en escritorio, compacto en tableta y cajón en móvil.

## Datos del inicio

El panel inicial consulta `/api/capacitaciones` y muestra totales, pendientes de revisión, distribución por estado y cursos recientes de la empresa autenticada. No se muestran cifras inventadas del diseño de referencia. La vista del superadministrador mantiene su acceso a Empresas.

## Alcance de la rama base

Esta rama nace exactamente de `dev`. Algunas pantallas presentes en otras ramas de desarrollo (por ejemplo, la experiencia del trabajador) no forman parte de esa base y no se incorporan artificialmente aquí. Al integrarlas, reutilizarán la paleta y los componentes del prototipo.
