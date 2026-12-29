import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarSync } from 'lucide-react'
import type { ImpactoVigenciaDto, VigenciaCursoDto } from '@apollo/shared/src/dtos/vigencia.dto'
import { Button } from '../../../shared/components/ui/Button'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Alerta } from '../../../shared/components/ui/Field'
import { notify } from '../../../shared/lib/toast'
import { mensajeDeFallo } from './pesosNota'
import { revisionCursoApi } from './revisionCursoApi'
import { vigenciaCursoConsulta } from './revisionCursoConsultas'

const MAXIMO = 120
const MSJ_INVALIDA = `Escribe un número entero de 1 a ${MAXIMO} meses, o déjalo vacío si no vence.`

const enMeses = (meses: number) => `${meses} ${meses === 1 ? 'mes' : 'meses'}`

/** HU-77: cuánto vale una aprobación antes de pedir la recertificación. */
export function VigenciaCurso({ cursoId }: { cursoId: string }) {
  const consulta = vigenciaCursoConsulta(cursoId)
  const consultas = useQueryClient()
  const { data, error: errorCarga, refetch, isFetching } = useQuery(consulta)
  const [editado, setEditado] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [estado, setEstado] = useState('')
  const [error, setError] = useState('')
  const [porConfirmar, setPorConfirmar] = useState<{ meses: number; vencidos: number } | null>(null)

  const guardada = data?.vigenciaMeses ?? null
  const texto = editado ?? (guardada === null ? '' : String(guardada))

  async function enviar(vigenciaMeses: number | null, trabajadoresConfirmados: number) {
    const nueva = await revisionCursoApi<VigenciaCursoDto>(cursoId, 'vigencia', 'PUT', {
      vigenciaMeses,
      trabajadoresConfirmados,
    })
    consultas.setQueryData(consulta.queryKey, nueva)
    setEditado(null)
    setPorConfirmar(null)
    setEstado('Vigencia guardada.')
    notify.success('Vigencia guardada correctamente')
  }

  async function intentar(accion: () => Promise<void>) {
    setGuardando(true)
    setEstado('')
    setError('')
    try {
      await accion()
    } catch (fallo) {
      const detalle = mensajeDeFallo(fallo)
      setError(detalle)
      notify.error('No se pudo guardar la vigencia', { message: detalle })
    } finally {
      setGuardando(false)
    }
  }

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const limpio = texto.trim()
    const meses = limpio === '' ? null : Number(limpio)
    if (meses !== null && (!/^\d+$/.test(limpio) || meses < 1 || meses > MAXIMO)) {
      setEstado('')
      setError(MSJ_INVALIDA)
      return
    }
    void intentar(async () => {
      if (meses === null) return enviar(null, 0)
      const { trabajadoresVencidos } = await revisionCursoApi<ImpactoVigenciaDto>(
        cursoId,
        `vigencia/impacto?meses=${meses}`,
      )
      if (trabajadoresVencidos) setPorConfirmar({ meses, vencidos: trabajadoresVencidos })
      else await enviar(meses, 0)
    })
  }

  return (
    <form
      noValidate
      aria-label="Vigencia de la capacitación"
      className="grid content-start gap-4 rounded-ds-card border border-ds-border bg-ds-surface p-4 sm:p-5"
      onSubmit={guardar}
    >
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <CalendarSync
          aria-hidden
          className="size-9 rounded-ds-control bg-ds-accent-subtle p-2 text-ds-accent"
        />{' '}
        Vigencia y recertificación
      </h2>
      {errorCarga ? (
        <div className="grid justify-items-start gap-3">
          <Alerta>{mensajeDeFallo(errorCarga)}</Alerta>
          <Button
            type="button"
            variante="outline"
            cargando={isFetching}
            onClick={() => void refetch()}
          >
            Reintentar
          </Button>
        </div>
      ) : !data ? (
        <p role="status">Cargando vigencia…</p>
      ) : (
        <>
          <label className="grid w-fit gap-1 text-sm font-medium">
            Vigencia en meses (opcional)
            <input
              className="rounded-ds-control border border-ds-border bg-ds-bg p-2"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              placeholder="No vence"
              value={texto}
              disabled={guardando}
              aria-invalid={error ? true : undefined}
              aria-describedby="vigencia-ayuda"
              onChange={(e) => {
                setEditado(e.target.value)
                setEstado('')
                setError('')
              }}
            />
          </label>
          <p id="vigencia-ayuda" className="text-sm text-ds-text-secondary">
            De 1 a {MAXIMO} meses desde el día en que cada trabajador aprobó. Al vencer se le asigna
            otra vez y conserva su nota y su certificado anteriores. Vacío: no vence.
          </p>
          <Button type="submit" className="w-fit" cargando={guardando && !porConfirmar}>
            Guardar vigencia
          </Button>
          {estado && <p role="status">{estado}</p>}
          {error && !porConfirmar && <Alerta>{error}</Alerta>}
        </>
      )}
      <ConfirmDialog
        abierto={!!porConfirmar}
        titulo="Hay aprobaciones que vencerán de inmediato"
        textoConfirmar="Guardar vigencia"
        cargando={guardando}
        error={error || undefined}
        onCerrar={() => {
          setPorConfirmar(null)
          setError('')
        }}
        onConfirmar={() => {
          if (porConfirmar) void intentar(() => enviar(porConfirmar.meses, porConfirmar.vencidos))
        }}
      >
        {porConfirmar && (
          <p>
            Con una vigencia de {enMeses(porConfirmar.meses)},{' '}
            <strong className="text-ds-text">
              {porConfirmar.vencidos === 1
                ? '1 trabajador tendrá que recertificarse'
                : `${porConfirmar.vencidos} trabajadores tendrán que recertificarse`}
            </strong>{' '}
            ahora. Conservarán su nota y su certificado anteriores.
          </p>
        )}
      </ConfirmDialog>
    </form>
  )
}
