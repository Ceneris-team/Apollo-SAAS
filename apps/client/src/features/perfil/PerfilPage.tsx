import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { AdminLayout } from '../../shared/components/layout/AdminLayout'
import { TrabajadorLayout } from '../../shared/components/layout/TrabajadorLayout'
import { Button } from '../../shared/components/ui/Button'
import { Alerta } from '../../shared/components/ui/Field'
import { cn } from '../../shared/lib/cn'
import { PESTANAS_PERFIL as PESTANAS } from '../../shared/lib/pestanasPerfil'
import { PerfilDatos } from './PerfilDatos'
import { PerfilNotificaciones } from './PerfilNotificaciones'
import { PerfilSeguridad } from './PerfilSeguridad'
import { mensajePerfil, perfilApi, type Perfil } from './perfilApi'
import { TituloPagina } from '../../shared/components/layout/TituloPagina'

type Pestana = (typeof PESTANAS)[number]['id']

function pestanaDeUrl(): Pestana {
  return PESTANAS.find(({ id }) => window.location.hash === `#${id}`)?.id ?? 'datos'
}

export function PerfilPage() {
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const [pestana, setPestana] = useState(pestanaDeUrl)
  const botones = useRef<Partial<Record<Pestana, HTMLButtonElement | null>>>({})

  useEffect(() => {
    const control = new AbortController()
    perfilApi
      .obtener(control.signal)
      .then(setPerfil)
      .catch((causa: unknown) => {
        if (!control.signal.aborted) setError(mensajePerfil(causa))
      })
    return () => control.abort()
  }, [intento])

  useEffect(() => {
    const cambiar = () => setPestana(pestanaDeUrl())
    window.addEventListener('hashchange', cambiar)
    return () => window.removeEventListener('hashchange', cambiar)
  }, [])

  function activar(id: Pestana) {
    setPestana(id)
    const url = new URL(window.location.href)
    url.hash = id
    window.history.replaceState(null, '', url)
  }

  function navegar(event: KeyboardEvent<HTMLButtonElement>, indice: number) {
    let destino: number
    switch (event.key) {
      case 'ArrowLeft':
        destino = (indice + PESTANAS.length - 1) % PESTANAS.length
        break
      case 'ArrowRight':
        destino = (indice + 1) % PESTANAS.length
        break
      case 'Home':
        destino = 0
        break
      case 'End':
        destino = PESTANAS.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    const { id } = PESTANAS[destino]
    activar(id)
    botones.current[id]?.focus()
  }

  if (!perfil)
    return (
      <main className="ds-app min-h-screen px-4 py-8 sm:px-8">
        <div className="mx-auto grid max-w-lg justify-items-start gap-4">
          <h1 className="text-2xl font-bold">Mi perfil</h1>
          {error ? (
            <>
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
            </>
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              Cargando perfil…
            </p>
          )}
        </div>
      </main>
    )

  const contenido = (
    <>
      <div>
        <TituloPagina titulo="Mi perfil" />
        <p className="mt-1 text-[14px] text-muted-foreground">
          Administra tu información personal, credenciales y preferencias.
        </p>
      </div>
      <div
        role="tablist"
        aria-label="Secciones de mi perfil"
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-card p-1 [scrollbar-width:none]"
      >
        {PESTANAS.map(({ id, etiqueta, icono: Icono }, indice) => (
          <button
            key={id}
            ref={(elemento) => {
              botones.current[id] = elemento
            }}
            id={`perfil-tab-${id}`}
            role="tab"
            type="button"
            aria-selected={pestana === id}
            aria-controls={`perfil-panel-${id}`}
            tabIndex={pestana === id ? 0 : -1}
            onClick={() => activar(id)}
            onKeyDown={(event) => navegar(event, indice)}
            className={cn(
              'flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-medium outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-ring',
              'motion-safe:transition-colors motion-safe:duration-150',
              pestana === id
                ? 'bg-strong text-strong-foreground'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
            )}
          >
            <Icono className="hidden size-4 sm:block" aria-hidden />
            {etiqueta}
          </button>
        ))}
      </div>
      {PESTANAS.map(({ id }) => (
        <div
          key={id}
          id={`perfil-panel-${id}`}
          role="tabpanel"
          aria-labelledby={`perfil-tab-${id}`}
          hidden={pestana !== id}
          className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-200 motion-safe:ease-out"
        >
          {pestana === id && (
            <>
              {id === 'datos' && <PerfilDatos perfil={perfil} actualizar={setPerfil} />}
              {id === 'seguridad' && <PerfilSeguridad perfil={perfil} actualizar={setPerfil} />}
              {id === 'notificaciones' && <PerfilNotificaciones perfil={perfil} />}
            </>
          )}
        </div>
      ))}
    </>
  )
  return perfil.rol === 'TRABAJADOR' ? (
    <TrabajadorLayout>{contenido}</TrabajadorLayout>
  ) : (
    <AdminLayout rol={perfil.rol} modulo="Mi perfil" usuario={perfil.usuario}>
      {contenido}
    </AdminLayout>
  )
}
