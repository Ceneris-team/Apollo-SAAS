# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: hu03-r2.spec.cjs >> HU-03 · CA-02 · mensaje de bloqueo de almacenamiento en Edge
- Location: ..\..\qa-run\hu03-r2.spec.cjs:6:1

# Error details

```
Error: a los 5 s: «Esperando conexión para iniciar» · 2 intento(s) de iniciar (409 LIMITE_ALCANZADO)

expect(received).not.toBe(expected) // Object.is equality

Expected: not "Fallido"
```

```
Error: a los 90 s, tras 9 intentos: «El archivo no cabe en el almacenamiento de tu empresa: quedan 0 MB libres de 100 MB del plan Estándar. Las partes confirmadas se conservan; pulsa Reanudar.»

expect(received).not.toBe(expected) // Object.is equality

Expected: not "Fallido"
```

# Test source

```ts
  1  | const { test, expect } = require('C:/Proyectos/SIGMA/backend/node_modules/playwright/test.js');
  2  | const { spawnSync } = require('node:child_process');
  3  | const { readFileSync } = require('node:fs');
  4  | const { join } = require('node:path');
  5  | 
  6  | test('HU-03 · CA-02 · mensaje de bloqueo de almacenamiento en Edge', async ({}, info) => {
  7  |   const run = spawnSync(process.execPath, ['../../qa-run/ca-navegador.mjs', process.env.QA_EV], {
  8  |     cwd: join(__dirname, '../apps/api'), encoding: 'utf8', timeout: 230000
  9  |   });
  10 |   process.stdout.write(run.stdout || '');
  11 |   process.stderr.write(run.stderr || '');
  12 |   expect(run.error).toBeUndefined();
  13 |   expect(run.status).toBe(0);
  14 |   const original = join(process.env.QA_EV, 'hu03-navegador.json');
  15 |   await info.attach('Resultado original de la automatización', {path: original, contentType: 'application/json'});
  16 |   const { resultados } = JSON.parse(readFileSync(original, 'utf8'));
  17 |   for (const resultado of resultados) {
  18 |     await test.step(resultado.cp + ' · ' + resultado.nombre, async () => {
> 19 |       expect.soft(resultado.resultado, resultado.obtenido).not.toBe('Fallido');
     |                                                                ^ Error: a los 90 s, tras 9 intentos: «El archivo no cabe en el almacenamiento de tu empresa: quedan 0 MB libres de 100 MB del plan Estándar. Las partes confirmadas se conservan; pulsa Reanudar.»
  20 |     });
  21 |   }
  22 | });
  23 | 
  24 | 
```