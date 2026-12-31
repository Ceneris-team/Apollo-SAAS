import { mkdir, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { aceptacionContenido, UMBRAL_ACEPTACION } from '@apollo/schemas'
export { verificarConjuntoReal } from './evaluacion-ia/real.mjs'
import { resumen, plantillas } from './evaluacion-ia/reglas.mjs'

// Una propuesta representa un producto. Los resultados de otros flujos no le suman puntos.
export function calidadPropuestas(resultados) {
  return resultados
    .filter((f) => f.servicio === 'propuesta')
    .map((f) => {
      const juegos = resultados.filter(
        (j) => j.id === f.id && j.origen === 'propuesta' && j.servicio.startsWith('juego_'),
      )
      const filas = [f, ...juegos]
      const total = filas.reduce((n, a) => n + Math.max(a.solicitadas, a.generadas), 0)
      const aceptadas = filas.reduce((n, a) => n + (a.validas ?? a.aceptadas), 0)
      const error = filas.some((a) => a.errores)
      const materialCompleto =
        f.generadas > 0 &&
        juegos.some((j) => j.generadas > 0) &&
        !juegos.some((j) => j.motivos?.faltante)
      const calidad = aceptacionContenido(total, error ? 0 : total, aceptadas)
      const cumple = calidad.cumple && materialCompleto
      return {
        id: f.id,
        ...calidad,
        cumple,
        estado: error
          ? 'error técnico'
          : !materialCompleto
            ? 'faltan actividades'
            : cumple
              ? 'aprobada'
              : 'requiere correcciones',
      }
    })
}

export function calcularInforme(informe) {
  if (!informe.real && informe.referencias) {
    return {
      ...informe,
      permitePublicar: false,
      estado: 'referencias_verificadas',
      ejemplos: informe.referencias.reduce((n, r) => n + r.ejemplos, 0),
    }
  }
  const { resultados } = informe
  const porPropuesta = calidadPropuestas(resultados)
  const servicios = [...new Set(resultados.map((f) => f.servicio))]
  const porServicio = Object.fromEntries(
    servicios.map((s) => [s, resumen(resultados.filter((f) => f.servicio === s))]),
  )
  const preguntas = resumen(
    resultados.filter(
      (f) => !['ficha', 'decision'].includes(f.servicio) && !f.servicio?.startsWith('juego_'),
    ),
  )
  const juegos = resumen(resultados.filter((f) => f.servicio?.startsWith('juego_')))
  const formatos = [
    'multiple',
    'verdadero_falso',
    'pregunta',
    ...plantillas.map((t) => 'juego_' + t),
  ]
  const completo = ['ficha', 'propuesta', 'paquete', 'decision', 'capsulas', ...formatos].every(
    (s) => porServicio[s],
  )
  const tecnico =
    (informe.real && !completo && !informe.fallo) ||
    !!informe.fallo ||
    resultados.some((f) => f.errores)
  const cumple =
    !tecnico &&
    preguntas.cumple &&
    (!informe.real ||
      (completo &&
        porPropuesta.every((p) => p.cumple) &&
        juegos.cumple &&
        formatos.every((s) => porServicio[s].cumple) &&
        porServicio.decision.cumple &&
        porServicio.ficha.cumple &&
        informe.calibracion?.aprobada))
  return {
    ...informe,
    umbral: UMBRAL_ACEPTACION,
    porPropuesta,
    preguntas,
    porServicio,
    juegos,
    permitePublicar: Boolean(informe.real && cumple),
    estado: tecnico
      ? 'incompleto'
      : cumple
        ? informe.real
          ? 'aprobado'
          : 'simulado'
        : 'rechazado',
  }
}

export async function verificarReferencias(ruta) {
  const { cargarReferencias, casosRevision, flujos } = await import('./evaluacion-ia/real.mjs')
  const refs = await cargarReferencias(ruta)
  if (!ruta) await casosRevision(refs)
  return refs.map((r) => ({
    id: r.id,
    ejemplos: r.preguntasEsperadas.length,
    flujos: flujos(r).map(([nombre]) => nombre),
    metas: Object.fromEntries(flujos(r).map(([nombre, cantidad]) => [nombre, cantidad])),
    juego: r.juegoEsperado,
  }))
}

async function escribir(informe, ruta) {
  const porcentaje = (x) => (x.porcentaje === null ? 'N/D' : x.porcentaje.toFixed(2) + '%')
  const md = informe.referencias
    ? [
        '# HT-16 · Verificación de materiales',
        '',
        informe.referencias.length +
          ' capacitaciones verificadas · ' +
          informe.ejemplos +
          ' ejemplos',
        'Commit: ' + informe.commit,
        '',
        'Sin llamadas al modelo. Calidad pendiente de evaluación.',
        '',
        ...informe.referencias.map(
          (r) =>
            '- ' +
            r.id +
            ' · ' +
            r.ejemplos +
            ' ejemplos · ' +
            r.flujos.join(', ') +
            ' · ' +
            (r.juego ?? 'sin plantilla solicitada'),
        ),
      ].join('\n')
    : [
        '# Evaluación HT-16',
        '',
        'Estado: ' + informe.estado + ' · Publicable: ' + (informe.permitePublicar ? 'sí' : 'no'),
        'Commit: ' + informe.commit,
        'Preguntas: ' +
          informe.preguntas.aceptadas +
          '/' +
          informe.preguntas.solicitadas +
          ' (' +
          porcentaje(informe.preguntas) +
          ')',
        'Preguntas evaluadas: ' +
          informe.preguntas.evaluadas +
          ' · Rechazadas: ' +
          informe.preguntas.rechazadas,
        'Preguntas malformadas: ' +
          informe.preguntas.malformadas +
          ' · Faltantes: ' +
          informe.preguntas.faltantes +
          ' · Extra: ' +
          informe.preguntas.excedentes,
        'Minijuegos: ' +
          informe.juegos.aceptadas +
          '/' +
          informe.juegos.solicitadas +
          ' (' +
          porcentaje(informe.juegos) +
          ')',
        'Juez: ' + (informe.juez?.modelo ?? 'sin ejecutar'),
        'Incidencia: ' + (informe.fallo ?? 'ninguna'),
        '',
        '| Flujo | Aceptadas / solicitadas | Generadas | % solicitadas | % generadas | % evaluadas | Errores técnicos |',
        '|---|---:|---:|---:|---:|---:|---:|',
        ...Object.entries(informe.porServicio).map(([s, x]) =>
          [
            s,
            x.aceptadas + '/' + x.solicitadas,
            x.generadas,
            porcentaje(x),
            porcentaje({ porcentaje: x.porcentajeGeneradas }),
            porcentaje({ porcentaje: x.porcentajeEvaluadas }),
            x.errores,
          ].join(' | '),
        ),
        '',
        '## Aceptación por propuesta',
        '',
        '| Curso | Actividades aceptadas | Aceptación | Estado |',
        '|---|---:|---:|---|',
        ...informe.porPropuesta.map(
          (p) =>
            '| ' + [p.id, p.aceptadas + '/' + p.total, porcentaje(p), p.estado].join(' | ') + ' |',
        ),
        '',
        '## Detalle',
        '',
        ...informe.resultados.map(
          (f) =>
            '- ' +
            [
              f.id,
              f.servicio,
              f.origen ?? '',
              f.aceptadas + '/' + f.solicitadas,
              f.modelo,
              f.prompt,
              JSON.stringify(f.motivos),
            ].join(' · '),
        ),
      ].join('\n')
  await mkdir(dirname(ruta), { recursive: true })
  await writeFile(ruta, JSON.stringify(informe, null, 2) + '\n')
  await writeFile(ruta.replace(/\.json$/i, '') + '.md', md + '\n')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2)
  const real = args.includes('--real')
  const ruta = args.includes('--report') ? args[args.indexOf('--report') + 1] : 'ht16-informe.json'
  const datos = { real, fecha: new Date().toISOString(), resultados: [] }
  try {
    datos.commit =
      process.env.GITHUB_SHA ||
      execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
    if (real) await (await import('./evaluacion-ia/real.mjs')).ejecutarReal(datos)
    else datos.referencias = await verificarReferencias(process.env.HT16_REFERENCIAS)
  } catch (e) {
    datos.fallo =
      e.message === 'calibracion_desactualizada'
        ? 'calibracion_desactualizada'
        : e.code === 'ENOENT'
          ? 'faltan_archivos'
          : e.name === 'ZodError'
            ? 'datos_o_configuracion_invalidos'
            : e.name === 'TimeoutError'
              ? 'timeout'
              : 'error_tecnico'
  }
  const informe = calcularInforme(datos)
  await escribir(informe, ruta)
  console.log(
    JSON.stringify({
      estado: informe.estado,
      referencias: informe.referencias?.length,
      ejemplos: informe.ejemplos,
      etapa: informe.etapa,
      fallo: informe.fallo,
      preguntas: informe.preguntas,
      ruta,
    }),
  )
  if (informe.estado === 'incompleto') process.exitCode = 2
  else if (args.includes('--block') && informe.estado === 'rechazado') process.exitCode = 1
}
