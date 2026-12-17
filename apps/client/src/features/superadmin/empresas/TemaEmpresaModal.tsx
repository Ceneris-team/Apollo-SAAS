import { useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { RotateCcw } from 'lucide-react'
import { TEMA_APOLLO, errorColorTema } from '@apollo/shared/src/utils/tema.util'
import type { EmpresaDto } from '@apollo/shared/src/dtos/empresa.dto'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta, Field } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { Modal } from '../../../shared/components/ui/Modal'
import { cn } from '../../../shared/lib/cn'
import { variablesMarca } from '../../../shared/lib/tema'
import { actualizarTemaEmpresa } from './empresasApi'

type Campo = 'colorPrimario' | 'colorAcento'

const CAMPOS: { campo: Campo; label: string; uso: string }[] = [
  {
    campo: 'colorPrimario',
    label: 'Color primario',
    uso: 'Botones principales y elementos de marca (con texto blanco encima).',
  },
  {
    campo: 'colorAcento',
    label: 'Color de acento',
    uso: 'Enlaces, iconos destacados y foco del teclado.',
  },
]

/**
 * Error de un color escrito: formato o contraste insuficiente en alguno de los
 * fondos donde se usa (DEF-36: no solo el blanco). Vacío = color de Apollo.
 */
function errorColor(campo: Campo, valor: string): string | null {
  return valor ? errorColorTema(campo, valor) : null
}

/**
 * HT-08 (APO-353): el superadmin elige los colores de marca de una empresa. Vacío =
 * color por defecto de Apollo. La vista previa aplica el tema solo dentro del recuadro
 * (las variables CSS se heredan), igual que se aplicará a los usuarios de la empresa.
 */
export function TemaEmpresaModal({
  empresa,
  onGuardado,
  onCerrar,
}: {
  empresa: Pick<EmpresaDto, 'id' | 'razonSocial' | 'colorPrimario' | 'colorAcento'>
  onGuardado: () => void
  onCerrar: () => void
}) {
  const inicial = {
    colorPrimario: empresa.colorPrimario ?? '',
    colorAcento: empresa.colorAcento ?? '',
  }
  const [valores, setValores] = useState(inicial)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const enviando = useRef(false)

  const errores = {
    colorPrimario: errorColor('colorPrimario', valores.colorPrimario),
    colorAcento: errorColor('colorAcento', valores.colorAcento),
  }
  const hayErrores = Boolean(errores.colorPrimario || errores.colorAcento)
  const sinCambios =
    valores.colorPrimario === inicial.colorPrimario && valores.colorAcento === inicial.colorAcento

  // La vista previa solo usa colores válidos; si no, muestra el de Apollo (explícito, para
  // no heredar el tema que tenga aplicado la página).
  const valido = (campo: Campo) => (valores[campo] && !errores[campo] ? valores[campo] : null)
  const estiloPrevia = variablesMarca({
    colorPrimario: valido('colorPrimario') ?? TEMA_APOLLO.colorPrimario,
    colorAcento: valido('colorAcento') ?? TEMA_APOLLO.colorAcento,
  }) as CSSProperties

  const cambiar = (campo: Campo, valor: string) => {
    setError(null)
    setValores((v) => ({ ...v, [campo]: valor.trim().toLowerCase() }))
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando.current || hayErrores) return
    enviando.current = true
    setGuardando(true)
    try {
      await actualizarTemaEmpresa(empresa.id, {
        colorPrimario: valores.colorPrimario || null,
        colorAcento: valores.colorAcento || null,
      })
      onGuardado()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar los colores')
      enviando.current = false
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo="Colores de la empresa"
      subtitulo={
        <>
          Tema de <strong className="font-medium text-ds-text">{empresa.razonSocial}</strong> para
          todos sus usuarios.
        </>
      }
      ancho={520}
      cierreLigero={!guardando}
      footer={
        <>
          <Button variante="secondary" bloque onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="form-tema"
            bloque
            cargando={guardando}
            disabled={hayErrores || sinCambios}
          >
            {guardando ? 'Guardando…' : 'Guardar colores'}
          </Button>
        </>
      }
    >
      <form id="form-tema" onSubmit={enviar} noValidate className="flex flex-col gap-4">
        {error && <Alerta>{error}</Alerta>}
        {CAMPOS.map(({ campo, label, uso }) => {
          const porDefecto = TEMA_APOLLO[campo]
          const id = `tema-${campo}`
          return (
            <Field
              key={campo}
              id={id}
              label={label}
              error={errores[campo]}
              ayuda={
                valores[campo]
                  ? uso
                  : `${uso} Vacío: color de Apollo (${porDefecto.toUpperCase()}).`
              }
            >
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label={`${label}: selector`}
                  value={valido(campo) ?? porDefecto}
                  onChange={(e) => cambiar(campo, e.target.value)}
                  className="h-[42px] w-12 shrink-0 cursor-pointer rounded-ds-control border border-ds-input-border bg-ds-input p-1"
                />
                <input
                  id={id}
                  className={cn(claseControl, 'font-mono uppercase')}
                  value={valores[campo]}
                  maxLength={7}
                  placeholder={porDefecto.toUpperCase()}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={errores[campo] ? true : undefined}
                  aria-describedby={errores[campo] ? `${id}-error` : `${id}-ayuda`}
                  onChange={(e) => cambiar(campo, e.target.value)}
                />
                <Button
                  variante="ghost"
                  className="px-3"
                  disabled={!valores[campo]}
                  aria-label={`${label}: volver al color de Apollo`}
                  title="Volver al color de Apollo"
                  onClick={() => cambiar(campo, '')}
                >
                  <RotateCcw aria-hidden />
                </Button>
              </div>
            </Field>
          )
        })}

        <section
          aria-label="Vista previa"
          data-marca
          style={estiloPrevia}
          className="rounded-ds-card border border-border bg-background p-4"
        >
          <p className="text-[12px] font-medium uppercase tracking-wide text-muted-foreground">
            Vista previa
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button tabIndex={-1}>Botón principal</Button>
            <span className="inline-flex h-8 items-center rounded-ds-control bg-accent px-2.5 text-[13px] font-medium text-accent-foreground">
              Elemento activo
            </span>
            <span className="text-[13px] font-medium text-accent-strong underline underline-offset-2">
              Enlace
            </span>
          </div>
          {/* DEF-62: la superficie destacada también sigue al primario, así que se ve aquí. */}
          <div className="apollo-destacada mt-3 inline-flex flex-col rounded-ds-control px-4 py-2.5">
            <span className="text-[11px] font-medium text-strong-muted">Dato destacado</span>
            <span className="text-[18px] font-semibold leading-tight">248</span>
          </div>
        </section>
      </form>
    </Modal>
  )
}
