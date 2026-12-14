const { test, expect } = require('C:/Proyectos/SIGMA/backend/node_modules/playwright/test.js');
const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

test('HU-03 · CA-02 · mensaje de bloqueo de almacenamiento en Edge', async ({}, info) => {
  const run = spawnSync(process.execPath, ['../../qa-run/ca-navegador.mjs', process.env.QA_EV], {
    cwd: join(__dirname, '../apps/api'), encoding: 'utf8', timeout: 230000
  });
  process.stdout.write(run.stdout || '');
  process.stderr.write(run.stderr || '');
  expect(run.error).toBeUndefined();
  expect(run.status).toBe(0);
  const original = join(process.env.QA_EV, 'hu03-navegador.json');
  await info.attach('Resultado original de la automatización', {path: original, contentType: 'application/json'});
  const { resultados } = JSON.parse(readFileSync(original, 'utf8'));
  for (const resultado of resultados) {
    await test.step(resultado.cp + ' · ' + resultado.nombre, async () => {
      expect.soft(resultado.resultado, resultado.obtenido).not.toBe('Fallido');
    });
  }
});

