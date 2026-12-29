# Perfil del proyecto

La skill es la misma en todos los repos. Lo propio de cada uno va en `.claude/pre-qa/perfil.mjs`,
en la raíz del repo. Sin perfil también funciona: deduce los comandos `build`, `typecheck`,
`lint` y `test` de cada `package.json`, y la rama `dev`, `develop` o `main`. Pero así no hace
integración ni smoke, y el informe sale sin logo.

## Crear el perfil de un repo nuevo

1. Ejecuta `--plan` sin perfil para ver qué dedujo.
2. Lee los scripts, el README y el CI. Copia el ejemplo y completa solo lo que exista de verdad.
   No uses comandos que cambian archivos (`--fix`, `--write`) ni que tocan bases o nubes reales.
3. Pregunta al equipo la dirección del servidor de pruebas y quién despliega; no los supongas.
4. Ejecuta la skill completa sobre un ticket ya integrado (`--base <commit anterior>`) y revisa
   que cada paso probó algo.

```js
export default {
  proyecto: 'Mi proyecto',
  base: 'origin/develop',
  rama_integracion: 'develop',
  // Opcionales: marca del informe
  logo: 'backend/assets/logo.png',
  colores: { fondo: '#12324a', acento: '#1f6fa8' },
  // Opcionales: revisiones del cambio
  migraciones: /drizzle\/.*\.sql$/, // avisa si se edita una ya integrada
  errores_en_espanol: /^backend\/src\//,
  // Servidor de pruebas. si_cambia: qué cambios obligan a probar ahí
  servidor: {
    nombre: 'Staging',
    url: 'https://staging.ejemplo.com',
    despliega: 'nombre de quien despliega',
    si_cambia: [{ patron: /s3|correo|cola/i, motivo: 'usa servicios que en local se simulan' }],
  },
  // Opcional: el trabajo de CI que corre en cada PR. Los pasos con en_ci no se repiten en la PC del dev
  ci: { control: 'nombre del trabajo' },
  pasos: [
    { id: 'build-api', nombre: 'API', tipo: 'Estáticas', carpeta: 'backend', comando: 'npm run build', cuando: /^backend\//, grupo: 1, detiene: true },
    { id: 'unit-api', nombre: 'API', tipo: 'Unitarias', carpeta: 'backend', comando: 'npm test', cuando: /^backend\// },
  ],
}
```

## Para la prueba en pantalla

- `entrar({ page, app, cuenta })`: inicia sesión con Playwright en la pantalla de acceso del proyecto.
- Un paso con `ejecutar` puede llamar a `ctx.servir({ web, cuentas })` para dejar la app abierta con
  `--servir`. Sin él, la app se levanta como dice el README. Ver [recorrido.md](recorrido.md).
- `carpetas_node`: dónde buscar Playwright, si no está en `apps/api`, `backend`, `frontend` o `e2e`.

## Campos de un paso

| Campo | Para qué |
|---|---|
| `tipo` | Unitarias, Integración, Aislamiento, E2E, Smoke, Migraciones, Estáticas, Infraestructura, Seguridad o Rendimiento. Es lo que sale en la cabecera del PDF |
| `comando`, `carpeta`, `env` | Qué se ejecuta, dónde y con qué variables. No tiene que ser Node: sirve `pytest` o `go test ./...` |
| `cuando` | Expresión sobre los archivos cambiados, o función. Si no coincide, el paso no corre |
| `grupo` | Orden (2 si se omite). Los de un mismo grupo corren a la vez |
| `detiene` | Si falla, no se sigue con los demás |
| `informativo` | Si falla, avisa pero no bloquea. Para un lint que ya arrastra errores en la rama de integración |
| `en_ci` | La CI del PR ya lo prueba completo: aquí no se repite. Compruébalo en el archivo de la CI |
| `rapido` | Versión corta de un paso `en_ci`, solo con lo que cambió: `{ comando }` o `{ ejecutar }` |
| `sin_conteo` | El comando no dice cuántas pruebas pasaron. Sin esto, cero pruebas sale como Aviso |
| `ejecutar` | Función en lugar de `comando`, para lo que necesita más pasos: base desechable, arrancar la app. Ver el perfil de Apollo |
