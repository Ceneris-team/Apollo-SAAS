import { useState, type FormEvent } from 'react'
import { Check, Circle, Eye, EyeOff, LockKeyhole, ShieldCheck, Smartphone } from 'lucide-react'
import { IconButton } from '../../shared/components/ui/Button'
import { Alerta, Field } from '../../shared/components/ui/Field'
import { claseControl } from '../../shared/components/ui/estilos'
import { cn } from '../../shared/lib/cn'
import { PASSWORD_MAX, REGLAS_PASSWORD } from '../../shared/lib/reglasPassword'
import { notify } from '../../shared/lib/toast'
import { ConsentimientoBiometrico } from './ConsentimientoBiometrico'
import { PerfilAcciones, PerfilAviso, PerfilIdentidad, PerfilPanel } from './PerfilPanel'
import { PerfilSesiones } from './PerfilSesiones'
import { fechaPerfil, mensajePerfil, perfilApi, type Perfil } from './perfilApi'

const CAMPOS = [
  {
    id: 'actual',
    etiqueta: 'Contraseña actual',
    autocompletar: 'current-password',
    maxLength: 1024,
  },
  {
    id: 'nueva',
    etiqueta: 'Nueva contraseña',
    autocompletar: 'new-password',
    maxLength: PASSWORD_MAX * 2,
  },
  {
    id: 'confirmacion',
    etiqueta: 'Confirmar nueva contraseña',
    autocompletar: 'new-password',
    maxLength: PASSWORD_MAX * 2,
  },
] as const

const CLAVES_VACIAS = { actual: '', nueva: '', confirmacion: '' }

export function PerfilSeguridad({
  perfil,
  actualizar,
}: {
  perfil: Perfil
  actualizar: (perfil: Perfil) => void
}) {
  const [claves, setClaves] = useState(CLAVES_VACIAS)
  const [mostrar, setMostrar] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  function descartar() {
    setClaves(CLAVES_VACIAS)
    setMostrar(false)
    setError('')
  }

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (guardando) return
    const { actual, nueva, confirmacion } = claves
    if (!REGLAS_PASSWORD.every((regla) => regla.valida(nueva))) {
      setError('Completa los requisitos de contraseña indicados en el formulario.')
      return
    }
    if (nueva === actual || nueva !== confirmacion) {
      setError(
        nueva === actual
          ? 'La contraseña nueva debe ser distinta de la actual.'
          : 'Las contraseñas nuevas no coinciden.',
      )
      return
    }

    setGuardando(true)
    setError('')
    try {
      actualizar(await perfilApi.cambiarPassword(actual, nueva, confirmacion))
      descartar()
      notify.success('Contraseña actualizada.')
    } catch (causa) {
      setError(mensajePerfil(causa))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-12">
      <div className="grid gap-5 lg:col-span-4">
        <PerfilPanel
          titulo="Estado de la cuenta"
          icono={ShieldCheck}
          accion={
            <span
              className={cn(
                'rounded-full px-2.5 py-1 text-xs font-medium',
                perfil.activo
                  ? 'bg-success-subtle text-success'
                  : 'bg-inactive-subtle text-inactive',
              )}
            >
              {perfil.activo ? 'Activa' : 'Inactiva'}
            </span>
          }
        >
          <dl className="grid gap-1 border-t border-border pt-3 text-sm">
            <dt className="text-muted-foreground">Último cambio de contraseña</dt>
            <dd className="font-medium text-foreground">
              {perfil.passwordCambiadoEn ? (
                <time dateTime={perfil.passwordCambiadoEn}>
                  {fechaPerfil(perfil.passwordCambiadoEn, perfil.regionPerfil)}
                </time>
              ) : (
                'Sin fecha registrada'
              )}
            </dd>
          </dl>
        </PerfilPanel>
        <PerfilIdentidad rol={perfil.rol} />
      </div>

      <div className="grid min-w-0 gap-5 lg:col-span-8">
        <form onSubmit={guardar} className="grid gap-4">
          <PerfilPanel
            titulo="Cambiar contraseña"
            icono={LockKeyhole}
            accion={
              <IconButton
                etiqueta={mostrar ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}
                aria-pressed={mostrar}
                onClick={() => setMostrar(!mostrar)}
              >
                {mostrar ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              </IconButton>
            }
          >
            <fieldset disabled={guardando} className="grid min-w-0 gap-4 sm:grid-cols-2">
              {CAMPOS.map(({ id, etiqueta, autocompletar, maxLength }) => (
                <Field
                  key={id}
                  id={`perfil-clave-${id}`}
                  label={`${etiqueta} *`}
                  className={id === 'actual' ? 'sm:col-span-2' : undefined}
                >
                  <input
                    id={`perfil-clave-${id}`}
                    className={claseControl}
                    type={mostrar ? 'text' : 'password'}
                    autoComplete={autocompletar}
                    required
                    maxLength={maxLength}
                    value={claves[id]}
                    onChange={(event) => setClaves({ ...claves, [id]: event.target.value })}
                  />
                </Field>
              ))}
            </fieldset>
            <ul
              aria-label="Requisitos de contraseña"
              className="mt-4 flex flex-wrap gap-x-4 gap-y-2 rounded-ds-control bg-secondary p-3 text-[13px]"
            >
              {REGLAS_PASSWORD.map((regla) => {
                const cumple = regla.valida(claves.nueva)
                const Icono = cumple ? Check : Circle
                return (
                  <li
                    key={regla.texto}
                    className={cn(
                      'flex items-center gap-1.5',
                      cumple ? 'text-success' : 'text-muted-foreground',
                    )}
                  >
                    <Icono aria-hidden className="size-3.5" />
                    <span className="sr-only">{cumple ? 'Cumple: ' : 'Pendiente: '}</span>
                    {regla.texto}
                  </li>
                )
              })}
            </ul>
          </PerfilPanel>
          <PerfilAviso>
            Al cambiar la contraseña se cerrarán las demás sesiones. Tu sesión actual seguirá
            activa.
          </PerfilAviso>
          {error && <Alerta>{error}</Alerta>}
          <PerfilAcciones
            etiqueta="Actualizar contraseña"
            ocupado={guardando}
            bloqueado={claves === CLAVES_VACIAS}
            descartar={descartar}
          />
        </form>
        <PerfilPanel
          titulo="Autenticación en dos pasos (2FA)"
          icono={Smartphone}
          accion={
            <span className="rounded-full bg-field px-2.5 py-1 text-xs text-muted-foreground">
              No disponible
            </span>
          }
        >
          <p className="text-sm text-muted-foreground">
            Apollo aún no admite aplicaciones de autenticación ni códigos de respaldo.
          </p>
        </PerfilPanel>
        {perfil.rol === 'TRABAJADOR' && <ConsentimientoBiometrico region={perfil.regionPerfil} />}
        <PerfilSesiones region={perfil.regionPerfil} version={perfil.passwordCambiadoEn} />
      </div>
    </div>
  )
}
