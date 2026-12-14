import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, BookCheck, BookOpen, Eye, Sparkles } from 'lucide-react'
import type {
  CatalogoItemDto,
  TipoCatalogo,
  UsuarioListadoDto,
} from '@apollo/shared/src/dtos/usuario.dto'
import type {
  ResultadoCambioPuestoDto,
  VistaPreviaCambioPuestoDto,
} from '@apollo/shared/src/dtos/cambio-puesto.dto'
import { Modal } from '../../../shared/components/ui/Modal'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta, Field, Select } from '../../../shared/components/ui/Field'
import { cn } from '../../../shared/lib/cn'
import { cambiarPuesto, vistaPreviaCambioPuesto } from './usuariosApi'

type Destino = { sedeId: string; areaId: string; puestoId: string }

const n = (v: number) => v.toLocaleString('es-PE')

/** Valor común a todos los usuarios, o '' si difiere (cambio masivo). */
function comun(usuarios: UsuarioListadoDto[], campo: 'sede' | 'area' | 'puesto') {
  const ids = new Set(usuarios.map((u) => u[campo]?.id ?? ''))
  return ids.size === 1 ? [...ids][0] : ''
}

const ubicacion = (u: UsuarioListadoDto) =>
  [u.puesto?.nombre, u.area?.nombre, u.sede?.nombre].filter(Boolean).join(' · ') ||
  'Sin puesto asignado'

/** Una línea de la vista previa: icono, cifra y explicación. */
function Efecto({
  icono,
  cifra,
  texto,
  tono = 'normal',
}: {
  icono: React.ReactNode
  cifra: number
  texto: string
  tono?: 'normal' | 'acento' | 'tenue'
}) {
  return (
    <li className="flex items-start gap-2.5">
      <span
        aria-hidden
        className={cn(
          'mt-0.5 [&_svg]:size-4',
          tono === 'acento'
            ? 'text-ds-accent'
            : tono === 'tenue'
              ? 'text-ds-text-secondary'
              : 'text-ds-active',
        )}
      >
        {icono}
      </span>
      <span className="text-[13px] text-ds-text">
        <strong className="font-semibold tabular-nums">{n(cifra)}</strong> {texto}
      </span>
    </li>
  )
}

/**
 * HU-16: cambia la sede, el área y el puesto de uno o varios usuarios. Antes de
 * guardar muestra qué pasará con sus capacitaciones.
 */
export function CambiarPuestoModal({
  usuarios,
  catalogos,
  onCerrar,
  onHecho,
}: {
  usuarios: UsuarioListadoDto[]
  catalogos: Record<TipoCatalogo, CatalogoItemDto[]>
  onCerrar: () => void
  onHecho: (r: ResultadoCambioPuestoDto) => void
}) {
  const varios = usuarios.length > 1
  const [destino, setDestino] = useState<Destino>(() => ({
    sedeId: comun(usuarios, 'sede'),
    areaId: comun(usuarios, 'area'),
    puestoId: comun(usuarios, 'puesto'),
  }))
  const [errores, setErrores] = useState<Partial<Destino>>({})
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [preview, setPreview] = useState<VistaPreviaCambioPuestoDto | null>(null)
  const [errorPreview, setErrorPreview] = useState('')

  // Solo opciones que admiten usuarios (activas y vigentes, HU-14/HU-15).
  const sedes = catalogos.sedes.filter((s) => s.disponible !== false)
  const areas = catalogos.areas.filter((a) => a.disponible !== false)
  const puestos = destino.areaId
    ? catalogos.puestos.filter((p) => p.areaId === destino.areaId && p.disponible !== false)
    : []

  // Vista previa del impacto cada vez que cambia el puesto elegido (ignora respuestas viejas).
  const ids = usuarios.map((u) => u.id).join(',')
  useEffect(() => {
    if (!destino.puestoId) {
      setPreview(null)
      return
    }
    let vigente = true
    setErrorPreview('')
    const t = window.setTimeout(() => {
      vistaPreviaCambioPuesto(ids.split(','), destino.puestoId)
        .then((r) => vigente && setPreview(r))
        .catch((e) => {
          if (!vigente) return
          setPreview(null)
          setErrorPreview(e instanceof Error ? e.message : 'No se pudo calcular el impacto.')
        })
    }, 250)
    return () => {
      vigente = false
      window.clearTimeout(t)
    }
  }, [ids, destino.puestoId])

  const cambiar = (campo: keyof Destino, valor: string) => {
    setDestino((d) => {
      const nuevo = { ...d, [campo]: valor }
      // Al cambiar de área, el puesto elegido deja de valer si no pertenece a la nueva.
      if (campo === 'areaId') {
        const p = catalogos.puestos.find((x) => x.id === d.puestoId)
        if (p && p.areaId !== valor) nuevo.puestoId = ''
      }
      return nuevo
    })
    setErrores((e) => ({ ...e, [campo]: undefined }))
    // DEF-68: el aviso del intento anterior («ya está en esa sede…») deja de valer
    // en cuanto se elige otro destino.
    setError('')
  }

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (guardando) return
    const faltan: Partial<Destino> = {}
    if (!destino.sedeId) faltan.sedeId = 'Selecciona una sede.'
    if (!destino.areaId) faltan.areaId = 'Selecciona un área.'
    if (!destino.puestoId) faltan.puestoId = 'Selecciona un puesto.'
    setErrores(faltan)
    if (Object.keys(faltan).length) return
    setGuardando(true)
    setError('')
    try {
      onHecho(
        await cambiarPuesto(
          usuarios.map((u) => u.id),
          destino,
        ),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el puesto.')
    } finally {
      setGuardando(false)
    }
  }

  const unico = usuarios[0]
  const moviendo = preview ? preview.usuarios - preview.mismoPuesto : 0

  return (
    <Modal
      abierto
      titulo={varios ? `Cambiar puesto de ${n(usuarios.length)} usuarios` : 'Cambiar puesto'}
      subtitulo={varios ? undefined : `${unico.nombres} ${unico.apellidos}`}
      onCerrar={() => {
        if (!guardando) onCerrar()
      }}
      cierreLigero={!guardando}
      footer={
        <>
          <Button variante="secondary" bloque onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Button>
          <Button type="submit" form="form-cambiar-puesto" bloque cargando={guardando}>
            {varios ? `Cambiar ${n(usuarios.length)} usuarios` : 'Guardar cambio'}
          </Button>
        </>
      }
    >
      <form
        id="form-cambiar-puesto"
        onSubmit={guardar}
        noValidate
        className="flex flex-col gap-3.5"
      >
        {error && <Alerta>{error}</Alerta>}

        <div className="rounded-ds-control bg-ds-input px-3 py-2.5 text-[13px]">
          <span className="text-ds-text-secondary">{varios ? 'Seleccionados' : 'Actual'}</span>
          {varios ? (
            <p className="mt-0.5 text-ds-text">
              {usuarios
                .slice(0, 3)
                .map((u) => `${u.nombres} ${u.apellidos}`)
                .join(', ')}
              {usuarios.length > 3 && ` y ${n(usuarios.length - 3)} más`}
            </p>
          ) : (
            <p className="mt-0.5 font-medium text-ds-text">{ubicacion(unico)}</p>
          )}
        </div>

        <Field id="cambio-sede" label="Sede" error={errores.sedeId}>
          <Select
            id="cambio-sede"
            value={destino.sedeId}
            disabled={guardando}
            onChange={(e) => cambiar('sedeId', e.target.value)}
          >
            <option value="">{sedes.length ? 'Selecciona…' : 'No hay sedes activas'}</option>
            {sedes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field id="cambio-area" label="Área" error={errores.areaId}>
            <Select
              id="cambio-area"
              value={destino.areaId}
              disabled={guardando}
              onChange={(e) => cambiar('areaId', e.target.value)}
            >
              <option value="">Selecciona…</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="cambio-puesto"
            label="Puesto"
            error={errores.puestoId}
            ayuda={!destino.areaId ? 'Primero elige el área.' : undefined}
          >
            <Select
              id="cambio-puesto"
              value={destino.puestoId}
              disabled={guardando || !destino.areaId}
              onChange={(e) => cambiar('puestoId', e.target.value)}
            >
              <option value="">
                {destino.areaId && !puestos.length
                  ? 'El área no tiene puestos activos'
                  : 'Selecciona…'}
              </option>
              {puestos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {/* Vista previa: qué pasa con las capacitaciones antes de confirmar. */}
        {(preview || errorPreview) && (
          <section
            aria-live="polite"
            aria-label="Efecto en las capacitaciones"
            className="rounded-ds-control bg-ds-secondary p-3"
          >
            {errorPreview ? (
              <p className="text-[13px] text-ds-danger">{errorPreview}</p>
            ) : (
              preview && (
                <>
                  <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-ds-text">
                    <ArrowRight aria-hidden className="size-4 text-ds-text-secondary" />
                    {moviendo === 0
                      ? varios
                        ? 'Todos ya están en ese puesto: sus capacitaciones no cambian.'
                        : 'Ya está en ese puesto: sus capacitaciones no cambian.'
                      : varios
                        ? `Efecto en las capacitaciones de ${n(moviendo)} usuarios`
                        : 'Efecto en sus capacitaciones'}
                  </p>
                  {moviendo > 0 && (
                    <ul className="flex flex-col gap-1.5">
                      <Efecto
                        icono={<Sparkles />}
                        cifra={preview.nuevas}
                        texto={
                          preview.nuevas === 1
                            ? 'capacitación nueva por completar'
                            : 'capacitaciones nuevas por completar'
                        }
                        tono="acento"
                      />
                      {preview.continuan > 0 && (
                        <Efecto
                          icono={<BookOpen />}
                          cifra={preview.continuan}
                          texto="siguen igual (también son del nuevo puesto)"
                        />
                      )}
                      {preview.soloConsulta > 0 && (
                        <Efecto
                          icono={<Eye />}
                          cifra={preview.soloConsulta}
                          texto="en curso quedan solo para consulta (ya no se podrán terminar)"
                          tono="tenue"
                        />
                      )}
                      <Efecto
                        icono={<BookCheck />}
                        cifra={preview.aprobadas}
                        texto={
                          preview.aprobadas === 1
                            ? 'aprobada se conserva con su nota'
                            : 'aprobadas se conservan con su nota'
                        }
                      />
                    </ul>
                  )}
                  {varios && preview.mismoPuesto > 0 && moviendo > 0 && (
                    <p className="mt-2 text-[12px] text-ds-text-secondary">
                      {n(preview.mismoPuesto)} ya {preview.mismoPuesto === 1 ? 'está' : 'están'} en
                      ese puesto.
                    </p>
                  )}
                  {moviendo > 0 && (
                    <p className="mt-2 text-[12px] text-ds-text-secondary">
                      Las fechas límite son las del nuevo puesto: si alguna ya pasó, aparecerá
                      vencida. {varios ? 'Cada usuario recibirá' : 'Recibirá'} un aviso en Apollo.
                    </p>
                  )}
                </>
              )
            )}
          </section>
        )}
      </form>
    </Modal>
  )
}
