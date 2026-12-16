// QA HU-52 · CP-754: la fórmula de la API, la del simulador de la pantalla y la calculada por QA con fracciones exactas dan la misma nota.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url), api = require('../../../apps/api/dist/capacitaciones/pesos-nota.js'), web = await import('../../../apps/client/src/features/admin/capacitaciones/pesosNota.ts'), { esperada } = require('./qa_hu52_lib.cjs')
let s = 52; const azar = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n) }
for (const modo of api.REDONDEOS) test(`CP-754 · ${modo}: 20 000 combinaciones de pesos y aciertos`, () => {
  for (let k = 0; k < 20000; k++) { const n = 1 + azar(6), cortes = Array.from({ length: n - 1 }, () => azar(10001)).sort((a, b) => a - b), act = []; let prev = 0
    for (const c of [...cortes, 10000]) { const e = 1 + azar(24); act.push([(c - prev) / 100, azar(e + 1), e]); prev = c }
    const pesos = Object.fromEntries(act.map(([p], i) => ['a' + i, p])), e = esperada(act, modo)
    assert.equal(api.errorPesos(act.map((_, i) => ({ id: 'a' + i })), pesos), null)
    assert.equal(api.calcularNota(new Map(act.map(([, a, t], i) => ['a' + i, Array.from({ length: t }, (_, j) => j < a)])), pesos, modo, []), e, JSON.stringify({ act, modo }))
    assert.equal(web.notaSimulada(act.map(([, , t], i) => ({ id: 'a' + i, elementos: t })), Object.fromEntries(act.map(([p], i) => ['a' + i, String(p)])), Object.fromEntries(act.map(([, a], i) => ['a' + i, a])), modo), e) } })
