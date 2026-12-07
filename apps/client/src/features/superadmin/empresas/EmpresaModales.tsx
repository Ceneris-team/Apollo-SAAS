import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import {
  LOGO_MAX_BYTES,
  LOGO_TIPOS,
  RUC_REGEX,
  rucValido,
  SUBDOMINIO_REGEX,
  SUBDOMINIOS_RESERVADOS,
  type CrearAdministradorResponseDto,
  type EmpresaDto,
} from '@apollo/shared/src/dtos/empresa.dto'
import { DNI_REGEX } from '@apollo/shared/src/dtos/usuario.dto'
import { cn } from '../../../shared/lib/cn'
import { Button, IconButton } from '../../../shared/components/ui/Button'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Alerta, Field } from '../../../shared/components/ui/Field'
import { claseControl, claseLabel } from '../../../shared/components/ui/estilos'
import { Modal } from '../../../shared/components/ui/Modal'
import { crearAdministrador, crearEmpresa } from './empresasApi'

/**
 * Tipo del logo según el navegador o, si el sistema no tiene asociada la
 * extensión y el tipo llega vacío, según la extensión. La API confirma
 * siempre por el contenido real del archivo.
 */
function tipoLogo(f: File): string | null {
  if ((LOGO_TIPOS as readonly string[]).includes(f.type)) return f.type
  if (f.type) return null
  if (/\.png$/i.test(f.name)) return 'image/png'
  if (/\.svg$/i.test(f.name)) return 'image/svg+xml'
  return null
}

function validarEmpresa(razonSocial: string, ruc: string, subdominio: string, logo: File | null) {
  const errores: Record<string, string> = {}
  if (!logo) errores.logo = 'El logo es obligatorio'
  else if (!tipoLogo(logo)) errores.logo = 'El logo debe ser PNG o SVG'
  else if (logo.size > LOGO_MAX_BYTES) errores.logo = 'El logo no puede superar los 2 MB'
  if (!razonSocial.trim()) errores.razonSocial = 'La razón social es obligatoria'
  if (!RUC_REGEX.test(ruc)) errores.ruc = 'El RUC debe tener 11 dígitos'
  else if (!rucValido(ruc)) errores.ruc = 'El RUC no es válido: revisa el dígito verificador'
  if (!SUBDOMINIO_REGEX.test(subdominio))
    errores.subdominio =
      'Solo letras minúsculas, números y guiones (sin guion al inicio ni al final)'
  else if (SUBDOMINIOS_RESERVADOS.has(subdominio))
    errores.subdominio = 'El subdominio está reservado por la plataforma'
  return errores
}

const tamanoLegible = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`

/** Confirmación para no perder datos escritos al cerrar un formulario. */
/** Quita el error de un campo cuando el usuario lo corrige. */
function sinError(campo: string) {
  return (e: Record<string, string>) => {
    if (!(campo in e)) return e
    const resto = { ...e }
    delete resto[campo]
    return resto
  }
}

function useDescartar(conCambios: boolean, bloqueado: boolean, onCerrar: () => void) {
  const [preguntar, setPreguntar] = useState(false)
  const pedirCierre = () => {
    if (bloqueado) return
    if (conCambios) setPreguntar(true)
    else onCerrar()
  }
  const dialogo = (
    <ConfirmDialog
      abierto={preguntar}
      titulo="¿Descartar cambios?"
      textoConfirmar="Descartar"
      destructiva
      onCerrar={() => setPreguntar(false)}
      onConfirmar={() => {
        setPreguntar(false)
        onCerrar()
      }}
    >
      <p>Los datos ingresados en el formulario se perderán.</p>
    </ConfirmDialog>
  )
  return { pedirCierre, dialogo }
}

/** Modal centrado «Registrar nueva empresa» (§7 y §13.C), 480 px. */
export function NuevaEmpresaModal({
  onCreada,
  onCerrar,
}: {
  onCreada: (empresa: EmpresaDto) => void
  onCerrar: () => void
}) {
  const [razonSocial, setRazonSocial] = useState('')
  const [ruc, setRuc] = useState('')
  const [subdominio, setSubdominio] = useState('')
  const [logo, setLogo] = useState<File | null>(null)
  const [vista, setVista] = useState<string | null>(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const enviando = useRef(false)
  const archivo = useRef<HTMLInputElement>(null)
  const conCambios = !!(razonSocial || ruc || subdominio || logo)
  const { pedirCierre, dialogo } = useDescartar(conCambios, guardando, onCerrar)

  // Vista previa local con URL de objeto. Se muestra en <img>, que no ejecuta
  // scripts de un SVG: nunca se inserta el SVG como HTML.
  useEffect(() => {
    const tipo = logo && tipoLogo(logo)
    if (!logo || !tipo) {
      setVista(null)
      return
    }
    // Sin tipo, <img> no sabría pintar un SVG: se le da el tipo deducido.
    const url = URL.createObjectURL(logo.type ? logo : new Blob([logo], { type: tipo }))
    setVista(url)
    return () => URL.revokeObjectURL(url)
  }, [logo])

  function elegir(f: File | null) {
    setLogo(f)
    setErrores(sinError('logo'))
    if (f && !tipoLogo(f)) setErrores((e) => ({ ...e, logo: 'El logo debe ser PNG o SVG' }))
    else if (f && f.size > LOGO_MAX_BYTES)
      setErrores((e) => ({ ...e, logo: 'El logo no puede superar los 2 MB' }))
  }

  function soltar(e: DragEvent) {
    e.preventDefault()
    setArrastrando(false)
    const f = e.dataTransfer.files?.[0]
    if (f) elegir(f)
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando.current) return
    setErrorGeneral(null)
    const encontrados = validarEmpresa(razonSocial, ruc, subdominio, logo)
    setErrores(encontrados)
    if (Object.keys(encontrados).length > 0) {
      const primero = Object.keys(encontrados)[0]
      document.getElementById(primero === 'logo' ? 'logo-boton' : primero)?.focus()
      return
    }
    enviando.current = true
    setGuardando(true)
    try {
      const empresa = await crearEmpresa({
        razonSocial: razonSocial.trim(),
        ruc,
        subdominio,
        logo: logo!,
      })
      onCreada(empresa)
    } catch (error) {
      setErrorGeneral(error instanceof Error ? error.message : 'No se pudo crear la empresa')
      enviando.current = false
      setGuardando(false)
    }
  }

  return (
    <>
      <Modal
        abierto
        onCerrar={pedirCierre}
        titulo="Registrar nueva empresa"
        subtitulo="Completa la información del registro."
        ancho={480}
        cierreLigero={!guardando}
        footer={
          <>
            <Button variante="secondary" bloque onClick={pedirCierre} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" form="form-nueva-empresa" bloque cargando={guardando}>
              {guardando ? 'Creando…' : 'Crear empresa'}
            </Button>
          </>
        }
      >
        <form
          id="form-nueva-empresa"
          onSubmit={enviar}
          noValidate
          className="flex flex-col gap-3.5"
        >
          {errorGeneral && <Alerta>{errorGeneral}</Alerta>}
          <div>
            <span id="logo-etiqueta" className={claseLabel}>
              Logo de la empresa
            </span>
            <div className="flex items-center gap-4">
              <button
                id="logo-boton"
                type="button"
                aria-labelledby="logo-etiqueta logo-accion"
                aria-describedby={errores.logo ? 'logo-error' : 'logo-ayuda'}
                aria-invalid={errores.logo ? true : undefined}
                onClick={() => archivo.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault()
                  setArrastrando(true)
                }}
                onDragLeave={() => setArrastrando(false)}
                onDrop={soltar}
                className={cn(
                  'flex h-[83px] w-[115px] shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-ds-control',
                  'border border-dashed text-[12px] text-ds-text-secondary transition-colors duration-150 hover:bg-ds-input',
                  errores.logo
                    ? 'border-ds-danger'
                    : arrastrando
                      ? 'border-ds-accent bg-ds-accent-subtle'
                      : 'border-input bg-ds-surface',
                )}
              >
                {vista ? (
                  <img src={vista} alt="" className="size-full object-contain p-2" />
                ) : (
                  <>
                    <ImagePlus aria-hidden className="size-[22px]" />
                    <span id="logo-accion">Agregar logo</span>
                  </>
                )}
                {vista && (
                  <span id="logo-accion" className="sr-only">
                    Cambiar logo
                  </span>
                )}
              </button>
              {logo && (
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-ds-text" title={logo.name}>
                      {logo.name}
                    </p>
                    <p className="text-[12px] text-ds-text-secondary">{tamanoLegible(logo.size)}</p>
                  </div>
                  <IconButton
                    etiqueta="Quitar logo"
                    tamano="sm"
                    onClick={() => {
                      elegir(null)
                      if (archivo.current) archivo.current.value = ''
                    }}
                  >
                    <Trash2 aria-hidden />
                  </IconButton>
                </div>
              )}
            </div>
            <input
              ref={archivo}
              id="logo"
              type="file"
              tabIndex={-1}
              aria-hidden
              className="sr-only"
              accept=".png,.svg,image/png,image/svg+xml"
              onChange={(e) => elegir(e.target.files?.[0] ?? null)}
            />
            {errores.logo ? (
              <p id="logo-error" className="mt-1 text-[12px] text-ds-danger">
                {errores.logo}
              </p>
            ) : (
              <p id="logo-ayuda" className="mt-1 text-[12px] text-ds-text-secondary">
                PNG o SVG, hasta 2 MB
              </p>
            )}
          </div>
          <Field id="razonSocial" label="Razón social" error={errores.razonSocial}>
            <input
              id="razonSocial"
              className={claseControl}
              value={razonSocial}
              maxLength={200}
              autoComplete="off"
              onChange={(e) => {
                setRazonSocial(e.target.value)
                setErrores(sinError('razonSocial'))
              }}
            />
          </Field>
          <Field id="ruc" label="RUC" error={errores.ruc} ayuda="11 dígitos">
            <input
              id="ruc"
              className={claseControl}
              value={ruc}
              inputMode="numeric"
              maxLength={11}
              autoComplete="off"
              onChange={(e) => {
                setRuc(e.target.value.replace(/\D/g, ''))
                setErrores(sinError('ruc'))
              }}
            />
          </Field>
          <Field
            id="subdominio"
            label="Subdominio"
            error={errores.subdominio}
            ayuda={
              subdominio
                ? `Minúsculas, números y guiones · ${subdominio}.apollo…`
                : 'Minúsculas, números y guiones.'
            }
          >
            <input
              id="subdominio"
              className={claseControl}
              value={subdominio}
              maxLength={63}
              autoComplete="off"
              onChange={(e) => {
                setSubdominio(e.target.value.toLowerCase())
                setErrores(sinError('subdominio'))
              }}
            />
          </Field>
        </form>
      </Modal>
      {dialogo}
    </>
  )
}

/** Primer administrador de la empresa (HU-01): mismo patrón de modal centrado. */
export function AdministradorModal({
  empresa,
  onCreado,
  onCerrar,
}: {
  empresa: { id: string; razonSocial: string }
  onCreado: (resultado: CrearAdministradorResponseDto) => void
  onCerrar: () => void
}) {
  const [nombres, setNombres] = useState('')
  const [apellidos, setApellidos] = useState('')
  const [email, setEmail] = useState('')
  const [numeroDocumento, setNumeroDocumento] = useState('')
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const enviando = useRef(false)
  const { pedirCierre, dialogo } = useDescartar(
    !!(nombres || apellidos || email || numeroDocumento),
    guardando,
    onCerrar,
  )

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando.current) return
    setError(null)
    const e: Record<string, string> = {}
    if (!nombres.trim()) e.nombres = 'Los nombres son obligatorios'
    if (!apellidos.trim()) e.apellidos = 'Los apellidos son obligatorios'
    if (!DNI_REGEX.test(numeroDocumento)) e.dni = 'El DNI debe tener 8 dígitos numéricos'
    if (!email.trim()) e.email = 'El correo es obligatorio'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) e.email = 'Ingresa un correo válido'
    setErrores(e)
    if (Object.keys(e).length) {
      document.getElementById(`admin-${Object.keys(e)[0]}`)?.focus()
      return
    }
    enviando.current = true
    setGuardando(true)
    try {
      onCreado(await crearAdministrador(empresa.id, { nombres, apellidos, email, numeroDocumento }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el administrador')
      enviando.current = false
      setGuardando(false)
    }
  }

  return (
    <>
      <Modal
        abierto
        onCerrar={pedirCierre}
        titulo="Registrar administrador"
        subtitulo={
          <>
            Primer administrador de{' '}
            <strong className="font-medium text-ds-text">{empresa.razonSocial}</strong>
            {empresa.razonSocial.endsWith('.') ? '' : '.'}
          </>
        }
        ancho={480}
        cierreLigero={!guardando}
        footer={
          <>
            <Button variante="secondary" bloque onClick={pedirCierre} disabled={guardando}>
              Más tarde
            </Button>
            <Button type="submit" form="form-administrador" bloque cargando={guardando}>
              {guardando ? 'Creando…' : 'Crear administrador'}
            </Button>
          </>
        }
      >
        <form
          id="form-administrador"
          onSubmit={enviar}
          noValidate
          className="flex flex-col gap-3.5"
        >
          {error && <Alerta>{error}</Alerta>}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-3">
            <Field id="admin-nombres" label="Nombres" error={errores.nombres}>
              <input
                id="admin-nombres"
                className={claseControl}
                value={nombres}
                maxLength={120}
                autoComplete="off"
                onChange={(e) => {
                  setNombres(e.target.value)
                  setErrores(sinError('nombres'))
                }}
              />
            </Field>
            <Field id="admin-apellidos" label="Apellidos" error={errores.apellidos}>
              <input
                id="admin-apellidos"
                className={claseControl}
                value={apellidos}
                maxLength={120}
                autoComplete="off"
                onChange={(e) => {
                  setApellidos(e.target.value)
                  setErrores(sinError('apellidos'))
                }}
              />
            </Field>
          </div>
          <Field id="admin-dni" label="DNI" error={errores.dni} ayuda="8 dígitos">
            <input
              id="admin-dni"
              className={claseControl}
              value={numeroDocumento}
              inputMode="numeric"
              autoComplete="off"
              onChange={(e) => {
                setNumeroDocumento(e.target.value)
                setErrores(sinError('dni'))
              }}
            />
          </Field>
          <Field id="admin-email" label="Correo electrónico" error={errores.email}>
            <input
              id="admin-email"
              type="email"
              className={claseControl}
              value={email}
              maxLength={254}
              autoComplete="off"
              onChange={(e) => {
                setEmail(e.target.value)
                setErrores(sinError('email'))
              }}
            />
          </Field>
          <p className="text-[12px] text-ds-text-secondary">Se generará una contraseña temporal.</p>
        </form>
      </Modal>
      {dialogo}
    </>
  )
}
