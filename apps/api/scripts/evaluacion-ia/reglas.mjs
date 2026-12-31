import { IconoJuegoSchema, UMBRAL_ACEPTACION } from '@apollo/schemas'
const texto = (x) => typeof x === 'string' && x.trim().length > 0
const normalizar = (x) =>
  typeof x === 'string'
    ? x
        .normalize('NFC')
        .toLowerCase()
        .replace(/[¿?¡!]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    : ''

export function rechazo(p, vistos = new Set()) {
  const elementos = p?.templateId
    ? [...(p.data?.steps ?? []), ...(p.data?.items ?? []), ...(p.data?.opciones ?? [])]
    : [p, ...(Array.isArray(p?.options) ? p.options : [])]
  if (elementos.some((e) => e?.icono !== undefined && !IconoJuegoSchema.safeParse(e.icono).success))
    return 'icono_invalido'
  if (p?.templateId) return rechazoJuego(p, vistos)
  const enunciado = normalizar(p?.questionText)
  if (!enunciado) return 'sin_enunciado'
  if (vistos.has(enunciado)) return 'duplicada'
  vistos.add(enunciado)
  const { options, correctOptionIds, type = 'OPCION_UNICA' } = p
  if (!['VERDADERO_FALSO', 'OPCION_MULTIPLE', 'OPCION_UNICA'].includes(type)) return 'tipo_invalido'
  if (
    !Array.isArray(options) ||
    options.length < 2 ||
    options.length > 6 ||
    options.some((o) => !texto(o?.id) || !normalizar(o.text))
  )
    return 'opciones_invalidas'
  const ids = new Set(options.map((o) => o.id.trim()))
  if (
    ids.size !== options.length ||
    new Set(options.map((o) => normalizar(o.text))).size !== options.length
  )
    return 'opciones_repetidas'
  if (
    type === 'VERDADERO_FALSO' &&
    options
      .map((o) => normalizar(o.text))
      .sort()
      .join('|') !== 'falso|verdadero'
  )
    return 'booleano_invalido'
  if (
    !Array.isArray(correctOptionIds) ||
    new Set(correctOptionIds).size !== correctOptionIds.length ||
    correctOptionIds.some((id) => !options.some((o) => o.id === id))
  )
    return 'clave_invalida'
  if (type === 'OPCION_MULTIPLE') {
    if (correctOptionIds.length < 2 || correctOptionIds.length >= options.length)
      return 'clave_multiple_invalida'
  } else if (correctOptionIds.length !== 1) return 'clave_invalida'
  return null
}

export const plantillas = [
  'drag_drop_blocks',
  'match_pairs',
  'classify_blocks',
  'true_false',
  'decision_scenario',
]

// Se comprueba el contenido pedagógico después del contrato de autoría de Apollo.
function rechazoJuego(juego, vistos) {
  const { templateId, data } = juego
  if (!plantillas.includes(templateId)) return 'plantilla_invalida'
  const filas = templateId === 'drag_drop_blocks' ? data?.steps : data?.items
  if (!Array.isArray(filas) || !filas.length) return 'juego_vacio'
  const textos = filas.map((f) => normalizar(f?.texto))
  if (textos.some((t) => !t) || filas.some((f) => !texto(f.explanation)))
    return 'contenido_incompleto'
  if (new Set(textos).size !== filas.length) return 'elemento_repetido'
  const clave = JSON.stringify([templateId, [...textos].sort()])
  if (vistos.has(clave)) return 'duplicada'
  vistos.add(clave)
  if (templateId === 'drag_drop_blocks')
    return filas.length >= 3 && filas.length <= 10 ? null : 'cantidad_pasos_invalida'
  const opciones = data.opciones
  if (
    !Array.isArray(opciones) ||
    opciones.length < 2 ||
    opciones.some((o) => !texto(o?.id) || !normalizar(o.texto))
  )
    return 'opciones_invalidas'
  const ids = new Set(opciones.map((o) => o.id))
  if (
    ids.size !== opciones.length ||
    new Set(opciones.map((o) => normalizar(o.texto))).size !== opciones.length
  )
    return 'opciones_repetidas'
  for (const f of filas) {
    const locales = f.opcionesIds
    if (
      !Array.isArray(locales) ||
      locales.length < 2 ||
      new Set(locales).size !== locales.length ||
      locales.some((id) => !ids.has(id)) ||
      !locales.includes(f.correctaId)
    )
      return 'clave_invalida'
  }
  const destinos = new Set(filas.map((f) => f.correctaId))
  if (templateId === 'classify_blocks' && destinos.size !== ids.size) return 'categoria_vacia'
  if (templateId === 'match_pairs' && destinos.size !== filas.length) return 'pareja_repetida'
  if (
    templateId === 'true_false' &&
    opciones
      .map((o) => normalizar(o.texto))
      .sort()
      .join('|') !== 'falso|verdadero'
  )
    return 'booleano_invalido'
  if (
    templateId === 'decision_scenario' &&
    (opciones.length > 4 || opciones.some((o) => !texto(o.consecuencia)))
  )
    return 'escenario_incompleto'
  return null
}

export function situaciones(juego) {
  const { opciones, items } = juego.data
  return items.map((item) => {
    const ids = item.opcionesIds
    const options = ids.map((id) => {
      const o = opciones.find((x) => x.id === id)
      return { id, text: o?.texto, icono: o?.icono, consecuencia: o?.consecuencia }
    })
    return {
      questionText: item.texto,
      icono: item.icono,
      options,
      correctOptionIds: [item.correctaId],
      explanation: item.explanation,
      error:
        ids.length > 4 || options.some((o) => !texto(o.consecuencia)) || !texto(item.explanation)
          ? 'escenario_incompleto'
          : null,
    }
  })
}

export async function calificar(preguntas, solicitadas, juzgar) {
  const vistos = new Set(),
    motivos = {}
  let malformadas = 0
  let validas = 0,
    aceptadas = 0,
    errores = 0
  function registrar(motivo) {
    motivos[motivo] = (motivos[motivo] ?? 0) + 1
  }
  for (const [i, p] of preguntas.entries()) {
    let motivo = p?.error || rechazo(p, vistos)
    if (!motivo && !p.templateId) {
      if (normalizar(p.questionText).length < 8) motivo = 'enunciado_insuficiente'
      else if (normalizar(p.explanation).length < 8) motivo = 'explicacion_insuficiente'
    }
    if (i >= solicitadas) registrar('excedente')
    if (motivo) {
      malformadas++
      registrar(motivo)
      continue
    }
    try {
      const fallo = await juzgar(p)
      if (fallo) registrar(fallo)
      else {
        validas++
        if (i < solicitadas) aceptadas++
      }
    } catch (error) {
      errores++
      registrar(error.name === 'TimeoutError' ? 'timeout_juez' : 'error_juez')
    }
  }
  if (preguntas.length < solicitadas) motivos.faltante = solicitadas - preguntas.length
  return {
    solicitadas,
    generadas: preguntas.length,
    malformadas,
    validas,
    aceptadas,
    errores,
    motivos,
  }
}

export function resumen(filas) {
  const sumar = (campo) => filas.reduce((s, f) => s + f[campo], 0)
  const solicitadas = sumar('solicitadas'),
    aceptadas = sumar('aceptadas'),
    generadas = sumar('generadas'),
    errores = sumar('errores')
  const excedentes = filas.reduce((s, f) => s + Math.max(0, f.generadas - f.solicitadas), 0)
  // Las omisiones de un curso no se compensan con los excedentes de otro.
  const faltantes = filas.reduce((n, f) => n + Math.max(0, f.solicitadas - f.generadas), 0)
  const evaluadas = solicitadas + excedentes
  const malformadas = filas.reduce((n, f) => n + (f.malformadas ?? 0), 0)
  const validas = filas.reduce((s, f) => s + (f.validas ?? f.aceptadas), 0)
  return {
    solicitadas,
    generadas,
    aceptadas,
    validas,
    porcentajeGeneradas: generadas ? (100 * validas) / generadas : null,
    excedentes,
    faltantes,
    malformadas,
    evaluadas,
    rechazadas: evaluadas - aceptadas,
    porcentajeEvaluadas: evaluadas ? (100 * aceptadas) / evaluadas : null,
    errores,
    porcentaje: solicitadas ? (100 * aceptadas) / solicitadas : null,
    cumple:
      solicitadas > 0 &&
      !errores &&
      validas * 100 >= UMBRAL_ACEPTACION * generadas &&
      aceptadas * 100 >= UMBRAL_ACEPTACION * evaluadas,
  }
}
