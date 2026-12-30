import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calcularInforme,
  bloquearSinInforme,
  cargarReferencias,
  evaluarReferencias,
  preguntaAceptada,
} from './evaluacion-ia.mjs'

test('HT-16: 8 de 10 preguntas aceptadas producen 80 %', () => {
  const resultados = Array.from({ length: 10 }, (_, indice) => ({
    id: `c${indice + 1}`,
    titulo: `C${indice + 1}`,
    evaluadas: 1,
    aceptadas: indice < 8 ? 1 : 0,
    rechazadas: indice < 8 ? 0 : 1,
    error: null,
  }))
  const informe = calcularInforme(resultados, {
    prompt: 'prompt-v1',
    modelo: 'modelo-v1',
  })
  assert.equal(informe.porcentaje, 80)
  assert.equal(informe.permitePublicar, true)
})

test('HT-16: cero preguntas y errores no dan porcentaje engañoso', () => {
  const vacio = calcularInforme([
    { id: 'c1', titulo: 'C1', evaluadas: 0, aceptadas: 0, rechazadas: 0, error: null },
  ])
  assert.equal(vacio.porcentaje, 0)
  assert.equal(vacio.permitePublicar, false)

  const conError = calcularInforme([
    {
      id: 'c1',
      titulo: 'C1',
      evaluadas: 1,
      aceptadas: 0,
      rechazadas: 1,
      error: 'timeout del modelo',
    },
  ])
  assert.equal(conError.permitePublicar, false)
  assert.match(conError.resultados[0].error, /timeout/)
})

test('HT-16: el bloqueo exige 80 %, información del prompt y modelo', () => {
  const base = {
    porcentaje: 79.9,
    permitePublicar: false,
    prompt: 'prompt-v1',
    modelo: 'modelo-v1',
  }
  assert.match(bloquearSinInforme(base, 'prompt-v1', 'modelo-v1'), /79.9/)
  assert.match(bloquearSinInforme(null, 'prompt-v1', 'modelo-v1'), /No existe/)
  assert.match(
    bloquearSinInforme(
      { ...base, porcentaje: 80, permitePublicar: true },
      'prompt-v2',
      'modelo-v1',
    ),
    /otro prompt/,
  )
  assert.match(
    bloquearSinInforme(
      { ...base, porcentaje: 80, permitePublicar: true },
      'prompt-v1',
      'modelo-v2',
    ),
    /otro modelo/,
  )
  assert.equal(
    bloquearSinInforme(
      { ...base, porcentaje: 80, permitePublicar: true },
      'prompt-v1',
      'modelo-v1',
    ),
    null,
  )
})

test('HT-16: pregunta aceptada solo si sale del material y coincide la respuesta esperada', () => {
  const esperada = {
    questionText: '¿Dónde se dirige el extintor?',
    clave: 'base del fuego',
    correcta: 'A la base del fuego',
  }
  assert.equal(
    preguntaAceptada(
      {
        questionText: '¿Dónde se dirige el extintor?',
        options: [
          { id: 'a', text: 'A la base del fuego' },
          { id: 'b', text: 'A la llama superior' },
        ],
        correctOptionIds: ['a'],
      },
      esperada,
      'Apunta a la base del fuego.',
    ),
    true,
  )
  assert.equal(
    preguntaAceptada(
      {
        questionText: '¿Dónde se dirige el extintor?',
        options: [
          { id: 'a', text: 'A la llama superior' },
          { id: 'b', text: 'A la base del fuego' },
        ],
        correctOptionIds: ['a'],
      },
      esperada,
      'Apunta a la base del fuego.',
    ),
    false,
  )
})

test('HT-16: las 10 referencias existen y el modo simulado alcanza el umbral', async () => {
  const referencias = await cargarReferencias()
  assert.equal(referencias.length, 10)
  const informe = await evaluarReferencias(
    referencias,
    async (referencia) =>
      JSON.stringify({
        preguntas: referencia.preguntasEsperadas.map((esperada, indice) => ({
          id: `p-${indice + 1}`,
          type: 'OPCION_UNICA',
          questionText: esperada.questionText,
          options: [
            { id: 'a', text: esperada.correcta },
            { id: 'b', text: esperada.distractor },
          ],
          correctOptionIds: ['a'],
          explanation: esperada.explicacion,
        })),
      }),
    { prompt: 'prompt-v1', modelo: 'simulado-v1' },
  )
  assert.equal(informe.evaluadas, 10)
  assert.equal(informe.aceptadas, 10)
  assert.equal(informe.porcentaje, 100)
  assert.equal(informe.permitePublicar, true)
})
