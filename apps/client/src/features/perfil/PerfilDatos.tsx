import { useRef, useState, type FormEvent } from 'react'
import {
  BriefcaseBusiness,
  Camera,
  History,
  IdCard,
  LockKeyhole,
  Trash2,
  Upload,
} from 'lucide-react'
import { Button } from '../../shared/components/ui/Button'
import { Alerta, Field, Select } from '../../shared/components/ui/Field'
import { claseControl, iniciales } from '../../shared/components/ui/estilos'
import { NOMBRE_ROL } from '../../shared/lib/sesion'
import { notify } from '../../shared/lib/toast'
import { PerfilAcciones, PerfilAviso, PerfilIdentidad, PerfilPanel } from './PerfilPanel'
import {
  fechaPerfil,
  mensajePerfil,
  perfilApi,
  REGIONES,
  type DatosPerfil,
  type Perfil,
  type RegionPerfil,
} from './perfilApi'

function campos(perfil: Perfil) {
  return {
    nombres: perfil.nombres,
    apellidos: perfil.apellidos,
    email: perfil.email ?? '',
    telefono: perfil.telefono ?? '',
    regionPerfil: perfil.regionPerfil,
  }
}

export function PerfilDatos({
  perfil,
  actualizar,
}: {
  perfil: Perfil
  actualizar: (perfil: Perfil) => void
}) {
  const [form, setForm] = useState(() => campos(perfil))
  const [passwordActual, setPasswordActual] = useState('')
  const [error, setError] = useState('')
  const [errorFoto, setErrorFoto] = useState('')
  const [operacion, setOperacion] = useState<'datos' | 'foto' | null>(null)
  const archivo = useRef<HTMLInputElement>(null)
  const original = campos(perfil)
  const cambioEmail = form.email.trim() !== original.email
  const modificado = JSON.stringify(form) !== JSON.stringify(original)

  function descartar() {
    setForm(original)
    setPasswordActual('')
    setError('')
  }

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (operacion || !modificado) return
    setError('')
    setOperacion('datos')
    try {
      const datos: DatosPerfil = {
        ...form,
        nombres: form.nombres.trim(),
        apellidos: form.apellidos.trim(),
        email: form.email.trim() || null,
        telefono: form.telefono.replace(/[\s()-]/g, '') || null,
      }
      const cambios = Object.fromEntries(
        Object.entries(datos).filter(
          ([campo, valor]) => valor !== perfil[campo as keyof DatosPerfil],
        ),
      )
      const guardado = await perfilApi.actualizar({
        ...cambios,
        ...(cambioEmail ? { passwordActual } : {}),
      })
      actualizar(guardado)
      setForm(campos(guardado))
      setPasswordActual('')
      notify.success('Datos personales actualizados.')
    } catch (causa) {
      setError(mensajePerfil(causa))
    } finally {
      setOperacion(null)
    }
  }

  async function cambiarFoto(foto: File | null) {
    if (operacion) return
    setErrorFoto('')
    if (
      foto &&
      (!['image/png', 'image/jpeg', 'image/webp'].includes(foto.type) ||
        foto.size > 2 * 1024 * 1024)
    ) {
      setErrorFoto('Selecciona una imagen PNG, JPEG o WebP de hasta 2 MB.')
      return
    }
    setOperacion('foto')
    try {
      actualizar(await (foto ? perfilApi.guardarFoto(foto) : perfilApi.quitarFoto()))
      notify.success(foto ? 'Foto de perfil actualizada.' : 'Foto de perfil eliminada.')
    } catch (causa) {
      setErrorFoto(mensajePerfil(causa))
    } finally {
      setOperacion(null)
    }
  }

  const fotoUrl =
    perfil.fotoUrl && `${perfil.fotoUrl}?v=${encodeURIComponent(perfil.perfilActualizadoEn ?? '')}`
  const [fotoFallida, setFotoFallida] = useState('')
  const cargo = [perfil.puesto?.nombre, perfil.area?.nombre].filter(Boolean).join(' / ')

  return (
    <div className="grid items-start gap-5 lg:grid-cols-12">
      <div className="grid gap-5 lg:col-span-4">
        <section className="flex min-w-0 flex-col items-center gap-4 rounded-xl border border-border bg-card p-5 text-center shadow-xs">
          <div className="relative">
            <div className="grid size-24 place-items-center overflow-hidden rounded-full bg-accent text-3xl font-semibold text-accent-strong">
              {fotoUrl && fotoFallida !== fotoUrl ? (
                <img
                  src={fotoUrl}
                  alt=""
                  onError={() => setFotoFallida(fotoUrl)}
                  className="size-full object-cover"
                />
              ) : (
                <span aria-hidden>{iniciales(perfil.nombres, perfil.apellidos)}</span>
              )}
            </div>
            <button
              type="button"
              aria-label="Cambiar foto de perfil"
              disabled={!!operacion}
              onClick={() => archivo.current?.click()}
              className="absolute right-0 bottom-0 grid size-8 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm enabled:hover:bg-primary-hover disabled:opacity-60 motion-safe:transition-[background-color,scale] motion-safe:duration-150 motion-safe:enabled:active:scale-95"
            >
              <Camera aria-hidden className="size-4" />
            </button>
          </div>
          <div className="w-full min-w-0">
            <h2 className="text-lg font-semibold break-words text-foreground">
              {perfil.nombres} {perfil.apellidos}
            </h2>
            <p className="mt-0.5 text-xs break-words text-muted-foreground">
              @{perfil.usuario}
              {perfil.email && ` · ${perfil.email}`}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 text-xs font-medium">
            <span className="rounded-full bg-accent px-2.5 py-1 text-accent-strong">
              {NOMBRE_ROL[perfil.rol]}
            </span>
            <span
              className={
                perfil.activo
                  ? 'rounded-full bg-success-subtle px-2.5 py-1 text-success'
                  : 'rounded-full bg-inactive-subtle px-2.5 py-1 text-inactive'
              }
            >
              {perfil.activo ? 'Activo' : 'Inactivo'}
            </span>
          </div>
          <input
            ref={archivo}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            disabled={!!operacion}
            onChange={(event) => {
              const foto = event.target.files?.[0]
              event.target.value = ''
              if (foto) void cambiarFoto(foto)
            }}
          />
          <div className="flex flex-wrap justify-center gap-2">
            <Button disabled={!!operacion} onClick={() => archivo.current?.click()}>
              <Upload aria-hidden /> Subir nueva foto
            </Button>
            <Button
              variante="outline"
              disabled={!!operacion || !perfil.fotoUrl}
              onClick={() => void cambiarFoto(null)}
            >
              <Trash2 aria-hidden /> Quitar
            </Button>
          </div>
          {operacion === 'foto' && (
            <p role="status" className="text-xs text-muted-foreground">
              Actualizando foto…
            </p>
          )}
          {errorFoto && <Alerta>{errorFoto}</Alerta>}
        </section>
        <PerfilIdentidad rol={perfil.rol} />
        <div className="flex items-center gap-3 rounded-xl bg-accent p-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-card">
            <History aria-hidden className="size-4" />
          </span>
          <div>
            <p className="text-sm font-medium text-foreground">Última actualización de perfil</p>
            <p className="text-xs text-muted-foreground">
              {perfil.perfilActualizadoEn ? (
                <time dateTime={perfil.perfilActualizadoEn}>
                  {fechaPerfil(perfil.perfilActualizadoEn, perfil.regionPerfil)}
                </time>
              ) : (
                'Sin cambios registrados'
              )}
            </p>
          </div>
        </div>
      </div>

      <form className="grid min-w-0 gap-5 lg:col-span-8" onSubmit={guardar}>
        <fieldset className="grid min-w-0 gap-5" disabled={!!operacion}>
          <PerfilPanel titulo="Identificación personal" icono={IdCard}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="perfil-nombres" label="Nombres *">
                <input
                  id="perfil-nombres"
                  className={claseControl}
                  autoComplete="given-name"
                  required
                  maxLength={120}
                  value={form.nombres}
                  onChange={(event) => setForm({ ...form, nombres: event.target.value })}
                />
              </Field>
              <Field id="perfil-apellidos" label="Apellidos *">
                <input
                  id="perfil-apellidos"
                  className={claseControl}
                  autoComplete="family-name"
                  required
                  maxLength={120}
                  value={form.apellidos}
                  onChange={(event) => setForm({ ...form, apellidos: event.target.value })}
                />
              </Field>
              <Field
                id="perfil-alias"
                label="Nombre de usuario"
                ayuda="Identificador fijo para iniciar sesión."
              >
                <input
                  id="perfil-alias"
                  className={claseControl}
                  value={`@${perfil.usuario}`}
                  readOnly
                />
              </Field>
              <Field
                id="perfil-documento"
                label="Documento de identidad"
                ayuda="Gestionado por la administración."
              >
                <input
                  id="perfil-documento"
                  className={claseControl}
                  readOnly
                  value={
                    perfil.numeroDocumento
                      ? [perfil.tipoDocumento, perfil.numeroDocumento].filter(Boolean).join(' ')
                      : 'Sin documento registrado'
                  }
                />
              </Field>
            </div>
          </PerfilPanel>
          <PerfilPanel titulo="Datos corporativos y contacto" icono={BriefcaseBusiness}>
            <div className="grid gap-4 sm:grid-cols-2">
              {perfil.empresa && (
                <>
                  <Field id="perfil-empresa" label="Empresa">
                    <input
                      id="perfil-empresa"
                      className={claseControl}
                      value={perfil.empresa.razonSocial}
                      readOnly
                    />
                  </Field>
                  <Field id="perfil-sede" label="Sede">
                    <input
                      id="perfil-sede"
                      className={claseControl}
                      value={perfil.sede?.nombre ?? 'Sin asignación'}
                      readOnly
                    />
                  </Field>
                </>
              )}
              <Field id="perfil-email" label="Correo corporativo">
                <input
                  id="perfil-email"
                  className={claseControl}
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  value={form.email}
                  onChange={(event) => {
                    setForm({ ...form, email: event.target.value })
                    if (event.target.value.trim() === original.email) setPasswordActual('')
                  }}
                />
              </Field>
              <Field id="perfil-telefono" label="Teléfono de contacto">
                <input
                  id="perfil-telefono"
                  className={claseControl}
                  type="tel"
                  autoComplete="tel"
                  placeholder="+51 987 654 321"
                  maxLength={25}
                  value={form.telefono}
                  onChange={(event) => setForm({ ...form, telefono: event.target.value })}
                />
              </Field>
              <Field id="perfil-cargo" label="Cargo / Área funcional">
                <input
                  id="perfil-cargo"
                  className={claseControl}
                  value={cargo || 'Sin asignación'}
                  readOnly
                />
              </Field>
              <Field id="perfil-region" label="Región y zona horaria">
                <Select
                  id="perfil-region"
                  value={form.regionPerfil}
                  onChange={(event) =>
                    setForm({ ...form, regionPerfil: event.target.value as RegionPerfil })
                  }
                >
                  {Object.entries(REGIONES).map(([id, region]) => (
                    <option key={id} value={id}>
                      {region.etiqueta}
                    </option>
                  ))}
                </Select>
              </Field>
              {cambioEmail && (
                <Field
                  id="perfil-confirmar-correo"
                  className="sm:col-span-2"
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      <LockKeyhole aria-hidden className="size-3.5" /> Contraseña actual *
                    </span>
                  }
                >
                  <input
                    id="perfil-confirmar-correo"
                    type="password"
                    className={claseControl}
                    required
                    maxLength={1024}
                    autoComplete="current-password"
                    value={passwordActual}
                    onChange={(event) => setPasswordActual(event.target.value)}
                  />
                </Field>
              )}
            </div>
          </PerfilPanel>
        </fieldset>
        <PerfilAviso>
          Para cambiar tu correo corporativo, confirma tu contraseña actual.
        </PerfilAviso>
        {error && <Alerta>{error}</Alerta>}
        <PerfilAcciones
          etiqueta="Guardar cambios"
          ocupado={operacion === 'datos'}
          bloqueado={!modificado || operacion === 'foto'}
          descartar={descartar}
        />
      </form>
    </div>
  )
}
