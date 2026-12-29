# Recorrido en pantalla

Lo hace la IA, no el dev: abre la app en un navegador real, usa el cambio como lo haría un
usuario y guarda las capturas. El informe toma de aquí el resultado; no se escribe a mano.

## 1. Levantar la app

Ejecuta en segundo plano y espera a que aparezca «App de prueba»:

```sh
node .claude/dev/pruebas.mjs --ticket CLAVE-147 --tipo hu --servir
```

Deja la dirección y las cuentas en `.pre-qa/CLAVE-147/app.json`. Para apagarla, borra ese archivo.
Si el perfil no sabe levantar la app, hazlo como dice el README, siempre en local, y pasa
`{ web, cuentas, entrar }` como segundo dato de `iniciar()`. Agrega luego `entrar` al perfil.

## 2. Escribir el recorrido

Crea `.pre-qa/CLAVE-147/recorrido.mjs`. Lee antes las pantallas para usar los textos reales:

```js
import { iniciar } from '../../.claude/dev/navegador.mjs'

const r = await iniciar('CLAVE-147')

await r.recorrido(
  { que: 'Subir una foto y verla en la vista previa', criterios: ['CA-1', 'DEF-203'], rol: 'Administrador', cuenta: 'admin.demo', pantalla: 'laptop' },
  async ({ page, foto }) => {
    await page.goto('/ruta')
    await page.getByRole('button', { name: 'Guardar' }).click()
    await page.getByText('Guardado').waitFor()
    await foto('La foto quedó guardada')
  },
)

await r.terminar()
```

Ejecútalo con `node .pre-qa/CLAVE-147/recorrido.mjs`.

## 3. Qué debe cubrir

- Cada criterio o defecto que se vea en pantalla, con los códigos del ticket en `criterios`.
- El flujo **hasta el final**: si uno guarda y otro lo ve, entra también como el otro.
- El rol del ticket y uno que no debe poder, marcado con `sin_permiso: true` junto a `rol`. En una HU, el informe
  exige ese recorrido y uno en `celular`, o el motivo en `no_aplica`.
- `laptop` y `celular` (375 px) en las pantallas que cambiaron.
- En un bug, los pasos exactos del reporte.

Comprueba el resultado, no solo que la página abre: espera el texto, cuenta los elementos o revisa
que la imagen cargó (`naturalWidth > 0`). Si no es lo esperado, lanza un error.
El script marca falla por su cuenta si hay errores en la página, respuestas 500 o desborde a lo ancho.

Los datos que falten se crean por la app o su API con la cuenta de prueba, nunca simulando respuestas.

## 4. Mirar las capturas

Al terminar, el script junta en hojas (`hoja-1.jpg`…) solo las capturas nuevas, distintas o que fallaron. Abre
**esas hojas**, no las capturas sueltas: texto cortado, botones tapados, imágenes vacías o mensajes raros no los
detecta el script. Si algo no se distingue, abre esa captura. Si ves algo mal, es una falla.

Para repetir el recorrido tras un arreglo, sin gastar una corrida completa, vuelve a levantar la app con
`--solo smoke --servir`.

## Cuando no se puede

- Cámara, teléfono real, AWS, correo o IA reales: va en `servidor_pruebas`; si falta desplegar, sale como observación.
- HT sin nada visible: escribe el motivo en `sin_recorrido`. En una HU o un bug no se acepta.
- La app no abre: es una falla. Se corrige o el ticket queda NO LISTO.
