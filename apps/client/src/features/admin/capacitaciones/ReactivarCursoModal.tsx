import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { claveResultados } from './revisionCursoConsultas'
import { PlusCircle, RotateCcw, Search } from 'lucide-react'
import type {
  IntentosDelCursoDto,
  IntentosTrabajadorDto,
} from '@apollo/shared/src/dtos/revision-curso.dto'
import { Button } from '../../../shared/components/ui/Button'
import { StatusBadge } from '../../../shared/components/ui/DataDisplay'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Alerta } from '../../../shared/components/ui/Field'
import { Modal } from '../../../shared/components/ui/Modal'
import { notify } from '../../../shared/lib/toast'
import { revisionCursoApi } from './revisionCursoApi'

export function ReactivarCursoModal({
  curso,
  empresaId,
  onCerrar,
}: {
  curso: { id: string; titulo: string }
  empresaId?: string
  onCerrar: () => void
}) {
  const [texto, setTexto] = useState('')
  const consultas = useQueryClient()
  const [busqueda, setBusqueda] = useState('')
  const [datos, setDatos] = useState<IntentosDelCursoDto>()
  const [seleccion, setSeleccion] = useState<IntentosTrabajadorDto>()
  /** HU-54 CA2: trabajador sin intentos al que se le habilitará uno más. */
  const [adicional, setAdicional] = useState<IntentosTrabajadorDto>()
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const filtro = new URLSearchParams(empresaId ? { empresa: empresaId } : {}).toString()

  useEffect(() => {
    let vigente = true
    const params = new URLSearchParams(filtro)
    if (busqueda) params.set('q', busqueda)
    void revisionCursoApi<IntentosDelCursoDto>(curso.id, `intentos?${params}`)
      .then((r) => vigente && setDatos(r))
      .catch((fallo: Error) => vigente && setError(fallo.message))
    return () => {
      vigente = false
    }
  }, [curso.id, filtro, busqueda])

  async function confirmar() {
    if (!seleccion) return
    setGuardando(true)
    setError('')
    try {
      await revisionCursoApi(curso.id, `intentos/${seleccion.id}/reactivar?${filtro}`, 'POST')
      setDatos(
        (actual) =>
          actual && {
            ...actual,
            trabajadores: actual.trabajadores.map((persona) =>
              persona.id === seleccion.id
                ? { ...persona, estado: 'Disponible', intentosUsados: 0 }
                : persona,
            ),
          },
      )
      setSeleccion(undefined)
      notify.success('Curso reactivado', 'El trabajador puede volver a empezar.')
      void consultas.invalidateQueries({ queryKey: claveResultados(curso.id) })
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo reactivar el curso.')
      setSeleccion(undefined)
    } finally {
      setGuardando(false)
    }
  }

  async function habilitarIntento() {
    if (!adicional) return
    setGuardando(true)
    setError('')
    try {
      await revisionCursoApi(
        curso.id,
        `intentos/${adicional.id}/intento-adicional?${filtro}`,
        'POST',
      )
      setDatos(
        (actual) =>
          actual && {
            ...actual,
            trabajadores: actual.trabajadores.map((persona) =>
              persona.id === adicional.id
                ? {
                    ...persona,
                    estado: 'Disponible',
                    intentosUsados: persona.intentosMaximos - 1,
                  }
                : persona,
            ),
          },
      )
      setAdicional(undefined)
      notify.success('Intento habilitado', 'El trabajador puede volver a rendir la evaluación.')
      void consultas.invalidateQueries({ queryKey: claveResultados(curso.id) })
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo habilitar el intento.')
      setAdicional(undefined)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <>
      <Modal
        abierto
        titulo="Reactivar curso"
        subtitulo={curso.titulo}
        ancho={520}
        onCerrar={onCerrar}
      >
        <div className="grid gap-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (texto.trim() === busqueda) return
              setDatos(undefined)
              setError('')
              setBusqueda(texto.trim())
            }}
          >
            <label className="grid min-w-0 flex-1 gap-1 text-sm">
              Trabajador asignado
              <input
                className="rounded-ds-control border border-ds-border bg-ds-bg p-2"
                value={texto}
                placeholder="Nombre o usuario"
                onChange={(e) => setTexto(e.target.value)}
              />
            </label>
            <Button type="submit" variante="secondary">
              <Search /> Buscar
            </Button>
          </form>
          {error && <Alerta>{error}</Alerta>}
          {!datos && !error && <p role="status">Cargando trabajadores…</p>}
          {datos?.trabajadores.length === 0 && <p>No hay trabajadores asignados que coincidan.</p>}
          <ul className="grid gap-2">
            {datos?.trabajadores.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-ds-control border border-ds-border bg-ds-bg p-3"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">
                    {p.nombres} {p.apellidos}
                  </p>
                  <p className="text-xs text-ds-text-secondary">
                    @{p.usuario} · {p.intentosUsados}/{p.intentosMaximos} intentos
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge activo={p.estado === 'Aprobado' || p.estado === 'Disponible'}>
                    {p.estado}
                  </StatusBadge>
                  {p.estado === 'Sin intentos' && (
                    <Button variante="outline" onClick={() => setAdicional(p)}>
                      <PlusCircle /> Habilitar intento
                    </Button>
                  )}
                  <Button variante="outline" onClick={() => setSeleccion(p)}>
                    <RotateCcw /> Reactivar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          {datos?.masResultados && (
            <p className="text-sm text-ds-text-secondary">
              Se muestran los primeros 30 trabajadores. Busca por nombre o usuario para acotar la
              lista.
            </p>
          )}
        </div>
      </Modal>
      <ConfirmDialog
        abierto={!!seleccion}
        titulo="¿Reactivar la capacitación?"
        cargando={guardando}
        textoConfirmar="Reactivar curso"
        onConfirmar={() => void confirmar()}
        onCerrar={() => setSeleccion(undefined)}
      >
        <p>
          {seleccion?.nombres} {seleccion?.apellidos} volverá a empezar desde la primera sección con{' '}
          {seleccion?.intentosMaximos} intentos disponibles. Si ya recibió un certificado, su código
          seguirá vigente. Si el certificado quedó retenido, conservará su nota y fecha originales y
          se emitirá cuando se apruebe la identidad.
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        abierto={!!adicional}
        titulo="¿Habilitar un intento adicional?"
        cargando={guardando}
        textoConfirmar="Habilitar intento"
        onConfirmar={() => void habilitarIntento()}
        onCerrar={() => setAdicional(undefined)}
      >
        <p>
          {adicional?.nombres} {adicional?.apellidos} agotó sus intentos. Podrá rendir la evaluación
          una vez más desde la primera sección, sin esperar, y conservará su mejor nota.
        </p>
      </ConfirmDialog>
    </>
  )
}
