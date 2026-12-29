# Fallas frecuentes

Defectos que QA ya devolvió; los `DEF-` son ejemplos de Apollo, pero aplican a cualquier proyecto.
Revisa solo los bloques que toca el ticket.

## Siempre

- **El resultado llega hasta el final del flujo.** Lo que se guarda se ve donde lo usa la
  otra persona: vista previa, curso del trabajador, reporte y PDF. (DEF-203: la foto se
  guardaba y no salía en ningún juego. DEF-200: el certificado emitido salía sin firma.)
- **Conectado al flujo real**, no solo probado como pieza suelta. (DEF-49, DEF-51)
- **Los límites del criterio son exactos:** prueba el valor justo, uno menos y uno más.
  (DEF-26: rechazaba la clave de 8 caracteres. DEF-115: rechazaba 3 y 5 minutos exactos.)
- **Todos los tipos:** si el criterio abarca varios (juegos, preguntas, archivos), prueba cada uno. (DEF-52, DEF-203)
- **Todos los estados:** borrador, en revisión, publicado y reactivado. (DEF-134, DEF-143, DEF-175, DEF-197)
- **Un mismo dato dice lo mismo** en cada pantalla y reporte: estado, nota, decimales. (DEF-71, DEF-126, DEF-142, DEF-147)
- **Lo que ya existía sigue abriendo** con los datos guardados antes del cambio. (DEF-185)

## API

- Dato nulo, ausente, vacío, de más, con solo espacios o caracteres invisibles, texto o número
  enorme: responde 400 o 409, nunca 500. (DEF-32, DEF-129, DEF-132, DEF-196, DEF-199)
- Todos los mensajes en español, también los de librerías: archivo o campo de más,
  identificador inválido, permiso denegado. Dicen qué hacer, sin nombres técnicos.
  (DEF-108, DEF-181, DEF-190)
- Dos guardados a la vez, doble clic u otra pestaña: no duplican, no borran, no dan 500.
  (DEF-94, DEF-141, DEF-205)
- Cada rol del ticket puede lo suyo y los demás reciben 403 o 404. Prueba supervisor,
  trabajador y otra empresa. (DEF-16, DEF-167)
- El servidor valida lo que valida la pantalla: ninguna regla se salta llamando directo a la API.
  (DEF-84, DEF-155, DEF-157)

## Pantalla

- A 375 px nada se corta ni se desborda, con nombres largos y sin espacios. (DEF-202, DEF-206)
- Tampoco en celular horizontal, y en laptop de 768 px de alto ningún botón queda tapado. (DEF-160, DEF-180)
- Botones y campos táctiles de al menos 44 px. (DEF-45, DEF-46)
- Se usa con teclado: Enter abre, Esc cierra, el foco va al campo con error. (DEF-174, DEF-179)
- Se lee con tema claro, oscuro y el color de la empresa. (DEF-34, DEF-73)
- Sin conexión o con error del servidor hay un mensaje útil y se puede reintentar. (DEF-159)
- Singular y plural correctos («1 página»), y un archivo pequeño no dice «0 MB». (DEF-64, DEF-65)
- Borrar o reemplazar trabajo pide confirmar; salir con cambios sin guardar avisa. (DEF-144, DEF-145, DEF-188)
- Cerrar a la mitad y volver, también desde otro equipo, conserva el avance. (DEF-163, DEF-165, DEF-166)
- La acción que no se puede hacer no se ofrece, o dice por qué. (DEF-194)

## Datos, fechas y texto

- Las fechas salen iguales en pantalla, reporte y PDF en hora de Perú, también de noche.
  (DEF-21, DEF-44, DEF-209)
- Tildes y eñes se conservan, y «Área» y «Area» no crean duplicados. (DEF-29, DEF-208)
- La migración también se aplica sobre una base con datos reales: duplicados, nulos y
  registros antiguos. El script solo la prueba en una base vacía. (DEF-33, DEF-60)

## Archivos, colas, IA y servicios externos

- Archivo al límite del tamaño, dañado, de celular (vertical, 48 MP) y con tildes en el
  nombre. (DEF-39, DEF-100, DEF-204)
- Si el servicio externo falla o tarda, el estado termina en error visible con reintento que
  funciona, sin quedar «Preparando» para siempre. (DEF-102, DEF-106, DEF-187)
- Un mensaje repetido no procesa ni cobra dos veces. (DEF-58, DEF-172)
- Si falla un paso a la mitad, no quedan archivos huérfanos ni datos a medias. (DEF-136)

## PDF

- Abre el PDF **emitido**, no la vista previa: imágenes, firmas, QR y una sola página con
  nombres y cargos largos. (DEF-127, DEF-200, DEF-212)

## Dependencias y entorno

- Una dependencia o variable nueva está en `package.json`, `.env.example`, el `Dockerfile` y
  CDK si corresponde. (DEF-01, DEF-15, DEF-109)
