import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import type { GenerarEscenarioDto } from '@apollo/shared/src/dtos/capsula.dto'
import { Button } from '../../../../shared/components/ui/Button'
import { Field, Select } from '../../../../shared/components/ui/Field'
import { claseControl } from '../../../../shared/components/ui/estilos'
import { cn } from '../../../../shared/lib/cn'

export type PedidoGenerar = Omit<GenerarEscenarioDto, 'actualizadoEn'>

const MAX_TEMA = 500
const MAX_INDICACIONES = 1000

/** HU-27 CA1: lo que el creador le pide a la IA (Claude Sonnet) para armar el escenario. */
export function PanelGenerar({
  disponible,
  generando,
  deshabilitado,
  onGenerar,
}: {
  disponible: boolean
  generando: boolean
  deshabilitado: boolean
  onGenerar: (pedido: PedidoGenerar) => void
}) {
  const [tema, setTema] = useState('')
  const [pasos, setPasos] = useState<PedidoGenerar['pasos']>(2)
  const [opciones, setOpciones] = useState<PedidoGenerar['opcionesPorPaso']>(3)
  const [indicaciones, setIndicaciones] = useState('')
  const [enviado, setEnviado] = useState(false)
  const errorTema = enviado && !tema.trim() ? 'Escribe el tema o riesgo a entrenar.' : undefined

  function generar() {
    setEnviado(true)
    if (!tema.trim()) {
      document.getElementById('generar-tema')?.focus()
      return
    }
    onGenerar({
      tema: tema.trim(),
      pasos,
      opcionesPorPaso: opciones,
      indicaciones: indicaciones.trim() || null,
    })
  }

  return (
    <section
      aria-labelledby="generar-titulo"
      className="flex flex-col gap-4 rounded-ds-card bg-ds-surface p-6"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-ds-accent-subtle text-ds-accent"
        >
          <Sparkles className="size-5" />
        </span>
        <div>
          <h2 id="generar-titulo" className="text-[15px] font-semibold text-ds-text">
            Generar con IA
          </h2>
          <p className="text-[13px] text-ds-text-secondary">
            La IA arma la situación, las opciones y la consecuencia de cada una. Luego puedes
            editarlo todo.
          </p>
        </div>
      </div>

      {!disponible && (
        <p className="rounded-ds-control bg-ds-secondary px-3 py-2.5 text-[13px] text-ds-text-secondary">
          La generación con IA no está configurada en este entorno. Puedes armar el escenario a
          mano.
        </p>
      )}

      <Field
        id="generar-tema"
        label="Tema o riesgo a entrenar"
        error={errorTema}
        ayuda="Ej. Derrame de ácido en el almacén de químicos durante el turno de noche."
      >
        <textarea
          id="generar-tema"
          className={cn(claseControl, 'h-auto min-h-[76px] resize-y py-2.5')}
          value={tema}
          maxLength={MAX_TEMA}
          disabled={!disponible || generando || deshabilitado}
          onChange={(e) => setTema(e.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="generar-pasos" label="Pasos seguidos" ayuda="Cuántas decisiones encadenadas.">
          <Select
            id="generar-pasos"
            value={pasos}
            disabled={!disponible || generando || deshabilitado}
            onChange={(e) => setPasos(Number(e.target.value) as PedidoGenerar['pasos'])}
          >
            <option value={1}>1 paso</option>
            <option value={2}>2 pasos</option>
            <option value={3}>3 pasos</option>
          </Select>
        </Field>
        <Field id="generar-opciones" label="Opciones por paso">
          <Select
            id="generar-opciones"
            value={opciones}
            disabled={!disponible || generando || deshabilitado}
            onChange={(e) =>
              setOpciones(Number(e.target.value) as PedidoGenerar['opcionesPorPaso'])
            }
          >
            <option value={2}>2 opciones</option>
            <option value={3}>3 opciones</option>
            <option value={4}>4 opciones</option>
          </Select>
        </Field>
      </div>
      <Field
        id="generar-indicaciones"
        label="Indicaciones adicionales (opcional)"
        ayuda="Puesto, lugar, equipos o lo que quieras que considere."
      >
        <textarea
          id="generar-indicaciones"
          className={cn(claseControl, 'h-auto min-h-[64px] resize-y py-2.5')}
          value={indicaciones}
          maxLength={MAX_INDICACIONES}
          disabled={!disponible || generando || deshabilitado}
          onChange={(e) => setIndicaciones(e.target.value)}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={generar} cargando={generando} disabled={!disponible || deshabilitado}>
          {!generando && <Sparkles aria-hidden />}
          {generando ? 'Generando…' : 'Generar escenario'}
        </Button>
        {generando && (
          <p role="status" className="text-[13px] text-ds-text-secondary">
            Puede tardar hasta un minuto.
          </p>
        )}
      </div>
    </section>
  )
}
