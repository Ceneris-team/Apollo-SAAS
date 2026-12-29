import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const UMBRAL_PUBLICACION = 80

const aqui = dirname(fileURLToPath(import.meta.url))
const fixturesDir = join(aqui, 'evaluacion-ia')

export function normalizarPregunta(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function preguntaAceptada(generada, esperada, material) {
  if (!generada || typeof generada !== 'object') return false
  const textoGenerado = normalizarPregunta(generada.questionText)
  const textoEsperado = normalizarPregunta(esperada.questionText)
  if (!textoEsperado) return false

  const correctas = Array.isArray(generada.correctOptionIds) ? generada.correctOptionIds : []
  const opciones = Array.isArray(generada.options) ? generada.options : []
  const correcta =
    correctas.length === 1 ? opciones.find((opcion) => opcion.id === correctas[0]) : null
  if (!correcta) return false
  if (normalizarPregunta(correcta.text) !== normalizarPregunta(esperada.correcta)) return false
  if (!normalizarPregunta(material).includes(normalizarPregunta(esperada.fuente))) return false
  return textoGenerado === textoEsperado || textoGenerado.includes(textoEsperado)
}

export function calcularInforme(resultados, meta = {}) {
  const evaluadas = resultados.reduce((total, resultado) => total + resultado.evaluadas, 0)
  const aceptadas = resultados.reduce((total, resultado) => total + resultado.aceptadas, 0)
  const porcentaje = evaluadas === 0 ? 0 : Number(((aceptadas / evaluadas) * 100).toFixed(1))
  return {
    fecha: meta.fecha ?? new Date().toISOString(),
    prompt: meta.prompt ?? '',
    modelo: meta.modelo ?? '',
    proveedor: meta.proveedor ?? '',
    capacitaciones: resultados.length,
    evaluadas,
    aceptadas,
    rechazadas: evaluadas - aceptadas,
    porcentaje,
    umbral: UMBRAL_PUBLICACION,
    permitePublicar: evaluadas > 0 && porcentaje >= UMBRAL_PUBLICACION,
    resultados,
  }
}

export function extraerPreguntas(salida) {
  const limpia = String(salida)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
  const dato = JSON.parse(limpia)
  if (Array.isArray(dato)) return dato
  if (Array.isArray(dato.preguntas)) return dato.preguntas
  if (Array.isArray(dato.capsulas)) {
    return dato.capsulas.flatMap((capsula) =>
      Array.isArray(capsula.preguntas) ? capsula.preguntas : [],
    )
  }
  throw new Error('La respuesta no contiene una lista de preguntas.')
}

export async function cargarReferencia(id) {
  const dato = JSON.parse(await readFile(join(fixturesDir, `${id}.json`), 'utf8'))
  if (!dato.id || !dato.material || !Array.isArray(dato.preguntasEsperadas)) {
    throw new Error(`Referencia HT-16 inválida: ${id}`)
  }
  return dato
}

export async function cargarReferencias() {
  const ids = Array.from({ length: 10 }, (_, indice) => `ht16-${indice + 1}`)
  return Promise.all(ids.map(cargarReferencia))
}

export async function evaluarReferencias(referencias, generar, meta = {}) {
  const resultados = []
  for (const referencia of referencias) {
    try {
      const salida = await generar(referencia)
      const generadas = extraerPreguntas(salida)
      let aceptadas = 0
      for (const esperada of referencia.preguntasEsperadas) {
        const candidata = generadas.find((generada) =>
          preguntaAceptada(generada, esperada, referencia.material),
        )
        if (candidata) aceptadas += 1
      }
      resultados.push({
        id: referencia.id,
        titulo: referencia.titulo,
        evaluadas: referencia.preguntasEsperadas.length,
        aceptadas,
        rechazadas: referencia.preguntasEsperadas.length - aceptadas,
        error: null,
      })
    } catch (error) {
      resultados.push({
        id: referencia.id,
        titulo: referencia.titulo,
        evaluadas: referencia.preguntasEsperadas.length,
        aceptadas: 0,
        rechazadas: referencia.preguntasEsperadas.length,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }
  return calcularInforme(resultados, meta)
}

export function bloquearSinInforme(informe, promptEsperado, modeloEsperado) {
  if (!informe) return 'No existe un informe de evaluación de calidad.'
  if (!informe.permitePublicar) {
    return `La aceptación fue ${informe.porcentaje}% y debe ser al menos ${UMBRAL_PUBLICACION}%.`
  }
  if (promptEsperado && informe.prompt !== promptEsperado) {
    return 'El informe pertenece a otro prompt.'
  }
  if (modeloEsperado && informe.modelo !== modeloEsperado) {
    return 'El informe pertenece a otro modelo.'
  }
  return null
}

function promptSistema() {
  return [
    'Genera preguntas de capacitación laboral solo con el material entregado.',
    'Devuelve exclusivamente JSON con una propiedad "preguntas" y preguntas con:',
    'questionText, options [{ id, text }], correctOptionIds y explanation.',
    'Una sola opción debe ser correcta.',
  ].join(' ')
}

async function runnerSimulado(referencia) {
  return JSON.stringify({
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
  })
}

async function runnerBedrock(referencia) {
  const { BedrockRuntimeClient, ConverseCommand } = await import('@aws-sdk/client-bedrock-runtime')
  const region = process.env.AWS_REGION?.trim()
  const modelId = process.env.AI_GATEWAY_MODEL_ID?.trim()
  if (!region || !modelId) {
    throw new Error('Faltan AWS_REGION y AI_GATEWAY_MODEL_ID para la evaluación real.')
  }
  const cliente = new BedrockRuntimeClient({ region })
  const respuesta = await cliente.send(
    new ConverseCommand({
      modelId,
      system: [{ text: promptSistema() }],
      messages: [{ role: 'user', content: [{ text: referencia.material }] }],
      inferenceConfig: { maxTokens: 4_000 },
    }),
  )
  return (respuesta.output?.message?.content ?? [])
    .flatMap((bloque) => (typeof bloque.text === 'string' ? [bloque.text] : []))
    .join('')
}

async function escribirInforme(informe, ruta) {
  await mkdir(dirname(ruta), { recursive: true })
  await writeFile(ruta, `${JSON.stringify(informe, null, 2)}\n`, 'utf8')
  const md = [
    '# Informe HT-16 de evaluación de calidad de IA',
    '',
    `- Fecha: ${informe.fecha}`,
    `- Proveedor: ${informe.proveedor || 'no indicado'}`,
    `- Modelo: ${informe.modelo || 'no indicado'}`,
    `- Prompt: ${informe.prompt || 'no indicado'}`,
    `- Capacitaciones: ${informe.capacitaciones}`,
    `- Preguntas evaluadas: ${informe.evaluadas}`,
    `- Preguntas aceptadas: ${informe.aceptadas}`,
    `- Preguntas rechazadas: ${informe.rechazadas}`,
    `- Porcentaje: ${informe.porcentaje}%`,
    `- Umbral: ${informe.umbral}%`,
    `- Permite publicar: ${informe.permitePublicar ? 'Sí' : 'No'}`,
    '',
    '## Detalle',
    '',
    ...informe.resultados.map(
      (resultado) =>
        `- ${resultado.id}: ${resultado.aceptadas}/${resultado.evaluadas}${resultado.error ? ` (error: ${resultado.error})` : ''}`,
    ),
    '',
  ].join('\n')
  await writeFile(ruta.replace(/\.json$/i, '.md'), md, 'utf8')
}

const ejecutadoDirectamente = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (ejecutadoDirectamente) {
  const argumentos = new Set(process.argv.slice(2))
  const real = argumentos.has('--real')
  const bloquear = argumentos.has('--block')
  const indiceReport = process.argv.indexOf('--report')
  const rutaJson =
    indiceReport >= 0 && process.argv[indiceReport + 1]
      ? process.argv[indiceReport + 1]
      : join(process.cwd(), 'ht16-informe.json')
  const referencias = await cargarReferencias()
  const modelo = real
    ? (process.env.AI_GATEWAY_MODEL_ID?.trim() ?? '')
    : (process.env.HT16_SIMULATED_MODEL?.trim() ?? 'modelo-simulado')
  const prompt = real
    ? (process.env.HT16_PROMPT_VERSION?.trim() ?? 'prompt-del-repositorio-v1')
    : 'prompt-simulado-v1'
  const informe = await evaluarReferencias(referencias, real ? runnerBedrock : runnerSimulado, {
    prompt,
    modelo,
    proveedor: real ? 'bedrock' : 'simulado',
  })
  await escribirInforme(informe, rutaJson)
  const bloqueo = bloquear ? bloquearSinInforme(informe, prompt, modelo) : null
  console.log(JSON.stringify(informe, null, 2))
  if (bloqueo) {
    console.error(`HT-16 bloquea la publicación: ${bloqueo}`)
    process.exitCode = 1
  }
}
