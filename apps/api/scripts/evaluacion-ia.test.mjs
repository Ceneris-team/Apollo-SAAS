import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calcularInforme,
  bloquearSinInforme,
  cargarReferencias,
  evaluarReferencias,
  preguntaAceptada,
  verificarConjuntoReal,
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
    fuente: 'base del fuego',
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
        explanation: 'El material indica dirigir el extintor a la base.',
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

test('DEF-5025: acepta una respuesta correcta expresada con otras palabras', () => {
  const esperada = {
    questionText: '¿Dónde se dirige el extintor?',
    clave: 'base del fuego',
    correcta: 'A la base del fuego',
    respuestasAceptadas: ['A la parte baja de las llamas'],
    fuente: 'base del fuego',
  }
  assert.equal(
    preguntaAceptada(
      {
        questionText: '¿Hacia qué parte se dirige el extintor?',
        options: [
          { id: 'a', text: 'Hacia la parte baja de las llamas' },
          { id: 'b', text: 'Hacia las llamas superiores' },
        ],
        correctOptionIds: ['a'],
        explanation: 'El material indica dirigir el extintor a la base.',
      },
      esperada,
      'En un incendio inicial, apunta a la base del fuego.',
    ),
    true,
  )
})

test('DEF-5024 y DEF-5026: las instrucciones y las preguntas extra/malformadas cuentan', async () => {
  const referencia = {
    id: 'capsula-test',
    titulo: 'Prueba',
    material: 'Apunta a la base del fuego.',
    preguntasEsperadas: [
      {
        questionText: '¿Dónde se dirige el extintor?',
        clave: 'base del fuego',
        correcta: 'A la base del fuego',
        fuente: 'base del fuego',
        explicacion: 'Se dirige a la base.',
      },
    ],
  }
  const informe = await evaluarReferencias([referencia], async () =>
    JSON.stringify({
      preguntas: [
        {
          questionText: '¿Dónde se dirige el extintor?',
          options: [
            { id: 'a', text: 'A la base del fuego' },
            { id: 'b', text: 'A las llamas superiores' },
          ],
          correctOptionIds: ['a'],
          explanation: 'El material lo indica.',
        },
        {
          questionText: '',
          options: [],
          correctOptionIds: [],
          explanation: '',
        },
      ],
    }),
  )
  assert.equal(informe.evaluadas, 2)
  assert.equal(informe.aceptadas, 1)
  assert.equal(informe.rechazadas, 1)
  assert.equal(informe.resultados[0].malformadas, 1)
  assert.equal(informe.resultados[0].extra, 1)
  assert.equal(informe.permitePublicar, false)
})

test('DEF-5026: preguntas omitidas y capacitaciones con error cuentan como rechazadas', async () => {
  const referencia = {
    id: 'curso',
    titulo: 'Curso',
    material: 'Material fuente.',
    preguntasEsperadas: [
      { questionText: 'Pregunta válida', correcta: 'Respuesta', fuente: 'fuente' },
      { questionText: 'Otra pregunta', correcta: 'Otra respuesta', fuente: 'fuente' },
    ],
  }
  const incompleto = await evaluarReferencias([referencia], async () =>
    JSON.stringify({ preguntas: [] }),
  )
  assert.equal(incompleto.evaluadas, 2)
  assert.equal(incompleto.rechazadas, 2)
  assert.equal(incompleto.resultados[0].faltantes, 2)

  const conError = await evaluarReferencias([referencia], async () => {
    throw new Error('falló el modelo')
  })
  assert.equal(conError.evaluadas, 2)
  assert.equal(conError.rechazadas, 2)
  assert.equal(conError.resultados[0].error, 'falló el modelo')
})

test('DEF-5027: el modo real rechaza las 10 referencias ficticias', () => {
  const falsas = Array.from({ length: 10 }, (_, i) => ({ id: `ht16-${i + 1}`, real: false }))
  assert.throws(() => verificarConjuntoReal(falsas), /reales|ficticias/)
  assert.throws(() => verificarConjuntoReal([]), /exactamente 10/)
  const reales = Array.from({ length: 10 }, (_, i) => ({ id: `real-${i + 1}`, real: true }))
  assert.equal(verificarConjuntoReal(reales), true)
})
