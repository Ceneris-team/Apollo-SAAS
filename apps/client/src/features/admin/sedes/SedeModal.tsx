import { useRef, useState, type FormEvent } from 'react'
import type { SedeDto } from '@apollo/shared/src/dtos/sede.dto'
import { Button } from '../../../shared/components/ui/Button'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Alerta, Field } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { Modal } from '../../../shared/components/ui/Modal'
import { actualizarSede, crearSede } from './sedesApi'

interface Formulario {
  nombre: string
  ubicacion: string
  vigenciaDesde: string
  vigenciaHasta: string
}

function validar(f: Formulario) {
  const e: Partial<Record<keyof Formulario, string>> = {}
  if (!f.nombre.trim()) e.nombre = 'El nombre es obligatorio'
  if (f.vigenciaDesde && f.vigenciaHasta && f.vigenciaHasta < f.vigenciaDesde)
    e.vigenciaHasta = 'No puede ser anterior a la fecha de inicio'
  return e
}

/** HU-14 CA1: alta y edición de una sede. Solo el nombre es obligatorio. */
export function SedeModal({
  sede,
  onGuardada,
  onCerrar,
}: {
  /** Si viene, se edita; si no, se crea. */
  sede?: SedeDto
  onGuardada: (sede: SedeDto) => void
  onCerrar: () => void
}) {
  const inicial: Formulario = {
    nombre: sede?.nombre ?? '',
    ubicacion: sede?.ubicacion ?? '',
    vigenciaDesde: sede?.vigenciaDesde ?? '',
    vigenciaHasta: sede?.vigenciaHasta ?? '',
  }
  const [f, setF] = useState(inicial)
  const [errores, setErrores] = useState<Partial<Record<keyof Formulario, string>>>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [descartar, setDescartar] = useState(false)
  const enviando = useRef(false)
  const conCambios = (Object.keys(inicial) as (keyof Formulario)[]).some((k) => f[k] !== inicial[k])

  const cambiar = (campo: keyof Formulario, valor: string) => {
    setF((actual) => ({ ...actual, [campo]: valor }))
    setErrores((e) => {
      const resto = { ...e }
      delete resto[campo]
      if (campo === 'vigenciaDesde') delete resto.vigenciaHasta
      return resto
    })
  }

  function pedirCierre() {
    if (guardando) return
    if (conCambios) setDescartar(true)
    else onCerrar()
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando.current) return
    setErrorGeneral(null)
    const encontrados = validar(f)
    setErrores(encontrados)
    const primero = Object.keys(encontrados)[0]
    if (primero) {
      document.getElementById(`sede-${primero}`)?.focus()
      return
    }
    enviando.current = true
    setGuardando(true)
    try {
      const datos = {
        nombre: f.nombre.trim(),
        ubicacion: f.ubicacion.trim() || null,
        vigenciaDesde: f.vigenciaDesde || null,
        vigenciaHasta: f.vigenciaHasta || null,
      }
      onGuardada(sede ? await actualizarSede(sede.id, datos) : await crearSede(datos))
    } catch (e) {
      setErrorGeneral(e instanceof Error ? e.message : 'No se pudo guardar la sede')
      enviando.current = false
      setGuardando(false)
    }
  }

  return (
    <>
      <Modal
        abierto
        onCerrar={pedirCierre}
        titulo={sede ? 'Editar sede' : 'Nueva sede'}
        subtitulo={
          sede
            ? 'Actualiza los datos de la sede.'
            : 'Registra un lugar donde operan tus trabajadores.'
        }
        ancho={520}
        cierreLigero={!guardando}
        footer={
          <>
            <Button variante="secondary" bloque onClick={pedirCierre} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" form="form-sede" bloque cargando={guardando}>
              {guardando ? 'Guardando…' : sede ? 'Guardar cambios' : 'Crear sede'}
            </Button>
          </>
        }
      >
        <form id="form-sede" onSubmit={enviar} noValidate className="flex flex-col gap-3.5">
          {errorGeneral && <Alerta>{errorGeneral}</Alerta>}
          <Field id="sede-nombre" label="Nombre" error={errores.nombre}>
            <input
              id="sede-nombre"
              className={claseControl}
              value={f.nombre}
              maxLength={120}
              autoComplete="off"
              placeholder="Ej. Planta Lurín"
              onChange={(e) => cambiar('nombre', e.target.value)}
            />
          </Field>
          <Field
            id="sede-ubicacion"
            label="Ubicación (opcional)"
            ayuda="Dirección o referencia del lugar."
          >
            <input
              id="sede-ubicacion"
              className={claseControl}
              value={f.ubicacion}
              maxLength={250}
              autoComplete="off"
              placeholder="Ej. Av. Industrial 123, Lurín, Lima"
              onChange={(e) => cambiar('ubicacion', e.target.value)}
            />
          </Field>
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-[13px] font-medium text-ds-text">
              Vigencia (opcional)
            </legend>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-3">
              <Field
                id="sede-vigenciaDesde"
                label={<span className="font-normal text-ds-text-secondary">Desde</span>}
              >
                <input
                  id="sede-vigenciaDesde"
                  type="date"
                  className={claseControl}
                  value={f.vigenciaDesde}
                  max={f.vigenciaHasta || undefined}
                  onChange={(e) => cambiar('vigenciaDesde', e.target.value)}
                />
              </Field>
              <Field
                id="sede-vigenciaHasta"
                label={<span className="font-normal text-ds-text-secondary">Hasta</span>}
                error={errores.vigenciaHasta}
              >
                <input
                  id="sede-vigenciaHasta"
                  type="date"
                  className={claseControl}
                  value={f.vigenciaHasta}
                  min={f.vigenciaDesde || undefined}
                  onChange={(e) => cambiar('vigenciaHasta', e.target.value)}
                />
              </Field>
            </div>
            <p className="mt-1 text-[12px] text-ds-text-secondary">
              Fuera de estas fechas la sede no admite usuarios nuevos. Déjalas vacías si no vence.
            </p>
          </fieldset>
        </form>
      </Modal>
      <ConfirmDialog
        abierto={descartar}
        titulo="¿Descartar cambios?"
        textoConfirmar="Descartar"
        destructiva
        onCerrar={() => setDescartar(false)}
        onConfirmar={() => {
          setDescartar(false)
          onCerrar()
        }}
      >
        <p>Los datos ingresados en el formulario se perderán.</p>
      </ConfirmDialog>
    </>
  )
}
