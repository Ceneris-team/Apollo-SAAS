import { useRef, useState, type FormEvent } from 'react'
import type { AreaDto, PuestoDto } from '@apollo/shared/src/dtos/area-puesto.dto'
import { Button } from '../../../shared/components/ui/Button'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Alerta, Field, Select } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { Modal } from '../../../shared/components/ui/Modal'
import { actualizarPuesto, crearArea, crearPuesto, renombrarArea } from './organizacionApi'

/** Modal con guardado único, aviso de cambios sin guardar y error general. */
function FormularioModal({
  id,
  titulo,
  subtitulo,
  textoGuardar,
  conCambios,
  onEnviar,
  onCerrar,
  children,
}: {
  id: string
  titulo: string
  subtitulo: string
  textoGuardar: string
  conCambios: boolean
  /** Devuelve el id del primer campo con error, o null si se guardó. */
  onEnviar: () => Promise<string | null>
  onCerrar: () => void
  children: React.ReactNode
}) {
  const [guardando, setGuardando] = useState(false)
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [descartar, setDescartar] = useState(false)
  const enviando = useRef(false)

  function pedirCierre() {
    if (guardando) return
    if (conCambios) setDescartar(true)
    else onCerrar()
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando.current) return
    enviando.current = true
    setGuardando(true)
    setErrorGeneral(null)
    try {
      const campoConError = await onEnviar()
      if (campoConError) document.getElementById(campoConError)?.focus()
    } catch (e) {
      setErrorGeneral(e instanceof Error ? e.message : 'No se pudo guardar')
    } finally {
      enviando.current = false
      setGuardando(false)
    }
  }

  return (
    <>
      <Modal
        abierto
        onCerrar={pedirCierre}
        titulo={titulo}
        subtitulo={subtitulo}
        ancho={480}
        cierreLigero={!guardando}
        footer={
          <>
            <Button variante="secondary" bloque onClick={pedirCierre} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" form={id} bloque cargando={guardando}>
              {guardando ? 'Guardando…' : textoGuardar}
            </Button>
          </>
        }
      >
        <form id={id} onSubmit={enviar} noValidate className="flex flex-col gap-3.5">
          {errorGeneral && <Alerta>{errorGeneral}</Alerta>}
          {children}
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

export function AreaModal({
  area,
  onGuardada,
  onCerrar,
}: {
  area?: AreaDto
  onGuardada: (area: AreaDto) => void
  onCerrar: () => void
}) {
  const [nombre, setNombre] = useState(area?.nombre ?? '')
  const [error, setError] = useState<string>()

  return (
    <FormularioModal
      id="form-area"
      titulo={area ? 'Editar área' : 'Nueva área'}
      subtitulo={
        area ? 'Cambia el nombre del área.' : 'Agrupa los puestos de trabajo de tu empresa.'
      }
      textoGuardar={area ? 'Guardar cambios' : 'Crear área'}
      conCambios={nombre !== (area?.nombre ?? '')}
      onCerrar={onCerrar}
      onEnviar={async () => {
        if (!nombre.trim()) {
          setError('El nombre es obligatorio')
          return 'area-nombre'
        }
        const datos = { nombre: nombre.trim() }
        onGuardada(area ? await renombrarArea(area.id, datos) : await crearArea(datos))
        return null
      }}
    >
      <Field id="area-nombre" label="Nombre" error={error}>
        <input
          id="area-nombre"
          className={claseControl}
          value={nombre}
          maxLength={120}
          autoComplete="off"
          autoFocus
          placeholder="Ej. Producción"
          onChange={(e) => {
            setNombre(e.target.value)
            setError(undefined)
          }}
        />
      </Field>
    </FormularioModal>
  )
}

/** HU-15 CA1: el puesto se registra dentro del área elegida. */
export function PuestoModal({
  puesto,
  areas,
  areaInicial,
  onGuardado,
  onCerrar,
}: {
  puesto?: PuestoDto
  areas: AreaDto[]
  /** Área preseleccionada al crear (p. ej. desde la fila de un área). */
  areaInicial?: string
  onGuardado: (puesto: PuestoDto) => void
  onCerrar: () => void
}) {
  const inicial = { nombre: puesto?.nombre ?? '', areaId: puesto?.area?.id ?? areaInicial ?? '' }
  const [f, setF] = useState(inicial)
  const [errores, setErrores] = useState<{ nombre?: string; areaId?: string }>({})
  // Los trabajadores guardan su propia área: un puesto con trabajadores no cambia de área.
  const areaFija = !!puesto?.area && puesto.usuarios > 0
  // Solo áreas activas, salvo la actual del puesto para que se vea aunque esté inactiva.
  const opciones = areas.filter((a) => a.activa || a.id === puesto?.area?.id)

  const cambiar = (campo: 'nombre' | 'areaId', valor: string) => {
    setF((actual) => ({ ...actual, [campo]: valor }))
    setErrores((e) => ({ ...e, [campo]: undefined }))
  }

  return (
    <FormularioModal
      id="form-puesto"
      titulo={puesto ? 'Editar puesto' : 'Nuevo puesto'}
      subtitulo={
        puesto
          ? 'Actualiza los datos del puesto.'
          : 'Registra un puesto de trabajo dentro de un área.'
      }
      textoGuardar={puesto ? 'Guardar cambios' : 'Crear puesto'}
      conCambios={f.nombre !== inicial.nombre || f.areaId !== inicial.areaId}
      onCerrar={onCerrar}
      onEnviar={async () => {
        const encontrados = {
          areaId: f.areaId ? undefined : 'Selecciona el área a la que pertenece',
          nombre: f.nombre.trim() ? undefined : 'El nombre es obligatorio',
        }
        setErrores(encontrados)
        if (encontrados.areaId) return 'puesto-area'
        if (encontrados.nombre) return 'puesto-nombre'
        const datos = { nombre: f.nombre.trim(), areaId: f.areaId }
        onGuardado(puesto ? await actualizarPuesto(puesto.id, datos) : await crearPuesto(datos))
        return null
      }}
    >
      <Field
        id="puesto-area"
        label="Área"
        error={errores.areaId}
        ayuda={
          areaFija
            ? 'Tiene trabajadores asignados: no se puede mover a otra área.'
            : opciones.length === 0
              ? 'Primero crea un área activa.'
              : undefined
        }
      >
        <Select
          id="puesto-area"
          value={f.areaId}
          disabled={areaFija}
          onChange={(e) => cambiar('areaId', e.target.value)}
        >
          <option value="">{opciones.length ? 'Selecciona…' : 'No hay áreas activas'}</option>
          {opciones.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombre}
              {a.activa ? '' : ' (inactiva)'}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="puesto-nombre" label="Nombre del puesto" error={errores.nombre}>
        <input
          id="puesto-nombre"
          className={claseControl}
          value={f.nombre}
          maxLength={120}
          autoComplete="off"
          placeholder="Ej. Operario de montacargas"
          onChange={(e) => cambiar('nombre', e.target.value)}
        />
      </Field>
    </FormularioModal>
  )
}
