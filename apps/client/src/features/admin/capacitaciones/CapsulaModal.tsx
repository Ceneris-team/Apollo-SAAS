import { useMemo, useState } from 'react'
import { notify } from '../../../shared/lib/toast'
import { ArrowLeft } from 'lucide-react'
import type {
  CapsulaDto,
  CapsulasDto,
  MaterialParaCapsulaDto,
  TipoCapsula,
} from '@apollo/shared/src/dtos/capsula.dto'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta, Field, Select } from '../../../shared/components/ui/Field'
import { Modal } from '../../../shared/components/ui/Modal'
import { claseControl } from '../../../shared/components/ui/estilos'
import { cn } from '../../../shared/lib/cn'
import { cantidad } from '../../../shared/lib/tamano'
import {
  capsulasApi,
  DURACION_MAX_CAPSULA_IA_SEG,
  DURACION_MIN_CAPSULA_IA_SEG,
  duracionTexto,
  duracionVideo,
  ErrorApi,
  leerTiempo,
  tiempo,
  tiempoPreciso,
  TIPOS,
  totalDiapositivas,
} from './capsulas'

const MIN_FRAGMENTO = 5
type Rango = { inicio: string; fin: string; desde: string; hasta: string }

function rangoCompleto(tipo: TipoCapsula, m?: MaterialParaCapsulaDto): Rango {
  const d = duracionVideo(m),
    t = totalDiapositivas(m)
  return {
    inicio: tipo === 'VIDEO' ? '0:00' : '',
    fin: tipo === 'VIDEO' && d ? tiempo(d) : '',
    desde: tipo === 'DIAPOSITIVAS' ? '1' : '',
    hasta: t ? String(t) : '',
  }
}
function rangoDe(c: CapsulaDto): Rango {
  const k = c.contenido as Partial<{
    inicioSeg: number
    finSeg: number
    desde: number
    hasta: number | null
  }>
  return {
    inicio:
      k.inicioSeg !== undefined
        ? c.generadaPorIa
          ? tiempoPreciso(k.inicioSeg)
          : tiempo(k.inicioSeg)
        : '',
    fin:
      k.finSeg !== undefined ? (c.generadaPorIa ? tiempoPreciso(k.finSeg) : tiempo(k.finSeg)) : '',
    desde: k.desde ? String(k.desde) : '',
    hasta: k.hasta ? String(k.hasta) : '',
  }
}

export function CapsulaModal({
  cursoId,
  datos,
  capsula,
  onCerrar,
  onGuardado,
  onConflicto,
}: {
  cursoId: string
  datos: CapsulasDto
  capsula: CapsulaDto | null
  onCerrar: () => void
  onGuardado: (r: CapsulasDto, creada: boolean) => void
  onConflicto: (e: unknown) => void
}) {
  const [tipo, setTipo] = useState<TipoCapsula | null>(capsula?.tipo ?? null)
  const [titulo, setTitulo] = useState(capsula?.titulo ?? '')
  const [descripcion, setDescripcion] = useState(capsula?.descripcion ?? '')
  const [materialId, setMaterialId] = useState(capsula?.material?.id ?? '')
  const [rango, setRango] = useState<Rango>(
    capsula ? rangoDe(capsula) : { inicio: '', fin: '', desde: '', hasta: '' },
  )
  const [enviado, setEnviado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [ancladas, setAncladas] = useState<
    { id: string; enunciado: string; segundo: number }[] | null
  >(null)

  const disponibles = useMemo(
    () =>
      tipo ? datos.materiales.filter((m) => TIPOS[tipo].extensiones.includes(m.extension)) : [],
    [tipo, datos.materiales],
  )
  const material = disponibles.find((m) => m.id === materialId)
  const duracion = duracionVideo(material)
  const total = totalDiapositivas(material)
  const minimoFragmento = capsula?.generadaPorIa
    ? DURACION_MIN_CAPSULA_IA_SEG
    : Math.min(MIN_FRAGMENTO, duracion ?? MIN_FRAGMENTO)
  const maximoFragmento = capsula?.generadaPorIa ? DURACION_MAX_CAPSULA_IA_SEG : Infinity

  function elegirTipo(t: TipoCapsula) {
    setAncladas(null)
    const candidatos = datos.materiales.filter((m) => TIPOS[t].extensiones.includes(m.extension))
    setTipo(t)
    const primero = candidatos.length === 1 ? candidatos[0] : undefined
    setMaterialId(primero?.id ?? '')
    setRango(rangoCompleto(t, primero))
  }
  function elegirMaterial(id: string) {
    setAncladas(null)
    setMaterialId(id)
    if (tipo)
      setRango(
        rangoCompleto(
          tipo,
          disponibles.find((m) => m.id === id),
        ),
      )
  }

  // Validación local equivalente a la de la API, para avisar antes de enviar.
  const inicioSeg = leerTiempo(rango.inicio),
    finSeg = leerTiempo(rango.fin)
  // OBS-27: sin el total de un PPT (aún sin preparar) solo vale la presentación completa.
  const desde = total ? Number(rango.desde) : 1,
    hasta = total && rango.hasta.trim() ? Number(rango.hasta) : null
  const errores = {
    titulo: !titulo.trim()
      ? 'Escribe un título para la cápsula.'
      : titulo.trim().length > 120
        ? 'Máximo 120 caracteres.'
        : '',
    descripcion:
      capsula?.generadaPorIa && !descripcion.trim()
        ? 'Escribe un resumen para la cápsula generada.'
        : '',
    material: tipo !== 'JUEGO' && !material ? 'Selecciona el material.' : '',
    inicio: tipo === 'VIDEO' && material ? (inicioSeg === null ? 'Usa el formato m:ss.' : '') : '',
    fin:
      tipo === 'VIDEO' && material
        ? finSeg === null
          ? 'Usa el formato m:ss.'
          : duracion && finSeg > duracion + 0.001
            ? `El video dura ${tiempo(duracion)}.`
            : inicioSeg !== null && inicioSeg >= finSeg
              ? 'El inicio debe ser menor que el fin.'
              : inicioSeg !== null && finSeg - inicioSeg < minimoFragmento
                ? capsula?.generadaPorIa
                  ? 'La cápsula generada debe durar al menos 3 minutos.'
                  : `Debe terminar al menos ${MIN_FRAGMENTO} s después del inicio.`
                : inicioSeg !== null && finSeg - inicioSeg > maximoFragmento
                  ? 'La cápsula generada no puede durar más de 5 minutos.'
                  : ''
        : '',
    desde:
      tipo === 'DIAPOSITIVAS' && material
        ? !Number.isInteger(desde) || desde < 1
          ? 'Indica un número desde 1.'
          : total && desde > total
            ? `El material tiene ${cantidad(total, 'diapositiva')}.`
            : ''
        : '',
    hasta:
      tipo === 'DIAPOSITIVAS' && material
        ? hasta !== null && (!Number.isInteger(hasta) || hasta < desde)
          ? 'Debe ser mayor o igual que «desde».'
          : total && (hasta ?? 0) > total
            ? `El material tiene ${cantidad(total, 'diapositiva')}.`
            : ''
        : '',
  }
  const valido = !Object.values(errores).some(Boolean)
  const mostrar = (campo: keyof typeof errores) => (enviado ? errores[campo] : '') || undefined

  function mostrarConflictoPreguntas(e: ErrorApi) {
    const datos = e.datos
    const conflicto =
      datos && typeof datos === 'object' ? (datos as Record<string, unknown>) : undefined
    const preguntas = Array.isArray(conflicto?.preguntas)
      ? conflicto.preguntas.filter(
          (pregunta): pregunta is { id: string; enunciado: string; segundo: number } =>
            !!pregunta &&
            typeof pregunta === 'object' &&
            'id' in pregunta &&
            typeof pregunta.id === 'string' &&
            'enunciado' in pregunta &&
            typeof pregunta.enunciado === 'string' &&
            'segundo' in pregunta &&
            typeof pregunta.segundo === 'number',
        )
      : []
    if (
      capsula?.generadaPorIa &&
      typeof conflicto?.capsulaTitulo === 'string' &&
      conflicto.capsulaId !== capsula.id
    ) {
      const pregunta = preguntas[0]
      setError(
        `No se guardó porque ${pregunta ? `la pregunta «${pregunta.enunciado}» ` : 'una pregunta '}` +
          `de la cápsula «${conflicto.capsulaTitulo}» quedaría fuera de su fragmento. Ajusta el corte para conservarla.`,
      )
      setAncladas(null)
      return
    }
    if (capsula?.generadaPorIa) {
      setError(
        'Esta cápsula fue generada y debe conservar su pregunta de control. Ajusta el corte o mueve la pregunta sin desanclarla.',
      )
      setAncladas(null)
    } else if (preguntas.length) {
      setAncladas(preguntas)
    } else {
      setError('No se pudieron leer las preguntas asociadas al video.')
    }
  }

  async function guardar() {
    setEnviado(true)
    setError('')
    if (!valido || !tipo) {
      // Lleva el foco al primer campo con error para que se vea y se pueda corregir.
      const primero = (Object.keys(errores) as (keyof typeof errores)[]).find((c) => errores[c])
      if (primero) document.getElementById(`capsula-${primero}`)?.focus()
      return
    }
    const rangoBody =
      tipo === 'VIDEO' ? { inicioSeg, finSeg } : tipo === 'DIAPOSITIVAS' ? { desde, hasta } : {}
    const comun = {
      titulo: titulo.trim(),
      descripcion: descripcion.trim() || null,
      ...(tipo === 'JUEGO' ? {} : { materialId }),
      ...rangoBody,
      version: datos.version,
      ...(ancladas && !capsula?.generadaPorIa ? { desanclarPreguntas: true } : {}),
    }
    setGuardando(true)
    try {
      const r = capsula
        ? await capsulasApi<CapsulasDto>(cursoId, `capsulas/${capsula.id}`, 'PATCH', comun)
        : await capsulasApi<CapsulasDto>(cursoId, 'capsulas', 'POST', { tipo, ...comun })
      onGuardado(r, !capsula)
    } catch (e) {
      if (e instanceof ErrorApi && e.code === 'PREGUNTAS_ANCLADAS') {
        mostrarConflictoPreguntas(e)
      } else if (e instanceof ErrorApi && e.status === 409) onConflicto(e)
      else {
        const detalle = e instanceof Error ? e.message : 'No se pudo guardar la cápsula.'
        setError(detalle)
        notify.error('No se pudo guardar la cápsula', { message: detalle })
      }
    } finally {
      setGuardando(false)
    }
  }

  const elegirPaso = !tipo
  const Icono = tipo ? TIPOS[tipo].icono : null
  return (
    <Modal
      abierto
      onCerrar={() => {
        if (!guardando) onCerrar()
      }}
      cierreLigero={false}
      ancho={520}
      titulo={
        capsula
          ? 'Editar cápsula'
          : elegirPaso
            ? 'Nueva cápsula'
            : `Nueva cápsula de ${TIPOS[tipo].nombre.toLowerCase()}`
      }
      subtitulo={
        elegirPaso
          ? '¿Qué tipo de contenido tendrá este paso del recorrido?'
          : capsula
            ? `Paso ${capsula.orden} del recorrido`
            : 'Se agregará al final del recorrido.'
      }
      footer={
        elegirPaso ? (
          <Button variante="secondary" bloque onClick={onCerrar}>
            Cancelar
          </Button>
        ) : (
          <>
            {!capsula ? (
              <Button
                variante="secondary"
                bloque
                onClick={() => {
                  setTipo(null)
                  setEnviado(false)
                  setError('')
                }}
                disabled={guardando}
              >
                <ArrowLeft />
                Cambiar tipo
              </Button>
            ) : (
              <Button variante="secondary" bloque onClick={onCerrar} disabled={guardando}>
                Cancelar
              </Button>
            )}
            <Button bloque onClick={() => void guardar()} cargando={guardando}>
              {ancladas && !capsula?.generadaPorIa
                ? 'Desanclar y guardar'
                : capsula
                  ? 'Guardar cambios'
                  : 'Agregar al recorrido'}
            </Button>
          </>
        )
      }
    >
      {elegirPaso ? (
        <div className="flex flex-col gap-2 pb-1">
          {(Object.keys(TIPOS) as TipoCapsula[]).map((t) => {
            const info = TIPOS[t]
            const I = info.icono
            const cantidad = datos.materiales.filter((m) =>
              info.extensiones.includes(m.extension),
            ).length
            const sinMaterial = t !== 'JUEGO' && !cantidad
            return (
              <button
                key={t}
                type="button"
                disabled={sinMaterial}
                onClick={() => elegirTipo(t)}
                className="group flex items-center gap-4 rounded-ds-control bg-ds-secondary p-4 text-left transition-colors hover:border-ds-accent hover:bg-ds-accent-subtle/40 focus-visible:border-ds-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-accent/15 disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:border-ds-border disabled:hover:bg-transparent"
              >
                <span
                  className={cn(
                    'flex size-11 shrink-0 items-center justify-center rounded-ds-control [&_svg]:size-5',
                    info.clase,
                  )}
                  aria-hidden
                >
                  <I />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ds-text">{info.nombre}</span>
                  <span className="block text-[13px] text-ds-text-secondary">
                    {sinMaterial
                      ? `Sube primero un ${info.extensiones.join(', ').toUpperCase()} listo.`
                      : info.descripcion}
                  </span>
                </span>
                {t !== 'JUEGO' && !sinMaterial && (
                  <span className="text-xs text-ds-text-secondary">
                    {cantidad} {cantidad === 1 ? 'archivo' : 'archivos'}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      ) : (
        <form
          className="flex flex-col gap-4 pb-1"
          onSubmit={(e) => {
            e.preventDefault()
            void guardar()
          }}
          noValidate
        >
          {capsula && Icono && (
            <p className="flex items-center gap-2 text-[13px] text-ds-text-secondary">
              <span
                className={cn(
                  'flex size-6 items-center justify-center rounded [&_svg]:size-3.5',
                  TIPOS[capsula.tipo].clase,
                )}
              >
                <Icono aria-hidden />
              </span>
              Cápsula de {TIPOS[capsula.tipo].nombre.toLowerCase()}
            </p>
          )}
          <Field
            id="capsula-titulo"
            label="Título"
            error={mostrar('titulo')}
            ayuda="Lo verá el trabajador como nombre del paso."
          >
            <input
              id="capsula-titulo"
              data-autofocus
              className={claseControl}
              value={titulo}
              maxLength={120}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ej. Uso correcto del casco"
            />
          </Field>
          <Field
            id="capsula-descripcion"
            label={
              capsula?.generadaPorIa ? (
                'Resumen'
              ) : (
                <>
                  Descripción <span className="font-normal text-ds-text-secondary">(opcional)</span>
                </>
              )
            }
            error={mostrar('descripcion')}
          >
            <textarea
              id="capsula-descripcion"
              className={cn(claseControl, 'h-auto min-h-[72px] resize-y py-2.5')}
              value={descripcion}
              maxLength={1000}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Qué aprenderá en esta cápsula"
            />
          </Field>

          {tipo === 'JUEGO' ? (
            <p className="rounded-ds-control bg-ds-secondary px-3 py-2.5 text-[13px] text-ds-text-secondary">
              Guarda la cápsula y abre «Configurar juego» para agregar el contenido.
            </p>
          ) : (
            <>
              <Field id="capsula-material" label="Material" error={mostrar('material')}>
                <Select
                  id="capsula-material"
                  value={materialId}
                  onChange={(e) => elegirMaterial(e.target.value)}
                  disabled={capsula?.generadaPorIa}
                >
                  <option value="">Selecciona un archivo…</option>
                  {disponibles.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre}
                    </option>
                  ))}
                </Select>
              </Field>

              {material && tipo === 'VIDEO' && (
                <fieldset className="rounded-ds-control bg-ds-secondary p-4">
                  <legend className="px-1 text-[13px] font-medium text-ds-text">
                    Fragmento del video
                  </legend>
                  {duracion && <LineaTiempo total={duracion} inicio={inicioSeg} fin={finSeg} />}
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <Field id="capsula-inicio" label="Inicio" error={mostrar('inicio')}>
                      <input
                        id="capsula-inicio"
                        inputMode="numeric"
                        className={cn(claseControl, 'tabular-nums')}
                        value={rango.inicio}
                        onChange={(e) => {
                          setAncladas(null)
                          setRango((r) => ({ ...r, inicio: e.target.value }))
                        }}
                        placeholder="0:00"
                      />
                    </Field>
                    <Field id="capsula-fin" label="Fin" error={mostrar('fin')}>
                      <input
                        id="capsula-fin"
                        inputMode="numeric"
                        className={cn(claseControl, 'tabular-nums')}
                        value={rango.fin}
                        onChange={(e) => {
                          setAncladas(null)
                          setRango((r) => ({ ...r, fin: e.target.value }))
                        }}
                        placeholder={duracion ? tiempo(duracion) : ''}
                      />
                    </Field>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3 text-[12px] text-ds-text-secondary">
                    <span>
                      {inicioSeg !== null && finSeg !== null && finSeg > inicioSeg
                        ? `Duración: ${duracionTexto(finSeg - inicioSeg)}`
                        : 'Formato m:ss'}
                      {duracion ? ` · Video de ${tiempo(duracion)}` : ''}
                    </span>
                    {duracion && (
                      <button
                        type="button"
                        className="font-medium text-ds-accent hover:underline"
                        onClick={() =>
                          setRango((r) => ({ ...r, inicio: '0:00', fin: tiempo(duracion) }))
                        }
                      >
                        Usar video completo
                      </button>
                    )}
                  </div>
                </fieldset>
              )}

              {material && tipo === 'DIAPOSITIVAS' && (
                <fieldset className="rounded-ds-control bg-ds-secondary p-4">
                  <legend className="px-1 text-[13px] font-medium text-ds-text">
                    Grupo de diapositivas
                  </legend>
                  {total && (
                    <BarraDiapositivas total={total} desde={desde} hasta={hasta ?? total} />
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <Field id="capsula-desde" label="Desde" error={mostrar('desde')}>
                      <input
                        id="capsula-desde"
                        type="number"
                        min={1}
                        max={total ?? undefined}
                        disabled={!total}
                        className={claseControl}
                        value={total ? rango.desde : '1'}
                        onChange={(e) => setRango((r) => ({ ...r, desde: e.target.value }))}
                      />
                    </Field>
                    <Field
                      id="capsula-hasta"
                      label="Hasta"
                      error={mostrar('hasta')}
                      ayuda={!total ? 'Hasta el final.' : undefined}
                    >
                      <input
                        id="capsula-hasta"
                        type="number"
                        min={1}
                        max={total ?? undefined}
                        disabled={!total}
                        className={claseControl}
                        value={total ? rango.hasta : ''}
                        onChange={(e) => setRango((r) => ({ ...r, hasta: e.target.value }))}
                        placeholder={total ? String(total) : 'Final'}
                      />
                    </Field>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3 text-[12px] text-ds-text-secondary">
                    <span>
                      {total
                        ? // DEF-110: «1 página», no «1 páginas» (igual que el resto de conteos).
                          `El archivo tiene ${cantidad(total, material.extension === 'pdf' ? 'página' : 'diapositiva')}`
                        : 'Aún no se conoce cuántas diapositivas tiene este PPT: la cápsula usará la presentación completa. Cuando termine de prepararse podrás elegir un grupo.'}
                    </span>
                    {total && (
                      <button
                        type="button"
                        className="font-medium text-ds-accent hover:underline"
                        onClick={() =>
                          setRango((r) => ({ ...r, desde: '1', hasta: String(total) }))
                        }
                      >
                        Usar todas
                      </button>
                    )}
                  </div>
                </fieldset>
              )}
            </>
          )}
          {ancladas && !capsula?.generadaPorIa && (
            <div
              role="alert"
              className="rounded-ds-control border border-ds-accent/40 bg-ds-accent-subtle/40 px-3 py-2.5 text-[13px] text-ds-text"
            >
              <p className="font-medium">
                {ancladas.length === 1
                  ? 'Una pregunta del video quedaría fuera del fragmento:'
                  : `${ancladas.length} preguntas del video quedarían fuera del fragmento:`}
              </p>
              <ul className="mt-1.5 list-disc pl-5 text-ds-text-secondary">
                {ancladas.map((pregunta) => (
                  <li key={pregunta.id} className="break-words">
                    {pregunta.segundo !== null && (
                      <>
                        <span className="tabular-nums">{tiempo(pregunta.segundo)}</span> ·{' '}
                      </>
                    )}
                    {pregunta.enunciado}
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-ds-text-secondary">
                Si continúas, {ancladas.length === 1 ? 'quedará' : 'quedarán'} solo en el banco de
                preguntas. También puedes ajustar el fragmento.
              </p>
            </div>
          )}
          {error && <Alerta>{error}</Alerta>}
          <button type="submit" hidden />
        </form>
      )}
    </Modal>
  )
}

/** Barra del video completo con el fragmento elegido resaltado. */
function LineaTiempo({
  total,
  inicio,
  fin,
}: {
  total: number
  inicio: number | null
  fin: number | null
}) {
  const a = Math.max(0, Math.min(inicio ?? 0, total)),
    b = Math.max(a, Math.min(fin ?? total, total))
  return (
    <div aria-hidden className="pt-1">
      <div className="relative h-2.5 overflow-hidden rounded-full bg-ds-secondary">
        <div
          className="absolute inset-y-0 rounded-full bg-ds-accent transition-all duration-200"
          style={{ left: `${(a / total) * 100}%`, width: `${((b - a) / total) * 100}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between text-[11px] tabular-nums text-ds-text-secondary">
        <span>0:00</span>
        <span>{tiempo(total)}</span>
      </div>
    </div>
  )
}

/** Mini mapa de diapositivas: resalta el grupo elegido (se agrupa si son muchas). */
function BarraDiapositivas({
  total,
  desde,
  hasta,
}: {
  total: number
  desde: number
  hasta: number
}) {
  const celdas = Math.min(total, 40)
  return (
    <div aria-hidden className="flex gap-[3px] pt-1">
      {Array.from({ length: celdas }, (_, i) => {
        const primera = Math.floor((i * total) / celdas) + 1,
          ultima = Math.floor(((i + 1) * total) / celdas)
        const dentro = ultima >= desde && primera <= hasta
        return (
          <span
            key={i}
            className={cn(
              'h-5 flex-1 rounded-[3px] transition-colors duration-200',
              dentro ? 'bg-ds-active' : 'bg-ds-secondary',
            )}
          />
        )
      })}
    </div>
  )
}
