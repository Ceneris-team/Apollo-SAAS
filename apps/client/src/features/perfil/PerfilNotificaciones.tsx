import { useEffect, useState, type FormEvent } from 'react'
import { Building2, CalendarDays, Mail, Monitor, ShieldAlert, Smartphone } from 'lucide-react'
import { Button } from '../../shared/components/ui/Button'
import { Alerta, Field, Select } from '../../shared/components/ui/Field'
import { notify } from '../../shared/lib/toast'
import { PerfilAcciones, PerfilAviso, PerfilIdentidad, PerfilPanel } from './PerfilPanel'
import {
  mensajePerfil,
  perfilApi,
  type FrecuenciaResumen,
  type Perfil,
  type PreferenciasPerfil,
} from './perfilApi'

const FRECUENCIAS: Record<FrecuenciaResumen, string> = {
  DIARIA: 'Diario',
  SEMANAL: 'Semanal',
  MENSUAL: 'Mensual',
  DESACTIVADA: 'Desactivado',
}

type Opcion = {
  id: Exclude<keyof PreferenciasPerfil, 'frecuencia'>
  titulo: string
  descripcion: string
}

const SEGURIDAD: Opcion[] = [
  {
    id: 'nuevosAccesos',
    titulo: 'Inicios de sesión desde nuevos dispositivos',
    descripcion: 'Accesos desde navegadores o dispositivos nuevos.',
  },
  {
    id: 'intentosFallidos',
    titulo: 'Intentos de acceso fallidos reiterados',
    descripcion: 'Varios intentos consecutivos de inicio de sesión fallidos.',
  },
  {
    id: 'cambiosSeguridad',
    titulo: 'Modificación de credenciales',
    descripcion: 'Cambios de contraseña y revocación de sesiones.',
  },
]

const EMPRESAS: Opcion[] = [
  {
    id: 'nuevasEmpresas',
    titulo: 'Registro de nuevas empresas',
    descripcion: 'Altas de empresas en la plataforma.',
  },
  {
    id: 'estadoEmpresas',
    titulo: 'Cambios en el estado de las empresas',
    descripcion: 'Suspensiones y reactivaciones de cuentas corporativas.',
  },
  {
    id: 'facturacion',
    titulo: 'Reportes de facturación',
    descripcion: 'Resúmenes de cobros y suscripciones de empresas.',
  },
]

function OpcionNotificacion({
  opcion,
  valor,
  obligatorio,
  cambiar,
}: {
  opcion: Opcion
  valor: boolean
  obligatorio: boolean
  cambiar: (valor: boolean) => void
}) {
  const descripcion = `notificacion-${opcion.id}-descripcion`
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-3 has-disabled:cursor-default">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{opcion.titulo}</span>
        <span id={descripcion} className="block text-xs text-muted-foreground">
          {opcion.descripcion}
          {obligatorio && ' Obligatoria para superadministradores.'}
        </span>
      </span>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={valor}
        disabled={obligatorio}
        aria-label={opcion.titulo}
        aria-describedby={descripcion}
        onChange={(event) => cambiar(event.target.checked)}
      />
      <span
        aria-hidden
        className="relative h-6 w-11 shrink-0 rounded-full bg-muted-foreground/70 after:absolute after:top-1 after:left-1 after:size-4 after:rounded-full after:bg-white peer-checked:bg-primary peer-checked:after:translate-x-5 peer-checked:after:bg-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:opacity-65 motion-safe:transition-colors motion-safe:after:transition-transform"
      />
    </label>
  )
}

function Preferencias({ iniciales, perfil }: { iniciales: PreferenciasPerfil; perfil: Perfil }) {
  const [guardadas, setGuardadas] = useState(iniciales)
  const [form, setForm] = useState(iniciales)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const modificado = Object.keys(form).some(
    (key) => form[key as keyof PreferenciasPerfil] !== guardadas[key as keyof PreferenciasPerfil],
  )
  const superadmin = perfil.rol === 'SUPERADMIN'

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!modificado || guardando) return
    setError('')
    setGuardando(true)
    try {
      const datos = await perfilApi.guardarPreferencias(form)
      setGuardadas(datos)
      setForm(datos)
      notify.success('Preferencias guardadas.')
    } catch (causa) {
      setError(mensajePerfil(causa))
    } finally {
      setGuardando(false)
    }
  }

  function opciones(configuracion: Opcion[]) {
    return (
      <div className="divide-y divide-border border-t border-border">
        {configuracion.map((opcion) => (
          <OpcionNotificacion
            key={opcion.id}
            opcion={opcion}
            valor={form[opcion.id]}
            obligatorio={superadmin && opcion.id === 'cambiosSeguridad'}
            cambiar={(valor) => setForm({ ...form, [opcion.id]: valor })}
          />
        ))}
      </div>
    )
  }

  return (
    <form onSubmit={guardar} className="grid items-start gap-5 lg:grid-cols-12">
      <div className="grid min-w-0 gap-5 lg:col-span-4">
        <PerfilPanel titulo="Canales de entrega" icono={Mail}>
          <dl className="grid gap-3 text-sm">
            {[
              {
                icono: Mail,
                canal: 'Correo corporativo',
                dato: perfil.email ?? 'Sin correo registrado',
              },
              {
                icono: Smartphone,
                canal: 'Teléfono de contacto',
                dato: perfil.telefono ?? 'Sin teléfono registrado',
              },
              { icono: Monitor, canal: 'Alertas en navegador', dato: 'Push no disponible' },
            ].map(({ icono: Icono, canal, dato }) => (
              <div
                key={canal}
                className="flex min-w-0 items-center gap-3 rounded-ds-control bg-secondary p-3"
              >
                <Icono aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{canal}</dt>
                  <dd className="break-words text-foreground">{dato}</dd>
                </div>
              </div>
            ))}
          </dl>
        </PerfilPanel>
        <PerfilIdentidad rol={perfil.rol} />
        <PerfilPanel titulo="Resumen ejecutivo" icono={CalendarDays}>
          <Field id="perfil-frecuencia" label="Frecuencia del resumen">
            <Select
              id="perfil-frecuencia"
              disabled={guardando}
              value={form.frecuencia}
              onChange={(event) =>
                setForm({ ...form, frecuencia: event.target.value as FrecuenciaResumen })
              }
            >
              {Object.entries(FRECUENCIAS).map(([id, etiqueta]) => (
                <option key={id} value={id}>
                  {etiqueta}
                </option>
              ))}
            </Select>
          </Field>
        </PerfilPanel>
      </div>
      <div className="grid min-w-0 gap-5 lg:col-span-8">
        <fieldset className="grid min-w-0 gap-5" disabled={guardando}>
          <PerfilPanel
            titulo="Seguridad y auditoría"
            icono={ShieldAlert}
            descripcion="Preferencias para eventos de acceso y credenciales."
          >
            {opciones(SEGURIDAD)}
          </PerfilPanel>
          {superadmin && (
            <PerfilPanel
              titulo="Gestión de empresas y clientes"
              icono={Building2}
              descripcion="Preferencias para cambios en empresas de la plataforma."
            >
              {opciones(EMPRESAS)}
            </PerfilPanel>
          )}
        </fieldset>
        <PerfilAviso>
          Las preferencias se guardan en tu cuenta. El envío automático de alertas y resúmenes aún
          no está disponible.
        </PerfilAviso>
        {error && <Alerta>{error}</Alerta>}
        <PerfilAcciones
          etiqueta="Guardar preferencias"
          ocupado={guardando}
          bloqueado={!modificado}
          descartar={() => {
            setForm(guardadas)
            setError('')
          }}
        />
      </div>
    </form>
  )
}

export function PerfilNotificaciones({ perfil }: { perfil: Perfil }) {
  const [preferencias, setPreferencias] = useState<PreferenciasPerfil | null>(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    const control = new AbortController()
    perfilApi
      .preferencias(control.signal)
      .then(setPreferencias)
      .catch((causa: unknown) => {
        if (!control.signal.aborted) setError(mensajePerfil(causa))
      })
    return () => control.abort()
  }, [intento])

  if (error)
    return (
      <div className="grid justify-items-start gap-3">
        <Alerta>{error}</Alerta>
        <Button
          variante="outline"
          onClick={() => {
            setError('')
            setIntento((valor) => valor + 1)
          }}
        >
          Reintentar
        </Button>
      </div>
    )
  if (!preferencias)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Cargando preferencias…
      </p>
    )
  return <Preferencias iniciales={preferencias} perfil={perfil} />
}
