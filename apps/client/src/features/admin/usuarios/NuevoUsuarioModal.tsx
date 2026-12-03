import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, Plus, X } from 'lucide-react'
import {
  CE_REGEX,
  DNI_REGEX,
  USUARIO_REGEX,
  type CatalogoItemDto,
  type CrearUsuarioResponseDto,
  type RolAsignable,
  type TipoCatalogo,
  type TipoDocumento,
} from '@apollo/shared/src/dtos/usuario.dto'
import { Button, IconButton } from '../../../shared/components/ui/Button'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Alerta, Field, Select } from '../../../shared/components/ui/Field'
import { claseControl, claseLabel } from '../../../shared/components/ui/estilos'
import { Modal } from '../../../shared/components/ui/Modal'
import { crearCatalogo, crearUsuario, sugerirUsuario } from './usuariosApi'

const VACIO = {
  nombres: '',
  apellidos: '',
  tipoDocumento: 'DNI' as TipoDocumento,
  numeroDocumento: '',
  usuario: '',
  rol: 'TRABAJADOR' as RolAsignable,
  sedeId: '',
  areaId: '',
  puestoId: '',
  email: '',
}
type Formulario = typeof VACIO

function validar(f: Formulario) {
  const e: Record<string, string> = {}
  if (!f.nombres.trim()) e.nombres = 'Los nombres son obligatorios'
  if (!f.apellidos.trim()) e.apellidos = 'Los apellidos son obligatorios'
  if (f.tipoDocumento === 'DNI' && !DNI_REGEX.test(f.numeroDocumento))
    e.numeroDocumento = 'El DNI debe tener 8 dígitos'
  if (f.tipoDocumento === 'CE' && !CE_REGEX.test(f.numeroDocumento))
    e.numeroDocumento = 'El carné de extranjería debe tener de 9 a 12 caracteres alfanuméricos'
  if (!USUARIO_REGEX.test(f.usuario))
    e.usuario = 'De 3 a 50 caracteres: minúsculas, números, punto, guion o guion bajo'
  if (!f.sedeId) e.sedeId = 'Selecciona una sede'
  if (!f.areaId) e.areaId = 'Selecciona un área'
  if (!f.puestoId) e.puestoId = 'Selecciona un puesto'
  return e
}

const NOMBRE_CATALOGO: Record<
  Exclude<TipoCatalogo, 'sedes'>,
  { singular: string; nueva: string }
> = {
  areas: { singular: 'área', nueva: 'Nueva área' },
  puestos: { singular: 'puesto', nueva: 'Nuevo puesto' },
}

/**
 * HU-14: las sedes se crean en su propia pantalla (llevan ubicación y vigencia) y
 * solo se ofrecen las que admiten usuarios nuevos: activas y dentro de su vigencia.
 */
function SelectSede({
  valor,
  error,
  opciones,
  onCambio,
}: {
  valor: string
  error?: string
  opciones: CatalogoItemDto[]
  onCambio: (id: string) => void
}) {
  const disponibles = opciones.filter((o) => o.disponible !== false)
  const id = 'nuevo-sedes'
  const idAyuda = `${id}-ayuda`
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={claseLabel}>
        Sede
      </label>
      <Select
        id={id}
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${id}-error ${idAyuda}` : idAyuda}
      >
        <option value="">{disponibles.length ? 'Selecciona…' : 'No hay sedes activas'}</option>
        {disponibles.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nombre}
          </option>
        ))}
      </Select>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-[12px] text-ds-danger">
          {error}
        </p>
      )}
      {/* El enlace sigue visible con error: sin sedes activas es la única salida. */}
      <p id={idAyuda} className="mt-1 text-[12px] text-ds-text-secondary">
        Solo sedes activas.{' '}
        <a href="/admin/sedes" className="font-medium text-ds-accent underline">
          Gestionar sedes
        </a>
      </p>
    </div>
  )
}

/**
 * Selector de catálogo con la acción «+» existente: agrega un valor nuevo sin
 * salir del formulario ni abrir otro modal, y devuelve el foco al selector.
 */
function SelectCatalogo({
  tipo,
  label,
  valor,
  error,
  opciones,
  onCambio,
  onAgregado,
  areaId,
  sinOpciones,
  ayuda,
}: {
  tipo: Exclude<TipoCatalogo, 'sedes'>
  label: string
  valor: string
  error?: string
  opciones: CatalogoItemDto[]
  onCambio: (id: string) => void
  onAgregado: (item: CatalogoItemDto) => void
  /** HU-15: solo puestos. Sin área elegida, el selector y el alta rápida quedan deshabilitados. */
  areaId?: string
  /** Texto de la opción vacía cuando no hay nada que elegir. */
  sinOpciones?: string
  ayuda?: React.ReactNode
}) {
  const bloqueado = tipo === 'puestos' && !areaId
  const [agregando, setAgregando] = useState(false)
  const [nombre, setNombre] = useState('')
  const [errorNuevo, setErrorNuevo] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const select = useRef<HTMLSelectElement>(null)
  const textos = NOMBRE_CATALOGO[tipo]
  const id = `nuevo-${tipo}`
  const mensaje = errorNuevo ?? error
  // Al salir del alta rápida (guardar o cancelar), el foco vuelve al selector.
  const volverAlSelect = useRef(false)
  const devolverFoco = () => {
    volverAlSelect.current = true
  }
  useEffect(() => {
    if (!agregando && volverAlSelect.current) {
      volverAlSelect.current = false
      select.current?.focus()
    }
  }, [agregando])

  async function agregar() {
    if (!nombre.trim() || guardando) return
    setGuardando(true)
    try {
      const item = await crearCatalogo(tipo, nombre, tipo === 'puestos' ? areaId : undefined)
      onAgregado(item)
      setAgregando(false)
      setNombre('')
      setErrorNuevo(null)
      devolverFoco()
    } catch (e) {
      setErrorNuevo(e instanceof Error ? e.message : 'No se pudo agregar')
    } finally {
      setGuardando(false)
    }
  }

  function cancelar() {
    setAgregando(false)
    setNombre('')
    setErrorNuevo(null)
    devolverFoco()
  }

  return (
    <div className="min-w-0">
      <label htmlFor={id} className={claseLabel}>
        {agregando ? textos.nueva : label}
      </label>
      {agregando ? (
        <div className="flex gap-2" data-escape-local>
          <input
            id={id}
            autoFocus
            className={claseControl}
            value={nombre}
            maxLength={120}
            placeholder={textos.nueva}
            aria-invalid={!!mensaje || undefined}
            aria-describedby={mensaje ? `${id}-error` : undefined}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void agregar()
              }
              if (e.key === 'Escape') {
                e.preventDefault()
                cancelar()
              }
            }}
          />
          <IconButton
            etiqueta={`Guardar ${textos.singular}`}
            onClick={agregar}
            disabled={guardando || !nombre.trim()}
            className="bg-ds-primary text-primary-foreground hover:bg-ds-primary-hover hover:text-primary-foreground"
          >
            <Check aria-hidden />
          </IconButton>
          <IconButton etiqueta="Cancelar" onClick={cancelar} className="bg-ds-secondary">
            <X aria-hidden />
          </IconButton>
        </div>
      ) : (
        <div className="flex gap-2">
          <Select
            ref={select}
            id={id}
            value={valor}
            onChange={(e) => onCambio(e.target.value)}
            disabled={bloqueado}
            aria-invalid={!!mensaje || undefined}
            aria-describedby={
              [mensaje && `${id}-error`, ayuda && `${id}-ayuda`].filter(Boolean).join(' ') ||
              undefined
            }
          >
            <option value="">
              {opciones.length || !sinOpciones ? 'Selecciona…' : sinOpciones}
            </option>
            {opciones.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </Select>
          <IconButton
            etiqueta={`Agregar ${textos.singular}`}
            onClick={() => setAgregando(true)}
            disabled={bloqueado}
            className="border border-ds-input-border bg-ds-surface"
          >
            <Plus aria-hidden />
          </IconButton>
        </div>
      )}
      {mensaje && (
        <p id={`${id}-error`} className="mt-1 text-[12px] text-ds-danger">
          {mensaje}
        </p>
      )}
      {ayuda && !agregando && (
        <p id={`${id}-ayuda`} className="mt-1 text-[12px] text-ds-text-secondary">
          {ayuda}
        </p>
      )}
    </div>
  )
}

/** Modal centrado «Agregar nuevo usuario» (§6 y §13.B), conectado al flujo real de HU-08. */
export function NuevoUsuarioModal({
  catalogos,
  onCatalogo,
  onCreado,
  onCerrar,
}: {
  catalogos: Record<TipoCatalogo, CatalogoItemDto[]>
  onCatalogo: (tipo: TipoCatalogo, item: CatalogoItemDto) => void
  onCreado: (resultado: CrearUsuarioResponseDto) => void
  onCerrar: () => void
}) {
  const [f, setF] = useState(VACIO)
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [descartar, setDescartar] = useState(false)
  const enviando = useRef(false)
  // Última sugerencia: si el usuario no la editó, se puede reemplazar por una nueva.
  const sugerida = useRef('')
  const cambiar = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) => {
    setF((actual) => ({ ...actual, [campo]: valor }))
    // El error de un campo desaparece en cuanto se corrige.
    const conError = campo === 'tipoDocumento' ? 'numeroDocumento' : campo
    setErrores((e) => {
      if (!(conError in e)) return e
      const resto = { ...e }
      delete resto[conError]
      return resto
    })
  }
  const conCambios = (Object.keys(VACIO) as (keyof Formulario)[]).some((k) => f[k] !== VACIO[k])

  function pedirCierre() {
    if (guardando) return
    if (conCambios) setDescartar(true)
    else onCerrar()
  }

  // HU-08 CA3: al pasar al campo usuario se sugiere uno único (editable).
  async function sugerir() {
    if (!f.nombres.trim() || !f.apellidos.trim()) return
    if (f.usuario && f.usuario !== sugerida.current) return // ya lo escribió a mano
    try {
      const usuario = await sugerirUsuario(f.nombres, f.apellidos)
      sugerida.current = usuario
      setF((actual) =>
        actual.usuario && actual.usuario !== f.usuario ? actual : { ...actual, usuario },
      )
    } catch {
      /* la sugerencia es opcional */
    }
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando.current) return
    setErrorGeneral(null)
    const encontrados = validar(f)
    setErrores(encontrados)
    if (Object.keys(encontrados).length) {
      const primero = Object.keys(encontrados)[0]
      const mapa: Record<string, string> = {
        sedeId: 'nuevo-sedes',
        areaId: 'nuevo-areas',
        puestoId: 'nuevo-puestos',
      }
      document.getElementById(mapa[primero] ?? primero)?.focus()
      return
    }
    enviando.current = true
    setGuardando(true)
    try {
      const resultado = await crearUsuario({ ...f, email: f.email.trim() || undefined })
      onCreado(resultado)
    } catch (e) {
      setErrorGeneral(e instanceof Error ? e.message : 'No se pudo crear el usuario')
      enviando.current = false
      setGuardando(false)
    }
  }

  const esDni = f.tipoDocumento === 'DNI'
  const areasDisponibles = catalogos.areas.filter((a) => a.disponible !== false)
  const puestosDelArea = f.areaId
    ? catalogos.puestos.filter((p) => p.areaId === f.areaId && p.disponible !== false)
    : []

  // Al cambiar de área, el puesto elegido deja de valer si no pertenece a la nueva.
  function elegirArea(areaId: string) {
    cambiar('areaId', areaId)
    const puesto = catalogos.puestos.find((p) => p.id === f.puestoId)
    if (puesto && puesto.areaId !== areaId) cambiar('puestoId', '')
  }

  return (
    <>
      <Modal
        abierto
        onCerrar={pedirCierre}
        titulo="Agregar nuevo usuario"
        subtitulo="Completa la información del registro."
        ancho={520}
        cierreLigero={!guardando}
        footer={
          <>
            <Button variante="secondary" bloque onClick={pedirCierre} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" form="form-nuevo-usuario" bloque cargando={guardando}>
              {guardando ? 'Creando…' : 'Crear usuario'}
            </Button>
          </>
        }
      >
        <form
          id="form-nuevo-usuario"
          onSubmit={enviar}
          noValidate
          className="flex flex-col gap-3.5"
        >
          {errorGeneral && <Alerta>{errorGeneral}</Alerta>}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-3">
            <Field id="nombres" label="Nombres" error={errores.nombres}>
              <input
                id="nombres"
                className={claseControl}
                value={f.nombres}
                maxLength={120}
                autoComplete="off"
                onChange={(e) => cambiar('nombres', e.target.value)}
              />
            </Field>
            <Field id="apellidos" label="Apellidos" error={errores.apellidos}>
              <input
                id="apellidos"
                className={claseControl}
                value={f.apellidos}
                maxLength={120}
                autoComplete="off"
                onChange={(e) => cambiar('apellidos', e.target.value)}
              />
            </Field>
          </div>
          <Field
            id="usuario"
            label="Nombre de usuario"
            error={errores.usuario}
            ayuda="Se sugiere a partir del nombre; puedes cambiarlo."
          >
            <input
              id="usuario"
              className={claseControl}
              value={f.usuario}
              maxLength={50}
              autoComplete="off"
              onFocus={() => void sugerir()}
              onChange={(e) => cambiar('usuario', e.target.value.toLowerCase().replace(/\s/g, ''))}
            />
          </Field>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-3">
            <Field id="tipoDocumento" label="Tipo de documento">
              <Select
                id="tipoDocumento"
                value={f.tipoDocumento}
                onChange={(e) => cambiar('tipoDocumento', e.target.value as TipoDocumento)}
              >
                <option value="DNI">DNI</option>
                <option value="CE">Carné de extranjería</option>
              </Select>
            </Field>
            <Field
              id="numeroDocumento"
              label="Número"
              error={errores.numeroDocumento}
              ayuda={esDni ? '8 dígitos' : '9 a 12 caracteres alfanuméricos'}
            >
              <input
                id="numeroDocumento"
                className={claseControl}
                value={f.numeroDocumento}
                autoComplete="off"
                inputMode={esDni ? 'numeric' : 'text'}
                maxLength={esDni ? 8 : 12}
                onChange={(e) =>
                  cambiar(
                    'numeroDocumento',
                    esDni
                      ? e.target.value.replace(/\D/g, '')
                      : e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                  )
                }
              />
            </Field>
          </div>
          <Field id="rol" label="Rol del usuario">
            <Select
              id="rol"
              value={f.rol}
              onChange={(e) => cambiar('rol', e.target.value as RolAsignable)}
            >
              <option value="TRABAJADOR">Trabajador</option>
              <option value="SUPERVISOR">Supervisor</option>
            </Select>
          </Field>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-3">
            <SelectSede
              valor={f.sedeId}
              error={errores.sedeId}
              opciones={catalogos.sedes}
              onCambio={(id) => cambiar('sedeId', id)}
            />
            <SelectCatalogo
              tipo="areas"
              label="Área"
              valor={f.areaId}
              error={errores.areaId}
              opciones={areasDisponibles}
              sinOpciones="No hay áreas activas"
              onCambio={elegirArea}
              onAgregado={(item) => {
                onCatalogo('areas', item)
                elegirArea(item.id)
              }}
            />
          </div>
          {/* HU-15: un puesto pertenece a una sola área; solo se ofrecen los del área elegida. */}
          <SelectCatalogo
            tipo="puestos"
            label="Puesto de trabajo"
            valor={f.puestoId}
            error={errores.puestoId}
            opciones={puestosDelArea}
            areaId={f.areaId}
            sinOpciones={f.areaId ? 'El área no tiene puestos activos' : 'Elige primero un área'}
            ayuda={
              <>
                Solo puestos activos del área.{' '}
                <a href="/admin/areas-puestos" className="font-medium text-ds-accent underline">
                  Gestionar áreas y puestos
                </a>
              </>
            }
            onCambio={(id) => cambiar('puestoId', id)}
            onAgregado={(item) => {
              onCatalogo('puestos', item)
              cambiar('puestoId', item.id)
            }}
          />
          <Field id="email" label="Correo electrónico (opcional)">
            <input
              id="email"
              type="email"
              className={claseControl}
              value={f.email}
              maxLength={254}
              autoComplete="off"
              onChange={(e) => cambiar('email', e.target.value)}
            />
          </Field>
          <p className="text-[12px] text-ds-text-secondary">Se generará una contraseña temporal.</p>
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
