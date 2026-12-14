import { useEffect, useState, type FormEvent } from 'react'
import { History, RotateCcw } from 'lucide-react'
import {
  BYTES_POR_GB,
  creditosDelPeriodo,
  type ExcepcionesLimitesDto,
  type LimitesEmpresaDto,
  type PeriodoCreditosIa,
  type PlanDto,
  type RecursoLimite,
} from '@apollo/shared/src/dtos/limites.dto'
import { Modal } from '../../../shared/components/ui/Modal'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta, Field } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { BarraUso } from '../../../shared/components/ui/UsoLimite'
import { formatoBytes, NOMBRE_RECURSO, porcentajeUso } from '../../../shared/lib/usoLimite'
import { cn } from '../../../shared/lib/cn'
import { actualizarLimites, obtenerLimites } from './limitesApi'

const NOMBRE_PERIODO: Record<PeriodoCreditosIa, string> = {
  MENSUAL: 'mensual',
  SEMANAL: 'semanal',
  DIARIO: 'diario',
}

/** Lo que se bloquea al llegar al 100 %, para explicar el efecto del cambio. */
const BLOQUEO: Record<RecursoLimite, string> = {
  USUARIOS: 'no podrá crear ni reactivar usuarios',
  ALMACENAMIENTO: 'no podrá subir nuevos materiales',
  CREDITOS_IA: 'no podrá usar funciones de IA',
  SEDES: 'no podrá crear ni reactivar sedes',
}

/** Valores del formulario como texto: '' = usar el valor del plan. */
type Campos = { usuarios: string; gb: string; creditos: string; sedes: string }

const aCampos = (e: ExcepcionesLimitesDto): Campos => ({
  usuarios: e.limiteUsuarios?.toString() ?? '',
  gb:
    e.limiteAlmacenamientoBytes === null ? '' : String(e.limiteAlmacenamientoBytes / BYTES_POR_GB),
  creditos: e.limiteCreditosIa?.toString() ?? '',
  sedes: e.limiteSedes?.toString() ?? '',
})

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })

/** Convierte y valida los campos. Devuelve el error del primer campo inválido. */
function leerCampos(c: Campos): { valor?: ExcepcionesLimitesDto; errores: Partial<Campos> } {
  const errores: Partial<Campos> = {}
  const entero = (texto: string, minimo: number, campo: keyof Campos, msj: string) => {
    if (!texto.trim()) return null
    const n = Number(texto)
    if (!Number.isInteger(n) || n < minimo) errores[campo] = msj
    return n
  }
  const limiteUsuarios = entero(
    c.usuarios,
    1,
    'usuarios',
    'Ingresa un número entero mayor que cero.',
  )
  const limiteCreditosIa = entero(c.creditos, 0, 'creditos', 'Ingresa un número entero de 0 o más.')
  const limiteSedes = entero(c.sedes, 1, 'sedes', 'Ingresa un número entero mayor que cero.')
  let limiteAlmacenamientoBytes: number | null = null
  if (c.gb.trim()) {
    const gb = Number(c.gb)
    limiteAlmacenamientoBytes = Math.round(gb * BYTES_POR_GB)
    if (!Number.isFinite(gb) || limiteAlmacenamientoBytes < 1)
      errores.gb = 'Ingresa una cantidad de GB mayor que cero.'
  }
  return Object.keys(errores).length
    ? { errores }
    : {
        valor: { limiteUsuarios, limiteAlmacenamientoBytes, limiteCreditosIa, limiteSedes },
        errores,
      }
}

function TarjetaPlan({
  plan,
  elegido,
  actual,
  onElegir,
}: {
  plan: PlanDto
  elegido: boolean
  actual: boolean
  onElegir: () => void
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer flex-col gap-0.5 rounded-ds-control border p-3 text-[12px] transition-colors',
        elegido ? 'border-ds-accent bg-ds-accent-subtle' : 'border-ds-border hover:bg-ds-input',
      )}
    >
      <input
        type="radio"
        name="plan"
        value={plan.id}
        checked={elegido}
        onChange={onElegir}
        className="sr-only"
      />
      <span className="flex items-center justify-between gap-2">
        <span className="text-[14px] font-semibold text-ds-text">{plan.nombre}</span>
        {actual && <span className="text-[11px] text-ds-text-secondary">Actual</span>}
      </span>
      <span className="text-ds-text-secondary">
        {plan.maxUsuarios.toLocaleString('es-PE')} usuarios
      </span>
      <span className="text-ds-text-secondary">{formatoBytes(plan.maxAlmacenamientoBytes)}</span>
      <span className="text-ds-text-secondary">
        {plan.creditosIaMensuales.toLocaleString('es-PE')} créditos/mes
      </span>
      <span className="text-ds-text-secondary">{plan.maxSedes.toLocaleString('es-PE')} sedes</span>
    </label>
  )
}

/** Campo de un límite: vacío usa el plan; con valor es una excepción («Personalizado»). */
function CampoLimite({
  id,
  recurso,
  label,
  unidad,
  valor,
  valorPlan,
  error,
  disabled,
  onCambiar,
  uso,
  limitePreview,
  notaUso,
}: {
  id: string
  recurso: RecursoLimite
  label: string
  unidad: string
  valor: string
  valorPlan: string
  error?: string
  disabled: boolean
  onCambiar: (v: string) => void
  uso: number
  limitePreview: number | null
  notaUso?: string
}) {
  const personalizado = valor.trim() !== ''
  const porcentaje = limitePreview === null ? 0 : porcentajeUso(uso, limitePreview)
  return (
    <fieldset className="rounded-ds-control bg-ds-secondary p-3">
      <legend className="sr-only">{NOMBRE_RECURSO[recurso]}</legend>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium text-ds-text">
          {label}
        </label>
        {personalizado ? (
          <span className="flex items-center gap-2">
            <span className="rounded-[5px] bg-ds-accent-subtle px-2 py-0.5 text-[11px] font-medium text-ds-accent">
              Personalizado
            </span>
            <button
              type="button"
              className="flex items-center gap-1 text-[12px] text-ds-text-secondary underline-offset-2 hover:text-ds-text hover:underline disabled:opacity-50"
              onClick={() => onCambiar('')}
              disabled={disabled}
            >
              <RotateCcw aria-hidden className="size-3" />
              Usar el del plan
            </button>
          </span>
        ) : (
          <span className="text-[11px] text-ds-text-secondary">Del plan</span>
        )}
      </div>
      <Field id={id} label={<span className="sr-only">{label}</span>} error={error}>
        <div className="relative">
          <input
            id={id}
            className={cn(claseControl, 'pr-20')}
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            placeholder={valorPlan}
            value={valor}
            disabled={disabled}
            onChange={(e) => onCambiar(e.target.value)}
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ds-text-secondary">
            {unidad}
          </span>
        </div>
      </Field>
      {limitePreview !== null && (
        <div className="mt-3">
          <BarraUso recurso={recurso} uso={uso} limite={limitePreview} />
          {notaUso && <p className="mt-1 text-[11px] text-ds-text-secondary">{notaUso}</p>}
          {porcentaje >= 100 && (
            <p className="mt-1.5 text-[12px] text-ds-danger">
              Con este límite la empresa queda al {Math.floor(porcentaje).toLocaleString('es-PE')} %
              y {BLOQUEO[recurso]} hasta liberar espacio o ampliar el plan.
            </p>
          )}
        </div>
      )}
    </fieldset>
  )
}

export function PlanLimitesModal({
  empresaId,
  nombre,
  onCerrar,
  onGuardado,
}: {
  empresaId: string
  nombre: string
  onCerrar: () => void
  onGuardado: () => void
}) {
  const [datos, setDatos] = useState<LimitesEmpresaDto | null>(null)
  const [planId, setPlanId] = useState('')
  const [campos, setCampos] = useState<Campos>({
    usuarios: '',
    gb: '',
    creditos: '',
    sedes: '',
  })
  const [errores, setErrores] = useState<Partial<Campos>>({})
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [verHistorial, setVerHistorial] = useState(false)

  useEffect(() => {
    let activo = true
    obtenerLimites(empresaId)
      .then((d) => {
        if (!activo) return
        setDatos(d)
        setPlanId(d.planId)
        setCampos(aCampos(d.excepciones))
      })
      .catch((e) => {
        if (activo) setError(e instanceof Error ? e.message : 'No se pudieron cargar los límites.')
      })
    return () => {
      activo = false
    }
  }, [empresaId])

  const cargando = !datos && !error
  const plan = datos?.planes.find((p) => p.id === planId)
  const nombrePlan = (id: string) => datos?.planes.find((p) => p.id === id)?.nombre ?? id
  const tipoPeriodo = datos?.periodoCreditos.tipo ?? 'MENSUAL'

  // Vista previa: límite efectivo con lo que está escrito ahora (o el del plan elegido).
  const leido = leerCampos(campos).valor
  const preview = (recurso: RecursoLimite): number | null => {
    if (!plan) return null
    if (recurso === 'USUARIOS') return leido ? (leido.limiteUsuarios ?? plan.maxUsuarios) : null
    if (recurso === 'ALMACENAMIENTO')
      return leido ? (leido.limiteAlmacenamientoBytes ?? plan.maxAlmacenamientoBytes) : null
    if (recurso === 'SEDES') return leido ? (leido.limiteSedes ?? plan.maxSedes) : null
    return leido
      ? creditosDelPeriodo(leido.limiteCreditosIa ?? plan.creditosIaMensuales, tipoPeriodo)
      : null
  }

  const cambiar = (campo: keyof Campos) => (v: string) => {
    setCampos((c) => ({ ...c, [campo]: v }))
    setErrores((e) => ({ ...e, [campo]: undefined }))
  }

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (guardando || !datos) return
    const r = leerCampos(campos)
    setErrores(r.errores)
    if (!r.valor) return
    setGuardando(true)
    setError('')
    try {
      await actualizarLimites(empresaId, { planId, ...r.valor })
      onGuardado()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar los límites.')
    } finally {
      setGuardando(false)
    }
  }

  const bloqueado = cargando || guardando || !datos

  return (
    <Modal
      abierto
      titulo="Plan y límites"
      subtitulo={nombre}
      onCerrar={() => {
        if (!guardando) onCerrar()
      }}
      cierreLigero={!guardando}
      footer={
        <>
          <Button variante="secondary" bloque onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="form-limites"
            bloque
            cargando={guardando}
            disabled={bloqueado}
          >
            Guardar cambios
          </Button>
        </>
      }
    >
      <form id="form-limites" onSubmit={guardar} className="space-y-4" noValidate>
        {error && <Alerta>{error}</Alerta>}
        {cargando && <p className="text-[13px] text-ds-text-secondary">Cargando límites…</p>}

        {datos && (
          <>
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-medium text-ds-text">Plan</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {datos.planes.map((p) => (
                  <TarjetaPlan
                    key={p.id}
                    plan={p}
                    elegido={p.id === planId}
                    actual={p.id === datos.planId}
                    onElegir={() => setPlanId(p.id)}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-[12px] text-ds-text-secondary">
                Deja un campo vacío para usar el valor del plan. Los cambios se aplican de
                inmediato.
              </p>
            </fieldset>

            <CampoLimite
              id="limite-usuarios"
              recurso="USUARIOS"
              label="Usuarios activos"
              unidad="usuarios"
              valor={campos.usuarios}
              valorPlan={plan?.maxUsuarios.toString() ?? ''}
              error={errores.usuarios}
              disabled={bloqueado}
              onCambiar={cambiar('usuarios')}
              uso={datos.uso.usuarios}
              limitePreview={preview('USUARIOS')}
            />
            <CampoLimite
              id="limite-almacenamiento"
              recurso="ALMACENAMIENTO"
              label="Almacenamiento de materiales"
              unidad="GB"
              valor={campos.gb}
              valorPlan={plan ? String(plan.maxAlmacenamientoBytes / BYTES_POR_GB) : ''}
              error={errores.gb}
              disabled={bloqueado}
              onCambiar={cambiar('gb')}
              uso={datos.uso.almacenamientoBytes}
              limitePreview={preview('ALMACENAMIENTO')}
            />
            <CampoLimite
              id="limite-creditos"
              recurso="CREDITOS_IA"
              label="Créditos de IA por mes"
              unidad="créditos"
              valor={campos.creditos}
              valorPlan={plan?.creditosIaMensuales.toString() ?? ''}
              error={errores.creditos}
              disabled={bloqueado}
              onCambiar={cambiar('creditos')}
              uso={datos.uso.creditosIa}
              limitePreview={preview('CREDITOS_IA')}
              notaUso={
                tipoPeriodo === 'MENSUAL'
                  ? `Consumo del periodo ${datos.periodoCreditos.periodo}.`
                  : `Periodo ${NOMBRE_PERIODO[tipoPeriodo]} ${datos.periodoCreditos.periodo}: los créditos del mes se prorratean.`
              }
            />
            <CampoLimite
              id="limite-sedes"
              recurso="SEDES"
              label="Sedes activas"
              unidad="sedes"
              valor={campos.sedes}
              valorPlan={plan?.maxSedes.toString() ?? ''}
              error={errores.sedes}
              disabled={bloqueado}
              onCambiar={cambiar('sedes')}
              uso={datos.uso.sedes}
              limitePreview={preview('SEDES')}
            />

            {datos.historial.length > 0 && (
              <div>
                <button
                  type="button"
                  className="flex items-center gap-1.5 text-[13px] font-medium text-ds-text-secondary hover:text-ds-text"
                  aria-expanded={verHistorial}
                  onClick={() => setVerHistorial((v) => !v)}
                >
                  <History aria-hidden className="size-4" />
                  {verHistorial ? 'Ocultar historial' : 'Ver historial de cambios'}
                </button>
                {verHistorial && (
                  <ul className="mt-2 divide-y divide-ds-border rounded-ds-control border border-ds-border text-[12px]">
                    {datos.historial.map((h) => (
                      <li key={h.id} className="px-3 py-2">
                        <span className="font-medium text-ds-text">
                          {h.planAnteriorId === h.planNuevoId
                            ? `Plan ${nombrePlan(h.planNuevoId)}: límites editados`
                            : `${nombrePlan(h.planAnteriorId)} → ${nombrePlan(h.planNuevoId)}`}
                        </span>
                        <span className="block text-ds-text-secondary">
                          {fechaHora(h.realizadoEn)} · {h.realizadoPor}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
      </form>
    </Modal>
  )
}
