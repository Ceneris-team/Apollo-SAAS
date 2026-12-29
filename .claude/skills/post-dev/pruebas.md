## 1. Leer el ticket

1. Lee el ticket: lo que pegó el dev o, con Jira conectado, el ticket y sus comentarios; si es subtarea, también
   la historia padre, que tiene los criterios. Si falta algo, pide el texto; no lo supongas.
2. Elige el tipo: `HU-nn` → `hu` · `HT-nn` o etiqueta `Historia_Tecnica` → `ht` · `DEF-nn` o devuelto por QA → `bug`.
3. Lista lo que hay que cumplir: cada criterio **y cada detalle de la conversación**. En un bug: pasos,
   resultado esperado y criterio de cierre de cada defecto abierto.
4. Si un criterio es ambiguo, pregunta antes de probar.

### Si QA lo devolvió

La meta: que QA no encuentre nada más.

1. Usa el último comentario consolidado de QA. Si el dev ya lo pegó, no lo busques. Si no, y tienes Jira conectado,
   léelo en la **subtarea de QA**; si no, **pide que lo pegue completo**. No sigas sin él. Anota **todos** los
   defectos abiertos y lo «bloqueado» o «sin probar»: ahí suelen estar los siguientes.
2. Reproduce cada defecto antes de tocar el código. Si no puedes, pregunta; no lo des por corregido.
3. Escribe **antes del arreglo** las pruebas de la tabla «Pruebas que debe traer el arreglo» del comentario de
   QA, con sus datos y variantes. Es el mínimo: agrega las que falten. Si una no aplica, di por qué en `pendiente`.
4. Corrige la causa, no el ejemplo. Busca el mismo error en las pantallas, roles y rutas que usan ese código.
5. Prueba las variantes **del código que tocaste**: crear, editar, reemplazar, borrar, repetir y los demás roles.
   Fuera de eso, anótalo como pendiente.
6. Vuelve a probar **todos** los criterios, no solo los que QA marcó.

Los defectos nuevos del ticket también se corrigen. Van como `N-1`, `N-2`…; los `DEF-` los pone QA.

## 2. Una prueba por criterio

Arma la tabla `criterio → prueba (archivo y nombre) → resultado`. Lee cada prueba: debe fallar si el
criterio se rompe. Si falta, escríbela junto a las del módulo:

| Qué se prueba | Tipo |
|---|---|
| Reglas, cálculos, validaciones, mensajes | Unitaria del servidor |
| Lo que el usuario ve y hace | Unitaria de la web |
| Consultas, transacciones, permisos, tablas nuevas | Integración con base real |
| Recorrido por varias pantallas | E2E, si el repo ya las tiene |

- **Bug:** la prueba falla sin el arreglo y pasa con él. Compruébalo.
- **Tabla nueva con datos de empresa** (si el sistema las separa): la integración demuestra que la empresa B
  no lee ni modifica lo de la A.

## 3. Ejecutar

Desde la raíz, después de `git fetch origin`:

```sh
node .claude/dev/pruebas.mjs --ticket CLAVE-147 --tipo hu
```

Ejecuta el plan revisado según [lectura de CI](ci.md). Mantén el entorno de pruebas aislado.
- `--plan`: muestra qué correría. `--base <commit>`: para un ticket ya integrado.
- `--solo <pasos>`: repite lo que falló mientras corriges (nombres en `--plan`). El veredicto exige una
  corrida sin `--solo`.
- `--todo`: corre también aquí lo que hace la CI. Solo si el dev lo pide.
- `Bloqueado` (por ejemplo, un servicio cerrado) es **NO LISTO**.
- `Aviso` no bloquea, pero explícalo. Si hubo pruebas omitidas, di cuáles y por qué, y ejecútalas si tocan
  al ticket. Si la rama está atrasada, actualízala y repite.

## 4. Probar en pantalla

El smoke solo dice que la app arranca. **Tú, la IA, recorres la app** como un usuario; no se lo pidas al dev.

| Tipo | Qué recorrer |
|---|---|
| HU | Cada criterio, en laptop y a 375 px, con el rol del ticket y uno que no debe poder |
| HT visible o en la API | El flujo real que usa la pieza; no basta con que exista |
| HT sin nada visible | Nada: explica el motivo en `sin_recorrido` |
| Bug | Los pasos exactos del reporte y los casos vecinos del módulo |

Sigue [references/recorrido.md](references/recorrido.md): levanta la app con `--servir`, escribe y ejecuta
el recorrido, y mira las hojas de capturas que indique. Si algo falla, corrige y repite el recorrido.

**Sube toda la escalera.** Un defecto tapa a los que están detrás.

- Escribe antes el flujo completo, hasta que el último usuario ve el resultado.
- Si un paso falla, los siguientes quedan **sin probar**, no «Pasa».
- Al corregirlo, sigue desde ahí hasta el final, con los pasos nuevos que se abran.
- Si aún no se puede desbloquear, prepara los datos por la API o en la base desechable y prueba lo que
  sigue. El paso saltado continúa en falla.

Terminas cuando un recorrido de principio a fin no encuentra nada nuevo, o al llegar al tope de vueltas.

Usa como ayuda [references/fallas-frecuentes.md](references/fallas-frecuentes.md), lo que más devuelve QA: lee solo los
bloques que toca el ticket y prueba lo que tenga riesgo real en tu cambio. No hace falta marcar cada punto.

### ¿Hace falta el servidor de pruebas?

Decídelo siempre y anótalo en `servidor_pruebas`. **Sí**, si en local algo se simula o no existe:

- archivos en la nube, colas, correo, IA o vídeo reales;
- variables, secretos, dominio, HTTPS, proxy, límites de subida o tareas programadas;
- migraciones sobre datos que ya existen;
- cámara, instalación u otras funciones que exigen HTTPS o un teléfono real.

**No**, si el resultado es igual en local. Si es sí, escribe qué probar ahí y qué hace falta antes de
desplegar. `Desplegado` solo si comprobaste que el servidor tiene este commit. Si falta desplegar, no bloquea:
el informe lo pone como observación con lo que falta probar. `--plan` sugiere; tú decides.

## 5. Corregir y repetir

**NO LISTO es la lista de lo que falta arreglar, no el final.** Mientras algo falle:

1. Corrige la causa en el código. No la escondas en la prueba ni marcando «Pasa» en el JSON.
2. Agrega la prueba automática que la habría detectado.
3. Repite lo que falló hasta que pase.
4. Al final, **una sola vez**, repite todo aunque no haya commit: corrida sin `--solo` y recorrido. Un arreglo
   puede romper otra cosa.

Si sale otra falla, empieza la segunda vuelta, que es la última. Todo debe pasar a la vez, sobre el mismo código;
hacer commit de lo ya probado no obliga a repetir.

Detente y pregunta al dev solo si:

- el criterio es ambiguo o el arreglo cambia lo que pide el ticket;
- la causa está en otro módulo o ya fallaba antes: compruébalo con el commit base y repórtalo aparte;
- falta algo ajeno a ti: un acceso, una credencial, un servicio caído;
- llegaste al tope de dos vueltas.

Queda **NO LISTO**, con el motivo y quién lo resuelve, y pasa al registro de impedimento de SKILL.md.

## 6. Entregar el PDF y el comentario

1. Copia [assets/plantilla-datos.json](assets/plantilla-datos.json) a `.pre-qa/<clave>/datos.json` y complétala:
   - `que_cambio`: lo que nota el usuario, en frases cortas, sin archivos ni código.
   - `donde`: camino por el menú, ruta y rol; en una HT sin pantalla, el endpoint, la cola o el servicio.
     Comprueba en el código que la ruta existe.
   - `ci`: estado de la CI del PR y enlace a la ejecución. Con `gh` instalado, el script lo consulta solo; sin él,
     consulta la fuente del proyecto o deja el estado sin confirmar. Nunca pongas «Verde» sin haberlo visto.
   - `criterios`: todos los del ticket, con los `tipos` de prueba que de verdad se usaron. Lo no probado va
     como «No probado», nunca «Pasa».
   - `defectos`: los `DEF-` de QA y tus `N-1`, `N-2`…, cada uno con la `prueba` que lo cubre.
   - `servidor_pruebas`: lo decidido en el paso 4.
   - `puede_afectar`: otras partes que usan lo modificado.
   - Los recorridos y las capturas salen solos del paso 4.
